import json
import logging
import uuid
import re
from typing import Any, Dict, List, Tuple, cast
from uuid import UUID
from app.helpers.journey_helpers import persist_flow_json_and_emit_event
from app.helpers.streaming_helpers import assign_step_icon
from app.services.hitl_service import register_request, attach_workflow_id_to_pending

logger = logging.getLogger(__name__)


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


def _extract_workflow_id_from_state_or_event(state: Dict, event_data: Dict[str, Any]) -> str | None:
    """Resolve a workflow/execution id from the streaming state or the event payload.

    Order of precedence:
      1. state['workflow_id'] (previously captured)
      2. top-level event fields: workflow_id or data.workflow_id
      3. common alternate fields in either data or top-level (executionId, execution_id, workflowRunId, run_id, job_id, workflow_execution_id)
    Returns the id as a string or None when not found.
    """
    try:
        # Prefer state-captured value
        v = state.get("workflow_id")
        if v:
            return str(v)

        if not isinstance(event_data, dict):
            return None

        # Direct/common locations
        v = event_data.get("workflow_id") or (event_data.get("data") or {}).get("workflow_id")
        if v:
            return str(v)

        # Fallback candidates
        data_candidate = event_data.get("data") if isinstance(event_data.get("data"), dict) else event_data
        for k in ("executionId", "execution_id", "workflowRunId", "run_id", "job_id", "workflow_execution_id", "workflow_id"):
            try:
                if isinstance(data_candidate, dict) and data_candidate.get(k):
                    return str(data_candidate.get(k))
            except Exception:
                continue
    except Exception:
        logger.debug("_extract_workflow_id_from_state_or_event: error resolving workflow id", exc_info=True)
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
        # Extract workflow id when available so it can be persisted alongside
        # execution status on the draft record.
        wid = _extract_workflow_id_from_state_or_event(state, event_data)
        persisted_journey_id = update_fn(chat_id=chat_id, status=status, journey_id=journey_id, workflow_id=wid)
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
) -> UUID | None:
    update_fn = context.get("update_journey_step_status")
    if not callable(update_fn):
        return None

    step_identifier = _extract_step_identifier(event_type, event_data)
    if step_identifier is None:
        logger.debug("Could not resolve step identifier for status=%s event=%s", status, event_type)
        return None

    try:
        journey_id = _extract_journey_id_from_state_or_event(state, event_data)
        chat_id = _to_uuid(context.get("chat_id"))
        if chat_id is None:
            return None
        persisted_journey_id = update_fn(
            chat_id=chat_id,
            step_identifier=step_identifier,
            status=status,
            journey_id=journey_id,
        )
        if persisted_journey_id:
            try:
                state["journey_building_journey_id"] = str(persisted_journey_id)
            except Exception:
                pass
        return persisted_journey_id
    except Exception:
        logger.exception(
            "Failed to persist step status=%s for step_identifier=%s",
            status,
            step_identifier,
        )
        return None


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
    stream_content_event = {
        "type": "content",
        "content": f"{content}.\n\nPlease switch to the Preview tab to review the output of each step. \n\n",
    }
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
    # Capture workflow/execution id into state for later correlation with HITL requests
    try:
        wid = _extract_workflow_id_from_state_or_event(state, event_data)
        if wid:
            state["workflow_id"] = wid
            metadata["workflow_id"] = wid
            logger.debug("handle_journey_run_started: captured workflow_id=%s", wid)
    except Exception:
        logger.debug("handle_journey_run_started: failed to capture workflow_id", exc_info=True)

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
                    #     events.append(_make_sse(res[1]))
                    #     try:
                    #         state["journey_created_event_received"] = True
                    #     except Exception:
                    #         pass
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
    # Only honor completed if we previously emitted a journey_run_started
    if not state.get("journey_run_started_emitted"):
        logger.debug("Skipping journey_run_completed: no prior journey_run_started emitted")
        return [], state

    if state.get("journey_run_completed_flag"):
        return [], state
    if state.get("journey_run_failed_flag"):
        return [], state

    events: List[str] = []
    state["journey_run_completed_flag"] = True
    content = event_data.get("message")
    completion_message = str(content or "").strip()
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
            "message": ih_msg or "Journey run has completed",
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
    # Capture workflow id into state for correlation if present
    try:
        wid = _extract_workflow_id_from_state_or_event(state, event_data)
        if wid:
            state["workflow_id"] = wid
            metadata["workflow_id"] = wid
            logger.debug("handle_journey_run_completed: captured workflow_id=%s", wid)
    except Exception:
        logger.debug("handle_journey_run_completed: failed to capture workflow_id", exc_info=True)

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))
    _persist_journey_execution_status(event_data, state, context, status="execution_completed")
    # Do not finalize persistence here; some IH providers emit additional
    # `content` (e.g., post-run prompts/metadata) after journey_run_completed.
    # Finalization is triggered by terminal content/[DONE] handling.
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
    # Capture workflow id into state for correlation if present
    try:
        wid = _extract_workflow_id_from_state_or_event(state, event_data)
        if wid:
            state["workflow_id"] = wid
            metadata["workflow_id"] = wid
            logger.debug("handle_journey_run_failed: captured workflow_id=%s", wid)
    except Exception:
        logger.debug("handle_journey_run_failed: failed to capture workflow_id", exc_info=True)

    events.append(_make_sse({"type": "system_generated", "metadata": metadata}))
    _persist_journey_execution_status(event_data, state, context, status="execution_failed")
    # Do NOT set stream_ended; let the outer loop emit [DONE] after handleIHResponse completes
    state["needs_handleIH"] = True
    return events, state


