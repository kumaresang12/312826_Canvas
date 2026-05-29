import logging
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.exceptions import DatabaseError
from app.db.engine import engine
from app.db.models import ConversationHistory, Tenant, User

logger = logging.getLogger(__name__)


def ensure_tenant_and_user(session: Session, tenant_id: str, user_id: str) -> None:
    """Ensure tenant/user rows exist without failing on concurrent insert races."""
    tenant = session.exec(select(Tenant).where(Tenant.tenant_id == tenant_id)).first()
    if tenant is None:
        try:
            # Isolate insert races so concurrent requests do not abort the parent transaction.
            with session.begin_nested():
                session.add(Tenant(tenant_id=tenant_id, name=tenant_id))
                session.flush()
        except IntegrityError:
            pass
        tenant = session.exec(select(Tenant).where(Tenant.tenant_id == tenant_id)).first()
        if tenant is None:
            raise RuntimeError(f"Unable to ensure tenant exists: {tenant_id}")

    user = session.exec(
        select(User).where(User.tenant_id == tenant_id, User.user_id == user_id)
    ).first()
    if user is None:
        try:
            # Isolate insert races so concurrent requests do not abort the parent transaction.
            with session.begin_nested():
                session.add(
                    User(
                        tenant_id=tenant_id,
                        user_id=user_id,
                        email=f"{user_id}@local.invalid",
                    )
                )
                session.flush()
        except IntegrityError:
            pass
        user = session.exec(
            select(User).where(User.tenant_id == tenant_id, User.user_id == user_id)
        ).first()
        if user is None:
            raise RuntimeError(f"Unable to ensure user exists: tenant={tenant_id} user={user_id}")


def tenant_exists(tenant_id: str) -> bool:
    try:
        with Session(engine) as session:
            statement = select(Tenant).where(Tenant.tenant_id == tenant_id)
            result = session.exec(statement)
            return result.first() is not None
    except Exception as e:
        logger.error("Error checking tenant existence for tenant %s: %s", tenant_id, e, exc_info=True)
        raise DatabaseError(message="Failed to check tenant existence", details=str(e)) from e


def create_tenant(tenant_id: str, name: str | None = None, region: str | None = None) -> None:
    try:
        with Session(engine) as session:
            tenant = Tenant(
                tenant_id=tenant_id,
                name=name,
                region=region,
            )
            session.add(tenant)
            session.commit()
    except Exception as e:
        logger.error("Error creating tenant %s: %s", tenant_id, e, exc_info=True)
        raise DatabaseError(message="Failed to create tenant", details=str(e)) from e


def log_conversation_message(
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    message: str,
    raw_message: str,
    role: str,
    message_type: str = "chat_message",
    source: str | None = None,
    model_used: str | None = None,
    token_count: int | None = None,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
    mcp_ui: str | None = None,
    time_taken_ms: int | None = None,
    mode: str | None = None,
    ask_mode: bool | None = None,
) -> str:
    # Ensure tenant exists
    if not tenant_exists(tenant_id):
        create_tenant(tenant_id=tenant_id, name=tenant_id)

    try:
        # Normalize role to lowercase to ensure consistent storage and retrieval
        role = (role or "").lower()

        with Session(engine) as session:
            if not user_id:
                raise DatabaseError(
                    message="User ID is required to log conversation history",
                    details=f"chat_id={chat_id}"
                )

            # Keep DB schema stable: persist boolean ask_mode into existing string mode column.
            # ask_mode=True  → mode="ask"
            # ask_mode=False → mode="agent" (explicit agent; distinguishable from unset)
            # ask_mode=None  → mode=mode param (typically None for special message types)
            resolved_mode = "ask" if ask_mode is True else ("agent" if ask_mode is False else mode)

            conversation_message = ConversationHistory(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                role=role,
                content=message,
                raw_content=raw_message,
                type=message_type,
                model_used=model_used,
                token_count=token_count,
                minio_bucket_name=minio_bucket_name,
                document_path=document_path,
                mcp_ui=mcp_ui,
                time_taken_ms=time_taken_ms,
                source=source,
                mode=resolved_mode,
                created_at=datetime.now(timezone.utc),
            )

            session.add(conversation_message)
            session.commit()
            session.refresh(conversation_message)

            return str(conversation_message.message_id)

    except Exception as e:
        logger.error("Error logging message to conversation_history for chat %s: %s", chat_id, e, exc_info=True)
        raise DatabaseError(message="Failed to log conversation message", details=str(e)) from e


def update_conversation_system_event(message_id: str, payload: dict) -> None:
    try:
        with Session(engine) as session:
            statement = select(ConversationHistory).where(
                ConversationHistory.message_id == UUID(message_id)
            )
            result = session.exec(statement)
            conversation_record = result.first()

            if conversation_record:
                conversation_record.system_event = payload
                session.add(conversation_record)
                session.commit()
            else:
                logger.warning("Conversation message %s not found for system_event update", message_id)
    except Exception as e:
        logger.error("Failed to update conversation message with system_event: %s", e, exc_info=True)


