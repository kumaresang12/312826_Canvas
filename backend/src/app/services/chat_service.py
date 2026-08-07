import asyncio
import json
import logging
import re
import time
import uuid
from collections.abc import AsyncGenerator
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import or_, update
from sqlmodel import Session, desc, select

from app.api.exceptions import AppException, DatabaseError, ValidationError
from app.core.config import settings
from app.core.llm_client import LLMClient
from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory, Journey, JourneyDraft, JourneyVersion, JourneyStepExecution, Project, Tenant, JourneyChatSession, JourneyCollaborator, JourneyTemplate, ProjectTeamMember
from app.services.journey_service import create_journey
from app.helpers.utils import _estimate_token_count, determine_message_type, parse_metadata_block
from app.helpers.visualization_helpers import save_visualization_for_step
from app.helpers.streaming_helpers import handle_metadata_chunk, build_step_obj, assign_step_icon
from app.helpers.conversation_helpers import (
    build_ih_payload_context_with_summary,
    create_tenant,
    format_conversation_context,
    get_conversation_history,
    get_conversation_history_with_raw_content,
    log_conversation_message,
    prune_latest_project_context_replay,
    reorder_user_document_then_chat_message,
    should_include_in_ih_replay,
    tenant_exists,
    update_conversation_system_event,
)
from app.helpers.ih_debug_logger import IHDebugLogger
from app.helpers.journey_helpers import (
    append_or_create_draft,
    patch_draft_top_level_fields,
    persist_flow_json_and_emit_event,
)
from app.helpers.response_formatter import (
    extract_standalone_json_fences,
    generate_journey_summary_fields,
    generate_journey_summary_fields_from_payload,
    stream_formatted_response,
    transform_json_to_mcp_ui,
)
from app.helpers.streaming_event_handlers import (
    _PROJECT_ALREADY_EXISTS_CANNED_RESPONSE,
    _PROJECT_CONFIRMATION_RE,
    _PROJECT_SAVE_CANNED_RESPONSE,
    _build_flow_with_translation,
    _is_project_save_intent_llm,
    build_ask_mode_canvas_sse,
    build_flow_json_from_execution_payload,
    generate_ask_mode_output,
    handle_stream_event,
)
from app.helpers.streaming_helpers import assign_step_icon, build_step_obj
from app.helpers.utils import _estimate_token_count
from app.helpers.visualization_helpers import save_visualization_for_step
from app.services.chat_summary_service import (
    invoke_cumulative_summary_tool,
    resolve_chat_summary_trigger,
)
from app.services.journey_service import create_journey
from app.services.reasoning_service import append_chain_of_thought
from app.utils.keycloak import exchange_token_for_access

logger = logging.getLogger(__name__)

JOURNEY_STATUS_EXECUTION_STARTED = "execution_started"
JOURNEY_STATUS_EXECUTION_PAUSED = "execution_paused"
JOURNEY_STATUS_EXECUTION_COMPLETED = "execution_completed"
JOURNEY_STATUS_EXECUTION_FAILED = "execution_failed"
JOURNEY_STATUS_PARTIALLY_EXECUTED = "partially_executed"
_VALID_JOURNEY_EXECUTION_STATUSES = {
    JOURNEY_STATUS_EXECUTION_STARTED,
    JOURNEY_STATUS_EXECUTION_PAUSED,
    JOURNEY_STATUS_EXECUTION_COMPLETED,
    JOURNEY_STATUS_EXECUTION_FAILED,
}
_VALID_STEP_EXECUTION_STATUSES = {"started", "completed", "failed"}


async def generate_chat_title(user_message: str, assistant_response: str = "") -> str:
    """Generate a short conversation title using the LLM.

    Uses the user's first message (and optionally the assistant's response)
    to produce a concise 1-4 word title. Falls back to truncating the user
    message if the LLM call fails.
    """
    context = user_message.strip()
    if assistant_response:
        # Include first 200 chars of assistant response for better context
        context += "\n\nAssistant: " + assistant_response.strip()[:200]

    fallback = (user_message.strip()[:60].rsplit(" ", 1)[0].rstrip(" .,;:") + "…") if len(user_message.strip()) > 60 else user_message.strip()

    try:
        client = LLMClient()
        result = await client.complete(
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You generate short, human-friendly conversation titles.\n"
                        "Given a user message (and optionally the assistant's reply), "
                        "produce a concise title of 1-4 words that summarises the topic.\n"
                        "Return only the title — no punctuation marks around it, no quotes, no explanation."
                    ),
                },
                {"role": "user", "content": f"User message: {context}"},
            ],
        )
        title = str(result).strip().splitlines()[0].strip() if result else ""
        if title and len(title) <= 120:
            return title
    except Exception:
        logger.debug("generate_chat_title: LLM call failed, using fallback")

    return fallback


def _is_first_message(chat_id: UUID, tenant_id: str) -> bool:
    """Check if this is the first message in the chat session (empty conversation history)."""
    try:
        with Session(engine) as session:
            statement = select(ConversationHistory).where(
                ConversationHistory.chat_id == chat_id,
                ConversationHistory.tenant_id == tenant_id,
                ConversationHistory.is_deleted == False,  # noqa: E712
            ).limit(1)
            result = session.exec(statement).first()
            return result is None
    except Exception as e:
        logger.debug("Error checking if first message: %s", e)
        return False


def _chat_session_has_project_id(chat_id: UUID, tenant_id: str) -> bool:
    """Return True when the chat session exists and has a non-null project_id."""
    return _get_chat_session_project_id(chat_id, tenant_id) is not None


def _get_chat_session_project_id(chat_id: UUID, tenant_id: str) -> str | None:
    """Return the project_id string for the chat session, or None if not set."""
    try:
        with Session(engine) as session:
            statement = (
                select(ChatSession.project_id)
                .where(
                    ChatSession.chat_id == chat_id,
                    ChatSession.tenant_id == tenant_id,
                    ChatSession.is_deleted.is_(False),
                )
                .limit(1)
            )
            project_id = session.exec(statement).first()
            return str(project_id) if project_id is not None else None
    except Exception:
        logger.debug(
            "Could not determine project association for chat=%s tenant=%s",
            chat_id,
            tenant_id,
            exc_info=True,
        )
        return None


def _get_version_seq(version_id: UUID) -> int | None:
    """Return version_seq for a journey version, or None when not found."""
    try:
        with Session(engine) as session:
            version = session.exec(
                select(JourneyVersion).where(JourneyVersion.journey_version_id == version_id)
            ).first()
            return version.version_seq if version else None
    except Exception:
        logger.debug("Failed to resolve version_seq for version_id=%s", version_id, exc_info=True)
        return None


def get_version_draft_context(
    version_id: UUID | None,
) -> tuple[int | None, str | None]:
    """Resolve a version sequence and its draft tag with one database lookup."""
    if version_id is None:
        return None, None

    version_seq = _get_version_seq(version_id)
    version_tag = f"v{version_seq}-draft" if version_seq is not None else None
    return version_seq, version_tag


# Generated by GitHub Copilot
def should_inject_project_context(
    chat_id: UUID,
    tenant_id: str,
    project_id: UUID | str | None,
) -> tuple[bool, str]:
    """Evaluate whether project context should be injected for this prompt.

    Returns:
        Tuple of (should_inject, reason).
    """
    if not project_id:
        return False, "project_not_linked"

    return True, "project_context_available"


def _log_project_context_message(
    chat_id: UUID,
    project_id: UUID,
    tenant_id: str,
    user_id: str,
    project_context: dict,
) -> str:
    """Log project context as a special message type for first message interception."""
    context_json_str = json.dumps(project_context)
    return log_conversation_message(
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        message=context_json_str,
        raw_message=context_json_str,
        role="system",
        message_type="project_context",
    )


def _format_message_with_project_context(
    user_message: str,
    project_context: dict,
) -> str:
    """Format user message with project context, separated by a special marker.
    
    The marker allows IH to distinguish between project context and user prompt.
    """
    context_json = json.dumps(project_context, indent=2)
    separator = "\n<!-- PROJECT_CONTEXT_END --><!-- USER_PROMPT_START -->\n"
    return f"<!-- PROJECT_CONTEXT -->\n{context_json}{separator}{user_message}"


def _parse_sse_payload(sse_event: str) -> dict[str, Any] | None:
    """Parse a single SSE event string and return JSON payload when available."""
    if not isinstance(sse_event, str) or not sse_event.startswith("data: "):
        return None

    payload_raw = sse_event[6:].strip()
    if not payload_raw or payload_raw == "[DONE]":
        return None

    try:
        payload = json.loads(payload_raw)
    except json.JSONDecodeError:
        return None

    if isinstance(payload, dict):
        return payload
    return None


def _extract_system_generated_metadata_from_sse_event(sse_event: str) -> dict[str, Any] | None:
    payload = _parse_sse_payload(sse_event)
    if not isinstance(payload, dict):
        return None
    if str(payload.get("type") or "").strip().lower() != "system_generated":
        return None
    metadata = payload.get("metadata")
    if isinstance(metadata, dict):
        return metadata
    return None


async def _invoke_chat_summary_trigger(
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
    trigger_key: str,
    access_token: str | None,
) -> None:
    try:
        await invoke_cumulative_summary_tool(
            chat_id=str(chat_id),
            tenant_id=tenant_id,
            user_id=user_id,
            access_token=access_token,
        )
        logger.info(
            "Triggered cumulative chat summary for chat=%s tenant=%s trigger=%s",
            chat_id,
            tenant_id,
            trigger_key,
        )
    except Exception:
        logger.exception(
            "Failed cumulative chat summary trigger for chat=%s tenant=%s trigger=%s",
            chat_id,
            tenant_id,
            trigger_key,
        )


def _record_summary_trigger_for_sse_event(
    sse_event: str,
    stream_state: dict[str, Any],
) -> None:
    if not bool(stream_state.get("summary_trigger_detection_enabled")):
        return

    metadata = _extract_system_generated_metadata_from_sse_event(sse_event)
    trigger_key = resolve_chat_summary_trigger(metadata)
    if not trigger_key:
        return

    pending_keys = stream_state.get("summary_pending_trigger_keys")
    if not isinstance(pending_keys, set):
        pending_keys = set()
        stream_state["summary_pending_trigger_keys"] = pending_keys

    if trigger_key in pending_keys:
        return

    pending_keys.add(trigger_key)


def _schedule_deferred_summary_triggers(
    stream_state: dict[str, Any],
    stream_context: dict[str, Any],
) -> None:
    if not bool(stream_state.get("summary_trigger_detection_enabled")):
        return

    pending_keys = stream_state.get("summary_pending_trigger_keys")
    if not isinstance(pending_keys, set) or not pending_keys:
        return

    triggered_keys = stream_state.get("summary_triggered_keys")
    if not isinstance(triggered_keys, set):
        triggered_keys = set()
        stream_state["summary_triggered_keys"] = triggered_keys

    chat_id = stream_context.get("chat_id")
    tenant_id = stream_context.get("tenant_id")
    user_id = stream_context.get("user_id")
    access_token = stream_context.get("access_token")
    if not isinstance(chat_id, UUID) or not isinstance(tenant_id, str) or not isinstance(user_id, str):
        logger.debug(
            "Skipping summary trigger due to missing context: chat_id=%s tenant_id=%s user_id=%s",
            chat_id,
            tenant_id,
            user_id,
        )
        return

    pending_keys_sorted = sorted(pending_keys)
    if not pending_keys_sorted:
        return

    for trigger_key in pending_keys_sorted:
        triggered_keys.add(trigger_key)

    batched_trigger_key = f"batched:{len(pending_keys_sorted)}:{pending_keys_sorted[0]}"
    asyncio.create_task(
        _invoke_chat_summary_trigger(
            chat_id=chat_id,
            tenant_id=tenant_id,
            user_id=user_id,
            trigger_key=batched_trigger_key,
            access_token=access_token if isinstance(access_token, str) else None,
        )
    )
    pending_keys.clear()


def _resolve_stream_event_name(event_type: str | None, event_data: dict[str, Any]) -> str:
    """Resolve event name using the same precedence as stream handler routing."""
    if isinstance(event_data, dict) and str(event_data.get("type") or "").lower() == "event":
        en = event_data.get("eventName")
        if isinstance(en, str) and en.strip():
            en_lower = en.strip().lower()
            if en_lower == "journey_lifecycle":
                estatus = event_data.get("eventStatus")
                if isinstance(estatus, str) and estatus.strip():
                    return estatus.strip()
            # IH ends execution with stream_lifecycle + completed (and journey_status / step counts).
            if en_lower == "stream_lifecycle":
                estatus = str(event_data.get("eventStatus") or "").strip().lower()
                if estatus == "failed":
                    return "journey_run_failed"
                if estatus == "completed":
                    tm = str(event_data.get("task_name") or "").strip().lower()
                    if tm and tm != "execution":
                        return en.strip()
                    if tm == "execution":
                        js = str(event_data.get("journey_status") or "").strip().lower()
                        if js == "failed":
                            return "journey_run_failed"
                    return "journey_run_completed"
                return en.strip()
            return en.strip()
    event_name = str(event_type or "").strip()
    payload_event = event_data.get("event")
    metadata = event_data.get("metadata") if isinstance(event_data.get("metadata"), dict) else {}
    metadata_event = metadata.get("event") if isinstance(metadata, dict) else None

    if event_name.lower() in {"", "system_generated"}:
        if isinstance(payload_event, str) and payload_event.strip():
            event_name = payload_event.strip()
        elif isinstance(metadata_event, str) and metadata_event.strip():
            event_name = metadata_event.strip()

    return event_name


def _should_bypass_post_format_buffer(event_name: str) -> bool:
    """Return True for events that should always be yielded immediately."""
    name_lc = str(event_name or "").strip().lower()
    if name_lc == "journey_run_started":
        return True
    if name_lc == "journey_run_completed":
        return True
    if name_lc == "journey_run_failed":
        return True
    # Pause/resume lifecycle events must reach the frontend in real-time so the
    # Pause/Resume button transitions immediately. Without bypassing the queue
    # these events are held until the full formatted LLM response is produced,
    # which means they never arrive while the stream is still open.
    if name_lc == "journey_run_paused":
        return True
    if name_lc == "journey_run_resumed":
        return True
    if name_lc == "journey_started":
        return True
    if name_lc == "agent_activity":
        return True
    if name_lc == "project_init_response":
        return True
    if name_lc == "ask_mode_context":
        return True
    if name_lc.startswith("step"):
        return True
    if name_lc == "hitl_request":
        return True
    if name_lc == "canvas_view":
        return True
    return False


def _content_has_metadata_markup(content: str | None) -> bool:
    if not isinstance(content, str):
        return False
    content_lc = content.lower()
    return (
        "<metadata" in content_lc
        or "</metadata>" in content_lc
        or "<field " in content_lc
        or "</field>" in content_lc
    )


def _should_defer_assistant_content(
    event_type: str | None,
    event_data: dict[str, Any],
    state: dict[str, Any],
) -> bool:
    """Return True when raw assistant `content` SSE should be deferred.

    We suppress raw assistant content chunks during IH streaming and emit a
    formatted version at stream finalization. Metadata-markup chunks are not
    deferred because frontend metadata parsers rely on them.
    """
    pre_in_metadata = bool(state.get("in_metadata"))
    event_type_lc = str(event_type or "").strip().lower()

    if event_data.get("object") == "chat.completion.chunk":
        delta = None
        if event_data.get("choices"):
            delta = event_data["choices"][0].get("delta", {})
        content = delta.get("content") if isinstance(delta, dict) else None
        if not isinstance(content, str) or not content:
            return False
        if pre_in_metadata or _content_has_metadata_markup(content):
            return False
        return True

    if event_type_lc == "content":
        content = event_data.get("content")
        if _content_has_metadata_markup(content):
            return False
        return True

    return False