def handle_content_event(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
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

        stream_content_event = {"type": "content", "content": f"{content_str}\n\n"}
        _append_journey_run_content(state, stream_content_event.get("content"))
        logger.debug("Deferred post-journey narrative content: accumulated but not emitted")
        return events, state

    _append_chat_response_content(state, content_str)
    stream_content_event = {"type": "content", "content": f"{content_str}"}
    _append_journey_run_content(state, stream_content_event.get("content"))
    events.append(_make_sse(stream_content_event))
    return events, state


def handle_step_completed_visualization(
    event_data: Dict[str, Any],
    state: Dict,
    context: Dict,
    event_name: str | None = None,
) -> Tuple[List[str], Dict]:
    events: List[str] = []
    emitted_completion_event = False
    _persist_step_execution_status(
        event_type=event_name or event_data.get("type") or event_data.get("event"),
        event_data=event_data,
        state=state,
        context=context,
        status="completed",
    )
    visualization_output = event_data.get("output")
    logger.debug("handle_step_completed_visualization called for step_id=%s", event_data.get("step_id"))

    if visualization_output and isinstance(visualization_output, str):
        try:
            _vis_parsed = json.loads(visualization_output)
            if isinstance(_vis_parsed, dict):
                _prop_details = (
                    _vis_parsed.get("propositionDetails")
                    or (_vis_parsed.get("workflow") or {}).get("propositionDetails")
                )
                if isinstance(_prop_details, list) and _prop_details:
                    state["_pending_propositions_mcp_ui"] = _vis_parsed
                    logger.info(
                        "Buffered step_lifecycle propositionDetails for standalone MCP-UI (step=%s count=%d)",
                        event_data.get("step_id"),
                        len(_prop_details),
                    )
        except Exception:
            logger.debug("Failed to inspect step output for propositionDetails", exc_info=True)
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
                    res = save_vis(message_id=message_id, project_id=context.get("project_id"), event_data=event_data, chat_id=context.get("chat_id"))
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
                    if saved_flag:
                        try:
                            # prefer explicit event type if present (e.g., "Step: 5_completed")
                            resolved_event_name = event_name or event_data.get("type") or event_data.get("event") or f"{event_data.get('step_id')}_completed"
                            created_event = {
                                "type": "system_generated",
                                "metadata": {
                                    "event": resolved_event_name,
                                    "message_id": str(message_id),
                                    "step_uuid": str(uuid_step) if uuid_step is not None else None,
                                    "step_id": event_data.get("step_id"),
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
        _persist_step_execution_status(
            event_type=event_name or event_data.get("type") or event_data.get("event"),
            event_data=event_data,
            state=state,
            context=context,
            status="started",
        )

        # Prefer a human readable message field if present
        content = event_data.get("message") or event_data.get("content") or ""
        step_event = event_name or event_data.get("event") or event_data.get("type")
        step_identifier = event_data.get("step_id") or _extract_step_identifier(step_event, event_data)

        # Try to resolve a UUID for the step from in-memory journey_building_flow
        step_uuid = None
        try:
            step_identifier = event_data.get("step_id") or event_data.get("stepName") or event_data.get("stepIndex")

            flow = state.get("journey_building_flow") or {}
            # ensure we have a concrete list for iteration to satisfy type checkers
            steps = list(flow.get("steps") or []) if isinstance(flow, dict) else []
            for s in steps:
                if not isinstance(s, dict):
                    continue
                # match by known keys
                if step_identifier is not None:
                    try:
                        if (
                            str(s.get("step_id")) == str(step_identifier)
                            or str(s.get("step_full_name")) == str(step_identifier)
                            or str(s.get("stepName")) == str(step_identifier)
                        ):
                            step_uuid = s.get("id")
                            break
                    except Exception:
                        pass
                # numeric match on stepIndex/order
                try:
                    if step_identifier is not None:
                        si = _to_int(step_identifier)
                        s_index = _to_int(s.get("stepIndex") if s.get("stepIndex") is not None else s.get("order"))
                        if si is not None and s_index is not None and si == s_index:
                            step_uuid = s.get("id")
                            break
                except Exception:
                    pass
        except Exception:
            logger.debug("Failed to lookup step UUID for step_started event", exc_info=True)

        sse_payload = {
            "type": "system_generated",
            "metadata": {
                "event": step_event,
                "content": f"{step_identifier} has started",
                "step_id": step_identifier,
                "step_uuid": step_uuid,
            },
        }

        events.append(_make_sse(sse_payload))
        # flag that UI may want to run post-processing (optional)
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
        _persist_step_execution_status(
            event_type=event_name or event_data.get("type") or event_data.get("event"),
            event_data=event_data,
            state=state,
            context=context,
            status="failed",
        )

        step_event = event_name or event_data.get("event") or event_data.get("type")
        content = event_data.get("message") or event_data.get("content") or ""
        step_identifier = event_data.get("step_id") or _extract_step_identifier(step_event, event_data)
        events.append(
            _make_sse(
                {
                    "type": "system_generated",
                    "metadata": {
                        "event": step_event,
                        "content": content,
                        "step_id": step_identifier,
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
    """Build workflow-definition flow_json from an IH-style execution payload (matches + model).

    Supports agent metadata on each match via ``agentMetadata``, ``agent_metadata``,
    or ``primaryAgent`` (Integration Hub).
    """
    matches = list(exec_payload.get("matches") or [])

    steps: List[Dict[str, Any]] = []
    phases_map: Dict[str, Dict[str, Any]] = {}

    for match in matches:
        if not isinstance(match, dict):
            continue
        step_number_str = match.get("stepNumber") or match.get("step_number") or ""
        order = None
        if isinstance(step_number_str, str) and step_number_str:
            try:
                parts = re.split(r"[: ]+", step_number_str)
                order = _to_int(parts[-1])
            except Exception:
                order = None

        phase_str = match.get("phase") or match.get("phase_name") or match.get("phaseName")
        phase_num = None
        phase_name = None
        if isinstance(phase_str, str) and phase_str:
            m = re.match(r"\s*Phase\s*[:\s]*?(\d+)\s*[:\-]?\s*(.*)", phase_str)
            if m:
                try:
                    phase_num = int(m.group(1))
                except Exception:
                    phase_num = None
                phase_name = m.group(2).strip() or None
            else:
                parts = phase_str.split(":", 1)
                if len(parts) > 1:
                    left, right = parts[0].strip(), parts[1].strip()
                    num_match = re.search(r"(\d+)", left)
                    if num_match:
                        try:
                            phase_num = int(num_match.group(1))
                        except Exception:
                            phase_num = None
                    phase_name = right or None

        agent_meta = (
            match.get("agentMetadata")
            or match.get("agent_metadata")
            or match.get("primaryAgent")
            or {}
        )
        if not isinstance(agent_meta, dict):
            agent_meta = {}

        model = (
            agent_meta.get("litellmModelName")
            or agent_meta.get("model")
            or exec_payload.get("model")
            or ""
        )

        try:
            agent_matches_str = json.dumps(match, ensure_ascii=False)
        except Exception:
            agent_matches_str = str(match)

        step_title = match.get("stepName") or match.get("step_name") or ""
        step_desc = match.get("stepDescription") or match.get("step_description") or ""

        step: Dict[str, Any] = {
            "id": str(uuid.uuid4()),
            "agent": {
                "name": agent_meta.get("agentName") or agent_meta.get("agent_name") or "",
                "type": agent_meta.get("agentType") or agent_meta.get("agent_type") or "",
                "model": model,
            },
            "count": None,
            "order": order if order is not None else 0,
            "phase": {"phaseNum": None, "phaseName": None},
            "title": step_title,
            "users": [],
            "layout": {"rowIndex": order if order is not None else 0},
            "status": "",
            "phaseId": None,
            "Step No.": f"Step {order}" if order is not None else "",
            "stepType": "independent",
            "Step Name": step_title,
            "documents": [],
            "mapStepId": None,
            "stepIndex": order if order is not None else 0,
            "description": step_desc,
            "parentStepId": None,
            "Pre-Requisite": None,
            "agent_matches": agent_matches_str,
            "icon": assign_step_icon(order if order is not None else 0),
        }

        if phase_num is not None:
            step["phase"]["phaseNum"] = phase_num
            pn = _to_int(phase_num)
            try:
                step["phaseId"] = f"phase-{pn}" if pn is not None else str(phase_num)
            except Exception:
                step["phaseId"] = str(phase_num)
        if phase_name:
            step["phase"]["phaseName"] = phase_name
            step["phaseTitle"] = phase_name

        if phase_num is not None or phase_name:
            key = f"{phase_num}-{phase_name}"
            if key not in phases_map:
                phases_map[key] = {
                    "id": f"phase-{int(phase_num)}" if phase_num is not None else str(uuid.uuid4()),
                    "order": phase_num if phase_num is not None else 0,
                    "title": phase_name or None,
                    "phaseIndex": phase_num if phase_num is not None else None,
                }

            try:
                step["phaseId"] = phases_map[key]["id"]
            except Exception:
                pass

        steps.append(step)

    phases = (
        sorted(
            [p for p in phases_map.values()],
            key=lambda x: (x.get("phaseIndex") is None, x.get("phaseIndex") or 0),
        )
        if phases_map
        else []
    )

    return {
        "edges": [],
        "steps": steps,
        "phases": phases,
        "$schema": "workflow-definition",
        "version": "1",
        "workflow": {"id": f"workflow-{str(uuid.uuid4())}", "title": "Workflow"},
        "execution": {
            "status": "paused",
            "progress": {
                "failed": 0,
                "success": 0,
                "warning": 0,
                "percentage": 0,
                "timeElapsed": "00:00",
            },
            "stepStates": {},
            "activePhaseId": phases[0]["id"] if phases else None,
        },
    }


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
    except Exception:
        logger.exception("handle_agent_activity: building metadata")
        metadata = {"event": "agent_activity", "message": "Agent activity"}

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


def handle_agentic_metadata(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle agentic_metadata events which include an execution_payload with matches.

    This will transform the incoming matches (which include agentMetadata) into
    a `flow_json` with `steps` and persist it via `persist_flow_json_and_emit_event`.
    """
    events: List[str] = []
    try:
        exec_payload = event_data.get("execution_payload")
        if exec_payload is None:
            logger.info("Ignoring event as execution_payload is None")
            return events, state

        if not isinstance(exec_payload, dict):
            return events, state

        flow = build_flow_json_from_execution_payload(exec_payload)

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

        # pass existing_journey_id so `persist_flow_json_and_emit_event` updates draft instead of creating a new journey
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
                flow_json=flow,
                existing_journey_id=existing_jid_uuid,
                draft_update_context=context.get("draft_update_context"),
                tenant_id=context.get("tenant_id"),
            )

            if isinstance(res, (list, tuple)) and len(res) >= 2:
                jid, sys_event = res[0], res[1]
            else:
                jid = res

            # If persist created a new journey (jid) and we don't yet have one recorded in state, set it
            if jid and not state.get("journey_building_journey_id"):
                try:
                    state["journey_building_journey_id"] = str(jid)
                except Exception:
                    pass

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


def handle_stream_event(event_type: str, event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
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

        if ih_en == "journey_lifecycle":
            if ih_estatus == "journey_run_started":
                return handle_journey_run_started(work_data, state, context)
            if ih_estatus == "journey_run_completed":
                return handle_journey_run_completed(work_data, state, context)
            if ih_estatus == "journey_run_failed":
                return handle_journey_run_failed(work_data, state, context)

        # IH ends journey execution with stream_lifecycle (stats + journey_status), not only journey_lifecycle.
        if ih_en == "stream_lifecycle":
            if ih_estatus == "started":
                return [], state
            if ih_estatus == "failed":
                return handle_journey_run_failed(work_data, state, context)
            if ih_estatus == "completed":
                tm = str(work_data.get("task_name") or "").strip().lower()
                js = str(work_data.get("journey_status") or "").strip().lower()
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
                return handle_step_completed_visualization(work_data, state, context, event_name=canon)
            if ih_estatus == "failed":
                canon = _canonical_step_stream_event_suffix(step_hint_id, step_hint_num, "failed")
                return handle_step_failed(work_data, state, context, event_name=canon)

        if ih_en == "hitl_request":
            return handle_hitl_request(work_data, state, context)
        # Capture tool_result outputs so they can be used to build MCP UI when a subsequent
        # HITL_request arrives. We keep a short rolling buffer in state.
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
                try:
                    logger.info("Buffered tool_result: tool_name=%s tool_index=%s buffer_len=%d", block.get("tool_name"), block.get("tool_index"), len(buf))
                except Exception:
                    logger.exception("Failed to log buffered tool_result")
                # Keep only the most recent tool result — the HITL UI only ever
                # needs the immediately preceding tool call, not a full history.
                state["recent_tool_results"] = buf[-1:]
                # Emit the original tool_result event unchanged
                return [_make_sse(work_data)], state
            except Exception:
                logger.exception("Failed to capture tool_result into state")
                return [_make_sse(work_data)], state

    # special-case IH chat completion chunks
    if isinstance(event_data, dict) and event_data.get("object") == "chat.completion.chunk":
        from . import streaming_event_handlers  # local import safe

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
        return handle_agentic_metadata(work_data, state, context)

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
        return handle_content_event(work_data, state, context)

    if _matches_step_lifecycle_event(event_name_str, work_data, lifecycle="started"):
        return handle_step_started(work_data, state, context, event_name=event_name_str)

    # Accept flexible completed variants including "Step: X_completed" and
    # payload-driven "<step-id>_completed".
    if _matches_step_lifecycle_event(event_name_str, work_data, lifecycle="completed"):
        return handle_step_completed_visualization(work_data, state, context, event_name=event_name_str)

    if _matches_step_lifecycle_event(event_name_str, work_data, lifecycle="failed"):
        return handle_step_failed(work_data, state, context, event_name=event_name_str)

    # handle raw chat.completion.chunk objects if present
    if work_data.get("object") == "chat.completion.chunk":
        return handle_chat_completion_chunk(event_data, state, context)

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
                fields = {
                    match.group(1): match.group(2)
                    for match in re.finditer(
                        r'<field\s+[^>]*name="([^"]+)"[^>]*value="([^"]*)"[^>]*/?>',
                        buf,
                        flags=re.IGNORECASE,
                    )
                }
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
                        # persist into state and attach to pending requests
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


def handle_hitl_request(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Normalize IH HITL_request events into a consistent SSE payload and
    register the pending request so frontend responses can be correlated.
    """
    events: List[str] = []
    try:
        req_id = str(uuid.uuid4())
        try:
            logger.info("handle_hitl_request: generated request_id=%s for event: %s", req_id, (str(event_data)[:1000] + '...') if isinstance(event_data, dict) and len(str(event_data)) > 1000 else str(event_data))
        except Exception:
            logger.exception("Failed to log handle_hitl_request event")
        # Emit the original IH event payload unmodified (preserve metadata as-is)
        try:
            # Register for correlation (store original event under generated request id)
            # Resolve workflow id from prior state or the incoming event payload
            workflow_id = _extract_workflow_id_from_state_or_event(state, event_data)
            if workflow_id:
                try:
                    # Persist into state for subsequent events
                    state["workflow_id"] = workflow_id
                except Exception:
                    logger.debug("handle_hitl_request: failed to persist workflow_id to state", exc_info=True)
            try:
                register_request(req_id, {"workflow_id": workflow_id, "event": event_data})
            except Exception:
                logger.exception("Failed to register HITL pending request")

            # Emit the raw event_data exactly as received from IH so downstream
            # LLM reformatter sees original metadata without normalization.
            # Attach the generated request_id as a lightweight correlation field
            # so the frontend can include it when posting HITL tool responses.
            try:
                if isinstance(event_data, dict):
                    emitted = dict(event_data)
                    emitted["request_id"] = req_id
                else:
                    emitted = {"raw": event_data, "request_id": req_id}
                logger.info("handle_hitl_request: emitting HITL_request with request_id=%s", req_id)
                events.append(_make_sse(emitted))
            except Exception:
                logger.exception("Failed to attach request_id to emitted HITL_request event")
        except Exception:
            logger.exception("Failed to emit raw HITL_request event")
    except Exception:
        logger.exception("Failed to normalize HITL_request event")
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

            # Emit the hidden field as content for FE
            escaped = _escape_field_value(title)
            field_xml = f'<field name="ConversationTitle" type="HIDDEN" value="{escaped}"/>'
            events.append(_make_sse({"type": "content", "content": field_xml}))

    except Exception:
        logger.exception("Error handling conversation_title event")

    return events, state