def update_conversation_mcp_ui(message_id: str, mcp_ui_json: str) -> None:
    """Update the mcp_ui field of an existing conversation message."""
    try:
        with Session(engine) as session:
            record = session.get(ConversationHistory, UUID(message_id))
            if record:
                record.mcp_ui = mcp_ui_json
                session.add(record)
                session.commit()
            else:
                logger.warning("Conversation message %s not found for mcp_ui update", message_id)
    except Exception as e:
        logger.error("Failed to update mcp_ui for message %s: %s", message_id, e, exc_info=True)


def get_mode_switch_pending_meta(message_id: str) -> dict | None:
    """Return the mode_switch meta dict stored in system_event for a mode_switch_pending message.

    Returns None if the record doesn't exist, is already deleted, or has no mode_switch meta.
    """
    try:
        with Session(engine) as session:
            record = session.get(ConversationHistory, UUID(message_id))
            if not record or record.is_deleted or record.type != "mode_switch_pending":
                return None
            return (record.system_event or {}).get("mode_switch")
    except Exception as e:
        logger.error("Failed to fetch mode_switch_pending meta for %s: %s", message_id, e, exc_info=True)
        return None


def soft_delete_mode_switch_pending(message_id: str) -> None:
    """Soft-delete a mode_switch_pending message after the user has decided."""
    try:
        with Session(engine) as session:
            record = session.get(ConversationHistory, UUID(message_id))
            if record and not record.is_deleted:
                record.is_deleted = True
                record.deleted_at = datetime.now(timezone.utc)
                session.add(record)
                session.commit()
    except Exception as e:
        logger.error("Failed to soft-delete mode_switch_pending %s: %s", message_id, e, exc_info=True)


def has_active_mode_switch_pending(chat_id: str, tenant_id: str) -> bool:
    """Return True if there is already an unresolved mode_switch_pending record for this chat.

    Used to prevent duplicate mode-switch popups when the frontend re-sends the same message
    (e.g. after a button click) before the user has dismissed the first popup.
    """
    try:
        with Session(engine) as session:
            record = session.exec(
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.type == "mode_switch_pending")
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .limit(1)
            ).first()
            return record is not None
    except Exception as e:
        logger.error("Failed to check active mode_switch_pending for chat %s: %s", chat_id, e, exc_info=True)
        return False


def resolve_stale_mode_switch_pending(chat_id: str, tenant_id: str) -> dict | None:
    """Soft-delete any unresolved mode_switch_pending record for this chat and return its meta.

    Called at the start of a new stream when the user re-sends a message without going through
    the normal sentiment-analysis / button-click resolution path.  Cleaning up the stale record
    unblocks the deduplication guard so the correct mode-switch decision can be made fresh.

    Returns the mode_switch meta dict from the stale record, or None if none was found.
    """
    try:
        with Session(engine) as session:
            record = session.exec(
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.type == "mode_switch_pending")
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .limit(1)
            ).first()
            if not record:
                return None
            meta = (record.system_event or {}).get("mode_switch")
            record.is_deleted = True
            record.deleted_at = datetime.now(timezone.utc)
            session.add(record)
            session.commit()
            return meta
    except Exception as e:
        logger.error("Failed to resolve stale mode_switch_pending for chat %s: %s", chat_id, e, exc_info=True)
        return None


def get_session_ask_mode(chat_id: str, tenant_id: str) -> bool:
    """Return the current ask_mode for a chat session derived from the last persisted message.

    Queries the most-recent non-deleted, non-pending message that has a mode column value.
    Returns True (ask mode) when that message has mode='ask', False (agent mode) otherwise.
    Falls back to False when the chat has no history yet.

    This is used so the backend never trusts the ask_mode field sent by the frontend.
    """
    try:
        with Session(engine) as session:
            record = session.exec(
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .where(ConversationHistory.type != "mode_switch_pending")
                .where(ConversationHistory.mode != None)  # noqa: E711
                .order_by(ConversationHistory.created_at.desc())
                .limit(1)
            ).first()
            return record.mode == "ask" if record else False
    except Exception as e:
        logger.error("Failed to get session ask_mode for chat %s: %s", chat_id, e, exc_info=True)
        return False