def _filter_deferred_sse_events(sse_events: list[str], defer_content: bool) -> list[str]:
    """Remove raw assistant content/stream_end events when deferred mode is on."""
    if not defer_content:
        return sse_events

    filtered: list[str] = []
    for sse_event in sse_events:
        payload = _parse_sse_payload(sse_event)
        if not payload:
            filtered.append(sse_event)
            continue

        event_name = str(payload.get("type") or "").strip().lower()
        if event_name in {"content", "stream_end"}:
            continue
        filtered.append(sse_event)

    return filtered


def _queue_post_format_events(state: dict[str, Any], sse_events: list[str]) -> None:
    """Queue events that should be emitted only after formatted content is sent."""
    queued = state.get("post_format_event_queue")
    if not isinstance(queued, list):
        queued = []
        state["post_format_event_queue"] = queued

    for sse_event in sse_events:
        payload = _parse_sse_payload(sse_event)
        event_name = str((payload or {}).get("type") or "").strip().lower()
        if event_name in {"stream_start", "stream_end"}:
            continue
        queued.append(sse_event)


def _drain_post_format_events(state: dict[str, Any]) -> list[str]:
    """Drain and clear queued post-format SSE events."""
    queued = state.get("post_format_event_queue")
    if not isinstance(queued, list) or not queued:
        return []

    drained = [event for event in queued if isinstance(event, str) and event]
    state["post_format_event_queue"] = []
    return drained


def _normalize_chunk_for_dedupe(chunk: str) -> str:
    return re.sub(r"\s+", " ", chunk).strip().lower()


def _extract_metadata_blocks_from_content(content: str) -> str:
    """Extract and return all metadata XML blocks from content as concatenated string."""
    if not isinstance(content, str) or not content:
        return ""
    
    # Pattern matches <metadata ...>.*?</metadata> (case-insensitive, greedy)
    metadata_pattern = re.compile(
        r"<metadata\b[^>]*>.*?</metadata>",
        flags=re.IGNORECASE | re.DOTALL,
    )
    
    blocks = metadata_pattern.findall(content)
    if not blocks:
        return ""
    
    # Join metadata blocks with newlines
    return "\n\n".join(block.strip() for block in blocks if block.strip())


def _join_chat_response_parts(
    parts: list[Any] | None,
    dedupe_adjacent: bool = False,
) -> str:
    """Join chat content parts with optional adjacent duplicate suppression."""
    if not isinstance(parts, list):
        return ""

    merged: list[str] = []
    prev_norm: str | None = None
    for part in parts:
        chunk = str(part or "")
        if not chunk:
            continue

        if dedupe_adjacent:
            chunk_norm = _normalize_chunk_for_dedupe(chunk)
            if chunk_norm and chunk_norm == prev_norm:
                continue
            prev_norm = chunk_norm

        merged.append(chunk)

    return "".join(merged)


async def _iter_formatted_chat_chunks(formatter_input: str, journey_plan_json: str | None = None):
    """Yield markdown formatter chunks when input is non-empty."""
    if not formatter_input or not formatter_input.strip():
        return
    async for chunk in stream_formatted_response(formatter_input, journey_plan_json=journey_plan_json):
        if chunk:
            yield chunk


def _extract_numeric_step_index(step_identifier: str | int | None) -> int | None:
    if step_identifier is None:
        return None
    if isinstance(step_identifier, int):
        return step_identifier
    try:
        match = re.search(r"(\d+)", str(step_identifier))
        if match:
            return int(match.group(1))
    except Exception:
        return None
    return None


def _coerce_flow_dict(flow: dict | str | None) -> dict:
    if isinstance(flow, dict):
        return flow
    if isinstance(flow, str):
        try:
            parsed = json.loads(flow)
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            return {"steps": []}
    return {"steps": []}


def _extract_step_statuses_from_flow(flow: dict | str | None) -> list[dict]:
    flow_obj = _coerce_flow_dict(flow)
    steps = flow_obj.get("steps") or []
    execution = flow_obj.get("execution") or {}
    step_states = execution.get("stepStates") if isinstance(execution, dict) else {}
    if not isinstance(step_states, dict):
        step_states = {}

    def _status_from_step_states(step_uuid: str | None, step_index: int | None) -> str:
        if step_uuid and step_uuid in step_states and isinstance(step_states.get(step_uuid), dict):
            return str(step_states.get(step_uuid, {}).get("status") or "")

        if step_index is not None:
            for state_val in step_states.values():
                if not isinstance(state_val, dict):
                    continue
                state_index = state_val.get("stepIndex")
                try:
                    if state_index is not None and int(state_index) == int(step_index):
                        return str(state_val.get("status") or "")
                except Exception:
                    continue

        return ""

    out: list[dict] = []
    for step in steps:
        if not isinstance(step, dict):
            continue
        step_uuid = str(step.get("id")) if step.get("id") is not None else None
        step_index = step.get("stepIndex") if step.get("stepIndex") is not None else step.get("order")
        status = str(step.get("status") or "").strip()
        # Treat "pending" as effectively empty so authoritative stepStates can override it.
        if not status or status.lower() == "pending":
            status_from_states = str(_status_from_step_states(step_uuid, step_index) or "").strip()
            if status_from_states:
                status = status_from_states
        out.append(
            {
                "step_uuid": step_uuid,
                "step_id": step.get("step_id") or step.get("Step No."),
                "step_index": step_index,
                "step_name": step.get("stepName") or step.get("Step Name") or step.get("title"),
                "status": status,
            }
        )
    return out


def _resolve_latest_journey_id_for_chat(
    session: Session,
    chat_id: UUID,
    preferred_journey_id: UUID | None = None,
    tenant_id: str | None = None,
) -> UUID | None:
    if preferred_journey_id:
        return preferred_journey_id

    stmt = (
        select(JourneyChatSession.journey_id)
        .where(JourneyChatSession.chat_id == chat_id)
    )
    if tenant_id:
        stmt = stmt.where(JourneyChatSession.tenant_id == tenant_id)
    stmt = stmt.order_by(
        desc(JourneyChatSession.last_activity_at),
        desc(JourneyChatSession.created_at),
        desc(JourneyChatSession.id),
    )
    jid = session.exec(stmt).first()
    if jid is None:
        return None
    try:
        return UUID(str(jid))
    except Exception:
        return None


def _collect_journey_info_for_chat(session: Session, chat_id: UUID, tenant_id: str | None = None) -> dict:
    """Collect latest journey status and per-step statuses for chat hydration.

    Journey linkage is resolved through JourneyChatSession for both standard and
    collab chats.
    """
    # First try standard chat journey links (JourneyChatSession)
    link_stmt = (
        select(JourneyChatSession.journey_id)
        .where(JourneyChatSession.chat_id == chat_id)
    )
    if tenant_id:
        link_stmt = link_stmt.where(JourneyChatSession.tenant_id == tenant_id)
    link_stmt = link_stmt.order_by(
        desc(JourneyChatSession.last_activity_at),
        desc(JourneyChatSession.created_at),
        desc(JourneyChatSession.id),
    )
    journey_rows = session.exec(link_stmt).all()
    journey_ids = [str(jid) for jid in journey_rows if jid is not None]

    unique_journey_ids = list(dict.fromkeys(journey_ids))

    journey_status = None
    journey_source_type = None
    journey_repo_config = None
    step_statuses: list[dict] = []

    latest_journey_id = unique_journey_ids[0] if unique_journey_ids else None
    if latest_journey_id:
        try:
            journey_uuid = UUID(latest_journey_id)
            journey = session.exec(select(Journey).where(Journey.journey_id == journey_uuid)).first()
            if journey:
                journey_status = getattr(journey, "status", None)
                journey_source_type = getattr(journey, "source_type", None)
                journey_repo_config = getattr(journey, "repo_config", None)

            draft_stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(desc(JourneyDraft.updated_at))
            )
            latest_draft = session.exec(draft_stmt).first()
            if latest_draft:
                step_statuses = _extract_step_statuses_from_flow(latest_draft.flow_json)

            
            # If IH reported execution_failed but some steps already completed,
            # surface a more accurate "partially_executed" status to the frontend.
            if journey_status == JOURNEY_STATUS_EXECUTION_FAILED and step_statuses:
                has_completed = any(
                    str(s.get("status") or "").strip() == "completed"
                    for s in step_statuses
                )
                all_terminal = all(
                    str(s.get("status") or "").strip() in {"completed", "failed"}
                    for s in step_statuses
                )
                if has_completed and not all_terminal:
                    journey_status = JOURNEY_STATUS_PARTIALLY_EXECUTED
        except Exception:
            logger.debug("Failed to collect latest journey status for chat %s", chat_id, exc_info=True)

    # Resolve template_id: if the latest journey belongs to a template (as either the
    # creator's source journey or the approver's new_journey copy), return it.
    template_id: str | None = None
    if latest_journey_id:
        try:
            journey_uuid = UUID(latest_journey_id)
            tmpl = session.exec(
                select(JourneyTemplate).where(
                    or_(
                        JourneyTemplate.new_journey_id == journey_uuid,
                        JourneyTemplate.source_journey_id == journey_uuid,
                    ),
                    JourneyTemplate.is_archived == False,
                )
            ).first()
            if tmpl:
                template_id = str(tmpl.template_id)
        except Exception:
            logger.debug("Failed to resolve template_id for chat %s journey %s", chat_id, latest_journey_id, exc_info=True)

    return {
        "journey_ids": unique_journey_ids,
        "journey_status": journey_status,
        "journey_source_type": journey_source_type,
        "journey_repo_config": journey_repo_config,
        "journey_step_statuses": step_statuses,
        "template_id": template_id,
    }


def update_journey_execution_status(
    chat_id: UUID,
    status: str,
    journey_id: UUID | None = None,
    execution_source: str | None = None,
) -> UUID | None:
    """Persist execution lifecycle status in the `journey` table."""
    if status not in _VALID_JOURNEY_EXECUTION_STATUSES:
        logger.warning("Ignoring invalid journey execution status: %s", status)
        return None

    try:
        with Session(engine) as session:
            target_journey_id = _resolve_latest_journey_id_for_chat(session, chat_id, journey_id)
            if not target_journey_id:
                logger.info("No journey linked to chat %s while setting status=%s", chat_id, status)
                return None

            journey = session.exec(select(Journey).where(Journey.journey_id == target_journey_id)).first()
            if not journey:
                logger.warning("Journey %s not found while setting status=%s", target_journey_id, status)
                return None

            now = datetime.now(timezone.utc)
            journey.status = status
            if status == JOURNEY_STATUS_EXECUTION_STARTED:
                if getattr(journey, "execution_started_at", None) is None:
                    journey.execution_started_at = now
                journey.execution_ended_at = None
                if execution_source:
                    journey.execution_source = execution_source
            elif status in {JOURNEY_STATUS_EXECUTION_COMPLETED, JOURNEY_STATUS_EXECUTION_FAILED}:
                journey.execution_ended_at = now
                if getattr(journey, "execution_started_at", None) is None:
                    journey.execution_started_at = now
            journey.updated_at = now
            session.add(journey)

            link_stmt = (
                select(JourneyChatSession)
                .where(JourneyChatSession.chat_id == chat_id)
                .where(JourneyChatSession.journey_id == target_journey_id)
            )
            for link in session.exec(link_stmt).all():
                link.last_activity_at = now
                session.add(link)

            session.commit()
            return target_journey_id
    except Exception:
        logger.exception("Failed to update journey execution status for chat %s", chat_id)
        return None


def update_journey_step_status(
    chat_id: UUID | None,
    step_identifier: str | int | None,
    status: str,
    journey_id: UUID | None = None,
) -> tuple[UUID | None, str | None, str | None]:
    """Persist per-step execution status in latest draft flow_json, and additionally in JourneyStepExecution."""
    if status not in _VALID_STEP_EXECUTION_STATUSES:
        logger.warning("Ignoring invalid step status: %s", status)
        return None, None, None

    try:
        with Session(engine) as session:
            # When chat_id is unavailable (e.g. reconnect stream without a
            # JourneyChatSession link) but journey_id is known directly, use it.
            if chat_id is None:
                target_journey_id = journey_id
            else:
                target_journey_id = _resolve_latest_journey_id_for_chat(session, chat_id, journey_id)
            if not target_journey_id:
                logger.info(
                    "No journey linked to chat %s while setting step status=%s step=%s",
                    chat_id,
                    status,
                    step_identifier,
                )
                return None, None, None

            draft_stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == target_journey_id)
                .order_by(desc(JourneyDraft.updated_at))
            )
            draft = session.exec(draft_stmt).first()
            if not draft:
                logger.info("No draft found for journey %s while setting step status", target_journey_id)
                return target_journey_id, None, None

            flow = _coerce_flow_dict(draft.flow_json)
            steps = list(flow.get("steps") or [])

            normalized_step_identifier = str(step_identifier).strip() if step_identifier is not None else ""
            numeric_identifier = _extract_numeric_step_index(step_identifier)

            matched_step = None
            for step in steps:
                if not isinstance(step, dict):
                    continue

                step_id_values = [
                    step.get("stepNumber"),
                    step.get("step_number"),
                    step.get("step_id"),
                    step.get("Step No."),
                    step.get("step_full_name"),
                    step.get("stepName"),
                    step.get("Step Name"),
                ]
                if normalized_step_identifier and any(
                    str(candidate).strip() == normalized_step_identifier
                    for candidate in step_id_values
                    if candidate is not None
                ):
                    matched_step = step
                    break

                if numeric_identifier is not None:
                    existing_index = (
                        step.get("stepNumber")
                        if step.get("stepNumber") is not None
                        else step.get("stepIndex")
                        if step.get("stepIndex") is not None
                        else step.get("order")
                    )
                    try:
                        if existing_index is not None and int(existing_index) == int(numeric_identifier):
                            matched_step = step
                            break
                    except Exception:
                        continue

            if not matched_step:
                logger.info(
                    "Step not found in journey %s draft for step_identifier=%s",
                    target_journey_id,
                    step_identifier,
                )
                return target_journey_id, None, None

            now = datetime.now(timezone.utc)
            matched_step["status"] = status
            matched_step["updated_at"] = now.isoformat()

            execution = dict(flow.get("execution") or {})
            step_states = dict(execution.get("stepStates") or {})
            step_uuid_raw = matched_step.get("id")
            if step_uuid_raw:
                step_states[str(step_uuid_raw)] = {
                    "status": status,
                    "updatedAt": now.isoformat(),
                    "stepIndex": matched_step.get("stepIndex") if matched_step.get("stepIndex") is not None else matched_step.get("order"),
                }
            execution["stepStates"] = step_states
            flow_out = dict(flow)
            flow_out["steps"] = [dict(s) if isinstance(s, dict) else s for s in steps]
            flow_out["execution"] = execution

            draft.flow_json = flow_out
            draft.updated_at = now
            session.add(draft)

            # Additional persistence: dedicated per-step execution lifecycle row.
            try:
                step_uuid = UUID(str(step_uuid_raw)) if step_uuid_raw else None
            except Exception:
                step_uuid = None

            if step_uuid is not None:
                exec_row = session.exec(
                    select(JourneyStepExecution)
                    .where(JourneyStepExecution.journey_id == target_journey_id)
                    .where(JourneyStepExecution.step_id == step_uuid)
                ).first()

                if exec_row is None:
                    exec_row = JourneyStepExecution(
                        journey_id=target_journey_id,
                        step_id=step_uuid,
                        status=status,
                        step_metadata=None,
                    )

                exec_row.status = status
                if status == "started":
                    if exec_row.execution_started_at is None:
                        exec_row.execution_started_at = now
                    exec_row.execution_ended_at = None
                elif status in {"completed", "failed"}:
                    if exec_row.execution_started_at is None:
                        exec_row.execution_started_at = now
                    exec_row.execution_ended_at = now
                exec_row.updated_at = now
                session.add(exec_row)
            else:
                logger.info(
                    "Skipping JourneyStepExecution upsert for journey %s: non-UUID step id=%s",
                    target_journey_id,
                    step_uuid_raw,
                )

            session.commit()
            step_title = (
                matched_step.get("title")
                or matched_step.get("stepName")
                or matched_step.get("Step Name")
            )
            return target_journey_id, str(step_uuid_raw) if step_uuid_raw else None, step_title
    except Exception:
        logger.exception(
            "Failed to update step status for chat=%s step=%s status=%s",
            chat_id,
            step_identifier,
            status,
        )
        return None, None, None


