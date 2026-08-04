import json
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any, AsyncGenerator, AsyncIterable, AsyncIterator, Dict, List, Tuple, cast
from urllib.parse import quote
from uuid import UUID

from app.helpers.canvas_intent import (
    derive_quick_actions,
    has_structure_markers,
    split_markdown_table,
)
from app.helpers.conversation_helpers import log_conversation_message
from app.helpers.journey_helpers import (
    normalize_flow_indexing,
    patch_draft_flow_metadata,
    persist_flow_json_and_emit_event,
)
from app.helpers.tool_response_handlers import handle_tool_response
from app.services.canvas_ui_service import (
    build_canvas_view_ui,
    build_quick_actions,
    build_table_view,
    classify_and_build_canvas_ui,
    generate_quick_actions_via_llm,
)
from app.services.hitl_service import attach_workflow_id_to_pending, register_request
from app.services.hitl_ui_service import generate_hitl_mcp_ui

logger = logging.getLogger(__name__)


_ASK_MODE_ICON_BASE_PATH = os.getenv("ASK_MODE_ICON_BASE_PATH", "/assets").strip() or "/assets"

_PROJECT_SAVE_CANNED_RESPONSE = (
    "Got it, converting your ongoing sessions into a project.\n\n"
    "Please add the required details to create your project."
)

_PROJECT_ALREADY_EXISTS_CANNED_RESPONSE = (
    "It looks like this conversation already has a project — opening it for you now."
)

# Confirmation messages sent back to IH after project save/update.
# These should never trigger canvas generation.
_PROJECT_SAVED_CONFIRMATION = "The project has been successfully saved."
_PROJECT_UPDATED_CONFIRMATION = "The project has been successfully updated."
# Matches dynamic forms: "The project 'Foo Bar' has been successfully saved/updated."
_PROJECT_CONFIRMATION_RE = re.compile(
    r"^the project .+ has been successfully (?:saved|updated)\.$",
    re.IGNORECASE,
)


async def _is_project_save_intent_llm(user_question: str) -> bool:
    """LLM-based classifier to detect project-save intent.

    Uses a tiny classification prompt (max 5 tokens) with a 3-second timeout so
    it adds minimal latency.  Returns False on any failure so the caller always
    degrades gracefully to the normal Ask Mode flow.
    """
    from app.core.llm_client import LLMClient  # local import avoids circular deps
    try:
        client = LLMClient(timeout=3)
        if not client._is_configured():
            return False
        result = await client.complete(
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a binary classifier. "
                        "Reply with exactly YES only if the user is explicitly and unambiguously asking to save or create a project from this chat/conversation "
                        "(e.g. 'save this as a project', 'create a project from this', 'I want to save this project', 'turn this into a project', "
                        "'create a project', 'create project', 'save as project', 'make a project'). "
                        "Reply with exactly NO for generic or ambiguous words like 'create' alone, vague requests, questions about other topics, "
                        "or anything not specifically about creating or saving a project."
                    ),
                },
                {"role": "user", "content": user_question},
            ],
            extra_body={"max_tokens": 5},
        )
        intent = (result or "").strip().upper().startswith("YES")
        logger.info(
            "LLM project-intent classifier: question=%r  raw_response=%r  intent=%s",
            user_question[:120],
            (result or "").strip(),
            intent,
        )
        return intent
    except Exception:
        logger.debug("_is_project_save_intent_llm failed, skipping", exc_info=True)
        return False


if not _ASK_MODE_ICON_BASE_PATH.startswith("/"):
    _ASK_MODE_ICON_BASE_PATH = f"/{_ASK_MODE_ICON_BASE_PATH}"
_ASK_MODE_ICON_BASE_PATH = _ASK_MODE_ICON_BASE_PATH.rstrip("/")
_ASK_MODE_SECTION_ICON_MAP: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\boverview\b", re.IGNORECASE), "interface/SVG/info.svg"),
    (re.compile(r"key\s+positioning|positioning|value\s+proposition|highlights?", re.IGNORECASE), "interface/SVG/star.svg"),
    (re.compile(r"\bsupports?\b|capabilities?|features?", re.IGNORECASE), "interface/SVG/check.svg"),
    (re.compile(r"related\s+platforms?|assets?|integrations?", re.IGNORECASE), "interface/SVG/layers.svg"),
    (re.compile(r"ecosystem|context|landscape", re.IGNORECASE), "misc/SVG/share.svg"),
    (re.compile(r"additional\s+information|next\s+steps?|considerations?", re.IGNORECASE), "interface/SVG/attention.svg"),
]


def _to_int(val: Any) -> int | None:
    try:
        if val is None:
            return None
        return int(val)
    except Exception:
        return None


def _to_uuid(val: Any) -> UUID | None:
    try:
        if val is None:
            return None
        if isinstance(val, UUID):
            return val
        return UUID(str(val))
    except Exception:
        return None


def _make_sse(event: Dict[str, Any]) -> str:
    return f"data: {json.dumps(event)}\n\n"


# IH sometimes sends ProjectInit as HIDDEN metadata inside a ```json fence in content
# instead of a dedicated project_init_response event.
_PROJECT_INIT_JSON_OPEN = "```json"

_PROJECT_INIT_JSON_SCAN_BUF_MAX = 49152


def _iter_json_fence_inners(buf: str):
    """Yield inner text of ```json ... ``` blocks using linear scans (avoids ReDoS on DOTALL + lazy quantifiers)."""
    lower = buf.lower()
    marker = _PROJECT_INIT_JSON_OPEN
    pos = 0
    while True:
        i = lower.find(marker, pos)
        if i < 0:
            return
        inner_start = i + len(marker)
        while inner_start < len(buf) and buf[inner_start].isspace():
            inner_start += 1
        close = buf.find("```", inner_start)
        if close < 0:
            return
        yield buf[inner_start:close]
        pos = close + 3


def _project_init_field_value_is_true(val: Any) -> bool:
    if val is True:
        return True
    if isinstance(val, str):
        return val.strip().lower() == "true"
    return False


def _parsed_json_has_project_init_hidden(parsed: Any) -> bool:
    if not isinstance(parsed, dict):
        return False
    meta = parsed.get("metadata")
    if not isinstance(meta, dict):
        return False
    fields = meta.get("fields")
    if not isinstance(fields, list):
        return False
    for item in fields:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        if str(name or "").strip() != "ProjectInit":
            continue
        type_hint = item.get("type")
        if type_hint is not None and str(type_hint).strip().upper() != "HIDDEN":
            continue
        if _project_init_field_value_is_true(item.get("value")):
            return True
    return False


def _emit_project_init_if_json_detected(state: Dict[str, Any], new_chunk: str) -> List[str]:
    """If accumulated content contains a complete ```json``` block with ProjectInit HIDDEN true, emit once."""
    if state.get("project_init_response_emitted"):
        return []

    buf = (state.get("project_init_json_scan_buf") or "") + new_chunk
    if len(buf) > _PROJECT_INIT_JSON_SCAN_BUF_MAX:
        buf = buf[-_PROJECT_INIT_JSON_SCAN_BUF_MAX :]
    state["project_init_json_scan_buf"] = buf

    for inner in _iter_json_fence_inners(buf):
        inner = inner.strip()
        try:
            parsed = json.loads(inner)
        except json.JSONDecodeError:
            continue
        if not _parsed_json_has_project_init_hidden(parsed):
            continue

        state["project_init_response_emitted"] = True
        state["project_init"] = True
        return [
            _make_sse(
                {
                    "type": "system_generated",
                    "metadata": {
                        "event": "project_init_response",
                        "message": "User initiated project save",
                    },
                }
            )
        ]

    return []


def _extract_journey_id_from_state_or_event(state: Dict, event_data: Dict[str, Any]) -> UUID | None:
    for candidate in (
        event_data.get("journey_id"),
        (event_data.get("metadata") or {}).get("journey_id"),
        state.get("journey_building_journey_id"),
    ):
        if candidate is None:
            continue
        try:
            return UUID(str(candidate))
        except Exception:
            continue
    return None


def _extract_step_identifier(event_type: str | None, event_data: Dict[str, Any]) -> str | int | None:
    for candidate in (
        event_data.get("step_id"),
        event_data.get("stepName"),
        event_data.get("stepIndex"),
        event_data.get("step_number"),
    ):
        if candidate is not None and str(candidate).strip() != "":
            return candidate

    if event_type:
        m = re.search(r"Step\s*[:]?\s*(\d+)", str(event_type), flags=re.IGNORECASE)
        if m:
            return int(m.group(1))
    return None


def _has_step_hint(event_data: Dict[str, Any]) -> bool:
    for candidate in (
        event_data.get("step_id"),
        event_data.get("stepIndex"),
        event_data.get("stepName"),
        event_data.get("step_index"),
        event_data.get("step_number"),
    ):
        if candidate is None:
            continue
        if isinstance(candidate, str) and not candidate.strip():
            continue
        return True
    return False


def _ih_output_is_usable(val: Any) -> bool:
    if val is None:
        return False
    if isinstance(val, str):
        return bool(val.strip())
    return True


def _coalesce_step_visualization_output(event_data: Dict[str, Any], out: Dict[str, Any]) -> None:
    """IH step_lifecycle payloads may put HTML in data.output, data.result.output, top-level result, or step_output.

    Prefer the first non-empty string so handle_step_completed_visualization always sees ``output`` at top level.
    """
    candidates: list[Any] = []
    data = event_data.get("data")
    if isinstance(data, dict):
        candidates.append(data.get("output"))
        nested_res = data.get("result")
        if isinstance(nested_res, dict):
            candidates.append(nested_res.get("output"))
        candidates.append(data.get("step_output"))
    top_res = event_data.get("result")
    if isinstance(top_res, dict):
        candidates.append(top_res.get("output"))
    candidates.append(event_data.get("step_output"))
    candidates.append(event_data.get("output"))
    # merged copy may already have output from setdefault; still allow a better candidate to win
    candidates.append(out.get("output"))
    for c in candidates:
        if _ih_output_is_usable(c) and isinstance(c, str):
            out["output"] = c
            return
        if _ih_output_is_usable(c):
            out["output"] = str(c)
            return


def _merge_ih_wrapped_event_payload(event_data: Dict[str, Any]) -> Dict[str, Any]:
    """Flatten Integration Hub `data` / `step` nests so existing handlers see top-level fields."""
    out = dict(event_data)
    data = event_data.get("data")
    if isinstance(data, dict):
        for k, v in data.items():
            out.setdefault(k, v)
        res = data.get("result")
        if isinstance(res, dict) and out.get("output") is None and res.get("output") is not None:
            out.setdefault("output", res.get("output"))
        if out.get("output") is None and data.get("step_output") is not None:
            out.setdefault("output", data.get("step_output"))
    step = event_data.get("step")
    if isinstance(step, dict):
        out.setdefault("step_id", step.get("step_id"))
        out.setdefault("stepName", step.get("name"))
        if out.get("stepIndex") is None:
            sn = step.get("step_number")
            if isinstance(sn, int):
                out.setdefault("stepIndex", sn)
            elif isinstance(sn, str):
                m = re.search(r"(\d+)", sn)
                if m:
                    out.setdefault("stepIndex", int(m.group(1)))
    if not out.get("message"):
        em = out.get("eventMessage")
        if isinstance(em, str) and em.strip():
            out["message"] = em
    _coalesce_step_visualization_output(event_data, out)
    return out


def _canonical_step_stream_event_suffix(step_id: Any, step_number: Any, lifecycle: str) -> str:
    """Event names must match canvas StepProgressEffects: Step: N_started|in_progress|completed."""
    for candidate in (step_id, step_number):
        if candidate is None:
            continue
        m = re.search(r"(\d+)", str(candidate))
        if m:
            return f"Step: {m.group(1)}_{lifecycle}"
    return f"step_{lifecycle}"


def _matches_step_lifecycle_event(event_name: str, event_data: Dict[str, Any], lifecycle: str) -> bool:
    name = str(event_name or "").strip().lower()
    if not name:
        return False

    # Accept occasional upstream typo for completed events.
    if lifecycle == "completed" and name.endswith("_complteed"):
        return True

    if name == f"step_{lifecycle}":
        return True

    if name.endswith(f"_{lifecycle}"):
        if "step" in name:
            return True
        # Some integrations emit "<id>_started/_completed/_failed" and include
        # the real step identity in payload fields.
        if _has_step_hint(event_data):
            return True

    return False


def _persist_journey_execution_status(
    event_data: Dict[str, Any],
    state: Dict,
    context: Dict,
    status: str,
) -> UUID | None:
    update_fn = context.get("update_journey_execution_status")
    if not callable(update_fn):
        return None

    try:
        journey_id = _extract_journey_id_from_state_or_event(state, event_data)
        chat_id = _to_uuid(context.get("chat_id"))
        if chat_id is None:
            return None
        execution_source = context.get("execution_source")
        persisted_journey_id = update_fn(chat_id=chat_id, status=status, journey_id=journey_id, execution_source=execution_source)
        if persisted_journey_id:
            try:
                state["journey_building_journey_id"] = str(persisted_journey_id)
            except Exception:
                pass
        return persisted_journey_id
    except Exception:
        logger.exception("Failed to persist journey execution status=%s", status)
        return None


def _persist_step_execution_status(
    event_type: str | None,
    event_data: Dict[str, Any],
    state: Dict,
    context: Dict,
    status: str,
    metadata_patch: Dict[str, Any] | None = None,
) -> Tuple[str | None, str | None]:
    """Persist step execution status and return (step_uuid, step_title) from the matched draft step."""
    update_fn = context.get("update_journey_step_status")
    if not callable(update_fn):
        return None, None

    step_identifier = _extract_step_identifier(event_type, event_data)
    if step_identifier is None:
        logger.debug("Could not resolve step identifier for status=%s event=%s", status, event_type)
        return None, None

    try:
        journey_id = _extract_journey_id_from_state_or_event(state, event_data)
        chat_id = _to_uuid(context.get("chat_id"))
        # Allow the lookup to proceed with just a journey_id (reconnect path where
        # chat_id cannot be resolved from JourneyChatSession, but journey_id is
        # always available from stream_state["journey_building_journey_id"]).
        if chat_id is None and journey_id is None:
            return None, None
        result = update_fn(
            chat_id=chat_id,
            step_identifier=step_identifier,
            status=status,
            journey_id=journey_id,
        )
        # update_journey_step_status returns (journey_id, step_uuid, step_title)
        persisted_journey_id = None
        step_uuid = None
        step_title = None
        if isinstance(result, tuple) and len(result) >= 3:
            persisted_journey_id, step_uuid, step_title = result[0], result[1], result[2]
        else:
            # fallback: old callers returning just journey_id
            persisted_journey_id = result

        if persisted_journey_id:
            try:
                state["journey_building_journey_id"] = str(persisted_journey_id)
            except Exception:
                pass

            if step_uuid is not None:
                try:
                    from app.services.journey_service import record_step_execution
                    journey_uuid = _to_uuid(persisted_journey_id)
                    step_uuid_obj = _to_uuid(step_uuid)
                    if journey_uuid is None or step_uuid_obj is None:
                        return step_uuid, step_title
                    now = datetime.now(timezone.utc)
                    started_at = now if status == "started" else None
                    ended_at = now if status in {"completed", "failed", "skipped"} else None
                    record_step_execution(
                        journey_id=journey_uuid,
                        step_uuid=step_uuid_obj,
                        status=status,
                        started_at=started_at,
                        ended_at=ended_at,
                        metadata_patch=metadata_patch,
                    )
                except Exception:
                    logger.exception(
                        "record_step_execution failed for journey=%s step=%s status=%s",
                        persisted_journey_id, step_uuid, status,
                    )
        return step_uuid, step_title
    except Exception:
        logger.exception(
            "Failed to persist step status=%s for step_identifier=%s",
            status,
            step_identifier,
        )
        return None, None


