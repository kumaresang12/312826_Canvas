import json
import logging
import re
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import and_, func, or_
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, desc, select

from app.api.exceptions import DatabaseError
from app.db.engine import engine
from app.db.models import (
    ConversationHistory,
    JourneyDraft,
    JourneyTemplate,
    JourneyVersion, JourneyVersionBranch, Tenant,
    User,
)

# ---------------------------------------------------------------------------
# Regex helpers for IH HTML-comment stripping
# ---------------------------------------------------------------------------
_WORKFLOW_ID_COMMENT_RE = re.compile(
    r"<!--\s*workflow_id:\s*`[^`]*`\s*-->",
    re.IGNORECASE,
)

# Message types that are managed separately and must NOT be replayed as regular
# history rows to IH.
_NON_REPLAY_TYPES = {"workflow_id", "execution_payload", "conversation_summary"}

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
    version_id: UUID | None = None,
    is_draft: bool = False,
    version_tag: str | None = None,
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
            resolved_mode = "ask" if ask_mode is True else mode

            # Compute next msg_seq for this chat (MAX + 1, starting at 1)
            max_seq_result = session.exec(
                select(func.max(ConversationHistory.msg_seq)).where(
                    ConversationHistory.chat_id == chat_id
                )
            ).first()
            next_msg_seq = (max_seq_result or 0) + 1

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
                version_id=version_id,
                is_draft=is_draft,
                version_tag=version_tag,
                msg_seq=next_msg_seq,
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
                ConversationHistory.message_id == UUID(message_id),
                ConversationHistory.is_deleted == False,  # noqa: E712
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


def update_conversation_message_content(message_id: str, content: str, raw_content: str) -> None:
    try:
        with Session(engine) as session:
            statement = select(ConversationHistory).where(
                ConversationHistory.message_id == UUID(message_id),
                ConversationHistory.is_deleted == False,  # noqa: E712
            )
            result = session.exec(statement)
            conversation_record = result.first()

            if conversation_record:
                conversation_record.content = content
                conversation_record.raw_content = raw_content
                session.add(conversation_record)
                session.commit()
            else:
                logger.warning("Conversation message %s not found for content update", message_id)
    except Exception as e:
        logger.error(
            "Failed to update conversation message content for message_id=%s: %s",
            message_id,
            e,
            exc_info=True,
        )


def _strip_chat_context_comment(text: str) -> str:
    """Remove ``<!-- CHAT_CONTEXT -->…<!-- CHAT_CONTEXT_END -->`` blocks for display.

    The CHAT_CONTEXT block carries document ``ingestion_id`` references that IH
    needs, but it must never be shown to the user in the chat transcript. Uses a
    linear scan (not regex) to avoid ReDoS risk on untrusted content. This is for
    the display path only — the IH-bound ``raw_content`` is left intact.
    """
    if not text:
        return text
    end_marker = "<!-- chat_context_end -->"
    while True:
        lower = text.lower()
        start_idx = lower.find("<!-- chat_context -->")
        if start_idx == -1:
            break
        end_idx = lower.find(end_marker, start_idx)
        if end_idx == -1:
            break
        text = text[:start_idx] + text[end_idx + len(end_marker):]
    return text.strip()


def _strip_project_context_comment(text: str) -> str:
    """Remove ``<!-- PROJECT_CONTEXT -->…<!-- PROJECT_CONTEXT_END -->`` blocks for display.

    The PROJECT_CONTEXT block carries project metadata for IH and should not be
    shown in the user-visible transcript. Uses a linear scan (not regex) to
    avoid ReDoS risk on untrusted content.
    """
    if not text:
        return text
    end_marker = "<!-- project_context_end -->"
    while True:
        lower = text.lower()
        start_idx = lower.find("<!-- project_context -->")
        if start_idx == -1:
            break
        end_idx = lower.find(end_marker, start_idx)
        if end_idx == -1:
            break
        text = text[:start_idx] + text[end_idx + len(end_marker):]
    return text.strip()