def create_chat_session(
    tenant_id: str,
    user_id: str,
    status: str = "Active",
    memory_id: str | None = None,
    project_id: str | UUID | None = None,
    journey_ids: list[str | UUID] | None = None,
    created_from: str | None = None,
    session_type: str = "standard-chat",
    preferred_language: str | None = None,
) -> dict:
    """Create a new chat_session DB row and return the inserted record as dict.

        Inserts:
            chat_id (uuid), project_id (nullable), tenant_id, user_id, status, memory_id, type, created_at, last_activity_at
        Optionally links the chat session to journey_ids when provided.
    """
    # Ensure tenant exists, create if necessary
    if not tenant_exists(tenant_id):
        create_tenant(tenant_id=tenant_id, name=tenant_id)
    
    try:
        with Session(engine) as session:
            resolved_project_id: UUID | None
            if project_id is None:
                resolved_project_id = None
            elif isinstance(project_id, UUID):
                resolved_project_id = project_id
            else:
                resolved_project_id = UUID(project_id)

            resolved_journey_ids: list[UUID] = []
            if journey_ids:
                if resolved_project_id is None:
                    raise ValidationError(
                        message="project_id is required when journey_ids are provided",
                    )
                for journey_id in journey_ids:
                    if isinstance(journey_id, UUID):
                        resolved_journey_ids.append(journey_id)
                    else:
                        resolved_journey_ids.append(UUID(str(journey_id)))
                resolved_journey_ids = list(dict.fromkeys(resolved_journey_ids))

                journeys = session.exec(
                    select(Journey).where(
                        Journey.journey_id.in_(resolved_journey_ids),
                        Journey.tenant_id == tenant_id,
                    )
                ).all()
                journey_by_id = {journey.journey_id: journey for journey in journeys}

                missing_journey_ids = [
                    str(journey_id)
                    for journey_id in resolved_journey_ids
                    if journey_id not in journey_by_id
                ]
                if missing_journey_ids:
                    raise ValidationError(
                        message="Some journey_ids were not found for the tenant",
                        details={"journey_ids": missing_journey_ids},
                    )

                mismatched_project_journey_ids = [
                    str(journey_id)
                    for journey_id in resolved_journey_ids
                    if journey_by_id[journey_id].project_id != resolved_project_id
                ]
                if mismatched_project_journey_ids:
                    raise ValidationError(
                        message="Some journey_ids do not belong to the provided project_id",
                        details={
                            "project_id": str(resolved_project_id),
                            "journey_ids": mismatched_project_journey_ids,
                        },
                    )

            # Create new chat session
            chat_session = ChatSession(
                tenant_id=tenant_id,
                user_id=user_id,
                title="",
                status=status,
                created_from=created_from,
                memory_id=UUID(memory_id) if memory_id else None,
                type=session_type,
                project_id=resolved_project_id,
                preferred_language=preferred_language,
                created_at=datetime.now(timezone.utc),
                last_activity_at=datetime.now(timezone.utc),
            )
            
            session.add(chat_session)
            session.flush()

            if resolved_journey_ids:
                now = datetime.now(timezone.utc)
                for resolved_journey_id in resolved_journey_ids:
                    session.add(
                        JourneyChatSession(
                            journey_id=resolved_journey_id,
                            project_id=resolved_project_id,
                            tenant_id=tenant_id,
                            user_id=user_id,
                            chat_id=chat_session.chat_id,
                            status="LINKED",
                            created_at=now,
                            last_activity_at=now,
                        )
                    )

            session.commit()
            session.refresh(chat_session)

            row = chat_session.model_dump(mode="json")
            row.update(_collect_journey_info_for_chat(session, chat_session.chat_id, tenant_id=tenant_id))
            return row

    except AppException:
        raise

    except Exception as e:
        logger.error(
            "Error creating chat_session for tenant %s and user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create chat_session", details=str(e)
        ) from e


def _get_inviter_chat_title_for_journey(
    session: Session,
    tenant_id: str,
    inviter_user_id: str,
    journey_id: UUID,
) -> str:
    """Get the title from the inviter's chat session for the journey.
    
    Returns the latest chat session title created by inviter_user_id for the given journey.
    Falls back to empty string if no chat session found.
    """
    statement = (
        select(ChatSession.title)
        .join(JourneyChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
        .where(
            ChatSession.tenant_id == tenant_id,
            ChatSession.user_id == inviter_user_id,
            ChatSession.is_deleted == False,
            JourneyChatSession.journey_id == journey_id,
            JourneyChatSession.user_id == inviter_user_id,
        )
        .order_by(desc(ChatSession.created_at))
    )
    title = session.exec(statement).first()
    return title if title else ""

def update_chat_session(
    chat_id: str,
    project_id: str | None = None,
    memory_id: str | None = None,
    status: str | None = None,
) -> dict:
    """Update an existing chat_session with specified fields.

    Only updates fields that are provided (not None). If no fields are provided,
    still updates last_activity_at to mark session as active.

    Args:
        chat_id: UUID of the chat session to update
        project_id: Optional project UUID to set
        memory_id: Optional memory UUID to set
        status: Optional status to set

    Returns:
        The updated chat_session as dict

    Raises:
        DatabaseError: If update fails or chat_session not found
    """
    try:
        with Session(engine) as session:
            # Query for the chat session
            statement = select(ChatSession).where(
                ChatSession.chat_id == UUID(chat_id)
            )
            result = session.exec(statement)
            chat_session = result.first()
            
            if not chat_session:
                raise DatabaseError(
                    message="Chat session not found",
                    details=f"chat_id={chat_id}",
                )
            
            # Update fields if provided
            if status is not None:
                chat_session.status = status
            
            if memory_id is not None:
                chat_session.memory_id = UUID(memory_id)
            
            if project_id is not None:
                chat_session.project_id = UUID(project_id)
            
            # Always update last_activity_at
            chat_session.last_activity_at = datetime.now(timezone.utc)
            
            session.add(chat_session)
            session.commit()
            session.refresh(chat_session)

            row = chat_session.model_dump(mode="json")
            row.update(_collect_journey_info_for_chat(session, chat_session.chat_id, tenant_id=chat_session.tenant_id))
            return row

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error updating chat_session %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update chat_session", details=str(e)
        ) from e


def update_chat_session_preferred_language(chat_id: str, preferred_language: str) -> None:
    """Update preferred_language on a chat_session row.

    Only writes when the resolved language differs from the stored value to avoid
    unnecessary DB round-trips on every stream request.
    """
    try:
        with Session(engine) as session:
            chat_session = session.exec(
                select(ChatSession).where(ChatSession.chat_id == UUID(chat_id))
            ).first()
            if not chat_session:
                return
            if chat_session.preferred_language == preferred_language:
                return
            chat_session.preferred_language = preferred_language
            session.add(chat_session)
            session.commit()
    except Exception:
        logger.warning(
            "Failed to update preferred_language for chat_session %s", chat_id, exc_info=True
        )


def list_chat_sessions_for_user(tenant_id: str, user_id: str) -> list[dict]:
    """Return chat sessions filtered by tenant_id and user_id, with journey_ids per chat.

    When a chat is linked to multiple journeys, journey_ids contains all in
    deterministic order: last_activity_at desc, then created_at desc, then id desc.
    This implementation intentionally fetches chats first and resolves journey links
    per chat to avoid non-deterministic row selection from multi-row joins.
    """
    try:
        with Session(engine) as session:
            chat_stmt = (
                select(ChatSession)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
                .where(ChatSession.is_deleted == False)
                .order_by(
                    desc(ChatSession.last_activity_at),
                    desc(ChatSession.created_at),
                )
            )
            chats = session.exec(chat_stmt).all()

            out: list[dict] = []
            for chat_session in chats:
                row = chat_session.model_dump(mode="json")
                row.update(_collect_journey_info_for_chat(session, chat_session.chat_id, tenant_id=tenant_id))
                out.append(row)

            return out

    except Exception as e:
        logger.error(
            "Error listing chat sessions for tenant %s user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to list chat sessions", details=str(e)
        ) from e

def get_chat_session_by_id(chat_id: str, tenant_id: str, user_id: str) -> dict | None:
    """Retrieve a single chat_session by chat_id, tenant_id, and user_id.

    For servicenow_remediate sessions, project team members are also granted
    read access so that any member of the ITSM project can open a remediation
    chat started by another user.

    Args:
        chat_id: Chat session identifier
        tenant_id: Tenant identifier
        user_id: User identifier

    Returns:
        Chat_session dictionary if found, None otherwise

    Raises:
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            # Primary check: session owned by this user.
            statement = (
                select(ChatSession)
                .where(ChatSession.chat_id == UUID(chat_id))
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
                .where(ChatSession.is_deleted == False)
            )
            chat_session = session.exec(statement).first()

            if not chat_session:
                remediate_stmt = (
                    select(ChatSession)
                    .where(ChatSession.chat_id == UUID(chat_id))
                    .where(ChatSession.tenant_id == tenant_id)
                    .where(ChatSession.created_from == "servicenow_remediate")
                    .where(ChatSession.is_deleted == False)
                )
                candidate = session.exec(remediate_stmt).first()
                if candidate and candidate.project_id is not None:
                    is_member = session.exec(
                        select(ProjectTeamMember)
                        .where(ProjectTeamMember.project_id == candidate.project_id)
                        .where(ProjectTeamMember.tenant_id == tenant_id)
                        .where(ProjectTeamMember.user_id == user_id)
                        .limit(1)
                    ).first()
                    if is_member:
                        chat_session = candidate

            if not chat_session:
                return None

            row = chat_session.model_dump(mode="json")
            row.update(_collect_journey_info_for_chat(session, chat_session.chat_id, tenant_id=tenant_id))
            return row

    except Exception as e:
        logger.error(
            "Error retrieving chat_session %s for tenant %s and user %s: %s",
            chat_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve chat_session", details=str(e)
        ) from e


def get_chat_collaboration_details(chat_id: str, tenant_id: str, user_id: str) -> list[dict]:
    """Return collaboration rows for a collab-chat session scoped to the requester.

    The journey scope is resolved from JourneyChatSession links for the given chat.
    Only JourneyCollaborator rows matching both the requester user_id and linked
    journey_id values are returned.
    """
    try:
        chat_uuid = UUID(chat_id)
    except Exception:
        return []

    try:
        with Session(engine) as session:
            chat_session = session.exec(
                select(ChatSession)
                .where(ChatSession.chat_id == chat_uuid)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
                .where(ChatSession.is_deleted == False)
            ).first()
            if chat_session is None or str(getattr(chat_session, "type", "") or "") != "collab-chat":
                return []

            journey_ids = session.exec(
                select(JourneyChatSession.journey_id)
                .where(JourneyChatSession.chat_id == chat_uuid)
                .where(JourneyChatSession.tenant_id == tenant_id)
                .where(JourneyChatSession.user_id == user_id)
            ).all()
            unique_journey_ids = [journey_id for journey_id in dict.fromkeys(journey_ids) if journey_id is not None]
            if not unique_journey_ids:
                return []

            rows = session.exec(
                select(JourneyCollaborator)
                .where(JourneyCollaborator.user_id == user_id)
                .where(JourneyCollaborator.journey_id.in_(unique_journey_ids))  # type: ignore[attr-defined]
            ).all()

            return [
                {
                    "collab_id": row.id,
                    "step_id": row.step_id,
                    "collab_status": row.collab_status,
                    "collab_role": row.collab_role,
                }
                for row in rows
            ]
    except Exception as e:
        logger.error(
            "Error retrieving chat collaboration details for chat %s tenant %s user %s: %s",
            chat_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve chat collaboration details", details=str(e)
        ) from e


def list_archived_chat_sessions_for_user(tenant_id: str, user_id: str) -> list[dict]:
    """Return archived (soft-deleted) chat sessions for a user, ordered by most-recently deleted first."""
    try:
        with Session(engine) as session:
            chat_stmt = (
                select(ChatSession)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
                .where(ChatSession.is_deleted == True)  # noqa: E712
                .order_by(
                    desc(ChatSession.deleted_at),
                    desc(ChatSession.last_activity_at),
                    desc(ChatSession.created_at),
                )
            )
            chats = session.exec(chat_stmt).all()

            out: list[dict] = []
            for chat_session in chats:
                row = chat_session.model_dump(mode="json")
                row.update(_collect_journey_info_for_chat(session, chat_session.chat_id, tenant_id=tenant_id))
                out.append(row)

            return out

    except Exception as e:
        logger.error(
            "Error listing archived chat sessions for tenant %s user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to list archived chat sessions", details=str(e)
        ) from e


def get_archived_chat_session_by_id(chat_id: str, tenant_id: str, user_id: str) -> dict | None:
    """Retrieve a single archived (soft-deleted) chat session by chat_id, tenant_id, and user_id."""
    try:
        with Session(engine) as session:
            statement = (
                select(ChatSession)
                .where(ChatSession.chat_id == UUID(chat_id))
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
                .where(ChatSession.is_deleted == True)  # noqa: E712
            )
            chat_session = session.exec(statement).first()

            if not chat_session:
                return None

            row = chat_session.model_dump(mode="json")
            row.update(_collect_journey_info_for_chat(session, chat_session.chat_id, tenant_id=tenant_id))
            return row

    except Exception as e:
        logger.error(
            "Error retrieving archived chat_session %s for tenant %s and user %s: %s",
            chat_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve archived chat_session", details=str(e)
        ) from e


def get_messages_for_chat(chat_id: str, tenant_id: str, user_id: str | None = None, raw: bool = False) -> list[dict]:
    """Return conversation messages for a chat session.

    Args:
        chat_id: Chat session UUID as string
        tenant_id: Tenant identifier
        user_id: Optional user_id to filter messages
        raw: If True return raw content payloads, otherwise return sanitized view

    Returns:
        List of conversation message dicts
    """
    try:
        if raw:
            return get_conversation_history_with_raw_content(chat_id, tenant_id, user_id)
        return get_conversation_history(chat_id, tenant_id, user_id)
    except Exception as e:
        logger.error("Error getting messages for chat %s tenant %s: %s", chat_id, tenant_id, e, exc_info=True)
        raise


def _transform_workflow_to_target_format(workflow_data: dict) -> dict:
    """Transform workflow data from incoming format to target format.

    Converts the incoming format with 'matches' array (agent assignments)
    to the target format with 'steps' array (structured step information).

    Args:
        workflow_data: The incoming workflow data dictionary with 'matches'

    Returns:
        Transformed workflow data with 'steps' array in target format
    """
    steps = []
    matches = workflow_data.get("matches", [])

    for match in matches:
        # Extract step number from "Step: X" format
        step_number_str = match.get("stepNumber", "")
        # Parse the step number by extracting the number after "Step: "
        step_num = None
        if step_number_str.startswith("Step: "):
            try:
                step_num = int(step_number_str.split(": ")[1])
            except (IndexError, ValueError):
                logger.warning("Failed to parse step number: %s", step_number_str)
                continue

        if step_num is None:
            logger.warning("Invalid step number found: %s", step_number_str)
            continue

        # Extract agent information from metadata
        # Support both old format (agentMetadata) and new format (primaryAgent)
        agent_metadata = match.get("agentMetadata") or match.get("primaryAgent") or {}

        # Extract model from various possible locations
        model = (
            agent_metadata.get("litellmModelName")
            or agent_metadata.get("model")
            or workflow_data.get("model")
            or ""
        )

        # Extract phase/subphase info from match
        phase_name = match.get("phase") or match.get("phase_name") or match.get("phaseName")
        phase_desc = match.get("phase_description") or match.get("phaseDescription") or match.get("PhaseDescription")
        sub_phase_desc = match.get("sub_phase_description") or match.get("subPhaseDescription") or match.get("SubPhaseDescription")

        # Build step object in target format
        step = {
            "id": str(uuid.uuid4()),
            "phaseId": None,
            "parentStepId": None,
            "order": step_num,
            "phase":{
                "phaseNum": None,
                "phaseName": phase_name,
            },
            "stepIndex": step_num,
            "phaseTitle": phase_name,
            "phaseDescription": phase_desc,
            "subPhaseDescription": sub_phase_desc,
            "stepNo": f"{step_num}",
            "step_id": f"{step_number_str}",
            "stepName": match.get("stepName") or match.get("step_name") or "",
            "stepDescription": match.get("stepDescription") or match.get("step_description") or "",
            "stepPre-Requisite": None,
            "count": None,
            "status": "",
            "stepType": "independent",
            "layout": {
                "rowIndex": step_num,
            },
            "agent": {
                "name": agent_metadata.get("agentName", ""),
                "model": model,
                "type": agent_metadata.get("agentType", ""),
            },
            "users": [],
            "documents": [],
            # icon filename from frontend `/images` folder
            "icon": assign_step_icon(step_num),
        }
        steps.append(step)

    # Return transformed workflow with steps array
    return {
        "steps": steps,
        "strategy": workflow_data.get("strategy"),
        "model": workflow_data.get("model"),
    }


def modify_and_save_journey(workflow_json: str, chat_id: UUID, project_id: UUID | None, tenant_id: str | None = None) -> UUID:
    """
    Parse and persist a journey from workflow JSON.

    Transforms the incoming workflow format (with agent matches) to the target
    journey format (with structured steps) before persisting.
    
    Args:
        workflow_json: JSON string containing the workflow data
        chat_id: UUID of the chat session to link the journey to
        project_id: UUID of the project (optional, can be None)
        tenant_id: Tenant identifier (optional, inferred from chat session if not provided)
    
    Returns:
        The created journey_id
    """
    try:
        workflow_data = json.loads(workflow_json) if workflow_json else {}
    except json.JSONDecodeError as e:
        logger.error("Invalid workflow JSON for chat %s: %s", chat_id, e)
        raise DatabaseError(message="Invalid workflow JSON", details=str(e)) from e

    # Transform workflow data from incoming format to target format
    modified_flow = _transform_workflow_to_target_format(workflow_data)

    try:
        # Delegate creation/upsert of flow_json to common helper
        jid, _sys_event = persist_flow_json_and_emit_event(
            chat_id=chat_id,
            project_id=project_id,
            flow_json=modified_flow,
            tenant_id=tenant_id,
        )
        return UUID(str(jid))
    except Exception as e:
        logger.error(
            "Failed to create journey for chat %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise

def _build_execution_payload_from_draft(chat_id: UUID, workflow_event: dict | None, tenant_id: str | None = None) -> dict:
    """Build an EXECUTION_PAYLOAD containing a `matches` array gathered from the
    latest journey draft's `agent_matches` fields. Falls back to the original
    `workflow_event["matches"]` if no draft data is available.
    """
    matches = []
    try:
        jid, flow = get_journey_for_chat(chat_id, tenant_id=tenant_id)
        if flow and isinstance(flow, dict):
            steps = flow.get("steps") or []
            for s in steps:
                am = s.get("agent_matches")
                if not am:
                    continue
                # agent_matches may already be a JSON string or a dict/list
                if isinstance(am, str):
                    try:
                        parsed = json.loads(am)
                    except Exception:
                        # keep raw string if parsing fails
                        parsed = am
                else:
                    parsed = am

                matches.append(parsed)

    except Exception:
        logger.debug("Failed to build execution payload from draft", exc_info=True)

    # Fallback to workflow_event.matches if we couldn't extract any
    if not matches and workflow_event and isinstance(workflow_event, dict):
        fe = workflow_event.get("matches")
        if fe:
            matches = fe

    return {"matches": matches}


def get_journey_for_chat(chat_id: UUID, tenant_id: str | None = None) -> tuple[UUID | None, dict | None]:
    """Return (journey_id, flow) for a journey linked to the given chat, or (None, None).

    This performs a read-only lookup and will not create any new journey.
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(JourneyChatSession)
                .where(JourneyChatSession.chat_id == UUID(str(chat_id)))
            )
            if tenant_id:
                stmt = stmt.where(JourneyChatSession.tenant_id == tenant_id)
            stmt = stmt.order_by(
                desc(JourneyChatSession.last_activity_at),
                desc(JourneyChatSession.created_at),
                desc(JourneyChatSession.id),
            )
            res = session.exec(stmt)
            link = res.first()

            if not link:
                return None, None

            jid = getattr(link, "journey_id", None)
            if not jid:
                return None, None

            draft_stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == jid)
                .order_by(desc(JourneyDraft.updated_at))
            )
            draft = session.exec(draft_stmt).first()
            flow = draft.flow_json if draft and draft.flow_json else {"steps": []}
            try:
                return UUID(str(jid)), flow
            except Exception:
                return None, flow
    except Exception:
        logger.debug("Could not lookup journey for chat %s", chat_id, exc_info=True)
        return None, None


