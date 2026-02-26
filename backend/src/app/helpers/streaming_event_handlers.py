import json
import logging
import uuid
from typing import Any, Dict, List, Tuple
from uuid import UUID
from app.helpers.journey_helpers import persist_flow_json_and_emit_event

logger = logging.getLogger(__name__)


def _make_sse(event: Dict[str, Any]) -> str:
    return f"data: {json.dumps(event)}\n\n"


def handle_journey_run_started(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    stream_start_event = {"type": "stream_start"}
    events.append(_make_sse(stream_start_event))
    # mark that a stream start was emitted
    state["stream_started"] = True

    content = event_data.get("message")
    stream_content_event = {
        "type": "content",
        "content": f"{content}.\n\nPlease switch to the Preview tab to review the output of each step. \n\n",
    }
    events.append(_make_sse(stream_content_event))

    journey_run_started_event = {
        "type": "system_generated",
        "metadata": {"event": "journey_run_started", "message": "Journey run has started"},
    }
    events.append(_make_sse(journey_run_started_event))
    return events, state


def handle_journey_building_context(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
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
                existing_jid, existing_flow = get_journey_for_chat(context.get("chat_id"))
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
                        try:
                            res = append_or_create(
                                journey_id=jid_uuid,
                                project_id=context.get("project_id"),
                                step_obj=step_obj,
                                insert_index=current_step,
                            )
                            try:
                                if isinstance(res, tuple) and res[1]:
                                    events.append(_make_sse(res[1]))
                                    try:
                                        # mark that a journey_created event was received so downstream
                                        # IH post-processing knows to persist journeyJson
                                        state["journey_created_event_received"] = True
                                    except Exception:
                                        pass
                            except Exception:
                                logger.debug("No system event returned from append_or_create_draft or failed to emit it")
                        except Exception as e:
                            logger.exception("append_or_create_draft raised while appending to existing journey %s", existing_jid)
                        else:
                            logger.debug("append_or_create_draft completed for journey %s", existing_jid)
                        
            # If still no journey id, create a new one
            if not state.get("journey_building_journey_id"):
                jid, sys_event = persist_flow_json_and_emit_event(
                    chat_id=context.get("chat_id"),
                    project_id=context.get("project_id"),
                    flow_json={"steps": [step_obj]},
                )
                logger.debug("persist_flow_json_and_emit_event returned jid=%s", jid)
                if jid:
                    created_jid = str(jid)
                    state["journey_building_journey_id"] = created_jid
                    try:
                        if sys_event:
                            events.append(_make_sse(sys_event))
                            try:
                                state["journey_created_event_received"] = True
                            except Exception:
                                pass
                    except Exception:
                        logger.debug("Failed to append persist_flow_json_and_emit_event system event")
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
                    res = append_or_create(
                        journey_id=jid_uuid,
                        project_id=context.get("project_id"),
                        step_obj=step_obj,
                        insert_index=current_step,
                    )
                    try:
                        if isinstance(res, tuple) and res[1]:
                            events.append(_make_sse(res[1]))
                            try:
                                state["journey_created_event_received"] = True
                            except Exception:
                                pass
                    except Exception:
                        logger.debug("No system event returned from append_or_create_draft or failed to emit it")
                    created_jid = state.get("journey_building_journey_id")
                except Exception as e:
                    logger.error("append_or_create_draft failed: %s", e, exc_info=True)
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

    # Emit journey_created style system event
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
    events.append(_make_sse(created_event))
    try:
        state["journey_created_event_received"] = True
    except Exception:
        pass

    return events, state


def handle_journey_run_completed(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    state["journey_run_completed_flag"] = True
    content = event_data.get("message")
    stream_content_event = {"type": "content", "content": f"{content}\n\n"}
    events.append(_make_sse(stream_content_event))
    journey_run_completed_event = {
        "type": "system_generated",
        "metadata": {"event": "journey_run_completed", "message": "Journey run has completed"},
    }
    events.append(_make_sse(journey_run_completed_event))
    # mark stream end as part of run completion
    state["stream_ended"] = True
    state["needs_handleIH"] = True
    return events, state


def handle_content_event(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    if state.get("journey_run_completed_flag"):
        content = event_data.get("content")
        stream_content_event = {"type": "content", "content": f"{content}\n\n"}
        events.append(_make_sse(stream_content_event))
        events.append(_make_sse({"type": "stream_end"}))
        events.append("data: [DONE]\n\n")
        state["stream_ended"] = True
        state["needs_handleIH"] = True
    else:
        content = event_data.get("content")
        events.append(_make_sse({"type": "content", "content": f"{content}"}))
    return events, state


def handle_step_completed_visualization(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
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
                    saved_flag, uuid_step = save_vis(
                        message_id=message_id,
                        project_id=context.get("project_id"),
                        event_data=event_data,
                        chat_id=context.get("chat_id"),
                    )
                    logger.debug("save_visualization_for_step returned saved=%s uuid_step=%s", saved_flag, uuid_step)
                    if saved_flag:
                        try:
                            # prefer explicit event type if present (e.g., "Step: 5_completed")
                            event_name = event_data.get("type") or event_data.get("event") or f"{event_data.get('step_id')}_completed"
                            created_event = {
                                "type": "system_generated",
                                "metadata": {
                                    "event": event_name,
                                    "message_id": str(message_id),
                                    "step_uuid": str(uuid_step) if uuid_step is not None else None,
                                    "step_id": event_data.get("step_id"),
                                    "message": f"Step {event_data.get('step_id')} completed",
                                },
                            }
                            events.append(_make_sse(created_event))
                        except Exception:
                            logger.exception("Failed to create SSE for step visualization")
                    else:
                        logger.debug("Visualization helper did not save output for message_id=%s", message_id)
                except Exception:
                    logger.exception("Failed to save visualization for step")
        except Exception:
            logger.exception("Error handling step completed visualization")
    return events, state


def handle_step_started(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Handle a Step:*_started event and forward a lightweight SSE to the frontend.

    This will emit a `step_started` SSE event with the step identifier and any
    message content so the UI can react to the start of a step.
    """
    events: List[str] = []
    try:
        # Prefer a human readable message field if present
        content = event_data.get("message") or event_data.get("content") or ""
        step_event = event_data.get("event") or event_data.get("type")

        # Try to resolve a UUID for the step from in-memory journey_building_flow
        step_uuid = None
        try:
            step_identifier = event_data.get("step_id") or event_data.get("stepName") or event_data.get("stepIndex")
            flow = state.get("journey_building_flow") or {}
            steps = flow.get("steps") if isinstance(flow, dict) else []
            if isinstance(steps, list):
                for s in steps:
                    if not isinstance(s, dict):
                        continue
                    # match by known keys
                    if step_identifier is not None:
                        try:
                            if str(s.get("step_id")) == str(step_identifier) or str(s.get("step_full_name")) == str(step_identifier) or str(s.get("stepName")) == str(step_identifier):
                                step_uuid = s.get("id")
                                break
                        except Exception:
                            pass
                    # numeric match on stepIndex/order
                    try:
                        if step_identifier is not None:
                            if int(step_identifier) == int(s.get("stepIndex") if s.get("stepIndex") is not None else s.get("order")):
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
                "content": f"{event_data.get('step_id')} has started",
                "step_id": event_data.get("step_id"),
                "step_uuid": step_uuid,
            },
        }

        events.append(_make_sse(sse_payload))
        # flag that UI may want to run post-processing (optional)
        state["last_step_started"] = step_event
    except Exception:
        logger.exception("Error handling step started event")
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


def handle_stream_event(event_type: str, event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    """Dispatch a single parsed event to the appropriate handler.

    Returns a list of SSE event strings to yield and the updated state.
    """
    # route
    # special-case IH chat completion chunks
    if isinstance(event_data, dict) and event_data.get("object") == "chat.completion.chunk":
        from . import streaming_event_handlers  # local import safe

    if event_type == "project_init_response":
        return handle_save_project(event_data, state, context)

    if event_type == "journey_run_started":
        return handle_journey_run_started(event_data, state, context)

    if event_type == "journey_building_context":
        return handle_journey_building_context(event_data, state, context)

    if event_type == "journey_run_completed":
        return handle_journey_run_completed(event_data, state, context)
    
    if event_type == "workflow_step_generation_complete":
        return handle_workflow_step_generation_complete(event_data, state, context)
    
    if event_type == "content":
        return handle_content_event(event_data, state, context)

    if event_type and event_type.startswith("Step") and event_type.endswith("_started"):
        return handle_step_started(event_data, state, context)

    # Accept both "Step: X_completed" and "Step X_completed" formats
    if event_type and event_type.startswith("Step") and event_type.endswith("_completed") and "output" in event_data:
        return handle_step_completed_visualization(event_data, state, context)

    # handle raw chat.completion.chunk objects if present
    if isinstance(event_data, dict) and event_data.get("object") == "chat.completion.chunk":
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
    state["stream_ended"] = True
    return events, state


def handle_chat_completion_chunk(event_data: Dict[str, Any], state: Dict, context: Dict) -> Tuple[List[str], Dict]:
    events: List[str] = []
    # follows existing logic to accumulate content and journeyJson markers
    delta = None
    if event_data.get("choices"):
        delta = event_data["choices"][0].get("delta", {})

    content = delta.get("content") if delta else None

    if content:
        # Start buffering if <metadata> appears
        if "<metadata>" in content:
            state["in_metadata"] = True
            state["metadata_buffer"] = state.get("metadata_buffer", "")

        if state.get("in_metadata"):
            state["metadata_buffer"] = state.get("metadata_buffer", "") + (content or "")

        # Stop buffering and extract if </metadata> appears
        if "</metadata>" in content and state.get("in_metadata"):
            state["in_metadata"] = False
            # Use a safe, linear-time parse to extract the ConversationTitle value
            buf = state.get("metadata_buffer", "")
            try:
                key = 'name="ConversationTitle"'
                kidx = buf.find(key)
                if kidx != -1:
                    # look for value="..." after the key
                    vidx = buf.find('value="', kidx)
                    if vidx != -1:
                        start = vidx + len('value="')
                        end = buf.find('"', start)
                        if end != -1:
                            journey_title = buf[start:end]
                            state["journey_title"] = journey_title
                            # attempt to update via context callback if provided
                            update_chat_title = context.get("update_chat_session_title")
                            if callable(update_chat_title):
                                try:
                                    update_chat_title(str(context.get("chat_id")), journey_title)
                                except Exception:
                                    logger.exception("Failed to update chat session title from metadata")
            except Exception:
                logger.exception("Failed to parse metadata buffer for ConversationTitle")
            state["metadata_buffer"] = ""

    # If this chunk is a marker for end of stream
    if event_data and event_data.get("data") == "[DONE]":
        events.append("data: [DONE]\n\n")
        # mark end of stream and request post-processing
        state["stream_ended"] = True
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
            state["chatResponse"] = state.get("chatResponse", "") + content
            events.append(_make_sse({"type": "content", "content": content}))

    # Track model if present
    if "model" in event_data and not state.get("model_used"):
        state["model_used"] = event_data.get("model")

    return events, state