def get_conversation_history(
    chat_id: str,
    tenant_id: str,
    user_id: str | None = None,
    since: datetime | None = None,
) -> list[dict]:
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.is_deleted == False)
                .where(ConversationHistory.type != "template_context")
            )

            if user_id is not None:
                stmt = stmt.where(ConversationHistory.user_id == user_id)

            if since is not None:
                stmt = stmt.where(ConversationHistory.created_at > since)

            stmt = stmt.order_by(getattr(ConversationHistory, "created_at"))

            result = session.exec(stmt)
            messages = result.all()

            return [
                {
                    **msg.model_dump(mode="json"),
                    "content": _strip_project_context_comment(
                        _strip_chat_context_comment(msg.content or "")
                    ),
                    "raw_content": None
                }
                for msg in messages
            ]
    except Exception as e:
        logger.error("Error retrieving conversation history for chat %s and tenant %s: %s", chat_id, tenant_id, e, exc_info=True)
        raise DatabaseError(message="Failed to retrieve conversation history", details=str(e)) from e


def get_latest_context_reset_at(
    chat_id: str,
    tenant_id: str,
    user_id: str | None = None,
) -> datetime | None:
    """Return the ``created_at`` of the most recent conversation row whose
    ``system_event`` JSONB has ``{"context_reset": true}``, or ``None``.

    Used by chat / artifacts handlers to scope subsequent history reads
    (and guardrails conversation context) to messages AFTER the most recent
    context-reset marker.
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.is_deleted == False)
                .order_by(getattr(ConversationHistory, "created_at"))
            )

            if user_id is not None:
                stmt = stmt.where(ConversationHistory.user_id == user_id)

            messages = session.exec(stmt).all()
            for msg in reversed(messages):
                system_event = msg.system_event or {}
                if isinstance(system_event, dict) and system_event.get("context_reset") is True:
                    return msg.created_at
            return None
    except Exception as e:
        logger.error(
            "Error retrieving latest context reset marker for chat %s and tenant %s: %s",
            chat_id,
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve latest context reset marker",
            details=str(e),
        ) from e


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
                .where(ConversationHistory.type != "template_context")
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


# Generated by GitHub Copilot
def should_include_in_ih_replay(message_record: dict) -> bool:
    """Return whether a stored conversation row should be replayed to IH.

    Only user and assistant rows are replayed. System rows are excluded because
    workflow/execution/summary state is injected through dedicated helpers and
    PROJECT_CONTEXT is now carried inline on user messages.
    """
    msg_type = (message_record.get("type") or "").lower()
    if msg_type in _NON_REPLAY_TYPES:
        return False
    role = (message_record.get("role") or "").lower()
    return role in ("user", "assistant")


def prune_latest_project_context_replay(messages: list[dict], current_message: str) -> list[dict]:
    """No-op retained for call-site compatibility.

    PROJECT_CONTEXT is now carried inline on user messages. System rows are
    excluded from replay by ``should_include_in_ih_replay`` before this function
    is ever reached, so there is nothing to prune.
    """
    return messages


def format_conversation_context(
    message: str,
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
) -> list[dict]:
    """Build Integration Hub message context from stored conversation history.

    Retrieves chat history for the provided chat session, tenant, and authenticated
    user, keeps only supported roles (``user`` and ``assistant``), and maps each
    record to the payload shape expected by Integration Hub:
    ``{"role": ..., "content": ...}``. For each historical record,
    ``raw_content`` is preferred when available, otherwise ``content`` is used.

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


# ---------------------------------------------------------------------------
# IH comment stripping helpers
# ---------------------------------------------------------------------------