def append_step_to_journey_draft_ex(journey_id: UUID, project_id: UUID | None, step_obj: dict, create_if_missing: bool = True, insert_index: int | None = None) -> None:
    """Append a step to a journey draft with optional creation when missing.

    If create_if_missing is False and no draft exists, the function will log and return.
    """
    try:
        with Session(engine) as session:
            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_id)
                .order_by(desc(JourneyDraft.updated_at))
            )
            result = session.exec(statement)
            draft = result.first()
            # ensure the incoming step has an updated_at timestamp
            now_ts = datetime.now(timezone.utc).isoformat()
            if step_obj is None:
                step_obj = {}
            step_obj.setdefault("updated_at", now_ts)

            if draft:
                flow = draft.flow_json or {}
                steps = list(flow.get("steps", []) or [])

                # Normalize insert_index
                if insert_index is not None:
                    try:
                        target_idx = max(0, int(insert_index) - 1)
                    except Exception:
                        target_idx = None
                else:
                    target_idx = None

                # Try to find existing step with matching numeric stepIndex/order
                matched = None
                if target_idx is not None and insert_index is not None:
                    for es in steps:
                        try:
                            es_index = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            if es_index is not None and int(es_index) == int(insert_index):
                                matched = es
                                break
                        except Exception:
                            continue

                if matched:
                    # Preserve internal id if present
                    preserved_id = matched.get("id")
                    merged = {**matched, **step_obj}
                    if preserved_id:
                        merged["id"] = preserved_id
                    merged.setdefault("updated_at", now_ts)
                    # Replace matched step
                    for i, es in enumerate(steps):
                        if es is matched:
                            steps[i] = merged
                            break
                else:
                    # Insert at target position if provided, otherwise append
                    if target_idx is None or target_idx >= len(steps):
                        steps.append(step_obj)
                    else:
                        steps.insert(target_idx, step_obj)

                # Create a new dict for flow to ensure change detection
                flow_out = dict(flow)
                flow_out["steps"] = steps
                draft.flow_json = flow_out
                draft.updated_at = datetime.now(timezone.utc)
                session.add(draft)
                session.commit()
                return

            if not create_if_missing:
                logger.warning(
                    "No existing draft for journey %s and create_if_missing=False; skipping append",
                    journey_id,
                )
                return

            new_draft = JourneyDraft(
                journey_id=journey_id,
                project_id=project_id,
                flow_json={"steps": [step_obj]},
                flow_metadata={},
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=datetime.now(timezone.utc),
            )
            session.add(new_draft)
            session.commit()
    except Exception as e:
        logger.error("Failed to append step to journey draft (ex): %s", e, exc_info=True)
        raise


