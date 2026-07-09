import logging
import re
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, desc, select

from app.api.exceptions import DatabaseError
from app.db.engine import engine
from app.db.models import ConversationHistory, JourneyActiveVersion, JourneyVersion, Tenant, User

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


def _next_sequence_number(chat_id: UUID, session: Session) -> int:
    """Return MAX(sequence_number)+1 for this chat, or 1 if no rows exist."""
    result = session.exec(
        select(func.max(ConversationHistory.sequence_number))
        .where(ConversationHistory.chat_id == chat_id)
    ).one()
    return (result or 0) + 1


def get_active_version_for_journey(journey_id: UUID) -> "JourneyActiveVersion | None":
    """Return the active JourneyActiveVersion row for a journey, or None if in OC mode."""
    try:
        with Session(engine) as session:
            return session.get(JourneyActiveVersion, journey_id)
    except Exception as e:
        logger.warning("get_active_version_for_journey failed for journey %s: %s", journey_id, e)
        return None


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
    restored_from_version_id: UUID | None = None,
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

            seq = _next_sequence_number(chat_id, session)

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
                sequence_number=seq,
                restored_from_version_id=restored_from_version_id,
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


def update_conversation_message_content(message_id: str, content: str, raw_content: str) -> None:
    """Update the content and raw_content of an existing ConversationHistory row."""
    try:
        with Session(engine) as session:
            statement = select(ConversationHistory).where(
                ConversationHistory.message_id == UUID(message_id)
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


def get_conversation_history_with_raw_content(
    chat_id: str,
    tenant_id: str,
    user_id: str | None = None,
    since: datetime | None = None,
    version_filter: dict | None = None,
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

            # Version-aware scoping: if a version_filter is provided, include the
            # original chat window (up to anchor) PLUS messages tagged to that
            # version.  When no filter is given (OC mode) exclude any rows that
            # were written inside a version restore context.
            if version_filter:
                statement = statement.where(
                    or_(
                        ConversationHistory.sequence_number <= version_filter["anchor_sequence"],
                        ConversationHistory.restored_from_version_id == UUID(version_filter["restored_from_version_id"]),
                    )
                )
            else:
                statement = statement.where(
                    ConversationHistory.restored_from_version_id == None  
                )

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

def _get_summary_trigger_message_count(
    chat_id: str,
    tenant_id: str,
    user_id: str,
    version_filter: dict | None = None,
) -> int:
    """Count user/assistant ``chat_message`` rows for this chat session.

    Summarization is triggered every 5 qualifying messages (role in
    ``{"user", "assistant"}``) when this count is a non-zero multiple of 5.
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
            if version_filter:
                stmt = stmt.where(
                    or_(
                        ConversationHistory.sequence_number <= version_filter["anchor_sequence"],
                        ConversationHistory.restored_from_version_id == UUID(version_filter["restored_from_version_id"]),
                    )
                )
            else:
                stmt = stmt.where(
                    ConversationHistory.restored_from_version_id == None  # noqa: E711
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

    When ``version_id`` is ``None`` (OC mode), returns only the summary row
    that has no version tag (``restored_from_version_id IS NULL``).  When a
    ``version_id`` is provided, returns the most recent summary tagged to that
    version (the seed summary or any subsequent in-version summary).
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
            if version_id is None:
                stmt = stmt.where(
                    ConversationHistory.restored_from_version_id == None  # noqa: E711
                )
            else:
                stmt = stmt.where(
                    ConversationHistory.restored_from_version_id == version_id
                )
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
    version_filter: dict | None = None,
) -> list[dict]:
    """Return all conversation rows created *after* the latest summary row.

    If no summary exists yet, returns the full history (respecting
    ``should_include_in_ih_replay`` filtering).  The returned list is ordered
    oldest-first and includes ``raw_content``.

    ``version_id`` scopes the summary lookup to a specific version context.
    ``version_filter`` is forwarded to ``get_conversation_history_with_raw_content``
    so the post-summary window only contains messages visible in that context.
    """
    try:
        latest_summary = get_latest_summary_message(chat_id, tenant_id, user_id, version_id=version_id)
        since_dt: datetime | None = None
        if latest_summary:
            since_dt = latest_summary.get("created_at")
            if isinstance(since_dt, str):
                from datetime import datetime as _dt
                try:
                    since_dt = _dt.fromisoformat(since_dt)
                except Exception:
                    since_dt = None

        history = get_conversation_history_with_raw_content(
            chat_id,
            tenant_id,
            user_id=user_id,
            since=since_dt,
            version_filter=version_filter,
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

def get_latest_ih_state(chat_id: str, tenant_id: str, user_id: str) -> dict:
    """Fetch the latest ``workflow_id`` and ``execution_payload`` rows from DB.

    Returns a dict with keys:
      ``workflow_id_raw``      — the raw ``<!-- workflow_id: `...` -->`` string, or ``None``
      ``execution_payload_raw``— the raw ``<!-- EXECUTION_PAYLOAD ... -->`` block, or ``None``
    """
    result: dict = {"workflow_id_raw": None, "execution_payload_raw": None}
    try:
        with Session(engine) as session:
            for type_val, result_key in (
                ("workflow_id", "workflow_id_raw"),
                ("execution_payload", "execution_payload_raw"),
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


async def build_ih_payload_context_with_summary(
    message: str,
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
    journey_id: UUID | None = None,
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

    When ``journey_id`` is provided and an active version context exists for
    that journey, all history lookups are scoped to that version window and
    summary rows are tagged with ``restored_from_version_id``.
    """
    # Deferred import to avoid circular dependency
    from app.helpers.summarization_helpers import summarize_conversation_exchanges

    chat_id_str = str(chat_id)

    # ------------------------------------------------------------------
    # 0. Resolve version context (Phase 8a)
    # ------------------------------------------------------------------
    version_filter: dict | None = None
    active_version_id: UUID | None = None
    active_execution_payload: dict | None = None

    if journey_id is not None:
        try:
            active = get_active_version_for_journey(journey_id)
            if active is not None:
                active_version_id = active.version_id
                version_filter = {
                    "anchor_sequence": active.anchor_sequence,
                    "restored_from_version_id": str(active.version_id),
                }
                # Fetch version's own execution_payload for Phase 8c override
                with Session(engine) as _vs:
                    _ver = _vs.get(JourneyVersion, active.version_id)
                    if _ver is not None:
                        active_execution_payload = _ver.execution_payload or None
        except Exception as _ve:
            logger.warning(
                "build_ih_payload_context_with_summary: failed to resolve version context "
                "for journey %s: %s", journey_id, _ve,
            )

    # ------------------------------------------------------------------
    # 1. Trigger summarization if we just completed a 5th / 10th / … message
    # ------------------------------------------------------------------
    trigger_message_count = _get_summary_trigger_message_count(
        chat_id_str, tenant_id, user_id, version_filter=version_filter
    )

    if trigger_message_count > 0 and trigger_message_count % 5 == 0:
        try:
            latest_summary = get_latest_summary_message(
                chat_id_str, tenant_id, user_id, version_id=active_version_id
            )
            messages_to_summarize = get_messages_since_latest_summary(
                chat_id_str, tenant_id, user_id,
                version_id=active_version_id,
                version_filter=version_filter,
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
                    log_conversation_message(
                        chat_id=chat_id,
                        project_id=None,
                        tenant_id=tenant_id,
                        user_id=user_id,
                        message=new_summary_text,
                        raw_message=new_summary_text,
                        role="system",
                        message_type="conversation_summary",
                        restored_from_version_id=active_version_id,  # Phase 9d tag
                    )
                    logger.info(
                        "Stored conversation_summary for chat %s after %d user/assistant messages "
                        "(version_id=%s)",
                        chat_id_str,
                        trigger_message_count,
                        active_version_id,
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
        chat_id_str, tenant_id, user_id, version_id=active_version_id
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
        full_records = [
            m
            for m in get_conversation_history_with_raw_content(
                chat_id_str, tenant_id, user_id=user_id, version_filter=version_filter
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
        chat_id_str, tenant_id, user_id,
        version_id=active_version_id,
        version_filter=version_filter,
    )
    recent_messages = _records_to_replay_messages(recent_records)

    # ------------------------------------------------------------------
    # 3. Fetch latest workflow_id + execution_payload (raw IH comment strings)
    # ------------------------------------------------------------------
    ih_state = get_latest_ih_state(chat_id_str, tenant_id, user_id)

    # Phase 8c: in version context, override execution_payload with the version's
    # own payload so IH receives the correct step configuration.
    if active_execution_payload:
        import json as _json
        try:
            payload_str = _json.dumps(active_execution_payload, separators=(",", ":"))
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


async def generate_and_store_version_seed_summary(
    version_id: str,
    chat_id: str,
    anchor_sequence: int,
    tenant_id: str,
    user_id: str,
) -> None:
    """Generate a seed summary for a newly created journey version.

    Fetches OC messages up to the version's anchor sequence number, summarises
    them, and stores the result as a ``conversation_summary`` row tagged with
    ``restored_from_version_id=version_id``.  This gives the version context a
    starting summary so the first resume prompt does not have to re-summarise
    the entire history from scratch.

    Called as a fire-and-forget ``asyncio.create_task`` from the version-create
    API handler — failures are logged and swallowed so the main request is not
    affected.
    """
    try:
        from app.helpers.summarization_helpers import summarize_conversation_exchanges

        version_uuid = UUID(version_id)
        chat_uuid = UUID(chat_id)

        # Fetch OC messages (restored_from_version_id IS NULL) up to anchor
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == chat_uuid)
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .where(ConversationHistory.restored_from_version_id == None)  # noqa: E711
                .where(ConversationHistory.sequence_number <= anchor_sequence)
                .order_by(ConversationHistory.sequence_number)
            )
            rows = session.exec(stmt).all()

        if not rows:
            logger.debug(
                "generate_and_store_version_seed_summary: no messages found for version %s anchor=%d",
                version_id, anchor_sequence,
            )
            return

        records = [r.model_dump(mode="json") for r in rows]
        replay_eligible = [r for r in records if should_include_in_ih_replay(r)]

        if not replay_eligible:
            logger.debug(
                "generate_and_store_version_seed_summary: no replay-eligible messages for version %s",
                version_id,
            )
            return

        exchanges = strip_ih_comments_from_messages([
            {
                "role": (m.get("role") or "").lower(),
                "content": m.get("raw_content") or m.get("content") or "",
            }
            for m in replay_eligible
        ])
        exchanges = [e for e in exchanges if (e.get("content") or "").strip()]

        seed_summary = await summarize_conversation_exchanges(exchanges, existing_summary=None)

        if not seed_summary or not seed_summary.strip():
            logger.debug(
                "generate_and_store_version_seed_summary: empty summary returned for version %s",
                version_id,
            )
            return

        log_conversation_message(
            chat_id=chat_uuid,
            project_id=None,
            tenant_id=tenant_id,
            user_id=user_id,
            message=seed_summary,
            raw_message=seed_summary,
            role="system",
            message_type="conversation_summary",
            restored_from_version_id=version_uuid,
        )

        logger.info(
            "generate_and_store_version_seed_summary: stored seed summary for version %s "
            "(anchor_sequence=%d, %d exchanges summarised)",
            version_id, anchor_sequence, len(exchanges),
        )

    except Exception as exc:
        logger.error(
            "generate_and_store_version_seed_summary failed for version %s: %s",
            version_id, exc, exc_info=True,
        )