def _strip_ih_state_comments(text: str) -> str:
    """Remove ``workflow_id`` and ``EXECUTION_PAYLOAD`` HTML comments from *text*.

    Uses a simple linear scan for the EXECUTION_PAYLOAD block to avoid ReDoS
    risks from complex regexes on untrusted content.
    """
    if not text:
        return text

    # Strip <!-- workflow_id: `...` -->
    text = _WORKFLOW_ID_COMMENT_RE.sub("", text)

    # Strip <!-- EXECUTION_PAYLOAD ```json ... ``` --> (linear scan)
    while True:
        lower = text.lower()
        idx = lower.find("<!-- execution_payload")
        if idx == -1:
            break
        end_idx = text.find("-->", idx)
        if end_idx == -1:
            break
        text = text[:idx] + text[end_idx + 3:]

    return text.strip()


def strip_ih_comments_from_messages(messages: list[dict]) -> list[dict]:
    """Return copies of *messages* with IH state comments stripped from content.

    Creates new dicts so the originals are never mutated.
    """
    result = []
    for msg in messages:
        content = msg.get("content") or ""
        cleaned = _strip_ih_state_comments(content)
        result.append({**msg, "content": cleaned})
    return result


# ---------------------------------------------------------------------------
# Dialogue-count helpers
# ---------------------------------------------------------------------------

def _parse_summary_dt(summary: dict | None) -> "datetime | None":
    """Extract ``created_at`` as a ``datetime`` from a summary dict, or return ``None``."""
    if not summary:
        return None
    raw = summary.get("created_at")
    if isinstance(raw, datetime):
        return raw
    try:
        return datetime.fromisoformat(str(raw))
    except Exception:
        return None


def _get_draft_messages_since(
    chat_id: str,
    tenant_id: str,
    version_id: UUID,
    since_dt: "datetime | None",
) -> list[dict]:
    """Return ``is_draft=True`` rows for a version after an optional timestamp."""
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.version_id == version_id)
                .where(ConversationHistory.is_draft == True)  # noqa: E712
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
            )
            if since_dt is not None:
                stmt = stmt.where(ConversationHistory.created_at > since_dt)
            stmt = stmt.order_by(
                ConversationHistory.msg_seq.asc().nulls_last(),
                ConversationHistory.created_at.asc(),
            )
            return [row.model_dump(mode="json") for row in session.exec(stmt).all()]
    except Exception as exc:
        logger.error("_get_draft_messages_since failed for chat %s version %s: %s", chat_id, version_id, exc, exc_info=True)
        return []


def _get_committed_messages_since(
    chat_id: str,
    tenant_id: str,
    version_id: UUID,
    since_dt: "datetime | None",
) -> list[dict]:
    """Return ``is_draft=False`` rows for a version after an optional timestamp."""
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.version_id == version_id)
                .where(ConversationHistory.is_draft == False)  # noqa: E712
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
            )
            if since_dt is not None:
                stmt = stmt.where(ConversationHistory.created_at > since_dt)
            stmt = stmt.order_by(
                ConversationHistory.msg_seq.asc().nulls_last(),
                ConversationHistory.created_at.asc(),
            )
            return [row.model_dump(mode="json") for row in session.exec(stmt).all()]
    except Exception as exc:
        logger.error("_get_committed_messages_since failed for chat %s version %s: %s", chat_id, version_id, exc, exc_info=True)
        return []