async def get_ih_models(access_token: str | None) -> Any:
    """Fetch available models from Integration Hub and return response payload as-is."""
    ih_access_token = None
    if access_token:
        ih_access_token = await exchange_token_for_access(
            access_token,
            audience=settings.ih_audience,
        )

    if not ih_access_token:
        logger.warning(
            "Could not obtain IH access token via token exchange; proceeding without Authorization header."
        )

    headers = {
        "accept": "application/json",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/models"

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(url, headers=headers)
        response.raise_for_status()
        return response.json()


async def stream_and_log_chat_completion(
    message: str,
    access_token: str | None,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    documents: list[dict] | None = None,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
    user_message_id: str | None = None,
    draft_update_context: dict | None = None,
    model: str | None = None,
    ask_mode: bool = False,
    version_id: UUID | None = None,
    version_seq: int | None = None,
    external_ref: dict | None = None,
    itsm_mode: bool = False,
    generate_title: bool = False,
    preferred_language: str | None = None,
    ih_url_override: str | None = None,
    ih_payload_override: dict | None = None,
) -> AsyncGenerator[str, None]:
    """Stream chat completions from Integration Hub and log the response.

    This function:
    1. Formats the user message with conversation history context
    2. Streams the response from Integration Hub
    3. Separates chat content from journey JSON based on <!-- --> markers
    4. Yields only relevant events to frontend
    5. Handles the complete response after streaming ends

    Args:
        message: User message to send to Integration Hub
        chat_id: UUID of the chat session
        project_id: UUID of the project (optional, can be None)
        tenant_id: Tenant identifier
        user_id: User identifier from auth context (JWT)
        documents: Optional list of document references (e.g. ingestion IDs) to include in the payload for document-aware completions.
        minio_bucket_name: Optional name of the MinIO bucket where documents are stored.
        document_path: Optional path to the document within the MinIO bucket.
        user_message_id: Optional message_id of the user's message to update with IH payload
        ask_mode: Whether Ask mode is enabled for this stream request

    Yields:
        Formatted SSE events for frontend consumption

    Raises:
        httpx.HTTPError: If the request to Integration Hub fails
    """

    _stream_start_time = time.monotonic()
    _title_task: asyncio.Task | None = None  # concurrent title generation task
    _stream_journey_id = draft_update_context.get("journey_id") if isinstance(draft_update_context, dict) else None
    _version_seq = version_seq
    if version_id is not None and _version_seq is None:
        _version_seq, _ = get_version_draft_context(version_id)
    _version_tag_draft: str | None = f"v{_version_seq}-draft" if _version_seq is not None else None
    if isinstance(draft_update_context, dict):
        draft_update_context = {
            **draft_update_context,
            "version_id": version_id,
            "is_draft": version_id is not None,
            "version_tag": _version_tag_draft,
        }

    # Build messages array with a rolling summary block + full conversation history.
    # Falls back to full history if summarization raises an unexpected error.
    messages = []
    conversation_summary = {
        "summary": "",
        "recent_messages": [],
        "current_prompt": {"role": "user", "content": message},
    }
    try:
        payload_context = await build_ih_payload_context_with_summary(
            message,
            chat_id,
            tenant_id,
            user_id,
            journey_id=_stream_journey_id,
            version_id=version_id,
            version_seq=_version_seq,
        )
        messages = payload_context.get("messages") or []
        candidate_summary = payload_context.get("conversation_summary")
        if isinstance(candidate_summary, dict):
            conversation_summary = candidate_summary
    except Exception as _summary_err:
        logger.warning(
            "build_ih_payload_context_with_summary failed for chat %s, falling back to full history: %s",
            chat_id, _summary_err,
        )

    # Full-history fallback — mirrors the original 3-level strategy
    if not messages:
        try:
            history_records = get_conversation_history_with_raw_content(
                str(chat_id), tenant_id, user_id=user_id
            )
            for msg in history_records or []:
                if not should_include_in_ih_replay(msg):
                    continue
                role = (msg.get("role") or "").lower()
                content = msg.get("raw_content") or msg.get("content") or ""
                messages.append({"role": role, "content": content})
        except Exception as e:
            logger.debug("get_conversation_history_with_raw_content failed: %s", e)

    if not messages:
        try:
            messages = format_conversation_context(message, chat_id, tenant_id, user_id)
        except Exception as e:
            logger.debug("format_conversation_context failed: %s", e)
            messages = []

    if not messages:
        try:
            simple_history = get_conversation_history_with_raw_content(str(chat_id), tenant_id, user_id=user_id)
            for msg in simple_history or []:
                if not should_include_in_ih_replay(msg):
                    continue
                role = (msg.get("role") or "").lower()
                content = msg.get("raw_content") or msg.get("content") or ""
                messages.append({"role": role, "content": content})
        except Exception as e:
            logger.debug("get_conversation_history_with_raw_content failed: %s", e)

    # On injection turns, project context already exists in the current user
    # marker-formatted message, so skip replaying the latest system context row.
    # (build_ih_messages_with_summary handles this internally; this covers the
    #  fallback path.)
    messages = prune_latest_project_context_replay(messages, message)

    # Ensure we always include the current user message as the last entry
    if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != message:
        messages.append({"role": "user", "content": message})
    
    # Use model provided by frontend only; fall back to "auto" when absent.
    model_for_payload = (model.strip() if isinstance(model, str) and model.strip() else "auto")
    if model_for_payload.lower() == "auto":
        model_for_payload = "auto"
    

    # Build the request payload
    if ih_payload_override is not None:
        # ask-ai stream and similar overrides — skip standard payload building.
        payload = ih_payload_override
    else:
        payload = {
            "chat_id": str(chat_id),
            "messages": messages,
            "stream": True,
            "agentic_mode": True,
            "journey_builder_mode": "conversational",
            "model": model_for_payload,
            "conversation_summary": conversation_summary,
        }
        if itsm_mode:
            payload["itsm_mode"] = True
            payload["planning_mode"] = True
            payload["ask_mode"] = False

        if documents:
            payload["documents"] = documents

        if ask_mode:
            payload["ask_mode"] = True

        if preferred_language:
            payload["preferredLanguage"] = preferred_language


    logger.info("\n\nPayload: %s\n\n", payload)

    _ih_debug = IHDebugLogger()
    _ih_debug.set_outgoing_payload(payload)

    # Update the user's conversation_history record with the IH payload in system_event
    if user_message_id:
        update_conversation_system_event(user_message_id, payload)

    # --- TOKEN EXCHANGE FOR IH ---
    ih_access_token = None
    
    if access_token:
        ih_access_token = await exchange_token_for_access(access_token,audience=settings.ih_audience)
    if not ih_access_token:
        logger.warning("Could not obtain IH access token via token exchange; proceeding without Authorization header.")

    headers = {
        "accept": "application/json",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    base_url = settings.ih_url.rstrip("/")
    url = ih_url_override or f"{base_url}/v1/chat/completions/stream"

    summary_trigger_detection_enabled = _chat_session_has_project_id(chat_id, tenant_id)
    if not summary_trigger_detection_enabled:
        logger.debug(
            "Skipping summary trigger detection for chat=%s tenant=%s because no project_id is associated",
            chat_id,
            tenant_id,
        )

    _stream_state = {}


    # Accumulate responses separately
    chat_response_parts: list[str] = []
    raw_journeyJson = ""
    journeyJson = ""
    model_used = None

    # State tracking
    is_journey_mode = False
    journey_offset_marker = "<!-- "
    journey_created_event_received = False

    # For journey title extraction
    metadata_buffer = ""
    in_metadata = False
    journey_title = None
    journey_run_completed_flag = False
    journey_run_failed_flag = False
    journey_run_accumulation_active = False
    journey_run_content_parts: list[str] = []
    journey_run_content = ""
    # Journey-building incremental state (for journey_building_context events)
    journey_building_journey_id: UUID | None = None
    journey_building_flow: dict | None = None

    # central state dict passed to streaming handlers
    # Initialize `model_used` from the frontend-provided model (or default "auto").
    _stream_state: dict = {
        "chat_response_parts": chat_response_parts,
        "raw_journeyJson": raw_journeyJson,
        "journeyJson": journeyJson,
        "model_used": model_for_payload,
        "is_journey_mode": is_journey_mode,
        "journey_offset_marker": journey_offset_marker,
        "journey_created_event_received": journey_created_event_received,
        "metadata_buffer": metadata_buffer,
        "in_metadata": in_metadata,
        "journey_title": journey_title,
        "journey_run_completed_flag": journey_run_completed_flag,
        "journey_run_failed_flag": journey_run_failed_flag,
        "journey_run_accumulation_active": journey_run_accumulation_active,
        "journey_run_content_parts": journey_run_content_parts,
        "journey_run_content": journey_run_content,
        "journey_building_journey_id": journey_building_journey_id,
        "journey_building_flow": journey_building_flow,
        "stream_started": False,
        "needs_handleIH": False,
        "ih_handled": False,
        "prioritize_formatted_response": True,
        "post_format_event_queue": [],
        "summary_triggered_keys": set(),
        "summary_pending_trigger_keys": set(),
        "summary_trigger_detection_enabled": summary_trigger_detection_enabled,
        "workflow_id_from_stream": None,
        "ask_mode": ask_mode,
    }

    # Emit a stream start event immediately so frontend knows streaming began
    try:
        yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
        _stream_state["stream_started"] = True
    except Exception:
        # non-fatal if client disconnects immediately
        logger.debug("Failed to yield initial stream_start event")

    # Kick off concurrent title generation when the session has no title yet.
    # The task runs alongside the IH stream and is awaited before stream_end.
    if generate_title:
        title_prompt = message or ""
        if "<!-- USER_PROMPT_START -->" in title_prompt:
            title_prompt = title_prompt.split("<!-- USER_PROMPT_START -->", 1)[1]
        title_prompt = title_prompt.split("<!-- CHAT_CONTEXT -->", 1)[0]
        _title_task = asyncio.create_task(
            generate_chat_title(title_prompt),
            name=f"gen-title-{chat_id}",
        )

    # Early-exit: ask-mode project-save intent — skip IH entirely and return the
    # canned project-init response.  The IH response is never used in this path
    # so the round-trip would be wasted.  Must come after stream_start so the
    # frontend receives the initial SSE event before we return.
    if ask_mode:
        _early_user_prompt = message
        if "<!-- USER_PROMPT_START -->" in message:
            _early_user_prompt = message.split("<!-- USER_PROMPT_START -->", 1)[1]
        if await _is_project_save_intent_llm(_early_user_prompt.strip()):
            logger.info("ask-mode project-save intent detected — skipping IH call")
            _existing_project_id = _get_chat_session_project_id(chat_id, tenant_id)
            _canned = _PROJECT_ALREADY_EXISTS_CANNED_RESPONSE if _existing_project_id else _PROJECT_SAVE_CANNED_RESPONSE
            _init_meta: dict = {"event": "project_init_response", "message": "User initiated project save"}
            if _existing_project_id:
                _init_meta["project_id"] = _existing_project_id
            _total_ms = int((time.monotonic() - _stream_start_time) * 1000)
            try:
                yield "data: " + json.dumps({"type": "content", "content": _canned}) + "\n\n"
                yield "data: " + json.dumps({"type": "system_generated", "metadata": _init_meta}) + "\n\n"
                yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": _total_ms}) + "\n\n"
                yield "data: [DONE]\n\n"
            except Exception:
                logger.debug("Failed to yield project-init early-exit SSE events")
            try:
                log_conversation_message(
                    chat_id=chat_id,
                    project_id=project_id,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    message=_canned,
                    raw_message=_canned,
                    role="assistant",
                    message_type="chat_message",
                    model_used=model_for_payload,
                    time_taken_ms=_total_ms,
                    ask_mode=ask_mode,
                    version_id=version_id,
                    is_draft=version_id is not None,
                    version_tag=_version_tag_draft,
                )
            except Exception:
                logger.exception("Failed to persist project-init canned response to DB")
            # Cancel the title task — canned response doesn't need a generated title
            if _title_task is not None:
                _title_task.cancel()
                _title_task = None
            return

    # context with callbacks and dynamic values for handlers

    _stream_context: dict = {
        "chat_id": chat_id,
        "project_id": project_id,
        "tenant_id": tenant_id,
        "user_id": user_id,
        "access_token": access_token,
        "model_used": model_for_payload,
        "minio_bucket_name": minio_bucket_name,
        "document_path": document_path,
        "append_or_create_draft": append_or_create_draft,
        "create_journey": create_journey,
        "get_journey_for_chat": get_journey_for_chat,
        "update_journey_execution_status": update_journey_execution_status,
        "update_journey_step_status": update_journey_step_status,
        "log_conversation_message": log_conversation_message,
        "save_visualization_for_step": save_visualization_for_step,
        "build_step_obj": build_step_obj,
        "update_chat_session_title": update_chat_session_title,
        "prefer_agentic_metadata": True,
        "draft_update_context": draft_update_context,
        "external_ref": external_ref,
        "itsm_mode": itsm_mode,
        "incident_id": (external_ref or {}).get("incident_id", "") if itsm_mode else "",
        "execution_source": "chatpanel",
        "preferred_language": preferred_language,
        "version_id": version_id,
        "is_draft": version_id is not None,
        "version_tag": _version_tag_draft,
    }

    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(connect=10.0, read=None, write=30.0, pool=30.0),
        ) as client:
            async with client.stream(
                "POST", url, json=payload, headers=headers
            ) as response:
                response.raise_for_status()

                async for line in response.aiter_lines():
                    if line.startswith("data: "):
                        data_str = line[6:]

                        if data_str == "[DONE]":
                            # Defer terminal markers until post-processing is complete so
                            # formatted assistant content can be emitted first.
                            _stream_state["needs_handleIH"] = True
                            break

                        # Parse the JSON and log every IH stream event to stdout
                        try:
                            event_data = json.loads(data_str)
                            logger.info("[IH raw response]:\n\n %s\n", event_data)
                        except Exception:
                            continue

                        _ih_debug.record_ih_event(event_data)

                        try:
                            event_data = json.loads(data_str)
                            event_type = event_data.get("type")
                            resolved_event_name = _resolve_stream_event_name(event_type, event_data)

                            # Capture workflow_id from content chunks: <!-- workflow_id: `wf-xxx` -->
                            if not _stream_state.get("workflow_id_from_stream"):
                                _raw_content_for_wfid: str | None = None
                                if event_data.get("object") == "chat.completion.chunk":
                                    try:
                                        _raw_content_for_wfid = (event_data.get("choices") or [{}])[0].get("delta", {}).get("content")
                                    except Exception:
                                        pass
                                elif str(event_data.get("type") or "").lower() == "content":
                                    _raw_content_for_wfid = event_data.get("content")
                                if isinstance(_raw_content_for_wfid, str) and "workflow_id" in _raw_content_for_wfid.lower():
                                    _wf_blocks = _extract_workflow_id(_raw_content_for_wfid)
                                    if _wf_blocks:
                                        _wf_raw = _wf_blocks[0][2].strip("`").strip()
                                        if _wf_raw:
                                            _stream_state["workflow_id_from_stream"] = _wf_raw
                                            logger.info("Captured workflow_id from content chunk: %s", _wf_raw)


                            bypass_queue_for_event = _should_bypass_post_format_buffer(
                                resolved_event_name
                            )
                            defer_assistant_content = _should_defer_assistant_content(
                                event_type,
                                event_data,
                                _stream_state,
                            )
                            # update dynamic context
                            _stream_context["model_used"] = _stream_state.get("model_used")
                            # Give handlers first chance to handle the event
                            try:
                                # Special-case: handle journey_source events — stash for ordering and emit SSE
                                try:
                                    if isinstance(resolved_event_name, str) and str(resolved_event_name).strip().lower() == "journey_source":
                                        # Extract a human-friendly source string if present
                                        src = None
                                        if isinstance(event_data, dict):
                                            src = event_data.get("eventSource") or (event_data.get("data") or {}).get("eventSource") or (event_data.get("data") or {}).get("source")
                                        src = src or ""

                                        try:
                                            # Store pending chain events in stream state so they can be attached
                                            # to the assistant message when IH response is finalized (preserves ordering)
                                            pending = _stream_state.get("pending_chain_events")
                                            if not isinstance(pending, list):
                                                pending = []
                                                _stream_state["pending_chain_events"] = pending
                                            pending.append(event_data)
                                            _stream_state["journey_source_received"] = True
                                        except Exception:
                                            logger.exception("Failed to stash journey_source in _stream_state")

                                        try:
                                            # Emit a system_generated event to the front-end with metadata
                                            system_evt = {
                                                "type": "system_generated",
                                                "metadata": {
                                                    "event": "journey_source",
                                                    "content": src or "",
                                                    "details": event_data,
                                                },
                                            }
                                            yield "data: " + json.dumps(system_evt) + "\n\n"
                                        except Exception:
                                            logger.exception("Failed to yield journey_source system_generated SSE")
                                except Exception:
                                    logger.exception("Pre-handler journey_source processing failed")

                                sse_events, _stream_state = await handle_stream_event(event_type, event_data, _stream_state, _stream_context)
                                if sse_events:
                                    emit_events = _filter_deferred_sse_events(
                                        sse_events,
                                        defer_assistant_content,
                                    )

                                    if (
                                        _stream_state.get("prioritize_formatted_response")
                                        and not bypass_queue_for_event
                                    ):
                                        _queue_post_format_events(_stream_state, emit_events)
                                    else:
                                        for _ev in emit_events:
                                            _record_summary_trigger_for_sse_event(_ev, _stream_state)
                                            yield _ev

                                    # If handler flagged that IH response processing is needed, run it here (awaitable)
                                    if _stream_state.get("needs_handleIH") and not _stream_state.get("ih_handled"):
                                        try:
                                            parts_for_response = _stream_state.get("chat_response_parts")
                                            chat_response_for_persist = _join_chat_response_parts(
                                                parts_for_response,
                                                dedupe_adjacent=False,
                                            )
                                            chat_response_for_formatting = _join_chat_response_parts(
                                                parts_for_response,
                                                dedupe_adjacent=True,
                                            )

                                            formatted_chat_response = ""
                                            # _journey_plan_json was previously passed to the formatter LLM, which used it
                                            # to explicitly reconstruct the Phase → SubPhase → Activity bullet list in
                                            # the chat panel. Discarding it here (using _) stops the formatter from
                                            # rebuilding phases while keeping all backend storage/IH-replay logic intact.
                                            # _fmt_in, _mcp_src, _journey_plan_json = extract_standalone_json_fences(
                                            #     chat_response_for_formatting
                                            # )
                                            _fmt_in, _mcp_src, _ = extract_standalone_json_fences(
                                                chat_response_for_formatting
                                            )
                                            if ask_mode:
                                                # Stream chat tokens to UI as they arrive; canvas emitted at end
                                                _raw_prompt = message.split("<!-- USER_PROMPT_START -->", 1)[-1] if "<!-- USER_PROMPT_START -->" in message else message
                                                _raw_prompt = _raw_prompt.split("<!-- PROJECT_CONTEXT -->", 1)[0].split("<!-- CHAT_CONTEXT -->", 1)[0]
                                                _skip_canvas = bool(_PROJECT_CONFIRMATION_RE.match(_raw_prompt.strip()))
                                                async for kind, value in generate_ask_mode_output(
                                                    message,
                                                    chat_response_for_formatting,
                                                    model=model_for_payload,
                                                    ask_mode_context_data=_stream_state.get("ask_mode_context_data"),
                                                    project_already_exists=_chat_session_has_project_id(chat_id, tenant_id),
                                                    skip_canvas=_skip_canvas,
                                                    preferred_language=preferred_language,
                                                ):
                                                    if kind == "project_init":
                                                        formatted_chat_response += value
                                                        yield (
                                                            "data: "
                                                            + json.dumps({"type": "content", "content": value})
                                                            + "\n\n"
                                                        )
                                                        yield (
                                                            "data: "
                                                            + json.dumps({"type": "system_generated", "metadata": {"event": "project_init_response", "message": "User initiated project save"}})
                                                            + "\n\n"
                                                        )
                                                    elif kind == "chat":
                                                        formatted_chat_response += value
                                                        yield (
                                                            "data: "
                                                            + json.dumps({"type": "content", "content": value})
                                                            + "\n\n"
                                                        )
                                                    elif kind == "link":
                                                        formatted_chat_response += f"\n\n{value}"
                                                        yield (
                                                            "data: "
                                                            + json.dumps({"type": "link", "content": value})
                                                            + "\n\n"
                                                        )
                                                    elif kind == "status":
                                                        yield (
                                                            "data: "
                                                            + json.dumps({"type": "system_generated", "metadata": {"event": "agent_activity", "eventStatus": value}})
                                                            + "\n\n"
                                                        )
                                                    elif kind == "canvas":
                                                        canvas_sse = build_ask_mode_canvas_sse(value, _stream_state)
                                                        if canvas_sse:
                                                            yield canvas_sse
                                            else:
                                                # _journey_plan_json was previously passed as a second argument here.
                                                # Removed so the formatter LLM no longer reconstructs Phase → SubPhase
                                                # → Activity bullets in the chat panel.
                                                # async for chunk in _iter_formatted_chat_chunks(_fmt_in, _journey_plan_json):
                                                async for chunk in _iter_formatted_chat_chunks(_fmt_in):
                                                    formatted_chat_response += chunk
                                                    yield (
                                                        "data: "
                                                        + json.dumps({"type": "content", "content": chunk})
                                                        + "\n\n"
                                                    )
                                            if _mcp_src and not ask_mode:
                                                (_mcp_emit, _mcp_ui), (_journey_desc, _journey_title) = await asyncio.gather(
                                                    transform_json_to_mcp_ui(_mcp_src),
                                                    generate_journey_summary_fields(_mcp_src),
                                                )
                                                if _journey_desc:
                                                    _stream_state["journey_description"] = _journey_desc
                                                if _journey_title:
                                                    _stream_state["journey_title"] = _journey_title
                                                if _mcp_emit and _mcp_ui:
                                                    _stream_state["mcp_ui_content"] = _mcp_ui
                                                    yield (
                                                        "data: "
                                                        + json.dumps(
                                                            {"type": "mcp-ui", "content": _mcp_ui}
                                                        )
                                                        + "\n\n"
                                                    )

                                            if _stream_state.get("prioritize_formatted_response"):
                                                queued_events = _drain_post_format_events(_stream_state)
                                                for _ev in queued_events:
                                                    _record_summary_trigger_for_sse_event(
                                                        _ev,
                                                        _stream_state,
                                                    )
                                                    yield _ev

                                            _elapsed_ms = int((time.monotonic() - _stream_start_time) * 1000)

                                            journey_id, journey_message_id, _ih_translated_flow = await handleIHResponse(
                                                chatResponse=chat_response_for_persist,
                                                journeyJson=_stream_state.get("journeyJson", ""),
                                                raw_journeyJson=_stream_state.get("raw_journeyJson", ""),
                                                journey_run_content=_stream_state.get("journey_run_content", ""),
                                                chat_id=chat_id,
                                                project_id=project_id,
                                                tenant_id=tenant_id,
                                                user_id=user_id,
                                                model_used=_stream_state.get("model_used"),
                                                journey_created_event_received=_stream_state.get("journey_created_event_received", False),
                                                journey_persisted=_stream_state.get("journey_persisted", False),
                                                minio_bucket_name=minio_bucket_name,
                                                document_path=document_path,
                                                workflow_event=_stream_state.get("workflow_step_generation_complete"),
                                                formattedChatResponse=formatted_chat_response,
                                                rawChatResponse=chat_response_for_persist,
                                                draft_update_context=_stream_context.get(
                                                    "draft_update_context"
                                                ),
                                                mcp_ui_content=_stream_state.get("mcp_ui_content"),
                                                time_taken_ms=_elapsed_ms,
                                                pending_chain_events=_stream_state.get("pending_chain_events"),
                                                ask_mode=ask_mode,
                                                version_id=_stream_context.get("version_id"),
                                                is_draft=bool(_stream_context.get("is_draft", False)),
                                                version_tag=_stream_context.get("version_tag"),
                                                journey_description=_stream_state.get("journey_description"),
                                                journey_title=_stream_state.get("journey_title"),
                                                ih_workflow_id=_stream_state.get("workflow_id_from_stream"),
                                                external_ref=_stream_context.get("external_ref"),
                                                preferred_language=preferred_language,
                                            )
                                            if _ih_translated_flow and not _stream_state.get("translated_flow"):
                                                _stream_state["translated_flow"] = _ih_translated_flow

                                            if journey_id:
                                                system_event = {
                                                    "type": "system_generated",
                                                    "metadata": {
                                                        "event": "journey_created",
                                                        "journey_id": str(journey_id),
                                                        "message": "Journey created successfully",
                                                    },
                                                }
                                                # Update the journey message with system_event data
                                                if journey_message_id:
                                                    try:
                                                        # system_event stored without flow payload (journey_draft.flow_json is the canonical store)
                                                        update_conversation_system_event(journey_message_id, system_event)
                                                    except Exception:
                                                        logger.exception("Failed to update conversation system event")

                                                # Attach translated flow to the SSE for live rendering
                                                _translated_flow = _stream_state.get("translated_flow")
                                                if _translated_flow:
                                                    logger.info(
                                                        "stream_and_log: mid-stream path — attaching translated_flow"
                                                        " to journey_created SSE (language=%s)",
                                                        preferred_language,
                                                    )
                                                    sse_event = dict(system_event)
                                                    sse_event["metadata"] = dict(sse_event.get("metadata") or {})
                                                    sse_event["metadata"]["flow"] = _translated_flow
                                                else:
                                                    sse_event = system_event
                                                _record_summary_trigger_for_sse_event(
                                                    "data: " + json.dumps(sse_event) + "\n\n",
                                                    _stream_state,
                                                )
                                                yield "data: " + json.dumps(sse_event) + "\n\n"
                                        except Exception:
                                            logger.exception("Error processing IH response after stream_end")
                                        finally:
                                            _stream_state["ih_handled"] = True
                                            _stream_state.pop("needs_handleIH", None)

                                # handlers now own event processing; skip legacy handling
                                continue
                            except Exception:
                                logger.exception("stream event handler error")
                                continue
                            

                        except json.JSONDecodeError as e:
                            logger.warning("Failed to parse stream event: %s", e)
                            continue

    except httpx.HTTPStatusError as e:
        logger.error("Error streaming from Integration Hub: %s", e)
        error_event = {
            "type": "error",
            "metadata": {
                "event": "integration_hub_error",
                "message": f"Integration Hub returned error: {str(e)}",
                "status_code": e.response.status_code if hasattr(e, 'response') else None,
            }
        }
        try:
            yield "data: " + json.dumps(error_event) + "\n\n"
        except Exception:
            logger.exception("Failed to yield error event")
        # Optionally yield stream_end and [DONE] markers
        if _title_task is not None:
            _title_task.cancel()
            _title_task = None
        try:
            _err_ms = int((time.monotonic() - _stream_start_time) * 1000)
            yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": _err_ms}) + "\n\n"
            yield "data: [DONE]\n\n"
            if '_stream_state' in locals():
                _stream_state["stream_ended"] = True
        except Exception:
            logger.debug("Failed to yield final stream_end/[DONE] after error")
    except httpx.TimeoutException as e:
        logger.error("Timeout streaming from Integration Hub: %s", e, exc_info=True)
        yield "data: " + json.dumps({
            "type": "error",
            "metadata": {
                "event": "integration_hub_timeout",
                "message": "Integration Hub request timed out",
            },
        }) + "\n\n"
    except httpx.HTTPError as e:
        logger.error("Error streaming from Integration Hub: %s", e)
        # Yield a generic error event to the client
        error_event = {
            "type": "error",
            "metadata": {
                "event": "integration_hub_error",
                "message": f"Integration Hub returned error: {str(e)}",
            }
        }
        try:
            yield "data: " + json.dumps(error_event) + "\n\n"
        except Exception:
            logger.exception("Failed to yield error event")
        if _title_task is not None:
            _title_task.cancel()
            _title_task = None
        try:
            _err_ms = int((time.monotonic() - _stream_start_time) * 1000)
            yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": _err_ms}) + "\n\n"
            yield "data: [DONE]\n\n"
        except Exception:
            logger.debug("Failed to yield final stream_end/[DONE] after error")
    finally:
        try:
            if not _stream_state.get("ih_handled"):
                try:
                    parts_for_response = _stream_state.get("chat_response_parts")
                    chat_response_for_persist = _join_chat_response_parts(
                        parts_for_response,
                        dedupe_adjacent=False,
                    )
                    chat_response_for_formatting = _join_chat_response_parts(
                        parts_for_response,
                        dedupe_adjacent=True,
                    )

                    formatted_chat_response = ""
                    # _journey_plan_json was previously passed to the formatter LLM, which used it
                    # to explicitly reconstruct the Phase → SubPhase → Activity bullet list in
                    # the chat panel. Discarding it here (using _) stops the formatter from
                    # rebuilding phases while keeping all backend storage/IH-replay logic intact.
                    # _fmt_in, _mcp_src, _journey_plan_json = extract_standalone_json_fences(
                    #     chat_response_for_formatting
                    # )
                    _fmt_in, _mcp_src, _ = extract_standalone_json_fences(
                        chat_response_for_formatting
                    )
                    if ask_mode:
                        # Stream chat tokens to UI as they arrive; canvas emitted at end
                        _raw_prompt = message.split("<!-- USER_PROMPT_START -->", 1)[-1] if "<!-- USER_PROMPT_START -->" in message else message
                        _raw_prompt = _raw_prompt.split("<!-- PROJECT_CONTEXT -->", 1)[0].split("<!-- CHAT_CONTEXT -->", 1)[0]
                        _skip_canvas = bool(_PROJECT_CONFIRMATION_RE.match(_raw_prompt.strip()))
                        async for kind, value in generate_ask_mode_output(
                            message,
                            chat_response_for_formatting,
                            ask_mode_context_data=_stream_state.get("ask_mode_context_data"),
                            project_already_exists=_chat_session_has_project_id(chat_id, tenant_id),
                            skip_canvas=_skip_canvas,
                            preferred_language=preferred_language,
                        ):
                            if kind == "project_init":
                                formatted_chat_response += value
                                yield (
                                    "data: "
                                    + json.dumps({"type": "content", "content": value})
                                    + "\n\n"
                                )
                                yield (
                                    "data: "
                                    + json.dumps({"type": "system_generated", "metadata": {"event": "project_init_response", "message": "User initiated project save"}})
                                    + "\n\n"
                                )
                            elif kind == "chat":
                                formatted_chat_response += value
                                yield (
                                    "data: "
                                    + json.dumps({"type": "content", "content": value})
                                    + "\n\n"
                                )
                            elif kind == "link":
                                formatted_chat_response += f"\n\n{value}"
                                yield (
                                    "data: "
                                    + json.dumps({"type": "link", "content": value})
                                    + "\n\n"
                                )
                            elif kind == "status":
                                yield (
                                    "data: "
                                    + json.dumps({"type": "system_generated", "metadata": {"event": "agent_activity", "eventStatus": value}})
                                    + "\n\n"
                                )
                            elif kind == "canvas":
                                canvas_sse = build_ask_mode_canvas_sse(value, _stream_state)
                                if canvas_sse:
                                    yield canvas_sse
                    else:
                        # _journey_plan_json was previously passed as a second argument here.
                        # Removed so the formatter LLM no longer reconstructs Phase → SubPhase
                        # → Activity bullets in the chat panel.
                        # async for chunk in _iter_formatted_chat_chunks(_fmt_in, _journey_plan_json):
                        async for chunk in _iter_formatted_chat_chunks(_fmt_in):
                            formatted_chat_response += chunk
                            yield (
                                "data: "
                                + json.dumps({"type": "content", "content": chunk})
                                + "\n\n"
                            )
                    if _mcp_src and not _stream_state.get("ask_mode") and not _stream_state.get("ask_mode_context_data"):
                        (_mcp_emit, _mcp_ui), (_journey_desc, _journey_title) = await asyncio.gather(
                            transform_json_to_mcp_ui(_mcp_src),
                            generate_journey_summary_fields(_mcp_src),
                        )
                        if _journey_desc:
                            _stream_state["journey_description"] = _journey_desc
                        if _journey_title:
                            _stream_state["journey_title"] = _journey_title
                        if _mcp_emit and _mcp_ui:
                            _stream_state["mcp_ui_content"] = _mcp_ui
                            yield (
                                "data: "
                                + json.dumps({"type": "mcp-ui", "content": _mcp_ui})
                                + "\n\n"
                            )

                    if _stream_state.get("prioritize_formatted_response"):
                        queued_events = _drain_post_format_events(_stream_state)
                        for _ev in queued_events:
                            _record_summary_trigger_for_sse_event(
                                _ev,
                                _stream_state,
                            )
                            yield _ev

                    _elapsed_ms = int((time.monotonic() - _stream_start_time) * 1000)

                    journey_id, journey_message_id, _ih_translated_flow = await handleIHResponse(
                        chatResponse=chat_response_for_persist,
                        journeyJson=_stream_state.get("journeyJson", ""),
                        raw_journeyJson=_stream_state.get("raw_journeyJson", ""),
                        journey_run_content=_stream_state.get("journey_run_content", ""),
                        chat_id=chat_id,
                        project_id=project_id,
                        tenant_id=tenant_id,
                        user_id=user_id,
                        model_used=_stream_state.get("model_used"),
                        journey_created_event_received=_stream_state.get("journey_created_event_received", False),
                        journey_persisted=_stream_state.get("journey_persisted", False),
                        minio_bucket_name=minio_bucket_name,
                        document_path=document_path,
                        workflow_event=_stream_state.get("workflow_step_generation_complete"),
                        formattedChatResponse=formatted_chat_response,
                        rawChatResponse=chat_response_for_persist,
                        draft_update_context=_stream_context.get("draft_update_context"),
                        mcp_ui_content=_stream_state.get("mcp_ui_content"),
                        time_taken_ms=_elapsed_ms,
                        pending_chain_events=_stream_state.get("pending_chain_events"),
                        ask_mode=ask_mode,
                        version_id=_stream_context.get("version_id"),
                        is_draft=bool(_stream_context.get("is_draft", False)),
                        version_tag=_stream_context.get("version_tag"),
                        journey_description=_stream_state.get("journey_description"),
                        journey_title=_stream_state.get("journey_title"),
                        ih_workflow_id=_stream_state.get("workflow_id_from_stream"),
                        external_ref=_stream_context.get("external_ref"),
                        preferred_language=preferred_language,
                    )
                    if _ih_translated_flow and not _stream_state.get("translated_flow"):
                        _stream_state["translated_flow"] = _ih_translated_flow

                    # If a journey was created, emit a system event to the client
                    if journey_id:
                        system_event = {
                            "type": "system_generated",
                            "metadata": {
                                "event": "journey_created",
                                "journey_id": str(journey_id),
                                "message": "Journey created successfully",
                            },
                        }
                        try:
                            if journey_message_id:
                                try:
                                    # system_event stored without flow payload (journey_draft.flow_json is the canonical store)
                                    update_conversation_system_event(
                                        journey_message_id, system_event
                                    )
                                except Exception:
                                    logger.exception(
                                        "Failed to update conversation system event (finally path)"
                                    )
                            # Attach translated flow to the SSE for live rendering
                            _translated_flow = _stream_state.get("translated_flow")
                            if _translated_flow:
                                logger.info(
                                    "stream_and_log: finally path — attaching translated_flow to"
                                    " journey_created SSE (language=%s)",
                                    preferred_language,
                                )
                                sse_event = dict(system_event)
                                sse_event["metadata"] = dict(sse_event.get("metadata") or {})
                                sse_event["metadata"]["flow"] = _translated_flow
                            else:
                                sse_event = system_event
                            _record_summary_trigger_for_sse_event(
                                "data: " + json.dumps(sse_event) + "\n\n",
                                _stream_state,
                            )
                            yield "data: " + json.dumps(sse_event) + "\n\n"
                        except Exception:
                            logger.exception("Failed to yield post-stream journey_created event")

                except Exception:
                    logger.exception("Error processing IH response after stream end")
                finally:
                    _stream_state["ih_handled"] = True

        except Exception:
            logger.debug("Failed to run post-stream IH processing")

        # Emit auto-generated title if session had no title when stream started.
        # The task was started concurrently with the IH stream; we await it here
        # so the title event is sent before stream_end.
        # Guard only on ih_sent_conversation_title — not journey_title, which is
        # also set by generate_journey_summary_fields and would silently suppress
        # the chat-session title even when IH never sent a conversation_title event.
        if _title_task is not None:
            if _stream_state.get("ih_sent_conversation_title"):
                # IH already provided a title — discard the LLM result and free the task.
                _title_task.cancel()
                _title_task = None
            else:
                try:
                    raw_title = await asyncio.wait_for(_title_task, timeout=15.0)
                    _title_task = None
                    if raw_title:
                        try:
                            update_chat_session_title(str(chat_id), raw_title)
                        except Exception:
                            logger.debug(
                                "Failed to persist auto-generated title for chat %s", chat_id
                            )
                        title_event = {
                            "type": "system_generated",
                            "metadata": {
                                "event": "conversation_title",
                                "title": raw_title,
                                "chat_id": str(chat_id),
                                "source": "llm",
                            },
                        }
                        try:
                            # Legacy hidden-field event for existing frontend title parsers.
                            import html as _html
                            escaped = _html.escape(raw_title, quote=True)
                            field_xml = f'<field name="ConversationTitle" type="HIDDEN" value="{escaped}"/>'
                            yield "data: " + json.dumps({"type": "content", "content": field_xml}) + "\n\n"
                            yield "data: " + json.dumps(title_event) + "\n\n"
                            _stream_state["journey_title"] = raw_title
                        except Exception:
                            logger.debug(
                                "Failed to yield auto-generated title event for chat %s",
                                chat_id,
                            )
                except asyncio.TimeoutError:
                    logger.debug("Auto-title generation timed out for chat %s", chat_id)
                    if _title_task is not None:
                        _title_task.cancel()
                        _title_task = None
                except Exception:
                    logger.debug(
                        "Auto-title generation failed for chat %s", chat_id, exc_info=True
                    )

        # Emit IH debug logger events (outgoing payload + all raw IH events in order)
        try:
            for _dbg_evt in _ih_debug.build_sse_events():
                yield _dbg_evt
        except Exception:
            logger.debug("Failed to yield IH debug logger events")

        # ensure stream_end and final [DONE] are emitted if handlers didn't
        try:
            if not _stream_state.get("stream_ended"):
                _total_ms = int((time.monotonic() - _stream_start_time) * 1000)
                yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": _total_ms}) + "\n\n"
                yield "data: [DONE]\n\n"
                _stream_state["stream_ended"] = True
        except Exception:
            logger.debug("Failed to yield final stream_end/[DONE]")

        try:
            _schedule_deferred_summary_triggers(_stream_state, _stream_context)
        except Exception:
            logger.exception("Failed to schedule deferred chat summary triggers")
                        
def update_chat_session_title(chat_id: str, title: str):
    """Update the title of a chat session.
    
    Args:
        chat_id: UUID of the chat session
        title: New title to set
    """
    try:
        with Session(engine) as session:
            # Query for the chat session
            statement = select(ChatSession).where(
                ChatSession.chat_id == UUID(chat_id)
            )
            result = session.exec(statement)
            chat_session = result.first()
            
            if chat_session:
                chat_session.title = title
                session.add(chat_session)
                session.commit()
                
            else:
                logger.warning(
                    "Chat session not found for title update: chat_id=%s",
                    chat_id,
                )
    except Exception as e:
        logger.error(
            "Failed to update chat_session title for %s: %s",
            chat_id,
            e,
            exc_info=True,
        )


_WORKFLOW_ID_COMMENT_RE = re.compile(
    r"<!--\s*workflow_id:\s*`([^`]+)`\s*-->",
    re.IGNORECASE,
)


def _extract_workflow_id_from_raw(raw: str | None) -> str | None:
    """Extract the workflow_id value from a ``<!-- workflow_id: `xxx` -->`` comment.

    Returns the bare ID string (e.g. ``j-851deeda90e6``) or ``None`` if not found.
    """
    if not raw:
        return None
    m = _WORKFLOW_ID_COMMENT_RE.search(raw)
    return m.group(1) if m else None


def _extract_execution_payload_blocks(raw: str | None) -> list[tuple[int, int, str]]:
    """Find all EXECUTION_PAYLOAD ```json ... ``` --> blocks and return list of (start_idx, end_idx, inner_text).

    This uses only linear-time string operations to avoid ReDoS risks from complex regexes.
    """
    out: list[tuple[int, int, str]] = []
    if not raw or not isinstance(raw, str):
        return out

    lower = raw.lower()
    pos = 0
    while True:
        idx = lower.find("<!-- execution_payload", pos)
        if idx == -1:
            break

        # find the ```json fence after the marker
        json_idx = lower.find("```json", idx)
        if json_idx == -1:
            # not a valid block, skip this marker and continue
            pos = idx + 1
            continue

        inner_start = json_idx + len("```json")
        # find closing fence
        close_idx = raw.find("```", inner_start)
        if close_idx == -1:
            break

        # find the end comment marker after the closing fence
        end_marker_idx = raw.find("-->", close_idx)
        if end_marker_idx == -1:
            break

        inner = raw[inner_start:close_idx]
        out.append((idx, end_marker_idx + 3, inner))
        pos = end_marker_idx + 3

    return out

def _extract_workflow_id(raw: str | None) -> list[tuple[int, int, str]]:
    """Extract workflow_id from raw content if present."""
    out: list[tuple[int, int, str]] = []
    if not raw or not isinstance(raw, str):
        return out
    
    # Extract from - [IH STREAM EVENT]: {'type': 'content', 'content': '\n<!-- workflow_id: `j-c0eb9684e4da` -->'}
    lower = raw.lower()
    pos = 0
    while True:
        idx = lower.find("<!-- workflow_id:", pos)
        if idx == -1:
            break

        end_idx = lower.find("-->", idx)
        if end_idx == -1:
            break

        inner = raw[idx + len("<!-- workflow_id:"):end_idx].strip()
        out.append((idx, end_idx + 3, inner))
        pos = end_idx + 3

    logger.info("Extracted workflow_id blocks from raw content: %s", out)
    return out

def _parse_ih_execution_payload_from_raw(raw: str | None) -> dict[str, Any] | None:
    """Parse the first EXECUTION_PAYLOAD block's JSON safely using string scanning."""
    blocks = _extract_execution_payload_blocks(raw)
    if not blocks:
        return None
    _, _, inner = blocks[0]
    inner = inner.strip()
    if not inner:
        return None
    try:
        parsed = json.loads(inner)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        logger.warning("Could not parse EXECUTION_PAYLOAD JSON from IH raw assistant content")
        return None


def _remove_marketplace_info_recursive(obj: Any) -> Any:
    """Recursively remove any keys named 'marketplaceInfo' or 'marketplace_info' from dicts."""
    try:
        if isinstance(obj, dict):
            out = {}
            for k, v in obj.items():
                if k in ("marketplaceInfo", "marketplace_info"):
                    # skip this key entirely
                    continue
                out[k] = _remove_marketplace_info_recursive(v)
            return out
        if isinstance(obj, list):
            return [_remove_marketplace_info_recursive(x) for x in obj]
        return obj
    except Exception:
        return obj


def _sanitize_execution_payload_block(match: re.Match) -> str:
    """Rebuild the EXECUTION_PAYLOAD block with marketplaceInfo keys removed."""
    try:
        inner = match.group(1)
        parsed = json.loads(inner)
        cleaned = _remove_marketplace_info_recursive(parsed)
        payload_str = json.dumps(cleaned, ensure_ascii=False, indent=2)
        return f"<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
    except Exception:
        # If anything fails, return the original match unchanged
        return match.group(0)


def _sanitize_execution_payload_blocks_in_text(raw: str | None) -> str:
    """Locate each EXECUTION_PAYLOAD block, sanitize its JSON, and replace it in the raw text.

    This avoids using a regex substitution on untrusted input.
    """
    if not raw or not isinstance(raw, str):
        return raw or ""

    blocks = _extract_execution_payload_blocks(raw)
    if not blocks:
        return raw

    out_parts: list[str] = []
    last = 0
    for start_idx, end_idx, inner in blocks:
        out_parts.append(raw[last:start_idx])
        try:
            parsed = json.loads(inner)
            cleaned = _remove_marketplace_info_recursive(parsed)
            payload_str = json.dumps(cleaned, ensure_ascii=False, indent=2)
            sanitized_block = f"<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
        except Exception:
            # fallback: keep original slice
            sanitized_block = raw[start_idx:end_idx]
        out_parts.append(sanitized_block)
        last = end_idx

    out_parts.append(raw[last:])
    return "".join(out_parts)


def _replace_execution_payload_blocks(raw: str | None, replacement: str) -> str:
    """Replace all EXECUTION_PAYLOAD blocks in `raw` with `replacement` (string).

    Uses safe string scanning to find blocks and substitute them.
    """
    if not raw or not isinstance(raw, str):
        return raw or ""

    blocks = _extract_execution_payload_blocks(raw)
    if not blocks:
        return raw

    out_parts: list[str] = []
    last = 0
    for start_idx, end_idx, _ in blocks:
        out_parts.append(raw[last:start_idx])
        out_parts.append(replacement)
        last = end_idx
    out_parts.append(raw[last:])
    return "".join(out_parts)


async def handleIHResponse(
    chatResponse: str,
    journeyJson: str,
    raw_journeyJson: str,
    journey_run_content: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    model_used: str | None,
    journey_created_event_received: bool = False,
    journey_persisted: bool = False,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
    workflow_event: dict | None = None,
    formattedChatResponse: str | None = None,
    rawChatResponse: str | None = None,
    draft_update_context: dict | None = None,
    mcp_ui_content: str | None = None,
    time_taken_ms: int | None = None,
    pending_chain_events: list | None = None,
    ask_mode: bool = False,
    version_id: UUID | None = None,
    is_draft: bool = False,
    version_tag: str | None = None,
    journey_description: str | None = None,
    journey_title: str | None = None,
    ih_workflow_id: str | None = None,
    external_ref: dict | None = None,
    preferred_language: str | None = None,
) -> tuple[UUID | None, str | None, dict | None]:
    """Handle the accumulated response from Integration Hub.

    This function processes the chat response and journey JSON,
    logs them to conversation history, and creates journey if applicable.

    Args:
        chatResponse: Accumulated raw assistant chat content from IH
        journeyJson: Accumulated journey JSON content (including markers)
        journey_run_content: Accumulated content between journey_run_started and journey_run_completed
        chat_id: UUID of the chat session
        project_id: UUID of the project (optional, can be None)
        tenant_id: Tenant identifier
        user_id: User identifier from auth context (JWT)
        model_used: Model used for the response
        formattedChatResponse: Optional formatted assistant content for FE/history display
        rawChatResponse: Optional raw assistant content for backend context replay
        mcp_ui_content: Serialized MCP UI JSON (same string as SSE mcp-ui ``content``) to store on the assistant chat_message row
        ask_mode: Whether Ask mode is enabled for this stream request

    Returns:
        Tuple of (journey_id, journey_message_id, translated_flow). translated_flow is the
        language-translated flow dict for the SSE (DB keeps English); None when no translation.
    """
    journey_id = None
    journey_message_id = None
    _raw_path_translated_flow: dict | None = None

    if journey_run_content and journey_run_content.strip():
        try:
            run_content = journey_run_content.strip()
            token_count = _estimate_token_count(run_content)
            log_conversation_message(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                message=run_content,
                raw_message=run_content,
                role="Assistant",
                message_type="journey_run_content",
                model_used=model_used,
                token_count=token_count,
                minio_bucket_name=minio_bucket_name,
                document_path=document_path,
                ask_mode=ask_mode,
                version_id=version_id,
                is_draft=is_draft,
                version_tag=version_tag,
            )
        except Exception:
            logger.exception("Failed to log journey run content")

    # Process assistant chat content for display/history lane.
    # - content: formatted assistant text (for FE/history API)
    # - raw_content: raw IH assistant text (for backend context/payload)
    display_chat_response = (
        formattedChatResponse
        if formattedChatResponse is not None
        else chatResponse
    )
    raw_chat_response = (
        rawChatResponse
        if isinstance(rawChatResponse, str) and rawChatResponse
        else chatResponse
    )

    mcp_ui_to_store = (
        mcp_ui_content.strip()
        if isinstance(mcp_ui_content, str) and mcp_ui_content.strip()
        else None
    )

    if display_chat_response or mcp_ui_to_store:
        remaining_content = display_chat_response or ""

        # Pattern to match ```json...``` blocks
        pattern = r"```json\s*.*?\s*```"
        remaining_content = re.sub(
            pattern, "", remaining_content, flags=re.DOTALL
        ).strip()

        # Log remaining content and/or MCP UI on the same assistant chat_message row
        if remaining_content or mcp_ui_to_store:
            try:
                # If a workflow_event is present, append it as an EXECUTION_PAYLOAD block
                content_to_log = remaining_content
                if remaining_content and workflow_event and isinstance(workflow_event, dict):
                    try:
                        payload = _build_execution_payload_from_draft(chat_id, workflow_event, tenant_id=tenant_id)

                        # Remove marketplaceInfo recursively from payload when preparing the logged EXECUTION_PAYLOAD
                        try:
                            cleaned_payload = _remove_marketplace_info_recursive(payload) if isinstance(payload, dict) else payload
                            payload_str = json.dumps(cleaned_payload, ensure_ascii=False, indent=2)
                        except Exception:
                            try:
                                payload_str = json.dumps(payload, ensure_ascii=False, indent=2)
                            except Exception:
                                payload_str = str(payload)

                        content_to_log = (
                            f"{remaining_content}\n\n<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
                        )
                    except Exception:
                        content_to_log = remaining_content

                # to append any extracted metadata blocks from the chat response (<metadata>...</metadata>)
                extracted_metadata = _extract_metadata_blocks_from_content(raw_chat_response)
                if extracted_metadata:
                    content_to_log = f"{content_to_log}\n\n{extracted_metadata}"

                # Clean raw message by removing marketplaceInfo from any EXECUTION_PAYLOAD blocks
                raw_source = raw_chat_response or remaining_content or ""
                try:
                    raw_message_clean = _sanitize_execution_payload_blocks_in_text(raw_source)
                except Exception:
                    raw_message_clean = raw_source

                token_count = _estimate_token_count(content_to_log)
                msg_id = log_conversation_message(
                    chat_id=chat_id,
                    project_id=project_id,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    message=content_to_log,
                    raw_message=raw_message_clean,
                    role="Assistant",
                    message_type="chat_message",
                    model_used=model_used,
                    token_count=token_count,
                    minio_bucket_name=minio_bucket_name,
                    document_path=document_path,
                    mcp_ui=mcp_ui_to_store,
                    time_taken_ms=time_taken_ms,
                    ask_mode=ask_mode,
                    version_id=version_id,
                    is_draft=is_draft,
                    version_tag=version_tag,
                )
                # attach workflow event to this assistant message if available (system_event as well)
                if workflow_event and msg_id:
                    try:
                        update_conversation_system_event(msg_id, {"workflow_step_generation_complete": workflow_event})
                    except Exception:
                        logger.exception("Failed to attach workflow_event to assistant message")

                # ----------------------------------------------------------
                # Save workflow_id and execution_payload as dedicated rows so
                # the next IH request can replay them without regex-parsing
                # raw_content.  raw_content stores the exact IH HTML-comment
                # string; content stores the plain value / JSON.
                # ----------------------------------------------------------
                try:
                    _wf_id = _extract_workflow_id_from_raw(rawChatResponse)
                    if _wf_id:
                        log_conversation_message(
                            chat_id=chat_id,
                            project_id=project_id,
                            tenant_id=tenant_id,
                            user_id=user_id,
                            message=_wf_id,
                            raw_message=f"<!-- workflow_id: `{_wf_id}` -->",
                            role="system",
                            message_type="workflow_id",
                            version_id=version_id,
                            is_draft=is_draft,
                            version_tag=version_tag,
                        )
                        logger.debug("Saved workflow_id row: %s", _wf_id)
                except Exception:
                    logger.exception("Failed to save workflow_id row")

                try:
                    _ep_dict = _parse_ih_execution_payload_from_raw(rawChatResponse)
                    if _ep_dict:
                        _ep_blocks = _extract_execution_payload_blocks(rawChatResponse)
                        _ep_raw = (
                            rawChatResponse[_ep_blocks[0][0]:_ep_blocks[0][1]]
                            if _ep_blocks
                            else ""
                        )
                        # Always store the original English payload; translation is for UI only.
                        try:
                            _ep_clean = _remove_marketplace_info_recursive(_ep_dict)
                            _ep_content = json.dumps(_ep_clean, ensure_ascii=False, indent=2)
                        except Exception:
                            _ep_content = json.dumps(_ep_dict, ensure_ascii=False, indent=2)

                        log_conversation_message(
                            chat_id=chat_id,
                            project_id=project_id,
                            tenant_id=tenant_id,
                            user_id=user_id,
                            message=_ep_content,
                            raw_message=_ep_raw,
                            role="system",
                            message_type="execution_payload",
                            version_id=version_id,
                            is_draft=is_draft,
                            version_tag=version_tag,
                        )
                        logger.debug("Saved execution_payload row for chat %s", chat_id)
                except Exception:
                    logger.exception("Failed to save execution_payload row")
                # If pending chain events were stashed during IH streaming (e.g., journey_source),
                # persist them attached to this assistant message so ordering is preserved.
                try:
                    if msg_id and pending_chain_events and isinstance(pending_chain_events, list):
                        try:
                            append_chain_of_thought(chat_id, tenant_id, user_id, None, "", events=pending_chain_events)
                        except Exception:
                            logger.exception("Failed to append pending chain_of_thought events to assistant message %s", msg_id)
                except Exception:
                    logger.exception("Error while persisting pending_chain_events for chat %s", chat_id)
            except Exception:
                logger.exception("Failed to log assistant chatResponse")

    # Process journeyJson - extract and save journey only if journey_created event was received
    # and the journey hasn't already been persisted by `agentic_metadata`.
    # Skip entirely for ask-mode streams — ask mode never creates journeys.
    if journey_created_event_received and journeyJson and not journey_persisted and not ask_mode:
        # Extract JSON content between ```json and ```

        json_pattern = r"```json\s*(.+?)\s*```"
        json_match = re.search(json_pattern, journeyJson, re.DOTALL)

        if json_match:
            extracted_json = json_match.group(1).strip()

            # Log the journey JSON to conversation history and capture message_id
            try:
                journey_content_to_log = extracted_json
                if workflow_event and isinstance(workflow_event, dict):
                    try:
                        payload = _build_execution_payload_from_draft(chat_id, workflow_event, tenant_id=tenant_id)
                        payload_str = json.dumps(payload, ensure_ascii=False, indent=2)
                        # Do not duplicate indicative steps JSON in content; EXECUTION_PAYLOAD is enough.
                        journey_content_to_log = (
                            f"<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
                        )
                    except Exception:
                        journey_content_to_log = extracted_json

                token_count = _estimate_token_count(journey_content_to_log)
                journey_message_id = log_conversation_message(
                    chat_id=chat_id,
                    project_id=project_id,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    message=journey_content_to_log,
                    raw_message=raw_journeyJson,
                    role="Assistant",
                    message_type="journey_json",
                    model_used=model_used,
                    token_count=token_count,
                    minio_bucket_name=minio_bucket_name,
                    document_path=document_path,
                    version_id=version_id,
                    is_draft=is_draft,
                    version_tag=version_tag,
                )

                # attach workflow event to journey message if available
                if workflow_event and journey_message_id:
                    try:
                        update_conversation_system_event(journey_message_id, {"workflow_step_generation_complete": workflow_event})
                    except Exception:
                        logger.exception("Failed to attach workflow_event to journey message")
            except Exception:
                logger.exception("Failed to log journey JSON message")

            # Modify and save journey (skip if already persisted)
            try:
                journey_id = modify_and_save_journey(extracted_json, chat_id, project_id)
            except Exception as e:
                logger.error(
                    "Failed to create journey from JSON: %s",
                    e,
                    exc_info=True,
                )
        elif journey_created_event_received and journeyJson and journey_persisted:
            logger.debug("Skipping modify_and_save_journey because journey_persisted flag is set")

    # IH streams agent matches inside <!-- EXECUTION_PAYLOAD ```json ... ``` --> on raw content.
    # Skip for ask-mode streams — execution-payload matches should not create journeys in ask mode.
    if journey_id is None and not journey_persisted and not ask_mode:
        exec_payload = _parse_ih_execution_payload_from_raw(raw_chat_response)

        # Extract marketplaceInfo (if present) but do NOT log it as a separate conversation
        # message or keep it in the raw content. Instead persist it into the draft JSON.
        marketplace_info = None
        if isinstance(exec_payload, dict):
            try:
                marketplace_info = exec_payload.get("marketplaceInfo") or exec_payload.get("marketplace_info")
            except Exception:
                logger.debug("Error reading marketplaceInfo from EXECUTION_PAYLOAD", exc_info=True)

        matches = exec_payload.get("matches") if isinstance(exec_payload, dict) else None
        if isinstance(matches, list) and len(matches) > 0:
            try:
                # Translate before persisting so journey_draft.flow_json stores the target language.
                flow_for_db, _was_translated = await _build_flow_with_translation(
                    exec_payload,
                    preferred_language,
                    journey_title=journey_title,
                    journey_description=journey_description,
                )
                _raw_path_translated_flow = flow_for_db if _was_translated else None

                # Attach marketplaceInfo into the flow JSON so it is saved inside drafts
                if marketplace_info is not None:
                    try:
                        if isinstance(flow_for_db, dict):
                            flow_for_db = {**flow_for_db, "marketplaceInfo": marketplace_info}
                    except Exception:
                        logger.debug("Failed to attach marketplaceInfo to flow_json", exc_info=True)

                # When translated, the SSE flow (with metadata injected) matches the DB flow.
                if _was_translated:
                    _raw_path_translated_flow = flow_for_db

                existing_jid = None
                if isinstance(draft_update_context, dict):
                    context_journey_id = draft_update_context.get("journey_id")
                    try:
                        existing_jid = UUID(str(context_journey_id)) if context_journey_id else None
                    except Exception:
                        existing_jid = None
                if existing_jid is None:
                    existing_jid, _ = get_journey_for_chat(chat_id, tenant_id=tenant_id)
                res = persist_flow_json_and_emit_event(
                    chat_id=chat_id,
                    project_id=project_id,
                    flow_json=flow_for_db,
                    execution_payload=exec_payload,
                    existing_journey_id=existing_jid,
                    draft_update_context=draft_update_context,
                    tenant_id=tenant_id,
                    ih_workflow_id=ih_workflow_id,
                    external_ref=external_ref,
                )
                if isinstance(res, (list, tuple)) and len(res) >= 1 and res[0]:
                    journey_id = res[0]

                    # Prepare EXECUTION_PAYLOAD for logging but exclude marketplaceInfo
                    try:
                        cleaned_exec_payload = _remove_marketplace_info_recursive(exec_payload)
                        payload_str = json.dumps(cleaned_exec_payload, ensure_ascii=False, indent=2)
                    except Exception:
                        payload_str = json.dumps(exec_payload, ensure_ascii=False, indent=2)

                    # Do not persist the indicative steps array in content; matches live in EXECUTION_PAYLOAD.
                    journey_content_to_log = (
                        f"<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
                    )

                    # Clean raw_message by replacing the EXECUTION_PAYLOAD block with the sanitized one
                    raw_source = raw_journeyJson or raw_chat_response or ""
                    try:
                        raw_message_clean = _replace_execution_payload_blocks(raw_source, journey_content_to_log)
                    except Exception:
                        raw_message_clean = raw_source

                    try:
                        token_count = _estimate_token_count(journey_content_to_log)
                        journey_message_id = log_conversation_message(
                            chat_id=chat_id,
                            project_id=project_id,
                            tenant_id=tenant_id,
                            user_id=user_id,
                            message=journey_content_to_log,
                            raw_message=raw_message_clean,
                            role="Assistant",
                            message_type="journey_json",
                            model_used=model_used,
                            token_count=token_count,
                            minio_bucket_name=minio_bucket_name,
                            document_path=document_path,
                            version_id=version_id,
                            is_draft=is_draft,
                            version_tag=version_tag,
                        )
                    except Exception:
                        logger.exception(
                            "Failed to log journey_json for IH EXECUTION_PAYLOAD persist"
                        )
            except Exception:
                logger.exception("Failed to persist journey from IH EXECUTION_PAYLOAD")
        else:
            # No matches array: persist fallback requested_flow (if provided)
            # and carry marketplace/title/description metadata forward.
            try:
                requested_flow = (
                    draft_update_context.get("requested_flow")
                    if isinstance(draft_update_context, dict)
                    else None
                )

                if isinstance(requested_flow, dict):
                    fallback_flow = dict(requested_flow)
                    if marketplace_info is not None:
                        fallback_flow["marketplaceInfo"] = marketplace_info
                    if journey_description:
                        fallback_flow["journey_description"] = journey_description
                    if journey_title:
                        fallback_flow["journey_title"] = journey_title

                    # Translate the flow_json directly using the LLM before storing
                    # the draft. translate_execution_payload_descriptions walks any
                    # nested dict/list and translates TRANSLATABLE_KEYS fields
                    # (title, description, journey_title, etc.) in place.
                    if preferred_language:
                        try:
                            from app.helpers.translation_helpers import (  # noqa: PLC0415
                                is_english_language,
                                translate_execution_payload_descriptions,
                            )

                            if not is_english_language(preferred_language):
                                fallback_flow = (
                                    await translate_execution_payload_descriptions(
                                        fallback_flow,
                                        preferred_language,
                                    )
                                )
                        except Exception:
                            logger.exception(
                                "Failed to translate fallback draft flow to %s",
                                preferred_language,
                            )

                    # Preserve the draft's execution_payload so PUT /draft does not
                    # overwrite it with an empty dict when IH returns no payload.
                    # draft_update_context carries it from get_journey_draft_context_for_user.
                    draft_execution_payload = (
                        draft_update_context.get("execution_payload")
                        if isinstance(draft_update_context, dict)
                        else None
                    )
                    if not isinstance(exec_payload, dict) and isinstance(draft_execution_payload, dict):
                        exec_payload = draft_execution_payload

                    existing_jid = None
                    if isinstance(draft_update_context, dict):
                        context_journey_id = draft_update_context.get("journey_id")
                        try:
                            existing_jid = UUID(str(context_journey_id)) if context_journey_id else None
                        except Exception:
                            existing_jid = None
                    if existing_jid is None:
                        existing_jid, _ = get_journey_for_chat(chat_id, tenant_id=tenant_id)
                    res = persist_flow_json_and_emit_event(
                        chat_id=chat_id,
                        project_id=project_id,
                        flow_json=fallback_flow,
                        execution_payload=exec_payload if isinstance(exec_payload, dict) else {},
                        existing_journey_id=existing_jid,
                        draft_update_context=draft_update_context,
                        tenant_id=tenant_id,
                        ih_workflow_id=ih_workflow_id,
                    )
                    if isinstance(res, (list, tuple)) and len(res) >= 1 and res[0]:
                        journey_id = res[0]
                elif marketplace_info is not None:
                    # Keep legacy behavior when there is no requested_flow context.
                    existing_jid, _ = get_journey_for_chat(chat_id, tenant_id=tenant_id)
                    if existing_jid:
                        try:
                            append_or_create_draft(
                                existing_jid,
                                project_id,
                                flow_json={"marketplaceInfo": marketplace_info},
                                version_id=version_id,
                                is_draft=is_draft,
                                version_tag=version_tag,
                            )
                        except Exception:
                            logger.debug("append_or_create_draft failed for marketplaceInfo", exc_info=True)
            except Exception:
                logger.debug("Error persisting fallback flow into draft", exc_info=True)

    # Patch journey_description and journey_title into the draft.
    # This covers both the agentic_metadata path (journey already persisted before this function)
    # and the content EXECUTION_PAYLOAD path (journey_id just resolved above).
    # When journey_description was not generated from the ```json``` fence path (because the
    # agent data lived inside the EXECUTION_PAYLOAD comment), derive it here from exec_payload.
    try:
        _patch_jid: UUID | None = journey_id
        if not _patch_jid:
            # journey was persisted via agentic_metadata; look it up
            _patch_jid_val, _ = get_journey_for_chat(chat_id, tenant_id=tenant_id)
            _patch_jid = _patch_jid_val

        if _patch_jid:
            _desc = journey_description
            _title = journey_title

            # If description/title not already available, generate both from one payload LLM call.
            if not _desc or not _title:
                try:
                    _raw_ep = _parse_ih_execution_payload_from_raw(raw_chat_response)
                    if isinstance(_raw_ep, dict) and _raw_ep.get("matches"):
                        _generated_desc, _generated_title = await generate_journey_summary_fields_from_payload(_raw_ep)
                        if not _desc and _generated_desc:
                            _desc = _generated_desc
                        if not _title and _generated_title:
                            _title = _generated_title
                except Exception:
                    logger.debug("Failed to generate journey summary fields from exec_payload", exc_info=True)

            # If journey_title not captured by stream state, fall back to chat_session.title
            # (set by update_chat_title callback when IH sends ConversationTitle).
            if not _title:
                try:
                    _cs = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
                    if _cs:
                        _cs_title = _cs.get("title") or ""
                        if _cs_title.strip():
                            _title = _cs_title.strip()
                except Exception:
                    logger.debug("Failed to fetch chat session title for journey_title fallback", exc_info=True)

            # Summary fields can be generated after agentic_metadata already
            # persisted the flow. Translate these late-arriving values before
            # patching so they do not overwrite translated draft metadata with
            # English text.
            if (_desc or _title) and preferred_language:
                try:
                    from app.helpers.translation_helpers import (  # noqa: PLC0415
                        is_english_language,
                        translate_execution_payload_descriptions,
                    )

                    if not is_english_language(preferred_language):
                        metadata_to_translate: dict[str, str] = {}
                        if _desc:
                            metadata_to_translate["journey_description"] = _desc
                        if _title:
                            metadata_to_translate["journey_title"] = _title
                        translated_metadata = (
                            await translate_execution_payload_descriptions(
                                metadata_to_translate,
                                preferred_language,
                            )
                        )
                        _desc = translated_metadata.get(
                            "journey_description",
                            _desc,
                        )
                        _title = translated_metadata.get("journey_title", _title)
                        logger.info(
                            "Translated late journey metadata to %s before draft patch",
                            preferred_language,
                        )
                except Exception:
                    logger.exception(
                        "Failed to translate late journey metadata to %s",
                        preferred_language,
                    )

            if _desc or _title:
                _patch_fields: dict = {}
                if _desc:
                    _patch_fields["journey_description"] = _desc
                if _title:
                    _patch_fields["journey_title"] = _title
                try:
                    patch_draft_top_level_fields(_patch_jid, _patch_fields)
                    logger.debug(
                        "Patched draft %s with journey_description=%s journey_title=%s",
                        _patch_jid, bool(_desc), bool(_title),
                    )
                except Exception:
                    logger.debug("Failed to patch draft with journey_description/title", exc_info=True)
    except Exception:
        logger.debug("Error in journey_description/title patch block", exc_info=True)

    return journey_id, journey_message_id, _raw_path_translated_flow

def rename_chat_session_title(
    chat_id: str,
    title: str,
) -> dict:
    """Update an existing chat_session title.

    Only updates the title if provided. Always updates last_activity_at to mark session as active.

    Args:
        chat_id: UUID of the chat session to update
        title: New title for the chat session

    Returns:
        The updated chat_session as dict

    Raises:
        DatabaseError: If update fails or chat_session not found
    """
    try:
        with Session(engine) as session:
            # Query for the chat session
            statement = select(ChatSession).where(
                ChatSession.chat_id == UUID(chat_id)
            )
            result = session.exec(statement)
            chat_session = result.first()
            
            if not chat_session or chat_session.is_deleted:
                raise DatabaseError(
                    message="Chat session not found",
                    details=f"chat_id={chat_id}",
                )
            
            # Update title
            chat_session.title = title
            
            # Always update last_activity_at
            chat_session.last_activity_at = datetime.now(timezone.utc)
            
            session.add(chat_session)
            session.commit()
            session.refresh(chat_session)

            row = chat_session.model_dump(mode="json")
            row.update(_collect_journey_info_for_chat(session, chat_session.chat_id, tenant_id=chat_session.tenant_id))
            return row

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error updating chat_session %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update chat_session", details=str(e)
        ) from e