def _resolve_step_uuid_and_title(
    step_identifier: str | int | None,
    state: Dict,
) -> Tuple[str | None, str | None]:
    """Resolve step_uuid and step_title from journey_building_flow.
    
    Returns (step_uuid, step_title) tuple with None values if not found.
    """
    step_uuid = None
    step_title = None
    
    if step_identifier is None:
        logger.debug("_resolve_step_uuid_and_title: step_identifier is None, step_uuid=%s, step_title=%s", step_uuid, step_title)
        return step_uuid, step_title
    
    try:
        flow = state.get("journey_building_flow") or {}
        steps = list(flow.get("steps") or []) if isinstance(flow, dict) else []
        
        if not steps:
            logger.debug(
                "_resolve_step_uuid_and_title: journey_building_flow has no steps "
                "(flow=%s, has_flow=%s)",
                "present" if flow else "missing",
                bool(state.get("journey_building_flow"))
            )
            return step_uuid, step_title
        
        # Extract numeric portion from step_identifier (e.g., "Step: 1" -> "1")
        numeric_id = _to_int(step_identifier)
        if numeric_id is None:
            # Try regex extraction if not directly convertible
            m = re.search(r"(\d+)", str(step_identifier))
            if m:
                numeric_id = int(m.group(1))
        
        logger.debug(
            "_resolve_step_uuid_and_title: looking for step_identifier=%s numeric_id=%s in %d steps",
            step_identifier,
            numeric_id,
            len(steps)
        )
        
        for idx, s in enumerate(steps):
            if not isinstance(s, dict):
                continue
            
            # Try matching by numeric stepIndex/order first (most reliable)
            try:
                s_index = _to_int(s.get("stepIndex") if s.get("stepIndex") is not None else s.get("order"))
                if numeric_id is not None and s_index is not None and numeric_id == s_index:
                    step_uuid = s.get("id")
                    step_title = s.get("title") or s.get("stepName") or s.get("step_full_name")
                    logger.debug(
                        "_resolve_step_uuid_and_title: matched by numeric index (step %d): uuid=%s title=%s",
                        idx,
                        step_uuid,
                        step_title
                    )
                    return step_uuid, step_title
            except Exception:
                pass
            
            # Try matching by various identifier fields as fallback
            try:
                if (
                    str(s.get("step_id") or "").strip() == str(step_identifier).strip()
                    or str(s.get("step_full_name") or "").strip() == str(step_identifier).strip()
                    or str(s.get("stepName") or "").strip() == str(step_identifier).strip()
                ):
                    step_uuid = s.get("id")
                    step_title = s.get("title") or s.get("stepName") or s.get("step_full_name")
                    logger.debug(
                        "_resolve_step_uuid_and_title: matched by field comparison (step %d): uuid=%s title=%s",
                        idx,
                        step_uuid,
                        step_title
                    )
                    return step_uuid, step_title
            except Exception:
                pass
        
        logger.debug("_resolve_step_uuid_and_title: no match found for step_identifier=%s", step_identifier)
    except Exception:
        logger.debug("Failed to resolve step_uuid and step_title for step_identifier=%s", step_identifier, exc_info=True)
    
    return step_uuid, step_title


def _append_journey_run_content(state: Dict[str, Any], content: Any) -> None:
    if not state.get("journey_run_accumulation_active"):
        return
    if content is None:
        return
    content_str = str(content)
    if not content_str:
        return
    parts = state.get("journey_run_content_parts")
    if not isinstance(parts, list):
        parts = []
        state["journey_run_content_parts"] = parts
    parts.append(content_str)


def _append_chat_response_content(state: Dict[str, Any], content: Any) -> None:
    if content is None:
        return
    content_str = str(content)
    parts = state.get("chat_response_parts")
    if not isinstance(parts, list):
        parts = []
        state["chat_response_parts"] = parts
    parts.append(content_str)


def _extract_metadata_blocks(content: str) -> List[str]:
    if not isinstance(content, str) or not content:
        return []
    return [
        match.group(0)
        for match in re.finditer(r"<metadata[\s\S]*?</metadata>", content, flags=re.IGNORECASE)
    ]


def handle_journey_run_started(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Forward IH journey run start to the client as ``system_generated`` (same shape as ``handle_agent_activity``)."""
    events: List[str] = []
    state["stream_started"] = True
    state["journey_run_accumulation_active"] = True
    state["journey_run_content_parts"] = []
    state["journey_run_content"] = ""
    # mark that a journey run start has been emitted so completion can be validated
    state["journey_run_started_emitted"] = True

    content = event_data.get("message")
    label_params: Dict[str, Any] = {}
    content_label = ""
    if context.get("itsm_mode"):
        incident_id = context.get("incident_id", "")
        total_steps = event_data.get("total_steps")
        steps_part = f" — running {total_steps} automated steps" if total_steps else ""
        ticket_part = f" for ticket {incident_id}" if incident_id else ""
        display_content = (
            f"Resolving{ticket_part}{steps_part} to analyze the issue, "
            "apply the fix, and close the ticket."
        )
        content_label = "journey_run.itsm_resolving_ticket"
        label_params = {"ticket_part": ticket_part, "steps_part": steps_part}
    else:
        # Use the IH-provided message directly — it is already in the user's selected language.
        display_content = f"{content}.\n\n" if content else ""
    stream_content_event: Dict[str, Any] = {
        "type": "content",
        "content": display_content,
    }
    if content_label:
        stream_content_event["label"] = content_label
    if label_params:
        stream_content_event["label_params"] = label_params
    _append_journey_run_content(state, stream_content_event.get("content"))
    events.append(_make_sse(stream_content_event))

    try:
        ih_msg = (event_data.get("message") or event_data.get("eventMessage") or "").strip()
        metadata: Dict[str, Any] = {
            "event": "journey_run_started",
            "message": ih_msg or "Journey run has started",
        }
        est = event_data.get("eventStatus")
        if est is not None:
            metadata["eventStatus"] = est
        for key in ("total_steps", "workflow_id", "timestamp"):
            val = event_data.get(key)
            if val is not None:
                metadata[key] = val
        nested = event_data.get("data")
        if isinstance(nested, dict):
            for k, v in nested.items():
                if v is not None and k not in metadata:
                    metadata[k] = v
    except Exception:
        logger.exception("handle_journey_run_started: building metadata")
        metadata = {"event": "journey_run_started", "message": "Journey run has started"}

    # Persist latest workflow_id into state so it can be saved to DB after stream ends
    if event_data.get("workflow_id"):
        state["latest_workflow_id"] = event_data["workflow_id"]

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))

    _persist_journey_execution_status(event_data, state, context, status="execution_started")
    return events, state


def handle_journey_building_context(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    print("\n\n\n\nJOURNEY BUILDING CONTEXT EVENT RECEIVED:\n\n\n", event_data)
    try:
        current_step = int(event_data.get("current_step", 0))
    except Exception:
        logger.warning("Invalid current_step in journey_building_context: %s", event_data.get("current_step"))
        return events, state

    step_name = event_data.get("step_name") or ""

    # build step obj via provided builder in context or fallback
    build_step = context.get("build_step_obj")
    if callable(build_step):
        # pass the full event payload so the builder can extract phase/agent metadata
        step_obj = build_step(current_step, step_name, context.get("model_used"), event_data)
    else:
        step_obj = {
            "id": str(uuid.uuid4()),
            "order": current_step,
            "stepIndex": current_step,
            "stepNo": f"{current_step}",
            "step_id": f"Step {current_step}",
            "stepName": step_name,
            "stepType": "independent",
            "layout": {"rowIndex": current_step},
            "agent": {"name": "", "model": context.get("model_used") or "", "type": ""},
            "users": [],
            "documents": [],
        }

    # Use append_or_create_draft provided in context to persist/append step
    created_jid = None
    # If we don't yet have a journey id, try to lookup an existing journey for this chat first
    if not state.get("journey_building_journey_id"):
        try:
            get_journey_for_chat = context.get("get_journey_for_chat")
            if callable(get_journey_for_chat):
                existing_chat_id = _to_uuid(context.get("chat_id"))
                res = get_journey_for_chat(cast(UUID, existing_chat_id), tenant_id=context.get("tenant_id"))
                existing_jid = None
                existing_flow = None
                if isinstance(res, (list, tuple)) and len(res) >= 2:
                    existing_jid, existing_flow = res[0], res[1]
                else:
                    # best-effort: if function returned a single value assume it's the jid
                    existing_jid = res
                if existing_jid:
                    # use existing journey id
                    state["journey_building_journey_id"] = str(existing_jid)
                    created_jid = str(existing_jid)
                    # Persist the incoming step into the existing journey draft
                    append_or_create = context.get("append_or_create_draft")
                    if callable(append_or_create):
                        logger.debug("Appending step to existing journey %s: stepIndex=%s stepName=%s", existing_jid, current_step, step_name)
                        
                        try:
                            jid_uuid = UUID(str(existing_jid)) if existing_jid else None
                        except Exception:
                            jid_uuid = existing_jid
                        # Persisting drafts from `journey_building_context` is suppressed.
                        # The following call to `append_or_create_draft` is intentionally commented
                        # out to ensure only `agentic_metadata` saves journey drafts.
                        # res = append_or_create(
                        #     journey_id=jid_uuid,
                        #     project_id=context.get("project_id"),
                        #     step_obj=step_obj,
                        #     insert_index=current_step,
                        # )
                        # if isinstance(res, tuple) and res[1]:
                        #     # events.append(_make_sse(res[1]))
                        #     try:
                        #         state["journey_created_event_received"] = True
                        #     except Exception:
                        #         pass
                        logger.debug("append_or_create_draft call suppressed in journey_building_context (existing journey)")
                        # except Exception as e:
                        #     logger.exception("append_or_create_draft raised while appending to existing journey %s", existing_jid)
                        # else:
                        #     logger.debug("append_or_create_draft completed for journey %s", existing_jid)
                        
            # If still no journey id, create a new one
            if not state.get("journey_building_journey_id"):
                logger.info("No existing journey ID found. Creating a new journey (suppressed in journey_building_context).")
                # Persisting a full journey from `journey_building_context` is suppressed.
                # The call to `persist_flow_json_and_emit_event` is intentionally commented
                # out so only `agentic_metadata` will create/update journey drafts.
                # chat_id_param = _to_uuid(context.get("chat_id"))
                # res = persist_flow_json_and_emit_event(
                #     chat_id=cast(UUID, chat_id_param),
                #     project_id=context.get("project_id"),
                #     flow_json={"steps": [step_obj]},
                # )
                # jid = None
                # sys_event = None
                # if isinstance(res, (list, tuple)) and len(res) >= 2:
                #     jid, sys_event = res[0], res[1]
                # else:
                #     jid = res
                # logger.debug("persist_flow_json_and_emit_event returned jid=%s", jid)
                # if jid:
                #     created_jid = str(jid)
                #     state["journey_building_journey_id"] = created_jid
                #     logger.info("New journey created with ID: %s (system event suppressed in journey_building_context)", created_jid)
                #     try:
                #         if sys_event:
                #             logger.debug("persist_flow_json_and_emit_event returned system event (suppressed): %s", sys_event)
                #             try:
                #                 state["journey_created_event_received"] = True
                #             except Exception:
                #                 pass
                #     except Exception:
                #         logger.debug("Failed to handle persist_flow_json_and_emit_event system event")
                logger.debug("persist_flow_json_and_emit_event call suppressed in journey_building_context (new journey)")
        except Exception as e:
            logger.error("persist_flow_json_and_emit_event failed while creating initial journey: %s", e, exc_info=True)
    else:
        # Append to existing journey draft using insert_index/current_step
        append_or_create = context.get("append_or_create_draft")
        if callable(append_or_create):
            try:
                # ensure we pass a UUID object when possible
                jid_val = state.get("journey_building_journey_id")
                try:
                    jid_uuid = UUID(str(jid_val)) if jid_val else None
                except Exception:
                    jid_uuid = jid_val

                try:
                    created_jid = state.get("journey_building_journey_id")
                    logger.debug("append_or_create_draft call suppressed in journey_building_context (append to existing)")
                except Exception as e:
                    logger.error("append_or_create_draft suppressed but wrapper caught exception: %s", e, exc_info=True)
            except Exception as e:
                logger.error("append_or_create_draft failed: %s", e, exc_info=True)

    # update in-memory state (be defensive: existing value may be None)
    if state.get("journey_building_flow") is None:
        state["journey_building_flow"] = {"steps": []}

    # ensure steps list exists
    if not isinstance(state["journey_building_flow"].get("steps"), list):
        state["journey_building_flow"]["steps"] = []

    if current_step == 1 and created_jid:
        state["journey_building_journey_id"] = created_jid
        # insert at position 0
        state["journey_building_flow"]["steps"].insert(0, step_obj)
    else:
        state["journey_building_flow"]["steps"].append(step_obj)

    # Emit journey_created style system event (suppressed here).
    # Only `agentic_metadata` will emit the `journey_created` SSE to the frontend.
    created_event = {
        "type": "system_generated",
        "metadata": {
            "event": "journey_created",
            "journey_id": str(state.get("journey_building_journey_id")) if state.get("journey_building_journey_id") else None,
            "current_step": current_step,
            "step": step_obj,
            "flow": state.get("journey_building_flow"),
        },
    }
    logger.debug("journey_building_context would have emitted journey_created (suppressed): %s", created_event)
    # Suppress marking `journey_created_event_received` here. Only
    # `handle_agentic_metadata` should set this flag so that the final
    # journey persistence happens exclusively from agentic metadata events.
    logger.debug("journey_building_context suppressed setting journey_created_event_received flag")

    return events, state


def handle_journey_run_completed(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Finalize journey run success; supports ``journey_lifecycle`` and ``stream_lifecycle`` (IH) payloads."""
    if not state.get("journey_run_started_emitted"):
        logger.warning(
            "Ignoring journey_run_completed with no prior journey_run_started; "
            "not persisting execution_completed (chat=%s journey=%s)",
            context.get("chat_id"),
            context.get("journey_id") or event_data.get("journey_id"),
        )
        return [], state

    if state.get("journey_run_completed_flag"):
        return [], state
    if state.get("journey_run_failed_flag"):
        return [], state

    events: List[str] = []
    state["journey_run_completed_flag"] = True
    content = event_data.get("message")
    completion_message = str(content or "").strip()
    if context.get("itsm_mode"):
        incident_id = context.get("incident_id", "")
        ticket_part = f" {incident_id}" if incident_id else ""
        # Prefer the IH-provided message (already in the user's language); fall back to English only if IH sent nothing.
        completion_message = completion_message or f"Ticket{ticket_part} has been successfully resolved."
    state["journey_run_completed_message"] = completion_message
    if completion_message:
        _append_chat_response_content(state, completion_message)
        _append_journey_run_content(state, f"{completion_message}\n\n")

    parts = state.get("journey_run_content_parts")
    if isinstance(parts, list):
        state["journey_run_content"] = "".join(str(part) for part in parts)
    else:
        state["journey_run_content"] = ""
    state["journey_run_accumulation_active"] = False

    try:
        ih_msg = (event_data.get("message") or event_data.get("eventMessage") or "").strip()
        metadata: Dict[str, Any] = {
            "event": "journey_run_completed",
            "message": completion_message or ih_msg or "Journey run has completed",
        }
        est = event_data.get("eventStatus")
        if est is not None:
            metadata["eventStatus"] = est
        ih_en = str(event_data.get("eventName") or "").strip()
        if ih_en:
            metadata["eventName"] = ih_en
        for key in (
            "journey_status",
            "steps_completed",
            "steps_failed",
            "steps_skipped",
            "total_steps",
            "total_time_ms",
            "total_chunks",
            "total_characters",
            "timestamp",
            "task_name",
            "task_response",
            "is_task_complete",
            "workflow_id",
        ):
            val = event_data.get(key)
            if val is not None:
                metadata[key] = val
        nested = event_data.get("data")
        if isinstance(nested, dict):
            for k, v in nested.items():
                if v is not None and k not in metadata:
                    metadata[k] = v
    except Exception:
        logger.exception("handle_journey_run_completed: building metadata")
        metadata = {"event": "journey_run_completed", "message": "Journey run has completed"}

    # Persist latest workflow_id into state so it can be saved to DB after stream ends
    if event_data.get("workflow_id"):
        state["latest_workflow_id"] = event_data["workflow_id"]

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))
    _persist_journey_execution_status(event_data, state, context, status="execution_completed")
    # Do not finalize persistence here; some IH providers emit additional
    # `content` (e.g., post-run prompts/metadata) after journey_run_completed.
    # Finalization is triggered by terminal content/[DONE] handling.
    return events, state


def handle_journey_run_paused(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle journey_run_paused lifecycle event: persist execution_paused status and forward to client."""
    events: List[str] = []
    try:
        ih_msg = (event_data.get("message") or event_data.get("eventMessage") or "").strip()
        metadata: Dict[str, Any] = {
            "event": "journey_run_paused",
            "eventStatus": "journey_run_paused",
            "message": ih_msg or "Journey execution paused",
        }
        nested = event_data.get("data")
        if isinstance(nested, dict):
            for k, v in nested.items():
                if v is not None and k not in metadata:
                    metadata[k] = v
        for key in ("next_step_id", "next_step_name", "pause_type", "timestamp", "workflow_id"):
            val = event_data.get(key)
            if val is not None:
                metadata.setdefault(key, val)
    except Exception:
        logger.exception("handle_journey_run_paused: building metadata")
        metadata = {"event": "journey_run_paused", "eventStatus": "journey_run_paused", "message": "Journey execution paused"}

    if event_data.get("workflow_id"):
        state["latest_workflow_id"] = event_data["workflow_id"]

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))
    _persist_journey_execution_status(event_data, state, context, status="execution_paused")
    return events, state


def handle_journey_run_resumed(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle journey_run_resumed lifecycle event: persist execution_started status and forward to client."""
    events: List[str] = []
    try:
        ih_msg = (event_data.get("message") or event_data.get("eventMessage") or "").strip()
        metadata: Dict[str, Any] = {
            "event": "journey_run_resumed",
            "eventStatus": "journey_run_resumed",
            "message": ih_msg or "Journey execution resumed",
        }
        nested = event_data.get("data")
        if isinstance(nested, dict):
            for k, v in nested.items():
                if v is not None and k not in metadata:
                    metadata[k] = v
        for key in ("timestamp", "workflow_id"):
            val = event_data.get(key)
            if val is not None:
                metadata.setdefault(key, val)
    except Exception:
        logger.exception("handle_journey_run_resumed: building metadata")
        metadata = {"event": "journey_run_resumed", "eventStatus": "journey_run_resumed", "message": "Journey execution resumed"}

    if event_data.get("workflow_id"):
        state["latest_workflow_id"] = event_data["workflow_id"]

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))
    _persist_journey_execution_status(event_data, state, context, status="execution_started")
    return events, state