def _get_summary_trigger_message_count(
    chat_id: str,
    tenant_id: str,
    user_id: str,
    version_id: UUID | None = None,
) -> int:
    """Count user/assistant ``chat_message`` rows for this chat session.

    - OC mode (``version_id=None``): counts ``is_draft=False, version_id IS NULL`` rows.
    - Version draft mode: counts ``is_draft=True, version_id=version_id`` rows only.

    Summarization is triggered every 5 qualifying messages when this count is a
    non-zero multiple of 5.
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(func.count())
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.user_id == user_id)
                .where(ConversationHistory.role.in_(["user", "assistant"]))
                .where(ConversationHistory.type == "chat_message")
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
            )
            if version_id is not None:
                stmt = (
                    stmt
                    .where(ConversationHistory.version_id == version_id)
                    .where(ConversationHistory.is_draft == True)  # noqa: E712
                )
            else:
                stmt = (
                    stmt
                    .where(ConversationHistory.version_id == None)  # noqa: E711
                    .where(ConversationHistory.is_draft == False)  # noqa: E712
                )
            return int(session.exec(stmt).one() or 0)
    except Exception as exc:
        logger.error(
            "Error counting summary-trigger messages for chat %s: %s",
            chat_id,
            exc,
            exc_info=True,
        )
        return 0


# ---------------------------------------------------------------------------
# Summary row helpers
# ---------------------------------------------------------------------------

def get_latest_summary_message(
    chat_id: str,
    tenant_id: str,
    user_id: str,
    version_id: UUID | None = None,
) -> dict | None:
    """Return the most recent ``conversation_summary`` row, or ``None``.

    - OC mode (``version_id=None``): filters ``version_id IS NULL``.
    - Version mode: filters ``version_id = version_id``. Returns the bootstrap
      or the latest rolling draft summary — whichever is most recent — because
      both are stored with the same ``version_id``.
    """
    try:
        logger.info(
            "[CHAT_SUMMARY_FETCH] chat_id=%s tenant_id=%s user_id=%s version_id=%s",
            chat_id,
            tenant_id,
            user_id,
            version_id,
        )
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.user_id == user_id)
                .where(ConversationHistory.type == "conversation_summary")
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
            )
            if version_id is not None:
                stmt = stmt.where(ConversationHistory.version_id == version_id)
            else:
                stmt = stmt.where(ConversationHistory.version_id == None)  # noqa: E711
            stmt = stmt.order_by(desc(ConversationHistory.created_at)).limit(1)
            row = session.exec(stmt).first()
            return row.model_dump(mode="json") if row else None
    except Exception as exc:
        logger.error(
            "Error fetching latest summary for chat %s: %s", chat_id, exc, exc_info=True
        )
        return None


def get_messages_since_latest_summary(
    chat_id: str,
    tenant_id: str,
    user_id: str,
    version_id: UUID | None = None,
) -> list[dict]:
    """Return conversation rows created *after* the latest summary row.

    - OC mode (``version_id=None``): returns ``is_draft=False, version_id IS NULL``
      rows since the last OC summary (existing behaviour).
    - Version draft mode: returns ``is_draft=True, version_id=version_id`` rows
      since the latest version summary (bootstrap or rolling draft summary).

    These rows become the ``recent_messages`` block in the IH payload.
    """
    try:
        latest_summary = get_latest_summary_message(chat_id, tenant_id, user_id, version_id=version_id)
        since_dt = _parse_summary_dt(latest_summary)

        if version_id is not None:
            history = _get_draft_messages_since(
                chat_id, tenant_id, version_id=version_id, since_dt=since_dt
            )
        else:
            history = get_conversation_history_with_raw_content(
                chat_id,
                tenant_id,
                user_id=user_id,
                since=since_dt,
            )
        return [msg for msg in history if should_include_in_ih_replay(msg)]
    except Exception as exc:
        logger.error(
            "Error fetching messages since latest summary for chat %s: %s",
            chat_id, exc, exc_info=True,
        )
        return []


# ---------------------------------------------------------------------------
# Last-assistant-response helper
# ---------------------------------------------------------------------------

def _get_last_assistant_content(chat_id: str, tenant_id: str, user_id: str) -> str | None:
    """Return the content of the most recent assistant ``chat_message`` row.

    Used to inject a "where we are right now" context entry into the IH payload
    immediately after the summary block, so IH understands the last response
    the user received before this turn.
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.user_id == user_id)
                .where(ConversationHistory.role == "assistant")
                .where(ConversationHistory.type == "chat_message")
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .order_by(desc(ConversationHistory.created_at))
                .limit(1)
            )
            row = session.exec(stmt).first()
            if row:
                # Prefer raw_content; strip IH state comments so they are not duplicated
                raw = row.raw_content or row.content or ""
                return _strip_ih_state_comments(raw) or None
            return None
    except Exception as exc:
        logger.error(
            "Error fetching last assistant message for chat %s: %s", chat_id, exc, exc_info=True
        )
        return None


