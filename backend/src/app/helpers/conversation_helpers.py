import logging
from datetime import datetime, timezone
from uuid import UUID

from sqlmodel import Session, select

from app.api.exceptions import DatabaseError
from app.db.engine import engine
from app.db.models import ConversationHistory, Tenant

logger = logging.getLogger(__name__)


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


def get_message_by_id(message_id: UUID) -> dict | None:
    """Retrieve a single conversation message by its ID."""
    try:
        with Session(engine) as session:
            stmt = select(ConversationHistory).where(
                ConversationHistory.message_id == message_id
            )
            result = session.exec(stmt)
            msg = result.first()
            return msg.model_dump(mode="json") if msg else None
    except Exception as e:
        logger.error("Error retrieving message %s: %s", message_id, e, exc_info=True)
        raise DatabaseError(message="Failed to retrieve conversation message", details=str(e)) from e


def delete_assistant_messages_after(
    chat_id: UUID,
    after_message_id: UUID,
    tenant_id: str,
) -> int:
    """Soft-delete assistant messages created after the given user message.

    Used for retry: removes incomplete assistant responses so the stream can
    produce a fresh response without duplicating data.

    Returns the number of messages soft-deleted.
    """
    try:
        with Session(engine) as session:
            # Find the timestamp of the reference user message
            ref_stmt = select(ConversationHistory).where(
                ConversationHistory.message_id == after_message_id
            )
            ref_msg = session.exec(ref_stmt).first()
            if not ref_msg:
                logger.warning("Reference message %s not found for retry cleanup", after_message_id)
                return 0

            # Soft-delete assistant messages after that timestamp in the same chat
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == chat_id)
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.role == "assistant")
                .where(ConversationHistory.is_deleted == False)
                .where(ConversationHistory.created_at >= ref_msg.created_at)
            )
            messages = session.exec(stmt).all()
            count = 0
            for msg in messages:
                msg.is_deleted = True
                session.add(msg)
                count += 1
            session.commit()
            logger.info(
                "Retry cleanup: soft-deleted %d assistant messages after %s in chat %s",
                count,
                after_message_id,
                chat_id,
            )
            return count
    except Exception as e:
        logger.error("Error during retry cleanup for chat %s: %s", chat_id, e, exc_info=True)
        raise DatabaseError(message="Failed to clean up messages for retry", details=str(e)) from e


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


# Generated by GitHub Copilot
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