def handle_journey_run_failed(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Finalize journey run failure; supports ``journey_lifecycle`` and ``stream_lifecycle`` (IH) payloads."""
    if state.get("journey_run_failed_flag"):
        return [], state
    if state.get("journey_run_completed_flag"):
        return [], state

    events: List[str] = []
    state["journey_run_failed_flag"] = True
    content = event_data.get("message") or "Journey run failed."
    events.append(_make_sse({"type": "content", "content": f"{content}\n\n"}))

    try:
        ih_msg = (event_data.get("message") or event_data.get("eventMessage") or "").strip()
        metadata: Dict[str, Any] = {
            "event": "journey_run_failed",
            "message": ih_msg or "Journey run has failed",
        }
        est = event_data.get("eventStatus")
        if est is not None:
            metadata["eventStatus"] = est
        ih_en = str(event_data.get("eventName") or "").strip()
        if ih_en:
            metadata["eventName"] = ih_en
        for key in (
            "journey_status",
            "steps_completed",
            "steps_failed",
            "steps_skipped",
            "total_steps",
            "total_time_ms",
            "total_chunks",
            "total_characters",
            "timestamp",
            "task_name",
            "task_response",
            "is_task_complete",
            "workflow_id",
        ):
            val = event_data.get(key)
            if val is not None:
                metadata[key] = val
        nested = event_data.get("data")
        if isinstance(nested, dict):
            for k, v in nested.items():
                if v is not None and k not in metadata:
                    metadata[k] = v
    except Exception:
        logger.exception("handle_journey_run_failed: building metadata")
        metadata = {"event": "journey_run_failed", "message": "Journey run has failed"}

    # Persist latest workflow_id into state so it can be saved to DB after stream ends
    if event_data.get("workflow_id"):
        state["latest_workflow_id"] = event_data["workflow_id"]

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))
    _persist_journey_execution_status(event_data, state, context, status="execution_failed")
    # Do NOT set stream_ended; let the outer loop emit [DONE] after handleIHResponse completes
    state["needs_handleIH"] = True
    return events, state


async def handle_content_event(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    content = event_data.get("content")
    # Return early if there's no content; avoid emitting "None" to the stream
    if content is None:
        return events, state

    content_str = str(content)

    # Extract ConversationTitle from stream content. IH may send:
    # - Raw JSON: {"metadata":{"fields":[{"name":"ConversationTitle","type":"HIDDEN","value":"..."}]}}
    # - Fenced: ```json{"metadata":{"fields":[{"name":"ConversationTitle",...}]}}```
    def _extract_title_from_parsed(parsed: Any) -> str | None:
        if not isinstance(parsed, dict):
            return None
        meta = parsed.get("metadata") or {}
        fields_list = meta.get("fields") or []
        if not isinstance(fields_list, list):
            return None
        for f in fields_list:
            if isinstance(f, dict) and f.get("name") == "ConversationTitle":
                v = f.get("value")
                if v and isinstance(v, str) and v.strip():
                    return v.strip()
        return None

    title_str = None
    try:
        parsed = json.loads(content_str.strip())
        title_str = _extract_title_from_parsed(parsed)
    except (json.JSONDecodeError, TypeError):
        for inner in _iter_json_fence_inners(content_str):
            try:
                parsed = json.loads(inner.strip())
                title_str = _extract_title_from_parsed(parsed)
                if title_str:
                    break
            except (json.JSONDecodeError, TypeError):
                continue

    if title_str:
        state["journey_title"] = title_str
        state["ih_sent_conversation_title"] = True
        update_chat_title = context.get("update_chat_session_title")
        if callable(update_chat_title):
            try:
                update_chat_title(str(context.get("chat_id")), title_str)
            except Exception:
                logger.exception("Failed to update chat session title from stream content")
        events.append(
            _make_sse({
                "type": "system_generated",
                "metadata": {
                    "event": "conversation_title",
                    "title": title_str,
                    "chat_id": str(context.get("chat_id", "")),
                    "source": "ih",
                },
            })
        )

    events.extend(_emit_project_init_if_json_detected(state, content_str))

    if state.get("journey_run_completed_flag"):
        _append_chat_response_content(state, content_str)
        lower_content = content_str.lower()
        has_metadata = (
            "<metadata" in lower_content
            or "</metadata>" in lower_content
            or "<field " in lower_content
            or "</field>" in lower_content
        )

        if has_metadata:
            _append_journey_run_content(state, content_str)
            metadata_blocks = [block.strip() for block in _extract_metadata_blocks(content_str) if block.strip()]
            if metadata_blocks:
                stream_content_event = {
                    "type": "content",
                    "content": "\n\n".join(metadata_blocks),
                }
                events.append(_make_sse(stream_content_event))
                logger.debug("Emitting post-journey metadata blocks only")
            else:
                logger.debug(
                    "Detected post-journey metadata markers without complete metadata block; deferring emission"
                )
            return events, state

        # Defer narrative content — will be flushed at end of stream so the
        # frontend still sees it (e.g. the PPT question form that IH sends after
        # journey_run_completed on the reconnect / canvas-execute paths).
        # Preserve the \n\n delimiter so multi-chunk sequences stay separated
        # and JSON fences remain detectable when chunks are joined at flush time.
        deferred: list = state.setdefault("deferred_post_journey_content", [])
        deferred.append(content_str + "\n\n")
        logger.debug("Deferred post-journey narrative content: will flush at stream end")
        return events, state

    # In ask-mode streams the IH content is processed by generate_ask_mode_output
    # at stream end. We must not forward it to the frontend here (that would show
    # raw IH text as a second agent-style response) and we must not run
    # _intercept_tabular_content (that would emit quickActions / canvas primitives
    # as accordion items in the chat). Just accumulate and return nothing.
    # Check both state["ask_mode"] (set from the request parameter) and
    # state["ask_mode_context_data"] (set when IH sends the ask_mode_context event)
    # so that the guard fires even when IH omits ask_mode_context (e.g. project-save intent).
    if state.get("ask_mode") or state.get("ask_mode_context_data"):
        _append_chat_response_content(state, content_str)
        return events, state

    intercepted_events, replacement_content = await _intercept_tabular_content(
        content_str, state, event_data, context
    )
    if intercepted_events:
        events.extend(intercepted_events)
        content_str = replacement_content
        if not content_str.strip():
            _append_chat_response_content(state, "")
            return events, state

    _append_chat_response_content(state, content_str)
    stream_content_event = {"type": "content", "content": f"{content_str}"}
    _append_journey_run_content(state, stream_content_event.get("content"))
    events.append(_make_sse(stream_content_event))
    return events, state


async def _intercept_tabular_content(
    content_str: str,
    state: Dict[str, Any],
    event_data: Dict[str, Any],
    context: Dict[str, Any],
) -> Tuple[List[str], str]:
    """Promote structured assistant content into MCP UI primitives.

    Decision flow:

      1. Cheap pre-filter: skip entirely when ``content_str`` has no
         structural markers (plain prose responses cost nothing extra).
      2. LLM classifier (:func:`classify_and_build_canvas_ui`) picks the
         best primitive — ``record`` / ``table`` / ``keyValueGrid`` — and
         emits a ready-to-render MCP UI payload plus a short lead-in and
         optional quickActions.
      3. Fallback: when the classifier declines or fails AND the content
         actually contains a markdown table, use the deterministic markdown
         table parser as a safety net so structured tables still surface.

    Returns ``(emitted_events, replacement_content)``. Empty events list
    means caller should forward the original content unchanged.

    When primitives are emitted:
      * the primary primitive lands on the canvas (``placement: "canvas"``)
        and is persisted into the ``visualization`` table for replay,
      * follow-up quickActions are emitted in chat (``placement: "chat"``),
      * the chat content is replaced with the classifier's lead-in so the
        assistant's framing remains in the chat thread.
    """
    emitted: List[str] = []

    # Step 1: cheap pre-filter.
    if not has_structure_markers(content_str):
        return emitted, content_str

    journey_id = _extract_journey_id_from_state_or_event(state, event_data)

    # Step 2: LLM classifier.
    classified: dict | None = None
    try:
        classified = await classify_and_build_canvas_ui(content_str)
    except Exception:
        logger.exception("canvas_intent: classifier call failed")
        classified = None

    if classified and classified.get("ui"):
        ui_payload = classified["ui"]
        lead_in = classified.get("lead_in") or ""
        quick_actions = classified.get("quick_actions") or []
        return _emit_canvas_primitive(
            emitted=emitted,
            ui_payload=ui_payload,
            quick_actions=quick_actions,
            lead_in=lead_in,
            journey_id=journey_id,
            context=context,
            state=state,
            raw_source={
                "source": "content_classifier_llm",
                "kind": classified.get("kind"),
                "content": content_str,
            },
        )

    # Step 3: deterministic markdown-table fallback when the classifier
    # didn't return anything but the content is clearly tabular.
    try:
        split = split_markdown_table(content_str)
    except Exception:
        logger.exception("canvas_intent: split_markdown_table failed")
        return emitted, content_str
    if split is None:
        return emitted, content_str

    try:
        table_ui = build_table_view({"columns": split.columns, "rows": split.rows})
    except Exception:
        logger.exception("canvas_intent: build_table_view failed")
        return emitted, content_str

    # Best-effort LLM quickActions; fall back to deterministic primary-column derivation.
    qa_items: list[dict[str, str]] = []
    try:
        qa_items = await generate_quick_actions_via_llm(
            lead_in=split.before,
            trailer=split.after,
            columns=split.columns,
            rows=split.rows,
        )
    except Exception:
        logger.exception("canvas_intent: quickActions LLM failed")
    if not qa_items:
        qa_items = derive_quick_actions(split)

    return _emit_canvas_primitive(
        emitted=emitted,
        ui_payload=table_ui,
        quick_actions=qa_items,
        lead_in=split.before,
        journey_id=journey_id,
        context=context,
        state=state,
        raw_source={
            "source": "content_markdown_table_fallback",
            "before": split.before,
            "after": split.after,
        },
    )


def _emit_canvas_primitive(
    *,
    emitted: List[str],
    ui_payload: dict,
    quick_actions: list[dict[str, str]],
    lead_in: str,
    journey_id: Any,
    context: Dict[str, Any],
    state: Dict[str, Any],
    raw_source: dict,
) -> Tuple[List[str], str]:
    """Persist + emit a canvas-placed primitive and chat-placed quickActions."""
    try:
        primitive_serialized = json.dumps(ui_payload, ensure_ascii=False, separators=(",", ":"))
    except Exception:
        logger.exception("canvas_intent: primitive serialization failed")
        return emitted, lead_in

    if journey_id:
        try:
            from sqlmodel import Session  # noqa: PLC0415

            from app.db.engine import engine  # noqa: PLC0415
            from app.services.visualization_service import (  # noqa: PLC0415
                VisualizationService,
            )

            with Session(engine) as session:
                VisualizationService(session).save_mcp_ui_visualization(
                    ui_payload=ui_payload,
                    raw_event=raw_source,
                    journey_id=journey_id,
                )
        except Exception:
            logger.exception("canvas_intent: persist failed")

    emitted.append(
        _make_sse(
            {
                "type": "mcp-ui",
                "placement": "canvas",
                "content": primitive_serialized,
                "workflow_id": str(journey_id) if journey_id else None,
            }
        )
    )

    if quick_actions:
        try:
            qa_ui = build_quick_actions({"items": quick_actions})
            qa_serialized = json.dumps(qa_ui, ensure_ascii=False, separators=(",", ":"))
            emitted.append(
                _make_sse(
                    {
                        "type": "mcp-ui",
                        "placement": "chat",
                        "content": qa_serialized,
                    }
                )
            )
            # Defer persistence: write the row AFTER the assistant chat
            # message is logged at journey finalization so it sorts below
            # the assistant text on history hydration.
            _stash_deferred_chat_mcp_ui(state, qa_serialized, "quick_actions")
        except Exception:
            logger.exception("canvas_intent: quickActions emit failed")

    return emitted, lead_in


def _stash_deferred_chat_mcp_ui(
    state: Dict[str, Any], mcp_ui_json: str, message_type: str
) -> None:
    """Buffer a chat-placed mcp-ui payload for post-assistant-message persistence."""
    if not isinstance(state, dict):
        return
    deferred = state.get("deferred_chat_mcp_ui")
    if not isinstance(deferred, list):
        deferred = []
        state["deferred_chat_mcp_ui"] = deferred
    deferred.append({"mcp_ui": mcp_ui_json, "message_type": message_type})


def flush_deferred_chat_mcp_ui(
    state: Dict[str, Any],
    *,
    chat_id: Any,
    project_id: Any,
    tenant_id: str,
    user_id: str,
) -> None:
    """Persist any buffered chat-placed mcp-ui rows after the assistant
    chat message has been logged. Called from chat_service finalization."""
    if not isinstance(state, dict):
        return
    deferred = state.get("deferred_chat_mcp_ui")
    if not isinstance(deferred, list) or not deferred:
        return
    state["deferred_chat_mcp_ui"] = []
    for item in deferred:
        try:
            log_conversation_message(
                chat_id=_to_uuid(chat_id) or chat_id,
                project_id=project_id,
                tenant_id=str(tenant_id),
                user_id=str(user_id),
                message="",
                raw_message=item.get("mcp_ui") or "",
                role="assistant",
                message_type=item.get("message_type") or "mcp_ui",
                mcp_ui=item.get("mcp_ui") or "",
            )
        except Exception:
            logger.exception("flush_deferred_chat_mcp_ui: persist failed")


async def handle_step_completed_visualization(
    event_data: Dict[str, Any],
    state: Dict,
    context: Dict,
    event_name: str | None = None,
) -> Tuple[List[str], Dict]:
    events: List[str] = []
    emitted_completion_event = False
    event_data = await handle_tool_response(event_data)
    # Persist status and capture step_uuid/step_title from the matched draft step (DB lookup)
    _db_step_uuid, _db_step_title = _persist_step_execution_status(
        event_type=event_name or event_data.get("type") or event_data.get("event"),
        event_data=event_data,
        state=state,
        context=context,
        status="completed",
    )
    visualization_output = event_data.get("output")
    logger.debug("handle_step_completed_visualization called for step_id=%s", event_data.get("step_id"))
    if visualization_output and isinstance(visualization_output, str):
        log_fn = context.get("log_conversation_message")
        save_vis = context.get("save_visualization_for_step")
        try:
            message_id = None
            if callable(log_fn):
                message_id = log_fn(
                    chat_id=context.get("chat_id"),
                    project_id=context.get("project_id"),
                    tenant_id=context.get("tenant_id"),
                    user_id=context.get("user_id"),
                    message=visualization_output,
                    raw_message=json.dumps(event_data),
                    role="Assistant",
                    message_type="visualization",
                    model_used=context.get("model_used"),
                    minio_bucket_name=context.get("minio_bucket_name"),
                    document_path=context.get("document_path"),
                )

            # delegate saving to visualization helper if available
            # Attempt to save visualization even if message_id is missing; Visualization helper tolerates None
            if callable(save_vis):
                try:
                    logger.debug("Saving visualization: message_id=%s project_id=%s step=%s", message_id, context.get("project_id"), event_data.get("step_id"))
                    # helper returns (saved_flag, uuid_step)
                    # pass the active chat_id from context so the helper can find the correct draft
                    res = await save_vis(message_id=message_id, project_id=context.get("project_id"), event_data=event_data, chat_id=context.get("chat_id"), preferred_language=context.get("preferred_language"))
                    saved_flag = False
                    uuid_step = None
                    if isinstance(res, (list, tuple)) and len(res) >= 2:
                        saved_flag, uuid_step = res[0], res[1]
                    elif isinstance(res, bool):
                        saved_flag = res
                    elif isinstance(res, dict):
                        # try common keys
                        saved_flag = bool(res.get("saved") or res.get("saved_flag") or res.get("ok"))
                        uuid_step = res.get("uuid_step") or res.get("step_uuid") or res.get("id")
                    else:
                        # best-effort: treat truthy return as saved
                        try:
                            saved_flag = bool(res)
                        except Exception:
                            saved_flag = False
                    logger.debug("save_visualization_for_step returned saved=%s uuid_step=%s (raw=%r)", saved_flag, uuid_step, res)

                    # --- AMS Ticket Details mcp-ui visualization (no SSE emission) ---
                    _step_name = (event_data.get("stepName") or event_data.get("step_name") or "").strip()
                    if uuid_step is not None and _step_name.lower().startswith("collect ticket details"):
                        try:
                            from app.services.ticket_step_ui_service import (
                                build_ticket_step_mcp_ui,  # noqa: PLC0415
                            )
                            await build_ticket_step_mcp_ui(
                                event_data=event_data,
                                step_id=uuid_step,
                                journey_id=_extract_journey_id_from_state_or_event(state, event_data),
                                message_id=str(message_id) if message_id is not None else None,
                            )
                        except Exception:
                            logger.exception("Failed to build/save AMS ticket details mcp-ui visualization")

                    if saved_flag:
                        try:
                            # prefer explicit event type if present (e.g., "Step: 5_completed")
                            resolved_event_name = event_name or event_data.get("type") or event_data.get("event") or f"{event_data.get('step_id')}_completed"
                            # use uuid_step from visualization helper if available, else fall back to DB lookup result
                            final_step_uuid = str(uuid_step) if uuid_step is not None else _db_step_uuid
                            created_event = {
                                "type": "system_generated",
                                "metadata": {
                                    "event": resolved_event_name,
                                    "message_id": str(message_id),
                                    "step_uuid": final_step_uuid,
                                    "step_id": event_data.get("step_id"),
                                    "step_title": _db_step_title,
                                    "message": f"Step {event_data.get('step_id')} completed",
                                },
                            }
                            events.append(_make_sse(created_event))
                            emitted_completion_event = True
                        except Exception:
                            logger.exception("Failed to create SSE for step visualization")
                    else:
                        logger.debug("Visualization helper did not save output for message_id=%s", message_id)
                except Exception:
                    logger.exception("Failed to save visualization for step")
        except Exception:
            logger.exception("Error handling step completed visualization")

    if not emitted_completion_event:
        try:
            step_event = event_name or event_data.get("event") or event_data.get("type")
            step_identifier = event_data.get("step_id") or _extract_step_identifier(step_event, event_data)
            events.append(
                _make_sse(
                    {
                        "type": "system_generated",
                        "metadata": {
                            "event": step_event,
                            "step_id": step_identifier,
                            "step_uuid": _db_step_uuid,
                            "step_title": _db_step_title,
                            "message": f"{step_identifier} completed",
                        },
                    }
                )
            )
        except Exception:
            logger.exception("Failed to emit generic step completion event")

    return events, state


def handle_step_started(
    event_data: Dict[str, Any],
    state: Dict,
    context: Dict,
    event_name: str | None = None,
) -> Tuple[List[str], Dict]:
    """Handle a Step:*_started event and forward a lightweight SSE to the frontend.

    This will emit a `step_started` SSE event with the step identifier and any
    message content so the UI can react to the start of a step.
    """
    events: List[str] = []
    try:
        step_event = event_name or event_data.get("event") or event_data.get("type")
        step_identifier = event_data.get("step_id") or _extract_step_identifier(step_event, event_data)

        # Persist status and get step_uuid/step_title from the matched draft step (DB lookup)
        step_uuid, step_title = _persist_step_execution_status(
            event_type=event_name or event_data.get("type") or event_data.get("event"),
            event_data=event_data,
            state=state,
            context=context,
            status="started",
        )

        sse_payload = {
            "type": "system_generated",
            "metadata": {
                "event": step_event,
                "content": f"{step_identifier} has started",
                "step_id": step_identifier,
                "step_uuid": step_uuid,
                "step_title": step_title,
            },
        }

        events.append(_make_sse(sse_payload))
        state["last_step_started"] = step_event
    except Exception:
        logger.exception("Error handling step started event")
    return events, state


def handle_step_failed(
    event_data: Dict[str, Any],
    state: Dict,
    context: Dict,
    event_name: str | None = None,
) -> Tuple[List[str], Dict]:
    events: List[str] = []
    try:
        step_event = event_name or event_data.get("event") or event_data.get("type")
        content = event_data.get("message") or event_data.get("content") or ""
        step_identifier = event_data.get("step_id") or _extract_step_identifier(step_event, event_data)

        # Persist status and get step_uuid/step_title from the matched draft step (DB lookup)
        step_uuid, step_title = _persist_step_execution_status(
            event_type=event_name or event_data.get("type") or event_data.get("event"),
            event_data=event_data,
            state=state,
            context=context,
            status="failed",
        )

        events.append(
            _make_sse(
                {
                    "type": "system_generated",
                    "metadata": {
                        "event": step_event,
                        "content": content,
                        "step_id": step_identifier,
                        "step_uuid": step_uuid,
                        "step_title": step_title,
                    },
                }
            )
        )
    except Exception:
        logger.exception("Error handling step failed event")
    return events, state


def handle_workflow_step_generation_complete(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle a workflow_step_generation_complete event from IH.

    Stores the event payload in streaming state so it can be attached to
    the assistant conversation record when the assistant response is persisted.
    """
    events: List[str] = []
    try:
        # Persist the event in-memory for later use by handleIHResponse
        state["workflow_step_generation_complete"] = event_data
        # Optionally emit a lightweight system event to the frontend
        system_evt = {"type": "system_generated", "metadata": {"event": "workflow_step_generation_complete", "total_steps": event_data.get("total_steps")}}
        events.append(_make_sse(system_evt))
    except Exception:
        logger.exception("Error handling workflow_step_generation_complete event")
    return events, state

def build_flow_json_from_execution_payload(exec_payload: Dict[str, Any]) -> Dict[str, Any]:
    """Build frontend-ready flow_json from an IH execution payload.

    Output shape matches the frontend contract with nested phases/subPhases/steps.
    Supports both legacy and new IH keys (e.g. ``stepName`` and ``step_name``).
    """
    matches = list(exec_payload.get("matches") or [])

    def _parse_numbered_label(label: Any, base: str) -> Tuple[int | None, str]:
        if not isinstance(label, str):
            return None, ""
        text = label.strip()
        if not text:
            return None, ""
        # Examples handled:
        # - "Phase 2: Strategy"
        # - "Sub Phase 1.1: Discovery"
        # - "Phase: 3 - Build"
        pattern = rf"\s*{base}\s*[:\s]*?(\d+)\s*(?:\.\s*(\d+))?\s*[:\-]?\s*(.*)"
        m = re.match(pattern, text, flags=re.IGNORECASE)
        if m:
            number = _to_int(m.group(1))
            name = (m.group(3) or "").strip()
            return number, name

        left, right = (text.split(":", 1) + [""])[:2]
        num_match = re.search(r"(\d+)", left)
        number = _to_int(num_match.group(1)) if num_match else None
        return number, right.strip() if right else ""

    def _parse_subphase_label(label: Any) -> Tuple[int | None, int | None, str]:
        """Parse subphase labels like 'Sub Phase 2.1: Discovery'.

        Returns (phase_num, subphase_num, title).
        """
        if not isinstance(label, str):
            return None, None, ""
        text = label.strip()
        if not text:
            return None, None, ""

        m = re.match(
            r"\s*Sub\s*Phase\s*[:\s]*?(\d+)\s*(?:\.\s*(\d+))?\s*[:\-]?\s*(.*)",
            text,
            flags=re.IGNORECASE,
        )
        if m:
            phase_num = _to_int(m.group(1))
            subphase_num = _to_int(m.group(2)) if m.group(2) is not None else None
            title = (m.group(3) or "").strip()
            return phase_num, subphase_num, title

        left, right = (text.split(":", 1) + [""])[:2]
        dotted = re.search(r"(\d+)\s*\.\s*(\d+)", left)
        if dotted:
            return _to_int(dotted.group(1)), _to_int(dotted.group(2)), right.strip() if right else ""

        nums = re.findall(r"(\d+)", left)
        if len(nums) >= 2:
            return _to_int(nums[0]), _to_int(nums[1]), right.strip() if right else ""
        if len(nums) == 1:
            return _to_int(nums[0]), None, right.strip() if right else ""
        return None, None, right.strip() if right else ""

    phases_map: Dict[str, Dict[str, Any]] = {}
    subphase_number_by_phase_and_title: Dict[str, Dict[str, int]] = {}
    next_subphase_number_by_phase: Dict[str, int] = {}
    step_id_by_reference: Dict[str, str] = {}
    pending_dependency_refs: List[Tuple[Dict[str, Any], List[Any]]] = []
    step_sequence_by_subphase: Dict[str, int] = {}

    for idx, match in enumerate(matches, start=1):
        if not isinstance(match, dict):
            continue

        step_number_str = match.get("stepNumber") or match.get("step_number") or ""
        ih_step_id = str(step_number_str).strip() if step_number_str is not None else ""
        step_order = None
        if isinstance(step_number_str, str) and step_number_str:
            try:
                parts = re.split(r"[: ]+", step_number_str)
                step_order = _to_int(parts[-1])
            except Exception:
                step_order = None
        if step_order is None:
            step_order = idx

        phase_num, phase_title = _parse_numbered_label(
            match.get("phase") or match.get("phase_name") or match.get("phaseName"),
            "Phase",
        )
        if phase_num is None:
            phase_num = 1
        if not phase_title:
            phase_title = f"Phase {phase_num}"

        raw_subphase_label = (
            match.get("SubPhase")
            or match.get("subPhase")
            or match.get("sub_phase")
            or match.get("subphase_name")
            or match.get("subphaseName")
        )
        subphase_phase_num, subphase_num, subphase_title = _parse_subphase_label(raw_subphase_label)
        if not subphase_title and isinstance(raw_subphase_label, str):
            subphase_title = raw_subphase_label.strip()
        if phase_num is None and subphase_phase_num is not None:
            phase_num = subphase_phase_num
        if phase_num is None:
            phase_num = 1
        phase_id = f"phase-{phase_num}"
        if subphase_num is None:
            normalized_subphase_title = subphase_title.casefold()
            if normalized_subphase_title:
                subphase_numbers = subphase_number_by_phase_and_title.setdefault(phase_id, {})
                subphase_num = subphase_numbers.get(normalized_subphase_title)
                if subphase_num is None:
                    subphase_num = next_subphase_number_by_phase.get(phase_id, 0) + 1
                    subphase_numbers[normalized_subphase_title] = subphase_num
                    next_subphase_number_by_phase[phase_id] = subphase_num
            else:
                subphase_num = 1
        if not subphase_title:
            subphase_title = f"Sub Phase {phase_num}.{subphase_num}"

        subphase_id = f"subphase-{phase_num}-{subphase_num}"

        # Extract phase and subphase descriptions from match
        phase_description = (
            match.get("phase_description")
            or match.get("phaseDescription")
            or match.get("PhaseDescription")
            or ""
        )
        sub_phase_description = (
            match.get("sub_phase_description")
            or match.get("subPhaseDescription")
            or match.get("SubPhaseDescription")
            or ""
        )

        phase_entry = phases_map.get(phase_id)
        if phase_entry is None:
            phase_entry = {
                "id": phase_id,
                "order": phase_num,
                "title": phase_title,
                "phaseIndex": phase_num,
                "description": phase_description,
                "subPhases": [],
                "_subphase_map": {},
            }
            phases_map[phase_id] = phase_entry
        else:
            # Update description if not yet set and current match provides one
            if not phase_entry.get("description") and phase_description:
                phase_entry["description"] = phase_description

        subphase_map = phase_entry["_subphase_map"]
        subphase_entry = subphase_map.get(subphase_id)
        if subphase_entry is None:
            subphase_entry = {
                "id": subphase_id,
                "parentPhaseId": phase_id,
                "title": subphase_title,
                "order": subphase_num,
                "description": sub_phase_description,
                "steps": [],
            }
            subphase_map[subphase_id] = subphase_entry
            phase_entry["subPhases"].append(subphase_entry)
        else:
            # Update description if not yet set and current match provides one
            if not subphase_entry.get("description") and sub_phase_description:
                subphase_entry["description"] = sub_phase_description

        step_title = (
            match.get("step_name")
            or match.get("stepName")
            or match.get("Step Name")
            or ""
        )

        subphase_step_sequence = step_sequence_by_subphase.get(subphase_id, 0) + 1
        step_sequence_by_subphase[subphase_id] = subphase_step_sequence
        step_id = str(uuid.uuid4())

        for ref in {
            str(step_number_str).strip(),
            f"Step: {step_order}",
            f"Step {step_order}",
        }:
            if ref:
                step_id_by_reference[ref] = step_id

        step = {
            "id": step_id,
            "order": subphase_step_sequence,
            "phaseId": phase_id,
            "subPhaseId": subphase_id,
            "step_id": f"Step: {step_order}",
            "ih_step_id": ih_step_id or f"Step: {step_order}",
            "title": step_title,
            "status": "pending",
            "stepType": "task",
            "step_description": match.get("step_description") or match.get("stepDescription") or "",
            "skills": [skill for skill in list(match.get("skills") or []) if isinstance(skill, str)],
            "justification": match.get("justification") if isinstance(match.get("justification"), str) else "",
            "toolMetadata": match.get("toolMetadata") if isinstance(match.get("toolMetadata"), dict) else {},
            "dependsOn": [],
            "isParallelizable": bool(match.get("isParallelizable", False)),
            "primaryAgent": match.get("primaryAgent") if isinstance(match.get("primaryAgent"), dict) else {"agentId": ""},
            "primaryScore": match.get("primaryScore") if isinstance(match.get("primaryScore"), (int, float)) else 0,
            "secondaryAgents": [
                agent
                for agent in list(match.get("secondaryAgents") or [])
                if isinstance(agent, dict)
            ],
        }
        subphase_entry["steps"].append(step)
        pending_dependency_refs.append((step, list(match.get("dependsOn") or [])))

    for step, dependency_refs in pending_dependency_refs:
        resolved_dependency_ids: List[str] = []
        for dependency_ref in dependency_refs:
            ref_text = str(dependency_ref or "").strip()
            if not ref_text:
                continue
            resolved_dependency_ids.append(step_id_by_reference.get(ref_text, ref_text))
        step["dependsOn"] = resolved_dependency_ids

    phases: List[Dict[str, Any]] = []
    for phase in sorted(phases_map.values(), key=lambda p: p.get("order") or 0):
        phase.pop("_subphase_map", None)
        phase["subPhases"] = sorted(
            list(phase.get("subPhases") or []),
            key=lambda sp: sp.get("order") or 0,
        )
        for subphase in phase["subPhases"]:
            subphase["steps"] = sorted(
                list(subphase.get("steps") or []),
                key=lambda st: st.get("order") or 0,
            )
        phases.append(phase)

    workflow_title = str(exec_payload.get("strategy") or "").strip() or "Workflow"

    # Renumber phases/subphases/steps contiguously so IH-supplied numbers with
    # gaps (e.g. a skipped phase) are normalized before persistence.
    return normalize_flow_indexing({
        "$schema": "workflow-definition-v2.5",
        "version": "2.5",
        "workflow": {
            "id": f"workflow-{str(uuid.uuid4())}",
            "title": workflow_title,
            "description": "",
        },
        "phases": phases,
        "execution": {
            "status": "idle",
            "progress": {
                "percentage": 0,
                "success": 0,
                "failed": 0,
                "warning": 0,
                "timeElapsed": "00:00",
            },
        },
    })


def handle_ask_mode_context(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Store ask_mode_context metadata in state for later use at stream finalization.

    The canvas mcp-ui event is NOT emitted here — it is emitted at stream end using
    the assembled IH *content* text so the canvas shows the full IH response as
    Markdown rather than structured entity data.

    Stored for both entity-found and AI-generated paths (entities may be empty when
    answer_source == 'ai_generated', i.e. user clicked Yes on the inputForm).
    """
    try:
        # Always store — handles entity-found AND ai_generated paths
        state["ask_mode_context_data"] = event_data
    except Exception:
        logger.exception("handle_ask_mode_context: failed to store event data")

    return [], state


async def generate_ask_mode_output(
    user_question: str,
    ih_content: str,
    model: str | None = None,
    ask_mode_context_data: Dict[str, Any] | None = None,
    project_already_exists: bool = False,
    skip_canvas: bool = False,
    preferred_language: str | None = None,
) -> AsyncIterator[tuple[str, str]]:
    """Stream ask-mode output using two parallel LLM calls.

    - Chat call: small prompt, streams tokens immediately as they arrive
    - Canvas call: full structured document, runs in parallel as a background task

    Yields:
      ("chat", chunk)          — chat tokens streamed to UI as generated (~5s)
      ("canvas", full_md)      — canvas document once complete (~12s, runs in parallel)
      ("project_init", text)   — project-save intent detected; caller should emit project_init_response SSE
    """
    import asyncio

    from app.core.llm_client import LLMClient  # local import avoids circular deps

    # Short-circuit: if the user's message is a project-save intent, emit a canned
    # acknowledgement + signal the caller to open the project config panel.
    if await _is_project_save_intent_llm(user_question):
        canned = _PROJECT_ALREADY_EXISTS_CANNED_RESPONSE if project_already_exists else _PROJECT_SAVE_CANNED_RESPONSE
        yield "project_init", canned
        return

    _lang_instruction = (
        f" Always respond in {preferred_language}. All output must be written entirely in {preferred_language}."
        if preferred_language and preferred_language.upper() != "EN"
        else ""
    )
    system_prompt = (
        "You are a business intelligence assistant for Accenture's sales and advisory teams. "
        f"You present Accenture capabilities clearly, professionally, and concisely.{_lang_instruction}"
    )

    chat_prompt = f"""Given the user's question and the retrieved information, write a short chat response only.

USER QUESTION:
{user_question}

RETRIEVED INFORMATION:
{ih_content}

---

CRITICAL LANGUAGE RULE: Respond in the SAME language as the USER QUESTION above. If the user asked in French, reply in French. If in Japanese, reply in Japanese. Use the language-appropriate affirmation or negation as the first word of your answer (do not use English 'Yes'/'No' if the question is not in English). The follow-up questions and their introductory label must also be in the user's language.

Reply with the chat response only, no section headers:
Line 1-2: Start with an affirmation or negation in the user's language, give a concise 1-2 sentence answer using specific names and terms from the content.
Line 3: A blank line, then a brief intro label inviting follow-up questions (written in the same language as the USER QUESTION).
Lines 4+: A numbered list of short follow-up questions (max 10 words each) in the same language as the USER QUESTION. Generate only genuinely relevant questions — minimum 1, maximum 4.
Do NOT mention any canvas, panel, or document.
Do NOT include internal project IDs or technical codes (e.g. PR_123456_78 or any PR_ prefixed identifier) in your response."""

    canvas_prompt = f"""Given the retrieved information below, produce a comprehensive structured Markdown document.

RETRIEVED INFORMATION:
{ih_content}

---

CRITICAL LANGUAGE RULE: Produce the entire document in the same language as the RETRIEVED INFORMATION above. Do not translate the content into English if the information is not in English.

Output a rich Markdown document with:
- Main title (#)
- Overview, Key Positioning, What [topic] Supports, Related Platforms/Assets, Ecosystem Context, Additional Information
- Use ## for sections, --- as dividers, bullet points, and bold for key terms.
Extract all relevant detail from the retrieved information."""

    _canvas_hint_keywords = ("canvas", "markdown panel", "i've added", "i have added", "added more details")

    client = LLMClient()

    # Start canvas generation immediately as a background task (skipped for
    # project confirmation messages which need no canvas document).
    canvas_task = None
    if not skip_canvas:
        async def _generate_canvas() -> str:
            try:
                result = await client.complete(
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": canvas_prompt},
                    ]
                )
                return (result or "").strip() or ih_content.strip()
            except Exception:
                logger.exception("generate_ask_mode_output: canvas generation failed")
                return ih_content.strip()

        canvas_task = asyncio.create_task(_generate_canvas())

    # Stream chat response immediately while canvas generates in parallel
    # Regex used to scrub any project IDs that slip through to the LLM output.
    _proj_id_re = re.compile(r"\bPR_[A-Za-z0-9_]+\b")
    streamed_chat_parts: List[str] = []
    try:
        async for chunk in client.stream_complete(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": chat_prompt},
            ]
        ):
            if not any(kw in chunk.lower().replace("'", "'") for kw in _canvas_hint_keywords):
                chunk = _proj_id_re.sub("", chunk)
                streamed_chat_parts.append(chunk)
                yield "chat", chunk

        links_block = _build_ask_mode_links_markdown(
            ih_content=ih_content,
            ask_mode_context_data=ask_mode_context_data,
            user_question=user_question,
            exclude_text="".join(streamed_chat_parts),
        )
        if links_block:
            yield "link", links_block
    except Exception:
        logger.exception("generate_ask_mode_output: chat streaming failed, falling back")
        fallback_state: Dict[str, Any] = {}
        if isinstance(ask_mode_context_data, dict):
            fallback_state["ask_mode_context_data"] = ask_mode_context_data
        yield "chat", condense_ask_mode_chat_response(ih_content, fallback_state)

    if skip_canvas:
        return

    # Chat done — notify UI that canvas is still being prepared
    yield "status", "Generating Canvas"

    # Await canvas — likely already done since chat finishes faster than canvas
    try:
        canvas_md = await canvas_task
    except Exception:
        logger.exception("generate_ask_mode_output: canvas task failed")
        canvas_md = ih_content.strip()

    yield "canvas", canvas_md
def _extract_heading_title(md: str) -> str:
    """Return text of the first # or ## heading in the markdown, stripped of hashes."""
    for line in md.split("\n"):
        stripped = line.strip()
        if stripped.startswith("#"):
            return stripped.lstrip("#").strip()
    return ""


def _build_ask_mode_icon_url(icon_relative_path: str) -> str:
    quoted_rel = quote(icon_relative_path, safe="/")
    return f"{_ASK_MODE_ICON_BASE_PATH}/{quoted_rel}"


def _select_ask_mode_icon_for_heading(heading_text: str) -> str | None:
    normalized = heading_text.strip().lower()
    for pattern, icon_rel_path in _ASK_MODE_SECTION_ICON_MAP:
        if pattern.search(normalized):
            return icon_rel_path
    return None


def _inject_icons_into_ask_mode_markdown(canvas_markdown: str) -> str:
    """Add section icons to ask-mode markdown headings when a keyword match is found."""
    if not canvas_markdown or "## " not in canvas_markdown:
        return canvas_markdown

    updated_lines: list[str] = []
    changed = False
    has_trailing_newline = canvas_markdown.endswith("\n")

    for line in canvas_markdown.splitlines():
        stripped = line.lstrip()
        if not stripped.startswith("## "):
            updated_lines.append(line)
            continue

        heading_text = stripped[3:].strip()
        heading_text_lower = heading_text.lower()
        if not heading_text or "<img" in heading_text_lower or "<svg" in heading_text_lower:
            updated_lines.append(line)
            continue

        icon_rel_path = _select_ask_mode_icon_for_heading(heading_text)
        if not icon_rel_path:
            updated_lines.append(line)
            continue

        leading_ws = line[: len(line) - len(stripped)]
        icon_url = _build_ask_mode_icon_url(icon_rel_path)
        icon_html = (
            f'<img src="{icon_url}" alt="" width="16" height="16" class="markdown-heading-icon" />'
        )
        updated_lines.append(f"{leading_ws}## {icon_html}{heading_text}")
        changed = True

    if not changed:
        return canvas_markdown

    rendered = "\n".join(updated_lines)
    if has_trailing_newline:
        rendered += "\n"
    return rendered


def build_ask_mode_canvas_sse(canvas_markdown: str, state: Dict) -> str | None:
    """Wrap a canvas Markdown string into a mcp-ui SSE event for the Canvas panel."""
    try:
        md = canvas_markdown.strip()
        if not md:
            return None
        md = _inject_icons_into_ask_mode_markdown(md)  # applied here so icons are added regardless of markdown source
        # Prefer the first markdown heading as the title; fall back to subject extraction
        title = _extract_heading_title(md) or _extract_canvas_subject(_extract_first_sentence(md)) or "Details"
        payload = json.dumps({
            "responseType": "ui",
            "uiKind": "mdRenderer",
            "title": title,
            "data": {"markdown": md},
        })
        # Persist the payload so chat_service saves it to the mcp_ui DB column,
        # allowing the canvas to be restored on page refresh via session history.
        state["mcp_ui_content"] = payload
        return _make_sse({"type": "mcp-ui", "content": payload})
    except Exception:
        logger.exception("build_ask_mode_canvas_sse: failed")
        return None


def _extract_first_sentence(text: str) -> str:
    """Return the first meaningful sentence (skips blank lines, headings, and list items)."""
    for line in text.split("\n"):
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("-") or line.startswith("*"):
            continue
        match = re.search(r"(?<=[.!?])(?:\s|$)", line)
        if match:
            return line[: match.start() + 1].strip()
        return line
    return text.strip()[:300]


def _extract_last_question(text: str) -> str | None:
    """Return the last sentence ending with '?' from *text*, or None if not found."""
    for line in reversed(text.split("\n")):
        line = line.strip()
        if line.endswith("?"):
            return line
    for sentence in reversed(re.split(r"(?<=[.!?])\s+", text.strip())):
        s = sentence.strip()
        if s.endswith("?"):
            return s
    return None


def _extract_first_url_from_content(text: str) -> tuple[str, str] | tuple[None, None]:
    """Find the first HTTP URL embedded in the IH content text.

    Tries to derive a human-friendly label from the same line or the preceding line
    (e.g. '**Demo Video:**' → 'Demo Video').
    Returns (label, url) or (None, None).
    """
    _URL_RE = re.compile(r"https?://\S+")
    _LABEL_CLEAN = re.compile(r"[\*\#\-\[\]]")

    lines = text.split("\n")
    prev_non_empty = ""
    for line in lines:
        stripped = line.strip()
        url_match = _URL_RE.search(stripped)
        if not url_match:
            if stripped:
                prev_non_empty = stripped
            continue

        url = url_match.group(0).rstrip(".,)")

        # Label from text before the URL on the same line (e.g. "- Product Page: https://...")
        before = stripped[: url_match.start()].strip()
        before = _LABEL_CLEAN.sub("", before).strip().rstrip(":").strip()

        # Fallback: label from the previous non-empty line (e.g. "**Demo Video:**")
        if not before and prev_non_empty:
            before = _LABEL_CLEAN.sub("", prev_non_empty).strip().rstrip(":").strip()

        label = before if before else "View Resource"
        return label, url

    return None, None


def _extract_canvas_subject(first_sentence: str) -> str:
    """Pull the main topic phrase from the yes/no sentence for the canvas hint line."""
    s = re.sub(
        r"^(Based on (the )?(retrieved )?information[,.]?\s*)", "", first_sentence, flags=re.IGNORECASE
    )
    s = re.sub(r"^(yes|no)[,.]?\s*", "", s, flags=re.IGNORECASE).strip()

    _STOP_VERBS = re.compile(
        r"\b(has|have|does|is|are|was|were|can|will|would|don'?t|doesn'?t|had|could)\b",
        re.IGNORECASE,
    )
    match = _STOP_VERBS.search(s)
    if match and match.start() > 4:
        subject = s[: match.start()].strip().rstrip(",")
        if subject:
            return subject

    words = s.split()[:5]
    return " ".join(words).rstrip(".,") if words else ""


def _url_label_from_url(url: str) -> str:
    try:
        normalized = str(url or "").strip()
        if normalized.lower().startswith(("http://", "https://")):
            remainder = normalized.split("://", 1)[1]
            host = remainder.split("/", 1)[0].strip().rstrip(".,)")
            if host:
                return host
    except Exception:
        pass
    return "View Resource"


def _is_fallback_host_label(label: str, url: str) -> bool:
    normalized_label = str(label or "").strip().lower()
    fallback_host = _url_label_from_url(url).strip().lower()
    return bool(normalized_label) and normalized_label == fallback_host


def _extract_links_from_ih_text(text: str) -> List[Tuple[str, str]]:
    """Extract markdown links and plain URLs from IH text, preserving first-seen order."""
    if not isinstance(text, str) or not text.strip():
        return []

    links: List[Tuple[str, str]] = []
    seen: set[str] = set()

    def _clean_url(value: str) -> str:
        return value.strip().rstrip(".,)")

    def _add_link(label: str, url: str) -> None:
        clean_url = _clean_url(url)
        if not clean_url.lower().startswith(("http://", "https://")):
            return
        key = clean_url.lower()
        if key in seen:
            return
        clean_label = label.strip() if _is_meaningful_label(label) else _url_label_from_url(clean_url)
        links.append((clean_label, clean_url))
        seen.add(key)

    index = 0
    text_length = len(text)
    while index < text_length:
        open_bracket = text.find("[", index)
        http_pos = text.find("http://", index)
        https_pos = text.find("https://", index)
        url_pos_candidates = [pos for pos in (http_pos, https_pos) if pos >= 0]
        next_url_pos = min(url_pos_candidates) if url_pos_candidates else -1

        if open_bracket < 0 and next_url_pos < 0:
            break

        if next_url_pos >= 0 and (open_bracket < 0 or next_url_pos < open_bracket):
            url_end = next_url_pos
            while url_end < text_length and not text[url_end].isspace():
                url_end += 1
            _add_link("", text[next_url_pos:url_end])
            index = url_end
            continue

        close_bracket = text.find("]", open_bracket + 1)
        if close_bracket >= 0 and close_bracket + 1 < text_length and text[close_bracket + 1] == "(":
            url_start = close_bracket + 2
            url_end = text.find(")", url_start)
            if url_end >= 0:
                _add_link(text[open_bracket + 1 : close_bracket], text[url_start:url_end])
                index = url_end + 1
                continue

        index = open_bracket + 1

    return links


# ---------------------------------------------------------------------------
# Link relevance ranking helpers
# ---------------------------------------------------------------------------

_LINK_TYPE_SCORE: Dict[str, float] = {
    "deep_link": 3.0,
    "demo_videos": 2.0,
    "microsite": 2.0,
    "direct": 1.0,
    "product_roadmap": 1.0,
    "additional_docs": 0.0,
    "ih_text": 2.0,  # URL cited directly inside the IH chat response
}


def _is_meaningful_label(label: str) -> bool:
    """Return True only if *label* contains at least one alphanumeric character."""
    return any(c.isalnum() for c in str(label or ""))


def _query_relevance_score(user_question: str, label: str, entity_name: str) -> float:
    """Return 0–2 based on word overlap between *user_question* and label/entity name.

    Uses a simple linear character-class split — no regex backtracking risk.
    """
    if not user_question.strip():
        return 0.0

    def _words(text: str) -> set:
        result: set = set()
        for word in text.lower().split():
            clean = "".join(c for c in word if c.isalnum())
            if clean:
                result.add(clean)
        return result

    query_words = _words(user_question)
    candidate_words = _words(label + " " + entity_name)
    if not query_words or not candidate_words:
        return 0.0
    overlap = len(query_words & candidate_words)
    return min(2.0, overlap / len(query_words) * 2.0)


def _rank_ask_mode_links(
    candidates: List[Dict[str, Any]],
    ih_content: str,
    user_question: str,
    max_links: int = 3,
) -> List[Tuple[str, str]]:
    """Score every link candidate and return the top *max_links* as (label, url) pairs.

    Scoring (max ~9):
      +3    IH citation     — URL already appears in the IH chat response text (exact match)
      +0–3  Link type       — deep_link > demo_videos/microsite > direct/roadmap > docs
      +0–2  Confidence      — entity.confidence / 100 × 2  (IH's own RAG score)
      +0–2  Query relevance — word overlap between user question and label + entity name

    Ties are broken by original insertion order so context links are preferred over
    plain IH-text links when scores are equal.
    """
    # Extract all URLs from IH content for exact matching (no substring false positives)
    ih_urls: set = {url.lower() for _, url in _extract_links_from_ih_text(ih_content)}

    scored: List[Tuple[float, int, str, str]] = []  # (score, order, label, url)
    seen_urls: set = set()

    for order, candidate in enumerate(candidates):
        url = str(candidate.get("url") or "").strip()
        if not url:
            continue
        url_key = url.lower()
        if url_key in seen_urls:
            continue
        seen_urls.add(url_key)

        label = str(candidate.get("label") or "").strip()
        if not _is_meaningful_label(label):
            label = _url_label_from_url(url)

        link_type = str(candidate.get("link_type") or "direct").strip().lower()
        entity_confidence = float(candidate.get("entity_confidence") or 0.0)
        entity_name = str(candidate.get("entity_name") or "").strip()

        ih_bonus = 3.0 if url_key in ih_urls else 0.0
        type_score = _LINK_TYPE_SCORE.get(link_type, 0.0)
        confidence_score = min(2.0, entity_confidence / 100.0 * 2.0)
        relevance_score = _query_relevance_score(user_question, label, entity_name)

        total = ih_bonus + type_score + confidence_score + relevance_score
        scored.append((total, order, label, url))

    # Descending by score; stable tie-break by original insertion order
    scored.sort(key=lambda x: (-x[0], x[1]))
    return [(label, url) for _, _, label, url in scored[:max_links]]


def _extract_links_from_ask_mode_context(
    ask_mode_context_data: Dict[str, Any] | None,
) -> List[Dict[str, Any]]:
    """Extract link components from the ask_mode_context event payload.

    Returns a list of candidate dicts carrying the metadata needed for ranking:
    ``label``, ``url``, ``link_type``, ``entity_confidence``, ``entity_name``.
    """
    if not isinstance(ask_mode_context_data, dict):
        return []

    root = ask_mode_context_data.get("data")
    if not isinstance(root, dict):
        root = ask_mode_context_data

    entities = root.get("entities")
    if not isinstance(entities, list):
        return []

    results: List[Dict[str, Any]] = []
    seen: set = set()
    for entity in entities:
        if not isinstance(entity, dict):
            continue
        entity_name = str(entity.get("name") or "").strip()
        entity_confidence = float(entity.get("confidence") or 0.0)
        components = entity.get("components")
        if not isinstance(components, list):
            continue
        for component in components:
            if not isinstance(component, dict):
                continue
            if str(component.get("type") or "").strip().lower() != "link":
                continue
            url = str(component.get("url") or "").strip().rstrip(".,)")
            if not url.lower().startswith(("http://", "https://")):
                continue
            key = url.lower()
            if key in seen:
                continue
            seen.add(key)
            label = str(component.get("label") or "").strip() or _url_label_from_url(url)
            asset_name = str(component.get("asset") or "").strip()
            if asset_name and label.strip().lower() in {
                "kx document",
                "demo video",
                "microsite",
                "product roadmap",
                "additional docs",
                "view in console",
            }:
                label = f"{label} ({asset_name})"
            link_type = str(component.get("link_type") or "direct").strip().lower()
            results.append(
                {
                    "label": label,
                    "url": url,
                    "link_type": link_type,
                    "entity_confidence": entity_confidence,
                    "entity_name": entity_name,
                }
            )

    return results


def _build_ask_mode_links_markdown(
    ih_content: str,
    ask_mode_context_data: Dict[str, Any] | None = None,
    *,
    user_question: str = "",
    exclude_text: str = "",
    max_links: int = 3,
) -> str:
    """Build a relevance-ranked markdown links block for ask-mode chat (top 3 by default).

    Candidates are gathered from two sources — ask_mode_context entity components
    (which carry link_type, entity confidence and name) and plain/markdown URLs found
    directly inside the IH chat response text.  The ranker then scores every candidate
    on four signals and returns the *max_links* highest-scoring ones:

    1. IH citation bonus (+3): URL already visible in the IH text
    2. Link-type priority (+0–3): deep_link > demo/microsite > direct/roadmap > docs
    3. Entity confidence (+0–2): IH's own RAG confidence score, normalised to 0–2
    4. Query relevance (+0–2): word overlap between user question and label/entity name
    """
    candidates: List[Dict[str, Any]] = []

    # 1. Context links — carry full metadata for ranking
    candidates.extend(_extract_links_from_ask_mode_context(ask_mode_context_data))

    # 2. IH-text links — IH cited them inline; they get the ih_bonus signal in the ranker
    context_urls = {c["url"].lower() for c in candidates}
    for label, url in _extract_links_from_ih_text(ih_content):
        if url.lower() not in context_urls:
            candidates.append(
                {
                    "label": label,
                    "url": url,
                    "link_type": "ih_text",
                    "entity_confidence": 0.0,
                    "entity_name": "",
                }
            )

    if not candidates:
        return ""

    original_candidates = list(candidates)

    # Filter URLs that already appear in the streamed chat text
    lowered_exclude = str(exclude_text or "").lower()
    if lowered_exclude:
        candidates = [c for c in candidates if str(c.get("url") or "").lower() not in lowered_exclude]

    ranked = _rank_ask_mode_links(
        candidates=candidates,
        ih_content=ih_content,
        user_question=user_question,
        max_links=max_links,
    )

    # If chat-text exclusion removed every link, fall back to original candidates
    # so the UI still receives a link event when IH provided valid URLs.
    if not ranked and lowered_exclude:
        ranked = _rank_ask_mode_links(
            candidates=original_candidates,
            ih_content=ih_content,
            user_question=user_question,
            max_links=max_links,
        )

    if not ranked:
        return ""

    lines: List[str] = []
    for idx, (label, url) in enumerate(ranked):
        prefix = "" if idx == 0 else "- "
        lines.append(f"{prefix}[{label}]({url})")
    return "\n".join(lines)


def condense_ask_mode_chat_response(full_response: str, state: Dict) -> str:
    """Condense the verbose IH chat response to a short Markdown summary for the chat box.

    Built entirely from the IH content text — no ask_mode_context entity data used.

    Structure (all lines are dynamic):
      1. Yes/no answer  — first sentence of the IH response
      2. Main link      — first URL found in the IH text (skipped if none)
      3. Canvas hint    — references the subject extracted from line 1
      4. Follow-up      — last question sentence from the IH response (skipped if none)
    """
    try:
        lines: List[str] = []

        # 1 — yes/no answer (first meaningful sentence)
        first_sentence = _extract_first_sentence(full_response)
        lines.append(first_sentence)

        # 2 — links from IH content and ask_mode_context (if present)
        links_block = _build_ask_mode_links_markdown(
            ih_content=full_response,
            ask_mode_context_data=(state or {}).get("ask_mode_context_data") if isinstance(state, dict) else None,
            exclude_text="",
        )
        if links_block:
            lines.append(links_block)

        # 3 — last question from the IH content (already in the user's language)
        last_question = _extract_last_question(full_response)
        if last_question:
            lines.append(last_question)

        return "\n\n".join(lines)
    except Exception:
        logger.exception("condense_ask_mode_chat_response: failed, returning original")
        return full_response


def handle_agent_activity(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Forward IH ``agent_activity`` to the client as ``system_generated`` (same shape as other system events)."""
    events: List[str] = []
    try:
        data = event_data.get("data") if isinstance(event_data.get("data"), dict) else {}
        msg = str(event_data.get("eventMessage") or "").strip()
        metadata: Dict[str, Any] = {
            "event": "agent_activity",
            "message": msg or "Agent activity",
        }
        est = event_data.get("eventStatus")
        if est is not None:
            metadata["eventStatus"] = est
        en = event_data.get("eventName")
        if isinstance(en, str) and en.strip():
            metadata["eventName"] = en.strip()
        if isinstance(data, dict):
            for k, v in data.items():
                if v is not None:
                    metadata[k] = v
        # IH also sends these at top level after payload merge (flat protocol).
        for k in ("workflow_id", "timestamp", "status", "total_steps"):
            v = event_data.get(k)
            if v is not None:
                metadata.setdefault(k, v)

        _should_mark_approved = (
            est == "Plan Approved" and event_data.get("status") == "completed"
        ) or (
            est == "Awaiting Review" and event_data.get("status") == "started"
        )

        if _should_mark_approved:
            journey_id = _extract_journey_id_from_state_or_event(state, event_data)
            if journey_id is None:
                try:
                    get_journey_for_chat = context.get("get_journey_for_chat")
                    if callable(get_journey_for_chat):
                        existing_chat_id = _to_uuid(context.get("chat_id"))
                        res = get_journey_for_chat(cast(UUID, existing_chat_id), tenant_id=context.get("tenant_id"))
                        existing_jid = res[0] if isinstance(res, (list, tuple)) and len(res) >= 2 else res
                        if existing_jid:
                            journey_id = _to_uuid(existing_jid)
                            if journey_id:
                                state["journey_building_journey_id"] = str(journey_id)
                except Exception:
                    logger.exception("handle_agent_activity: failed to look up journey for chat")
            tenant_id = context.get("tenant_id")
            user_id = context.get("user_id")
            if journey_id and tenant_id and user_id:
                try:
                    from app.models.journey import JourneyStatus
                    from app.services.journey_service import update_journey_status
                    update_journey_status(
                        journey_id=str(journey_id),
                        tenant_id=str(tenant_id),
                        user_id=str(user_id),
                        new_status=JourneyStatus.APPROVED,
                    )
                    logger.info("Journey %s status updated to APPROVED (Plan Approved)", journey_id)
                except Exception:
                    logger.exception("handle_agent_activity: failed to update journey status to APPROVED")
            else:
                logger.warning(
                    "handle_agent_activity: Plan Approved received but missing journey_id/tenant_id/user_id "
                    "(journey_id=%s, tenant_id=%s, user_id=%s)",
                    journey_id, tenant_id, user_id,
                )
    except Exception:
        logger.exception("handle_agent_activity: building metadata")
        metadata = {"event": "agent_activity", "message": "Agent activity"}

    # Persist latest workflow_id into state so it can be saved to DB after stream ends
    if event_data.get("workflow_id"):
        state["latest_workflow_id"] = event_data["workflow_id"]

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))
    return events, state


def handle_save_project(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle project_init_response event from IH.

    Emits a project_init_response system event only when project_init is true.
    """
    events: List[str] = []
    try:
        project_init = event_data.get("project_init")
        if project_init is not True:
            state["project_init"] = False
            logger.info(
                "Skipping project_init_response frontend event; project_init is not true (value=%s)",
                project_init,
            )
            return events, state

        # Mark in state that the project was saved; this can be used by handleIHResponse to trigger post-processing
        state["project_init"] = True
        # Optionally emit a system event to the frontend acknowledging the save
        system_evt = {
            "type": "system_generated", 
            "metadata": {"event": "project_init_response", "message": "User initiated project save"}
        }
        events.append(_make_sse(system_evt))
    except Exception:
        logger.exception("Error handling project_init_response event")
    return events, state


async def _build_flow_with_translation(
    exec_payload: Dict[str, Any],
    preferred_language: str | None,
    *,
    journey_title: str | None = None,
    journey_description: str | None = None,
) -> Tuple[Dict[str, Any], bool]:
    """Build flow JSON, translating all user-visible text when non-English.

    Returns:
        (flow_for_db, was_translated) where
        - *flow_for_db*: translated flow on success; English flow as fallback.
        - *was_translated*: True only when translation actually ran successfully.
    """
    from app.helpers.translation_helpers import (  # noqa: PLC0415
        is_english_language,
        translate_execution_payload_descriptions,
    )

    english_flow = build_flow_json_from_execution_payload(exec_payload)
    if journey_title:
        english_flow = {**english_flow, "journey_title": journey_title}
    if journey_description:
        english_flow = {
            **english_flow,
            "journey_description": journey_description,
        }

    if not preferred_language or is_english_language(preferred_language):
        return english_flow, False

    try:
        payload_to_translate = dict(exec_payload)
        if journey_title:
            payload_to_translate["journey_title"] = journey_title
        if journey_description:
            payload_to_translate["journey_description"] = journey_description

        translated_exec = await translate_execution_payload_descriptions(
            payload_to_translate,
            preferred_language,
        )
        translated_flow = build_flow_json_from_execution_payload(translated_exec)
        translated_journey_title = translated_exec.get("journey_title")
        if isinstance(translated_journey_title, str) and translated_journey_title:
            translated_flow = {
                **translated_flow,
                "journey_title": translated_journey_title,
            }
        translated_journey_description = translated_exec.get("journey_description")
        if (
            isinstance(translated_journey_description, str)
            and translated_journey_description
        ):
            translated_flow = {
                **translated_flow,
                "journey_description": translated_journey_description,
            }
        logger.info(
            "_build_flow_with_translation: translated to %s (%d phases)",
            preferred_language,
            len(translated_flow.get("phases", [])) if isinstance(translated_flow, dict) else -1,
        )
        return translated_flow, True
    except Exception:
        logger.exception(
            "_build_flow_with_translation: translation failed for %s; using English fallback",
            preferred_language,
        )
        return english_flow, False


async def handle_agentic_metadata(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle agentic_metadata events which include an execution_payload with matches.

    Translates description fields to the session's preferred_language before persisting
    so the translated flow is what lands in journey_draft.flow_json (DB-canonical).
    The same translated flow is attached to the journey_created SSE for live rendering.
    """
    events: List[str] = []
    logger.info(
        "handle_agentic_metadata CALLED: ask_mode=%s preferred_language=%s has_execution_payload=%s",
        state.get("ask_mode"),
        context.get("preferred_language"),
        "execution_payload" in event_data,
    )
    try:
        # Ask-mode streams never create journeys — skip entirely.
        if state.get("ask_mode"):
            logger.info("handle_agentic_metadata: skipped — ask_mode=True")
            return events, state

        exec_payload = event_data.get("execution_payload")
        if exec_payload is None:
            logger.info("handle_agentic_metadata: skipped — execution_payload is None")
            return events, state

        if not isinstance(exec_payload, dict):
            return events, state

        preferred_language = context.get("preferred_language")

        _journey_desc = state.get("journey_description")
        _journey_title = state.get("journey_title")
        # Translate before persisting so journey_draft.flow_json stores all
        # user-visible titles/names/descriptions in the target language.
        flow_for_db, was_translated = await _build_flow_with_translation(
            exec_payload,
            preferred_language,
            journey_title=_journey_title,
            journey_description=_journey_desc,
        )

        # When translated, the same flow (including injected metadata) serves both DB and SSE.
        translated_flow: Dict[str, Any] | None = flow_for_db if was_translated else None

        # coerce chat_id to UUID when possible
        chat_id_param = _to_uuid(context.get("chat_id"))

        # If a journey is already being built for this stream/chat, prefer updating it
        existing_jid_val = state.get("journey_building_journey_id")
        # If not present in state, try to look up an existing journey for this chat (best-effort)
        if not existing_jid_val:
            get_journey_for_chat = context.get("get_journey_for_chat")
            if callable(get_journey_for_chat):
                try:
                    existing_chat_id = _to_uuid(context.get("chat_id"))
                    res = get_journey_for_chat(cast(UUID, existing_chat_id), tenant_id=context.get("tenant_id"))
                    existing_jid = None
                    if isinstance(res, (list, tuple)) and len(res) >= 1:
                        existing_jid = res[0]
                    else:
                        existing_jid = res
                    if existing_jid:
                        state["journey_building_journey_id"] = str(existing_jid)
                        existing_jid_val = str(existing_jid)
                        logger.info("Found existing journey for chat in agentic_metadata: %s", existing_jid_val)
                except Exception:
                    logger.debug("get_journey_for_chat lookup failed in agentic_metadata")
        existing_jid_uuid = None
        if existing_jid_val:
            try:
                existing_jid_uuid = UUID(str(existing_jid_val))
                logger.info("agentic_metadata will update existing journey: %s", existing_jid_uuid)
            except Exception:
                existing_jid_uuid = None

        # Add an idempotency guard to prevent duplicate persists in concurrent stream events.
        if state.get("journey_persist_in_progress"):
            logger.info("Journey persist already in progress; skipping duplicate persist call")
            return events, state

        state["journey_persist_in_progress"] = True
        jid = None
        sys_event = None
        try:
            res = persist_flow_json_and_emit_event(
                chat_id=cast(UUID, chat_id_param),
                project_id=context.get("project_id"),
                flow_json=flow_for_db,
                execution_payload=exec_payload,
                existing_journey_id=existing_jid_uuid,
                draft_update_context=context.get("draft_update_context"),
                tenant_id=context.get("tenant_id"),
                external_ref=context.get("external_ref"),
            )

            if isinstance(res, (list, tuple)) and len(res) >= 2:
                jid, sys_event = res[0], res[1]
            else:
                jid = res

            if jid and not state.get("journey_building_journey_id"):
                try:
                    state["journey_building_journey_id"] = str(jid)
                except Exception:
                    pass

            if not sys_event:
                logger.warning(
                    "handle_agentic_metadata: no sys_event from persist (journey_id=%s, language=%s)"
                    " — journey_created SSE will emit via finally path",
                    jid,
                    preferred_language,
                )

            if translated_flow:
                try:
                    state["translated_flow"] = translated_flow
                except Exception:
                    pass
                if sys_event:
                    sys_event = dict(sys_event)
                    sys_event["metadata"] = dict(sys_event.get("metadata") or {})
                    sys_event["metadata"]["flow"] = translated_flow

            if sys_event:
                events.append(_make_sse(sys_event))
                try:
                    state["journey_created_event_received"] = True
                except Exception:
                    pass

        finally:
            # clear in-progress flag regardless of outcome
            try:
                state["journey_persist_in_progress"] = False
            except Exception:
                pass
            # mark persisted if a jid exists
            if jid:
                try:
                    state["journey_persisted"] = True
                except Exception:
                    pass

    except Exception as e:
        logger.exception("Error handling agentic_metadata: %s", e)

    return events, state


def handle_canvas_view(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Transform an agent ``canvas_view`` event into a canvas-placed MCP UI SSE.

    Also persists the rendered UI into the ``visualization`` table with
    ``visualization_type="mcp-ui"`` so the FE can hydrate on session resume.
    """
    _ = context
    events: List[str] = []
    try:
        ev = event_data if isinstance(event_data, dict) else {}
        _, serialized = build_canvas_view_ui(ev)
        if not serialized:
            return events, state

        journey_id = _extract_journey_id_from_state_or_event(state, event_data)
        step_obj = ev.get("step") if isinstance(ev.get("step"), dict) else {}

        # Persist to visualization table (best-effort — never block the stream).
        if journey_id:
            try:
                from sqlmodel import Session  # noqa: PLC0415

                from app.db.engine import engine  # noqa: PLC0415
                from app.services.visualization_service import (
                    VisualizationService,  # noqa: PLC0415
                )

                step_id_val = None
                try:
                    raw_step_id = ev.get("step_id") or step_obj.get("step_id") or step_obj.get("stepId")
                    if raw_step_id:
                        step_id_val = UUID(str(raw_step_id))
                except Exception:
                    step_id_val = None

                ui_obj_for_db = json.loads(serialized)
                with Session(engine) as session:
                    VisualizationService(session).save_mcp_ui_visualization(
                        ui_payload=ui_obj_for_db,
                        raw_event=ev,
                        journey_id=journey_id,
                        step_id=step_id_val,
                    )
            except Exception:
                logger.exception("handle_canvas_view: failed to persist mcp-ui visualization")

        # Emit canvas-placed mcp-ui SSE so live sessions paint immediately.
        try:
            payload: Dict[str, Any] = {
                "type": "mcp-ui",
                "placement": "canvas",
                "content": serialized,
                "workflow_id": str(journey_id) if journey_id else None,
                "step_id": ev.get("step_id") or step_obj.get("step_id") or step_obj.get("stepId"),
                "step_name": ev.get("step_name") or step_obj.get("name"),
                "kind": ev.get("kind"),
            }
            events.append(_make_sse(payload))
        except Exception:
            logger.exception("handle_canvas_view: failed to emit mcp-ui SSE")
    except Exception:
        logger.exception("handle_canvas_view: unexpected error")
    return events, state


def handle_journey_source(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Capture the ``flow_name`` declared by the orchestrator for a journey.

    Persists ``flow_name`` in three places so the FE can determine render
    mode on any reload path:

      * ``state["flow_name"]`` — for downstream handlers in the same stream
      * ``JourneyDraft.flow_metadata.flow_name`` — for journey-scoped readers
      * ``conversation_history`` row (``type="journey_source"``) — so the
        FE knows the active render mode from the first history fetch on
        session reload, before any draft API call lands.

    Forwards the event verbatim to the frontend.
    """
    events: List[str] = []
    try:
        ev = event_data if isinstance(event_data, dict) else {}
        flow_name = ev.get("flow_name") or ev.get("flowName")

        if flow_name:
            try:
                state["flow_name"] = flow_name
            except Exception:
                logger.debug("handle_journey_source: failed to write flow_name to state", exc_info=True)

            journey_id = _extract_journey_id_from_state_or_event(state, event_data)
            if journey_id:
                try:
                    patch_draft_flow_metadata(
                        journey_id,
                        {
                            "flow_name": flow_name,
                            "event_source": ev.get("eventSource") or ev.get("event_source"),
                            "model": ev.get("model"),
                        },
                    )
                except Exception:
                    logger.exception("handle_journey_source: failed to persist flow_name to draft")

            try:
                chat_id = context.get("chat_id") if isinstance(context, dict) else None
                tenant_id = context.get("tenant_id") if isinstance(context, dict) else None
                user_id = context.get("user_id") if isinstance(context, dict) else None
                if chat_id and tenant_id and user_id:
                    payload = {
                        "flow_name": flow_name,
                        "event_source": ev.get("eventSource") or ev.get("event_source"),
                        "model": ev.get("model"),
                    }
                    payload_json = json.dumps(payload, ensure_ascii=False)
                    # Stored in `content` (not raw_content) so it survives the
                    # FE-facing history serializer which strips raw_content.
                    log_conversation_message(
                        chat_id=_to_uuid(chat_id) or chat_id,
                        project_id=context.get("project_id"),
                        tenant_id=str(tenant_id),
                        user_id=str(user_id),
                        message=payload_json,
                        raw_message=payload_json,
                        role="system",
                        message_type="journey_source",
                        version_id=_to_uuid(context.get("version_id")),
                        is_draft=bool(context.get("is_draft", False)),
                        version_tag=context.get("version_tag"),
                    )
            except Exception:
                logger.exception("handle_journey_source: failed to persist row to conversation_history")

        try:
            events.append(_make_sse(ev))
        except Exception:
            logger.exception("handle_journey_source: failed to forward event")
    except Exception:
        logger.exception("handle_journey_source: unexpected error")
    return events, state


async def handle_hitl_request(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Normalize IH hitl_request events into a consistent SSE payload,
    generate an MCP UI via LLM, persist to conversation history, and
    register the pending request so frontend responses can be correlated.
    """
    events: List[str] = []
    try:
        req_id = str(uuid.uuid4())
        try:
            logger.info("handle_hitl_request: generated request_id=%s for event: %s", req_id, (str(event_data)[:1000] + '...') if isinstance(event_data, dict) and len(str(event_data)) > 1000 else str(event_data))
        except Exception:
            logger.exception("Failed to log handle_hitl_request event")
        try:
            workflow_id = _extract_journey_id_from_state_or_event(state, event_data)
            if workflow_id:
                try:
                    state["workflow_id"] = workflow_id
                except Exception:
                    logger.debug("handle_hitl_request: failed to persist workflow_id to state", exc_info=True)
            try:
                register_request(
                    req_id,
                    {
                        "workflow_id": workflow_id,
                        "event": event_data,
                        "chat_id": context.get("chat_id"),
                        "project_id": context.get("project_id"),
                        "tenant_id": context.get("tenant_id"),
                        "user_id": context.get("user_id"),
                    },
                )
            except Exception:
                logger.exception("Failed to register HITL pending request")

            try:
                _persist_step_execution_status(
                    event_type="hitl_request",
                    event_data=event_data if isinstance(event_data, dict) else {},
                    state=state,
                    context=context,
                    status="hitl_awaiting",
                    metadata_patch={
                        "_hitl": {
                            "request_id": req_id,
                            "state": "awaiting_input",
                            "event": event_data if isinstance(event_data, dict) else None,
                            "requested_at": datetime.now(timezone.utc).isoformat(),
                            "responded": False,
                        }
                    },
                )
            except Exception:
                logger.exception("Failed to record HITL awaiting in journey_step_execution")

            # Generate MCP UI and persist to conversation history
            mcp_ui_json: str | None = None
            try:
                emit_mcp, mcp_ui_json = await generate_hitl_mcp_ui(event_data if isinstance(event_data, dict) else {})
                if not emit_mcp:
                    mcp_ui_json = None
            except Exception:
                logger.exception("handle_hitl_request: MCP UI generation failed")
                mcp_ui_json = None

            # Inject _hitl correlation block so FE can pair the request with its later response row.
            if mcp_ui_json:
                try:
                    _ui = json.loads(mcp_ui_json)
                    if isinstance(_ui, dict):
                        _ev = event_data if isinstance(event_data, dict) else {}
                        _step_obj = _ev.get("step") if isinstance(_ev.get("step"), dict) else {}
                        _ui["_hitl"] = {
                            "request_id": req_id,
                            "workflow_id": str(workflow_id) if workflow_id else None,
                            "step_id": _ev.get("step_id") or _step_obj.get("step_id") or _step_obj.get("stepId"),
                            "step_name": _ev.get("step_name") or _step_obj.get("name"),
                            "tool_name": _ev.get("tool_name") or _ev.get("toolName"),
                            "scenario": _ev.get("scenario"),
                            "input_type": _ev.get("input_type"),
                            "responded": False,
                        }
                        mcp_ui_json = json.dumps(_ui, ensure_ascii=False, separators=(",", ":"))
                except Exception:
                    logger.exception("handle_hitl_request: failed to inject _hitl metadata into mcp_ui")

            if mcp_ui_json:
                try:
                    chat_id = context.get("chat_id")
                    tenant_id = context.get("tenant_id")
                    user_id = context.get("user_id")
                    if chat_id and tenant_id and user_id:
                        log_conversation_message(
                            chat_id=_to_uuid(chat_id) or chat_id,
                            project_id=context.get("project_id"),
                            tenant_id=str(tenant_id),
                            user_id=str(user_id),
                            message="",
                            raw_message=json.dumps(event_data) if isinstance(event_data, dict) else str(event_data),
                            role="assistant",
                            message_type="hitl_request",
                            mcp_ui=mcp_ui_json,
                            version_id=_to_uuid(context.get("version_id")),
                            is_draft=bool(context.get("is_draft", False)),
                            version_tag=context.get("version_tag"),
                        )
                except Exception:
                    logger.exception("handle_hitl_request: failed to persist HITL MCP UI to conversation history")

            # Emit hitl-mcp-ui SSE so the frontend can render the MCP UI inline
            if mcp_ui_json:
                try:
                    _ev = event_data if isinstance(event_data, dict) else {}
                    _step_obj = _ev.get("step") if isinstance(_ev.get("step"), dict) else {}
                    hitl_mcp_payload: Dict[str, Any] = {
                        "type": "mcp-ui",
                        "placement": "chat",
                        "content": mcp_ui_json,
                        "request_id": req_id,
                        "workflow_id": str(workflow_id) if workflow_id else None,
                        "step_id": _ev.get("step_id") or _step_obj.get("step_id") or _step_obj.get("stepId"),
                        "step_name": _ev.get("step_name") or _step_obj.get("name"),
                        "scenario": _ev.get("scenario"),
                        "tool_name": _ev.get("tool_name") or _ev.get("toolName"),
                        "input_type": _ev.get("input_type"),
                        "hitl": True,
                    }
                    events.append(_make_sse(hitl_mcp_payload))
                except Exception:
                    logger.exception("handle_hitl_request: failed to emit hitl-mcp-ui SSE")

            # Also emit the original HITL request event with request_id (fallback / debug)
            try:
                if isinstance(event_data, dict):
                    emitted = dict(event_data)
                    emitted["request_id"] = req_id
                else:
                    emitted = {"raw": event_data, "request_id": req_id}
                logger.info("handle_hitl_request: emitting hitl_request with request_id=%s", req_id)
                events.append(_make_sse(emitted))
            except Exception:
                logger.exception("Failed to attach request_id to emitted hitl_request event")
        except Exception:
            logger.exception("Failed to emit raw hitl_request event")
    except Exception:
        logger.exception("Failed to normalize hitl_request event")
    return events, state


async def handle_stream_event(event_type: str, event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Dispatch a single parsed event to the appropriate handler.

    Returns a list of SSE event strings to yield and the updated state.
    """
    # route
    event_name = str(event_type or "").strip()
    if isinstance(event_data, dict) and str(event_data.get("type") or "").lower() == "event":
        en = event_data.get("eventName")
        if isinstance(en, str) and en.strip():
            event_name = en.strip()
    if isinstance(event_data, dict):
        payload_event = event_data.get("event")
        metadata = event_data.get("metadata") if isinstance(event_data.get("metadata"), dict) else {}
        metadata_event = metadata.get("event") if isinstance(metadata, dict) else None

        if event_name.lower() in {"", "system_generated"}:
            if isinstance(payload_event, str) and payload_event.strip():
                event_name = payload_event.strip()
            elif isinstance(metadata_event, str) and metadata_event.strip():
                event_name = metadata_event.strip()

    event_name_str = str(event_name or "")
    event_name_lc = event_name_str.lower()

    work_data: Dict[str, Any] | Any = event_data
    if isinstance(event_data, dict):
        work_data = _merge_ih_wrapped_event_payload(event_data)
        ih_en = str(event_data.get("eventName") or "").strip().lower()
        ih_estatus = str(event_data.get("eventStatus") or "").strip().lower()

        # Ask-mode streams must never create or update journeys / steps / workflows.
        # Drop all journey-flow related events at the dispatcher level so handlers
        # like handle_agentic_metadata, handle_journey_source, handle_journey_run_*,
        # handle_step_*, handle_workflow_step_generation_complete are never invoked.
        if state.get("ask_mode"):
            _ASK_MODE_DROPPED_IH_EVENTS = {
                "journey_lifecycle",
                "stream_lifecycle",
                "step_lifecycle",
                "journey_source",
                "agentic_metadata",
                "journey_building_context",
                "journey_run_started",
                "journey_run_completed",
                "journey_run_failed",
                "workflow_step_generation_complete",
                "canvas_view",
            }
            _ASK_MODE_DROPPED_EVENT_NAMES = {
                "journey_run_started",
                "journey_run_completed",
                "journey_run_failed",
                "journey_run_paused",
                "journey_run_resumed",
                "journey_building_context",
                "agentic_metadata",
                "workflow_step_generation_complete",
                "journey_source",
                "canvas_view",
            }
            if ih_en in _ASK_MODE_DROPPED_IH_EVENTS or event_name_lc in _ASK_MODE_DROPPED_EVENT_NAMES:
                logger.debug(
                    "Dropping journey/flow event in ask-mode: ih_en=%s event_name=%s",
                    ih_en,
                    event_name_str,
                )
                return [], state

        if ih_en == "journey_lifecycle":
            if ih_estatus == "journey_run_started":
                return handle_journey_run_started(work_data, state, context)
            if ih_estatus == "journey_run_completed":
                return handle_journey_run_completed(work_data, state, context)
            if ih_estatus == "journey_run_failed":
                return handle_journey_run_failed(work_data, state, context)
            if ih_estatus == "journey_run_paused":
                return handle_journey_run_paused(work_data, state, context)
            if ih_estatus == "journey_run_resumed":
                return handle_journey_run_resumed(work_data, state, context)

        # IH ends journey execution with stream_lifecycle (stats + journey_status), not only journey_lifecycle.
        if ih_en == "stream_lifecycle":
            if ih_estatus == "started":
                state["journey_run_started_emitted"] = True
                return [], state
            if ih_estatus == "failed":
                return handle_journey_run_failed(work_data, state, context)
            if ih_estatus == "completed":
                tm = str(work_data.get("task_name") or "").strip().lower()
                js = str(work_data.get("journey_status") or "").strip().lower()
                # IH signals a completed PPT-generation task via task_name="generate_ppt".
                # Forward an explicit signal so the client auto-invokes the generate-ppt
                # tool, reusing the manual button's loading indicator + artifact tile UX.
                if tm == "generate_ppt":
                    logger.info(
                        "Auto-trigger generate-ppt: emitting auto_generate_ppt signal (chat=%s)",
                        context.get("chat_id"),
                    )
                    signal = {
                        "type": "system_generated",
                        "metadata": {
                            "event": "auto_generate_ppt",
                            "eventName": "auto_generate_ppt",
                            "task_name": "generate_ppt",
                            "tool_name": "generate-ppt",
                        },
                    }
                    return [_make_sse(signal)], state
                if tm and tm != "execution":
                    return [], state
                if tm == "execution" and js == "failed":
                    return handle_journey_run_failed(work_data, state, context)
                return handle_journey_run_completed(work_data, state, context)

        if ih_en == "step_lifecycle":
            step_hint_id = work_data.get("step_id")
            step_hint_num = work_data.get("step_number")
            if ih_estatus in ("started", "in_progress"):
                suffix = "in_progress" if ih_estatus == "in_progress" else "started"
                canon = _canonical_step_stream_event_suffix(step_hint_id, step_hint_num, suffix)
                return handle_step_started(work_data, state, context, event_name=canon)
            if ih_estatus == "completed":
                canon = _canonical_step_stream_event_suffix(step_hint_id, step_hint_num, "completed")
                return await handle_step_completed_visualization(work_data, state, context, event_name=canon)
            if ih_estatus == "failed":
                canon = _canonical_step_stream_event_suffix(step_hint_id, step_hint_num, "failed")
                return handle_step_failed(work_data, state, context, event_name=canon)

        if ih_en == "journey_source":
            return handle_journey_source(work_data, state, context)

        if ih_en == "canvas_view":
            return handle_canvas_view(work_data, state, context)

        if ih_en == "hitl_request":
            return await handle_hitl_request(work_data, state, context)

        # Buffer tool_result outputs so HITL handlers can use the preceding tool call.
        if ih_en == "tool_result":
            try:
                tool_output_raw = work_data.get("tool_output")
                parsed_output = None
                if isinstance(tool_output_raw, str):
                    try:
                        parsed_output = json.loads(tool_output_raw)
                    except Exception:
                        parsed_output = None

                block = {
                    "type": "tool_result",
                    "tool_name": work_data.get("tool_name"),
                    "tool_index": work_data.get("tool_index"),
                    "tool_status": work_data.get("tool_status"),
                    "tool_output": parsed_output if parsed_output is not None else tool_output_raw,
                    "raw": work_data,
                }
                buf = state.get("recent_tool_results") if isinstance(state.get("recent_tool_results"), list) else []
                buf.append(block)
                logger.info("Buffered tool_result: tool_name=%s tool_index=%s buffer_len=%d", block.get("tool_name"), block.get("tool_index"), len(buf))
                # Keep only the most recent tool result — HITL UI only needs the preceding tool call.
                state["recent_tool_results"] = buf[-1:]
                return [_make_sse(work_data)], state
            except Exception:
                logger.exception("Failed to capture tool_result into state")
                return [_make_sse(work_data)], state

    # special-case IH chat completion chunks
    if isinstance(event_data, dict) and event_data.get("object") == "chat.completion.chunk":
        pass  # local import safe

    if not isinstance(work_data, dict):
        return [], state

    if event_name_str == "project_init_response":
        return handle_save_project(work_data, state, context)

    if event_name_lc == "agent_activity":
        return handle_agent_activity(work_data, state, context)

    if event_name_str == "journey_run_started":
        return handle_journey_run_started(work_data, state, context)

    # allow runtime preference to choose source of journey flow_json
    prefer_agentic = False
    try:
        if work_data.get("prefer_agentic_metadata"):
            prefer_agentic = True
        elif context.get("prefer_agentic_metadata"):
            prefer_agentic = True
    except Exception:
        prefer_agentic = False

    if event_name_str == "journey_building_context":
        # if prefer agentic metadata, skip journey_building_context processing
        if prefer_agentic:
            return [], state
        return handle_journey_building_context(work_data, state, context)

    if event_name_str == "agentic_metadata":
        # if caller explicitly prefers journey_building_context, skip agentic
        if context.get("prefer_agentic_metadata") is False and work_data.get("prefer_agentic_metadata") is False:
            return [], state
        return await handle_agentic_metadata(work_data, state, context)

    if event_name_str == "journey_run_completed":
        return handle_journey_run_completed(work_data, state, context)

    if event_name_str == "journey_run_failed":
        return handle_journey_run_failed(work_data, state, context)
    
    if event_name_lc == "thinking_status":
        try:
            metadata = {
                "event": "thinking_status",
                "content": work_data.get("content") if isinstance(work_data, dict) else str(work_data),
                "details": event_data,
            }
            return [
                _make_sse({"type": "system_generated", "metadata": metadata})
            ], state
        except Exception:
            logger.exception("Failed to emit thinking_status event")
            return [], state

    if event_name_str == "conversation_title":
        return handle_conversation_title(work_data, state, context)
    
    if event_name_str == "workflow_step_generation_complete":
        return handle_workflow_step_generation_complete(work_data, state, context)
    
    if event_name_str == "content":
        return await handle_content_event(work_data, state, context)

    if _matches_step_lifecycle_event(event_name_str, work_data, lifecycle="started"):
        return handle_step_started(work_data, state, context, event_name=event_name_str)

    # Accept flexible completed variants including "Step: X_completed" and
    # payload-driven "<step-id>_completed".
    if _matches_step_lifecycle_event(event_name_str, work_data, lifecycle="completed"):
        return await handle_step_completed_visualization(work_data, state, context, event_name=event_name_str)

    if _matches_step_lifecycle_event(event_name_str, work_data, lifecycle="failed"):
        return handle_step_failed(work_data, state, context, event_name=event_name_str)

    # handle raw chat.completion.chunk objects if present
    if work_data.get("object") == "chat.completion.chunk":
        return handle_chat_completion_chunk(event_data, state, context)

    if event_name_lc == "ask_mode_context":
        return handle_ask_mode_context(work_data, state, context)

    # default: no events, return state unchanged
    return [], state


def handle_stream_start(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    events.append(_make_sse({"type": "stream_start"}))
    if "model" in event_data:
        state["model_used"] = event_data.get("model")
    return events, state


def handle_stream_end(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    # mark that the caller should run the async handler to process accumulated response
    state["needs_handleIH"] = True
    # finally yield stream_end event
    events.append(_make_sse({"type": "stream_end"}))
    # Do NOT set stream_ended; let the outer loop emit [DONE] after handleIHResponse completes
    return events, state


def handle_chat_completion_chunk(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    # follows existing logic to accumulate content and journeyJson markers
    delta = None
    if event_data.get("choices"):
        delta = event_data["choices"][0].get("delta", {})

    content = delta.get("content") if delta else None
    if content:
        events.extend(_emit_project_init_if_json_detected(state, str(content)))
        _append_journey_run_content(state, content)
        # ProjectInit extraction from XML metadata (ConversationTitle now comes from content stream)
        if "<metadata>" in content:
            state["in_metadata"] = True
            state["metadata_buffer"] = state.get("metadata_buffer", "")

        if state.get("in_metadata"):
            state["metadata_buffer"] = state.get("metadata_buffer", "") + (content or "")

        if "</metadata>" in content and state.get("in_metadata"):
            state["in_metadata"] = False
            buf = state.get("metadata_buffer", "")
            try:
                # Two-step parse to avoid ReDoS: first locate each complete <field .../> tag
                # with a single [^>]* (no backtracking ambiguity), then extract name/value
                # from the already-bounded tag string using simple, safe patterns.
                _field_tag_re = re.compile(r"<field\b[^>]*(?:/>|>)", re.IGNORECASE)
                _attr_name_re = re.compile(r'\bname="([^"]*)"', re.IGNORECASE)
                _attr_value_re = re.compile(r'\bvalue="([^"]*)"', re.IGNORECASE)
                fields: dict[str, str] = {}
                for tag_match in _field_tag_re.finditer(buf):
                    tag = tag_match.group(0)
                    name_m = _attr_name_re.search(tag)
                    value_m = _attr_value_re.search(tag)
                    if name_m and value_m:
                        fields[name_m.group(1)] = value_m.group(2)
                fields_ci = {str(k).strip().lower(): v for k, v in fields.items()}

                project_init_val = fields.get("ProjectInit") or fields_ci.get("projectinit")
                if (
                    isinstance(project_init_val, str)
                    and project_init_val.strip().lower() == "true"
                ):
                    state["project_init"] = True
                    system_evt = {
                        "type": "system_generated",
                        "metadata": {
                            "event": "project_init_response",
                            "message": "User initiated project save",
                        },
                    }
                    events.append(_make_sse(system_evt))
            except Exception:
                logger.exception("Failed to parse metadata buffer")
            state["metadata_buffer"] = ""

    # If this chunk is a marker for end of stream
    if isinstance(event_data, dict) and event_data.get("data") == "[DONE]":
        state["needs_handleIH"] = True
        return events, state

    # Normal chunk processing
    if content:
        # Check for journey mode markers
        if content == state.get("journey_offset_marker"):
            state["is_journey_mode"] = True
            state["journeyJson"] = state.get("journeyJson", "") + content
            return events, state

        if state.get("is_journey_mode"):
            state["journeyJson"] = state.get("journeyJson", "") + content
            if content == "-->":
                state["is_journey_mode"] = False
            return events, state
        else:
            # Regular chat content - yield to frontend
            _append_chat_response_content(state, content)
            events.append(_make_sse({"type": "content", "content": content}))
            # Scan for HTML comment style workflow id (e.g. <!-- workflow_id: `wf-...` -->)
            try:
                if isinstance(content, str):
                    m = re.search(r"<!--\s*workflow_id\s*:\s*`([^`]+)`\s*-->", content)
                    if m:
                        wid = m.group(1)
                        try:
                            state["workflow_id"] = wid
                        except Exception:
                            logger.debug("Failed to persist workflow_id to state", exc_info=True)
                        try:
                            attached = attach_workflow_id_to_pending(wid)
                            logger.info("Detected workflow_id comment and attached to %d pending requests: %s", attached, wid)
                        except Exception:
                            logger.debug("Failed to attach workflow_id to pending requests", exc_info=True)
            except Exception:
                logger.debug("Workflow id scan failed for content chunk", exc_info=True)

    # Track model if present
    if "model" in event_data and not state.get("model_used"):
        state["model_used"] = event_data.get("model")

    return events, state


def _escape_field_value(val: str) -> str:
    if val is None:
        return ""
    # simple XML attribute escaping
    return (
        str(val)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&apos;")
    )


def handle_conversation_title(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle incoming conversation_title events.

    Expected payloads look like:
    {"type": "conversation_title", "title": "Apex Angular to React Migration", "message": "Conversation title: ..."}

    Saves the title (via `update_chat_session_title` if provided), optionally logs it,
    and emits a `content` SSE containing the HIDDEN field expected by the frontend.
    """
    events: List[str] = []
    try:
        # Prefer explicit title field, fallback to parsing message
        title = event_data.get("conversation_title") or ""
        if not title:
            msg = event_data.get("message") or ""
            # try to parse after colon
            if isinstance(msg, str) and ":" in msg:
                try:
                    _, rest = msg.split(":", 1)
                    title = rest.strip()
                except Exception:
                    title = msg.strip()

        if title:
            # persist update via context helper if available
            update_chat_title = context.get("update_chat_session_title")
            log_fn = context.get("log_conversation_message")
            try:
                if callable(update_chat_title):
                    # prefer passing typed chat id when possible
                    try:
                        chat_id = _to_uuid(context.get("chat_id"))
                    except Exception:
                        chat_id = context.get("chat_id")
                    try:
                        update_chat_title(str(chat_id), title)
                    except Exception:
                        # try without coercion if first call fails
                        try:
                            update_chat_title(context.get("chat_id"), title)
                        except Exception:
                            logger.exception("Failed to update chat session title from conversation_title event")

                # Optionally log the title as a conversation/system message
                if callable(log_fn):
                    try:
                        log_fn(
                            chat_id=context.get("chat_id"),
                            project_id=context.get("project_id"),
                            tenant_id=context.get("tenant_id"),
                            user_id=context.get("user_id"),
                            message=title,
                            raw_message=json.dumps(event_data),
                            role="System",
                            message_type="conversation_title",
                            model_used=context.get("model_used"),
                            minio_bucket_name=context.get("minio_bucket_name"),
                            document_path=context.get("document_path"),
                        )
                    except Exception:
                        logger.exception("Failed to log conversation title")

            except Exception:
                logger.exception("Error persisting conversation title")

            # Mark title in state so the post-stream auto-title guard skips
            # emitting a duplicate when IH already provided one.
            already_emitted = bool(state.get("ih_sent_conversation_title"))
            state["journey_title"] = title
            state["ih_sent_conversation_title"] = True

            if already_emitted:
                # The content-chunk handler already emitted the system_generated
                # conversation_title event (parsed from the ConversationTitle JSON
                # fence in the content stream).  Skip re-emitting to avoid duplicates
                # on the frontend.
                logger.debug("conversation_title already emitted from content chunk; skipping duplicate SSE")
                return events, state

            # Emit as system_generated event (consistent format with auto-title)
            chat_id_str = str(context.get("chat_id", ""))
            events.append(
                _make_sse({
                    "type": "system_generated",
                    "metadata": {
                        "event": "conversation_title",
                        "title": title,
                        "chat_id": chat_id_str,
                        "source": "ih",
                    },
                })
            )
            # Also emit the legacy hidden-field content so existing frontend parsers
            # (ConversationTitle regex + metadata detector) continue to work.
            escaped = _escape_field_value(title)
            field_xml = f'<field name="ConversationTitle" type="HIDDEN" value="{escaped}"/>'
            events.append(_make_sse({"type": "content", "content": field_xml}))

    except Exception:
        logger.exception("Error handling conversation_title event")

    return events, state


async def process_ih_sse_lines(
    lines: AsyncIterable[str],
    stream_state: dict,
    stream_context: dict,
) -> AsyncGenerator[str, None]:
    """Parse raw IH SSE lines and route each event through ``handle_stream_event``.

    This is the shared inner loop used by both the execute-steps stream and the
    reconnect stream so that all step/journey lifecycle DB persistence is applied
    identically regardless of which IH endpoint produced the events.

    Args:
        lines: Async iterable of raw text lines from the IH SSE response body.
        stream_state: Mutable state dict shared with ``handle_stream_event``.
        stream_context: Context dict containing ``chat_id``, ``tenant_id``,
            ``update_journey_execution_status``, ``update_journey_step_status``,
            ``execution_source``, etc.

    Yields:
        SSE-formatted event strings (e.g. ``"data: {...}\\n\\n"``) ready to
        forward directly to the frontend.
    """
    from app.helpers.ih_debug_logger import IHDebugLogger  # noqa: PLC0415

    _ih_debug = IHDebugLogger()

    if stream_context.get("ih_url"):
        logger.info("[IH reconnect] Streaming from: %s", stream_context["ih_url"])

    async for line in lines:
        if not line.startswith("data: "):
            continue

        data_str = line[6:]

        if data_str.strip() == "[DONE]":
            break

        try:
            event_data = json.loads(data_str)
        except Exception:
            # Forward unparseable lines as-is so the frontend can decide.
            yield line + "\n\n"
            continue

        # Log every raw IH event to console (same as the normal /stream path).
        logger.info("[IH raw response]:\n\n %s\n", event_data)
        _ih_debug.record_ih_event(event_data)

        event_type = event_data.get("type")

        try:
            sse_events, stream_state = await handle_stream_event(
                event_type, event_data, stream_state, stream_context,
            )
            if sse_events:
                for ev in sse_events:
                    yield ev
            elif event_type != "content":
                # handle_stream_event returned nothing — forward the original event.
                # Content events are always handled by handle_content_event (emitted,
                # deferred, or intentionally suppressed); an empty return means
                # "handled, nothing to forward" and must NOT fall through here or
                # deferred content would be emitted a second time from the flush.
                yield "data: " + json.dumps(event_data) + "\n\n"
        except Exception:
            logger.debug("handle_stream_event failed; forwarding raw event", exc_info=True)
            yield "data: " + json.dumps(event_data) + "\n\n"

    # Flush deferred post-journey narrative content (e.g. the PPT question form
    # sent by IH after journey_run_completed on reconnect/canvas-execute paths).
    # On the chat-panel execute path (chat_service.py) these events arrive before
    # journey_run_completed so they are already emitted live; this flush only fires
    # for the reconnect and canvas-execute paths where ordering differs.
    deferred_chunks = stream_state.get("deferred_post_journey_content") or []
    if deferred_chunks:
        from app.helpers.response_formatter import (  # noqa: PLC0415
            ensure_ppt_buttons,
            extract_standalone_json_fences,
            transform_json_to_mcp_ui,
        )

        full_deferred = "".join(str(c) for c in deferred_chunks)

        # Mirror the /stream path in chat_service: extract JSON fences from the
        # FULL accumulated response (journey steps + deferred PPT offer) so the
        # LLM has the same rich context and consistently produces the correct
        # button set (all three: Generate PPT, Generate DOCX, No Thanks).
        # journey_run_content is already finalised by the time deferred flush runs.
        journey_content = stream_state.get("journey_run_content") or ""
        full_context = journey_content + full_deferred
        _, _mcp_src, _ = extract_standalone_json_fences(full_context)

        # Display text comes from the deferred content only — we must not
        # re-emit the journey steps that were already streamed to the client.
        _text_part, _, _ = extract_standalone_json_fences(full_deferred)

        _mcp_ui_payload: str | None = None
        if _mcp_src:
            try:
                _should_emit, _mcp_ui_payload = await transform_json_to_mcp_ui(_mcp_src)
                if not _should_emit:
                    _mcp_ui_payload = None
            except Exception:
                logger.debug("Deferred flush: MCP UI transform failed", exc_info=True)
                _mcp_ui_payload = None

        if _text_part:
            yield "data: " + json.dumps({"type": "content", "content": _text_part}) + "\n\n"
        if _mcp_ui_payload:
            _mcp_ui_payload, _rectified = ensure_ppt_buttons(_mcp_ui_payload)
            if _rectified:
                logger.warning(
                    "Deferred flush: MCP UI was missing PPT buttons — rectified before emit"
                )
            yield (
                "data: "
                + json.dumps({
                    "type": "mcp-ui",
                    "placement": "chat",
                    "content": _mcp_ui_payload,
                    "rectified": _rectified,
                })
                + "\n\n"
            )
        elif not _text_part:
            # No transform and no text — emit the raw content as fallback
            yield "data: " + json.dumps({"type": "content", "content": full_deferred}) + "\n\n"

        # Persist to conversation history so the content and MCP UI button
        # survive a page refresh.
        # Log the deferred post-journey content to conversation history.
        # - Canvas-execute path: no log_conversation_message in context → call
        #   log_conversation_message directly.
        # - Reconnect path: log_conversation_message is set to
        #   reconnect_log_if_missing (idempotent) → call it so the button is
        #   persisted when the original execute stream was interrupted before
        #   journey_run_completed (the common reason reconnect is needed).
        _log_fn = stream_context.get("log_conversation_message")
        _skip_log = stream_context.get("skip_deferred_content_log", False)
        if not _skip_log:
            _chat_id = stream_context.get("chat_id")
            _tenant_id = stream_context.get("tenant_id")
            _user_id = stream_context.get("user_id")
            if _chat_id and _tenant_id and _user_id:
                _log_kwargs = dict(
                    chat_id=_chat_id,
                    project_id=None,
                    tenant_id=str(_tenant_id),
                    user_id=str(_user_id),
                    message=_text_part or full_deferred,
                    raw_message=full_deferred,
                    role="assistant",
                    message_type="chat_message",
                    mcp_ui=_mcp_ui_payload,
                    version_id=_to_uuid(stream_context.get("version_id")),
                    is_draft=bool(stream_context.get("is_draft", False)),
                    version_tag=stream_context.get("version_tag"),
                )
                try:
                    if callable(_log_fn):
                        _log_fn(**_log_kwargs)
                    else:
                        log_conversation_message(**_log_kwargs)
                    logger.debug("Logged deferred post-journey content to conversation history")
                except Exception:
                    logger.warning("Failed to log deferred post-journey content", exc_info=True)

    for ev in _ih_debug.build_sse_events():
        yield ev