# ---------------------------------------------------------------------------
# IH state (workflow_id / execution_payload) helpers
# ---------------------------------------------------------------------------

def get_latest_ih_state(
    chat_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Fetch the latest ``workflow_id`` and ``execution_payload`` rows from DB.

    Returns a dict with keys:
      ``workflow_id_raw``      — the raw ``<!-- workflow_id: `...` -->`` string, or ``None``
      ``execution_payload_raw``— the raw ``<!-- EXECUTION_PAYLOAD ... -->`` block, or ``None``
    """
    result: dict = {
        "workflow_id_raw": None,
        "execution_payload_raw": None,
        "journey_json_content": None,
    }
    try:
        with Session(engine) as session:
            for type_val, result_key in (
                ("workflow_id", "workflow_id_raw"),
                ("execution_payload", "execution_payload_raw"),
                ("journey_json", "journey_json_content"),
            ):
                stmt = (
                    select(ConversationHistory)
                    .where(ConversationHistory.chat_id == UUID(chat_id))
                    .where(ConversationHistory.tenant_id == tenant_id)
                    .where(ConversationHistory.user_id == user_id)
                    .where(ConversationHistory.type == type_val)
                    .where(ConversationHistory.is_deleted == False)  # noqa: E712
                    .order_by(desc(ConversationHistory.created_at))
                    .limit(1)
                )
                row = session.exec(stmt).first()
                if row:
                    result[result_key] = row.raw_content or row.content
    except Exception as exc:
        logger.error(
            "Error fetching latest IH state for chat %s: %s", chat_id, exc, exc_info=True
        )
    return result


def _get_template_draft_execution_payload(
    session: Session,
    version: JourneyVersion,
) -> dict | None:
    """Return the latest editable payload for a template backing journey version.

    A ``JourneyVersion`` is an immutable committed snapshot.  While a journey
    template creator is editing that version, the current plan instead lives in
    its ``JourneyDraft`` row.  This intentionally applies only to template
    backing journeys; normal journey chat continues to use its existing version
    payload behavior.
    """
    is_template_backing_journey = session.exec(
        select(JourneyTemplate.template_id)
        .where(JourneyTemplate.new_journey_id == version.journey_id)
        .limit(1)
    ).first()
    if is_template_backing_journey is None:
        return None

    draft = session.exec(
        select(JourneyDraft)
        .where(JourneyDraft.journey_id == version.journey_id)
        .where(JourneyDraft.version_id == version.journey_version_id)
        .where(JourneyDraft.is_draft == True)  # noqa: E712
        .order_by(
            desc(JourneyDraft.is_latest),
            desc(JourneyDraft.updated_at),
            desc(JourneyDraft.created_at),
        )
        .limit(1)
    ).first()
    return draft.execution_payload if draft and draft.execution_payload else None


# ---------------------------------------------------------------------------
# Main IH payload builder with rolling summarization
# ---------------------------------------------------------------------------

async def build_ih_messages_with_summary(
    message: str,
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
    journey_id: UUID | None = None,
) -> list[dict]:
    """Build only the IH ``messages`` array using summary-aware payload context."""
    payload_context = await build_ih_payload_context_with_summary(
        message,
        chat_id,
        tenant_id,
        user_id,
        journey_id=journey_id,
    )
    return payload_context["messages"]


def _get_version_scoped_history(chat_id: UUID, version_id: UUID) -> list[dict]:
    """Return conversation history rows scoped to a version's lineage.

    Walks journey_version_branch backwards from version_id to build the chain,
    then executes the same OR-segment query as E3 (get_version_history_for_chat).
    Returns raw model dicts (mode="json") with raw_content preserved.
    """
    try:
        with Session(engine) as session:
            # Build version chain [root, ..., target]
            chain: list[JourneyVersion] = []
            current_id: UUID | None = version_id
            visited: set[UUID] = set()
            while current_id is not None:
                if current_id in visited:
                    break
                visited.add(current_id)
                ver = session.get(JourneyVersion, current_id)
                if ver is None:
                    break
                chain.append(ver)
                branch = session.exec(
                    select(JourneyVersionBranch)
                    .where(JourneyVersionBranch.destination_version_id == current_id)
                ).first()
                current_id = branch.source_version_id if branch else None
            chain.reverse()

            if not chain:
                return []

            anchor = lambda v: v.anchor_msg_seq or 0  # noqa: E731
            clauses = []

            if len(chain) == 1:
                v = chain[0]
                clauses.append(
                    or_(
                        and_(
                            ConversationHistory.version_id == v.journey_version_id,
                            ConversationHistory.is_draft == False,  # noqa: E712
                            ConversationHistory.msg_seq <= anchor(v),
                        ),
                        and_(
                            ConversationHistory.version_id == None,  # noqa: E711
                            ConversationHistory.msg_seq <= anchor(v),
                        ),
                    )
                )
                clauses.append(and_(ConversationHistory.version_id == v.journey_version_id, ConversationHistory.is_draft == True, ConversationHistory.msg_seq > anchor(v)))  # noqa: E712
            else:
                root = chain[0]
                clauses.append(
                    or_(
                        and_(
                            ConversationHistory.version_id == root.journey_version_id,
                            ConversationHistory.is_draft == False,  # noqa: E712
                            ConversationHistory.msg_seq <= anchor(root),
                        ),
                        and_(
                            ConversationHistory.version_id == None,  # noqa: E711
                            ConversationHistory.msg_seq <= anchor(root),
                        ),
                    )
                )
                for i in range(1, len(chain) - 1):
                    prev = chain[i - 1]
                    curr = chain[i]
                    clauses.append(and_(ConversationHistory.version_id == curr.journey_version_id, ConversationHistory.is_draft == False, ConversationHistory.msg_seq > anchor(prev), ConversationHistory.msg_seq <= anchor(curr)))  # noqa: E712
                target = chain[-1]
                prev_to_target = chain[-2]
                clauses.append(and_(ConversationHistory.version_id == target.journey_version_id, ConversationHistory.is_draft == False, ConversationHistory.msg_seq > anchor(prev_to_target), ConversationHistory.msg_seq <= anchor(target)))  # noqa: E712
                clauses.append(and_(ConversationHistory.version_id == target.journey_version_id, ConversationHistory.is_draft == True, ConversationHistory.msg_seq > anchor(target)))  # noqa: E712

            rows = session.exec(
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == chat_id)
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .where(or_(*clauses))
                .order_by(ConversationHistory.msg_seq.asc().nulls_last(), ConversationHistory.created_at.asc())
            ).all()

            return [r.model_dump(mode="json") for r in rows]

    except Exception as exc:
        logger.error("_get_version_scoped_history failed for chat %s version %s: %s", chat_id, version_id, exc, exc_info=True)
        return []


async def build_ih_payload_context_with_summary(
    message: str,
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
    journey_id: UUID | None = None,
    version_id: UUID | None = None,
    version_seq: int | None = None,
    active_execution_payload: dict | None = None,
) -> dict:
    """Build the IH ``messages`` array with a rolling summary plus full history.

    Payload shape sent to IH::

        [summary_block]          ← system msg if a summary exists
        [wf_id + exec_payload]   ← single assistant msg with latest IH comments
        [full history]           ← every replay-eligible turn, stripped of IH comments
        [current user message]

    The summary block is still produced (and stored cumulatively) as a condensed
    view of older turns, but the ``messages`` array now replays the FULL
    conversation history rather than only the post-summary window. The
    ``conversation_summary`` return field still tracks the post-summary window.

    Summarization is triggered automatically when the number of completed
    user/assistant chat messages is a non-zero multiple of 5.
    Summaries are cumulative: each new summary incorporates the previous one.
    """
    # Deferred import to avoid circular dependency
    from app.helpers.summarization_helpers import summarize_conversation_exchanges

    chat_id_str = str(chat_id)

    # ------------------------------------------------------------------
    # 1. Trigger summarization if we just completed a 5th / 10th / … message
    # ------------------------------------------------------------------
    trigger_message_count = _get_summary_trigger_message_count(
        chat_id_str, tenant_id, user_id, version_id=version_id
    )

    if trigger_message_count > 0 and trigger_message_count % 5 == 0:
        try:
            latest_summary = get_latest_summary_message(
                chat_id_str, tenant_id, user_id, version_id=version_id
            )
            messages_to_summarize = get_messages_since_latest_summary(
                chat_id_str, tenant_id, user_id, version_id=version_id,
            )

            # Count qualifying user/assistant chat_message rows in this window
            # to guard against double-summarization.
            qualifying_msgs_in_window = sum(
                1 for m in messages_to_summarize
                if (m.get("type") or "").lower() == "chat_message"
                and (m.get("role") or "").lower() in {"user", "assistant"}
            )

            if qualifying_msgs_in_window >= 5:
                existing_summary_text = (
                    latest_summary.get("content") if latest_summary else None
                )

                # Strip IH state comments before handing to the LLM
                exchanges_for_llm = strip_ih_comments_from_messages([
                    {
                        "role": (m.get("role") or "").lower(),
                        "content": m.get("raw_content") or m.get("content") or "",
                    }
                    for m in messages_to_summarize
                ])

                new_summary_text = await summarize_conversation_exchanges(
                    exchanges_for_llm, existing_summary_text
                )

                if new_summary_text:
                    # Version draft: tag summary as draft so it travels with the draft.
                    # OC: no version tag.
                    _summary_version_tag = (
                        f"v{version_seq}-draft" if version_id is not None and version_seq else None
                    )
                    log_conversation_message(
                        chat_id=chat_id,
                        project_id=None,
                        tenant_id=tenant_id,
                        user_id=user_id,
                        message=new_summary_text,
                        raw_message=new_summary_text,
                        role="system",
                        message_type="conversation_summary",
                        version_id=version_id,
                        is_draft=version_id is not None,
                        version_tag=_summary_version_tag,
                    )
                    logger.info(
                        "Stored conversation_summary for chat %s after %d user/assistant messages"
                        " (version_id=%s)",
                        chat_id_str,
                        trigger_message_count,
                        version_id,
                    )
        except Exception as exc:
            logger.error(
                "Summarization failed for chat %s, will fall back to full history: %s",
                chat_id_str, exc, exc_info=True,
            )

    # ------------------------------------------------------------------
    # 2. Fetch latest summary + unsummarized recent messages
    # ------------------------------------------------------------------
    summary_row = get_latest_summary_message(
        chat_id_str, tenant_id, user_id, version_id=version_id
    )

    def _records_to_replay_messages(records: list[dict]) -> list[dict]:
        mapped = strip_ih_comments_from_messages([
            {
                "role": (m.get("role") or "").lower(),
                "content": (
                    m.get("content") or ""
                    if (m.get("type") or "").lower() == "journey_json"
                    else m.get("raw_content") or m.get("content") or ""
                ),
            }
            for m in records
        ])
        mapped = [m for m in mapped if (m.get("content") or "").strip()]
        return prune_latest_project_context_replay(mapped, message)

    try:
        if version_id is not None:
            full_records = [
                m for m in _get_version_scoped_history(chat_id, version_id)
                if should_include_in_ih_replay(m)
            ]
        else:
            full_records = [
                m
                for m in get_conversation_history_with_raw_content(
                    chat_id_str, tenant_id, user_id=user_id
                )
                if should_include_in_ih_replay(m)
            ]
    except Exception as exc:
        logger.error(
            "Failed to fetch full history for IH replay (chat %s): %s",
            chat_id_str, exc, exc_info=True,
        )
        full_records = []
    replay_messages = _records_to_replay_messages(full_records)

    recent_records = get_messages_since_latest_summary(
        chat_id_str, tenant_id, user_id, version_id=version_id,
    )
    recent_messages = _records_to_replay_messages(recent_records)

    # ------------------------------------------------------------------
    # 3. Fetch latest workflow_id + execution_payload (raw IH comment strings)
    # ------------------------------------------------------------------
    ih_state = get_latest_ih_state(chat_id_str, tenant_id, user_id)

    # Template backing journeys can have editable changes on top of an
    # immutable committed version.  Prefer that version's current draft payload
    # for IH replay; normal journeys retain the committed-version behavior.
    _resolved_exec_payload = active_execution_payload
    if _resolved_exec_payload is None and version_id is not None:
        try:
            with Session(engine) as _vs:
                _ver = _vs.get(JourneyVersion, version_id)
                if _ver is not None:
                    _resolved_exec_payload = _get_template_draft_execution_payload(
                        _vs,
                        _ver,
                    )
                    if not _resolved_exec_payload:
                        _resolved_exec_payload = _ver.execution_payload or {}
        except Exception:
            pass
    if _resolved_exec_payload:
        import json as _json
        try:
            payload_str = _json.dumps(_resolved_exec_payload, separators=(",", ":"))
            ih_state = dict(ih_state)
            ih_state["execution_payload_raw"] = (
                f"<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
            )
        except Exception as _pe:
            logger.warning(
                "build_ih_payload_context_with_summary: failed to format version "
                "execution_payload for chat %s: %s", chat_id_str, _pe,
            )

    # ------------------------------------------------------------------
    # 4. Assemble final messages array
    # ------------------------------------------------------------------
    messages: list[dict] = []

    # Summary block — wrapped with <!-- chat_summary --> markers so IH can
    # clearly identify it as a synthesised history block, not a live message.
    if summary_row:
        summary_content = (
            f"<!-- chat_summary -->\n{summary_row['content']}\n<!-- /chat_summary -->"
        )
        messages.append({"role": "system", "content": summary_content})
        logger.debug(
            "build_ih_messages_with_summary: injected chat_summary (%d chars) for chat %s",
            len(summary_row["content"]), chat_id_str,
        )

    ih_comment_parts = []
    if ih_state.get("workflow_id_raw"):
        ih_comment_parts.append(ih_state["workflow_id_raw"])
    if ih_state.get("execution_payload_raw"):
        ih_comment_parts.append(ih_state["execution_payload_raw"])
    if ih_comment_parts:
        messages.append({"role": "assistant", "content": "\n\n".join(ih_comment_parts)})

    replay_has_assistant = any(
        (m.get("role") or "").lower() == "assistant" for m in replay_messages
    )
    if summary_row and not replay_has_assistant:
        last_asst = _get_last_assistant_content(chat_id_str, tenant_id, user_id)
        if last_asst:
            messages.append({"role": "assistant", "content": last_asst})
            logger.debug(
                "build_ih_messages_with_summary: injected last assistant response (%d chars) "
                "after summary for chat %s",
                len(last_asst), chat_id_str,
            )

    messages.extend(replay_messages)

    # Current user message (ensure it's the last entry and not duplicated)
    if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != message:
        messages.append({"role": "user", "content": message})

    logger.info(
        "build_ih_messages_with_summary: built payload for chat %s — "
        "%d total messages (summary=%s, full_replay=%d, post_summary_window=%d, current_user=1)",
        chat_id_str,
        len(messages),
        "yes" if summary_row else "no",
        len(replay_messages),
        len(recent_messages),
    )

    recent_messages_for_summary = list(recent_messages)
    # Keep current prompt only in conversation_summary.current_prompt to avoid duplication.
    if (
        recent_messages_for_summary
        and (recent_messages_for_summary[-1].get("role") or "").lower() == "user"
        and recent_messages_for_summary[-1].get("content") == message
    ):
        recent_messages_for_summary.pop()

    conversation_summary = {
        "summary": summary_row.get("content") if summary_row else "",
        "recent_messages": recent_messages_for_summary,
        "current_prompt": {"role": "user", "content": message},
    }

    return {
        "messages": messages,
        "conversation_summary": conversation_summary,
    }