def delete_chat_session(
    chat_id: str,
    tenant_id: str,
    user_id: str,
) -> None:
    """Soft-delete a chat session and its associated conversation messages.

    Sets ``is_deleted = True`` and ``deleted_at`` on the chat session and all
    non-deleted conversation history rows linked to it.  No records are
    physically removed from the database.

    Args:
        chat_id: UUID of the chat session to soft-delete.
        tenant_id: Tenant identifier (scoping guard).
        user_id: User identifier (ownership guard).

    Raises:
        DatabaseError: If the chat session is not found, already deleted,
            or the update fails.
    """
    try:
        with Session(engine) as session:
            chat_uuid = UUID(chat_id)
            now = datetime.now(timezone.utc)

            # Look up the chat session scoped to tenant + user
            statement = select(ChatSession).where(
                ChatSession.chat_id == chat_uuid,
                ChatSession.tenant_id == tenant_id,
                ChatSession.user_id == user_id,
            )
            chat_session = session.exec(statement).first()

            if not chat_session or chat_session.is_deleted:
                raise DatabaseError(
                    message="Chat session not found",
                    details=f"chat_id={chat_id}",
                )

            # Bulk soft-delete associated messages (safe even if 0 rows match)
            session.exec(
                update(ConversationHistory)
                .where(
                    ConversationHistory.chat_id == chat_uuid,
                    ConversationHistory.tenant_id == tenant_id,
                    ConversationHistory.is_deleted == False,  # noqa: E712
                )
                .values(is_deleted=True, deleted_at=now)
            )

            # Unlink any project that still points at this chat as its primary session.
            session.exec(
                update(Project)
                .where(
                    Project.chat_session_id == chat_uuid,
                    Project.tenant_id == tenant_id,
                    Project.deleted_at == None,  # noqa: E712
                )
                .values(chat_session_id=None, updated_at=now)
            )

            # Soft-delete the chat session itself
            chat_session.is_deleted = True
            chat_session.deleted_at = now
            session.add(chat_session)

            session.commit()

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error deleting chat_session %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to delete chat_session", details=str(e)
        ) from e