def get_conversation_history(chat_id: str, tenant_id: str, user_id: str | None = None) -> list[dict]:
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.is_deleted == False)
            )

            if user_id is not None:
                stmt = stmt.where(ConversationHistory.user_id == user_id)

            stmt = stmt.order_by(getattr(ConversationHistory, "created_at"))

            result = session.exec(stmt)
            messages = result.all()

            return [
                {
                    **msg.model_dump(mode="json"),
                    "raw_content": None
                }
                for msg in messages
            ]
    except Exception as e:
        logger.error("Error retrieving conversation history for chat %s and tenant %s: %s", chat_id, tenant_id, e, exc_info=True)
        raise DatabaseError(message="Failed to retrieve conversation history", details=str(e)) from e


def get_conversation_history_with_raw_content(
    chat_id: str,
    tenant_id: str,
    user_id: str | None = None,
    since: datetime | None = None,
) -> list[dict]:
    try:
        with Session(engine) as session:
            statement = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.is_deleted == False)
            )

            if user_id is not None:
                statement = statement.where(ConversationHistory.user_id == user_id)

            if since is not None:
                statement = statement.where(ConversationHistory.created_at > since)

            statement = statement.order_by(getattr(ConversationHistory, "created_at"))

            result = session.exec(statement)
            messages = result.all()

            return [msg.model_dump(mode="json") for msg in messages]
    except Exception as e:
        logger.error("Error retrieving conversation history with raw content for chat %s and tenant %s: %s", chat_id, tenant_id, e, exc_info=True)
        raise DatabaseError(message="Failed to retrieve conversation history with raw content", details=str(e)) from e


def reorder_user_document_then_chat_message(messages: list[dict]) -> list[dict]:
    """Swap adjacent user document/chat_message rows for transcript rendering.

    When a user ``document`` row is immediately followed by a user ``chat_message``
    row, the pair is swapped in the returned list so the text prompt appears before
    the document tile in API history consumers.
    """
    if not messages:
        return messages

    reordered = list(messages)
    i = 0
    while i < len(reordered) - 1:
        first = reordered[i]
        second = reordered[i + 1]

        first_role = str(first.get("role") or "").lower()
        second_role = str(second.get("role") or "").lower()
        first_type = str(first.get("type") or "").lower()
        second_type = str(second.get("type") or "").lower()

        if (
            first_role == "user"
            and second_role == "user"
            and first_type == "document"
            and second_type == "chat_message"
        ):
            reordered[i], reordered[i + 1] = reordered[i + 1], reordered[i]
            i += 2
            continue

        i += 1

    return reordered


def should_include_in_ih_replay(message_record: dict) -> bool:
    """Return whether a stored conversation row should be replayed to IH.

    User and assistant rows are always replayed. System rows are replayed only
    when they carry persisted project context, which preserves the context for
    follow-up prompts without forwarding unrelated system events.
    """
    role = (message_record.get("role") or "").lower()
    if role in ("user", "assistant"):
        return True
    return role == "system" and message_record.get("type") == "project_context"


def is_project_context_injected_prompt(message: str) -> bool:
    """Return True when the outbound user message contains context markers.

    Injection turns send the current user message with a PROJECT_CONTEXT block
    followed by USER_PROMPT markers. This signal is used to avoid replaying the
    same context again as a separate system message in the same IH payload.
    """
    if not isinstance(message, str):
        return False
    return "<!-- PROJECT_CONTEXT -->" in message and "<!-- USER_PROMPT_START -->" in message


def prune_latest_project_context_replay(messages: list[dict], current_message: str) -> list[dict]:
    """Remove the latest replayed project_context system message on injection turns.

    This prevents same-turn duplication where project context is present both as:
    1) a replayed system project_context row, and
    2) the current marker-formatted user message.
    """
    if not is_project_context_injected_prompt(current_message):
        return messages

    pruned = list(messages)
    for i in range(len(pruned) - 1, -1, -1):
        entry = pruned[i]
        if (entry.get("role") or "").lower() == "system":
            pruned.pop(i)
            break
    return pruned


def format_conversation_context(
    message: str,
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
) -> list[dict]:
    """Build Integration Hub message context from stored conversation history.

    Retrieves chat history for the provided chat session, tenant, and authenticated user, keeps only
    supported roles (``user`` and ``assistant``) and system messages of type ``project_context``,
    and maps each record to the payload shape expected by Integration Hub: ``{"role": ..., "content": ...}``.
    For each historical record, ``raw_content`` is preferred when available,
    otherwise ``content`` is used.

    The current user message is appended only when it is not already the final
    user entry in history, preventing duplicate consecutive user prompts.
    """
    # Fetch conversation history scoped to this authenticated user.
    history = get_conversation_history_with_raw_content(
        str(chat_id),
        tenant_id,
        user_id=user_id,
    )

    messages = []
    for msg in history:
        if not should_include_in_ih_replay(msg):
            continue
        role = msg["role"].lower()
        messages.append({"role": role, "content": msg["raw_content"] or msg["content"]})

    if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != message:
        messages.append({"role": "user", "content": message})

    return messages
