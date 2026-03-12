import logging
import json
import copy
from typing import Any
from uuid import UUID
import uuid
from datetime import datetime, timezone
import re

from sqlmodel import Session, select, desc

from app.db.engine import engine
from app.db.models import JourneyDraft

logger = logging.getLogger(__name__)


def _normalize_text(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip().lower()
    return " ".join(text.split())


def _extract_step_index(step: dict) -> int | None:
    if not isinstance(step, dict):
        return None
    raw = step.get("stepIndex")
    if raw is None:
        raw = step.get("order")
    try:
        if raw is None:
            return None
        return int(raw)
    except Exception:
        return None


def _extract_step_name(step: dict) -> str:
    if not isinstance(step, dict):
        return ""
    return (
        step.get("stepName")
        or step.get("Step Name")
        or step.get("title")
        or step.get("step_full_name")
        or ""
    )


def _extract_step_description(step: dict) -> str:
    if not isinstance(step, dict):
        return ""
    return step.get("stepDescription") or step.get("description") or ""


def _extract_step_phase(step: dict) -> str:
    if not isinstance(step, dict):
        return ""
    phase = step.get("phase") or {}
    if isinstance(phase, dict):
        return phase.get("phaseName") or step.get("phaseTitle") or ""
    return step.get("phaseTitle") or ""


def _extract_agent_signature(step: dict) -> tuple[str, str, str]:
    if not isinstance(step, dict):
        return "", "", ""
    agent = step.get("agent") or {}
    if not isinstance(agent, dict):
        return "", "", ""
    return (
        _normalize_text(agent.get("name")),
        _normalize_text(agent.get("type")),
        _normalize_text(agent.get("model")),
    )


def _step_definitions_match(existing_step: dict, incoming_step: dict) -> bool:
    """Return True when two steps represent the same definition.

    We treat a step as unchanged when non-empty definition fields do not conflict
    across name/description/phase/agent signatures.
    """
    ex_name = _normalize_text(_extract_step_name(existing_step))
    in_name = _normalize_text(_extract_step_name(incoming_step))
    ex_desc = _normalize_text(_extract_step_description(existing_step))
    in_desc = _normalize_text(_extract_step_description(incoming_step))
    ex_phase = _normalize_text(_extract_step_phase(existing_step))
    in_phase = _normalize_text(_extract_step_phase(incoming_step))
    ex_agent = _extract_agent_signature(existing_step)
    in_agent = _extract_agent_signature(incoming_step)

    has_any_definition = bool(ex_name or in_name or ex_desc or in_desc)
    if not has_any_definition:
        return False

    if ex_name and in_name and ex_name != in_name:
        return False
    if ex_desc and in_desc and ex_desc != in_desc:
        return False
    if ex_phase and in_phase and ex_phase != in_phase:
        return False

    # Only enforce agent equality when both sides contain concrete agent data.
    if any(ex_agent) and any(in_agent) and ex_agent != in_agent:
        return False

    return True


def merge_incoming_flow_with_existing_step_state(existing_flow: dict | None, incoming_flow: dict | None) -> dict:
    """Merge incoming flow with existing draft step identity/state.

    For unchanged step definitions, preserve existing step UUID and execution
    status so already-completed outputs remain linked.
    """
    if not isinstance(incoming_flow, dict):
        return incoming_flow or {"steps": []}

    if not isinstance(existing_flow, dict):
        return incoming_flow

    incoming_steps = list(incoming_flow.get("steps") or [])
    existing_steps = list(existing_flow.get("steps") or [])
    if not incoming_steps or not existing_steps:
        return incoming_flow

    existing_by_index: dict[int, dict] = {}
    existing_by_signature: dict[tuple[str, str], dict] = {}

    for existing_step in existing_steps:
        if not isinstance(existing_step, dict):
            continue
        idx = _extract_step_index(existing_step)
        if idx is not None:
            existing_by_index[idx] = existing_step

        key = (
            _normalize_text(_extract_step_name(existing_step)),
            _normalize_text(_extract_step_description(existing_step)),
        )
        if key != ("", ""):
            existing_by_signature[key] = existing_step

    merged_steps: list[dict] = []
    for incoming_step in incoming_steps:
        if not isinstance(incoming_step, dict):
            continue

        merged_step = dict(incoming_step)
        matched_existing: dict | None = None

        idx = _extract_step_index(merged_step)
        if idx is not None:
            candidate = existing_by_index.get(idx)
            if candidate and _step_definitions_match(candidate, merged_step):
                matched_existing = candidate

        if matched_existing is None:
            key = (
                _normalize_text(_extract_step_name(merged_step)),
                _normalize_text(_extract_step_description(merged_step)),
            )
            candidate = existing_by_signature.get(key)
            if candidate and _step_definitions_match(candidate, merged_step):
                matched_existing = candidate

        if matched_existing:
            preserved_id = matched_existing.get("id")
            if preserved_id:
                merged_step["id"] = preserved_id

            existing_status = matched_existing.get("status")
            incoming_status = merged_step.get("status")
            if existing_status and (incoming_status is None or str(incoming_status).strip() == ""):
                merged_step["status"] = existing_status

            for passthrough_key in ("step_id", "step_full_name", "updated_at"):
                if matched_existing.get(passthrough_key) and not merged_step.get(passthrough_key):
                    merged_step[passthrough_key] = matched_existing.get(passthrough_key)

        merged_steps.append(merged_step)

    flow_out = dict(incoming_flow)
    flow_out["steps"] = merged_steps

    # Preserve existing execution stepStates entries for retained step UUIDs.
    try:
        existing_exec = (existing_flow.get("execution") or {}) if isinstance(existing_flow, dict) else {}
        incoming_exec = dict(flow_out.get("execution") or {})
        existing_step_states = dict(existing_exec.get("stepStates") or {})
        incoming_step_states = dict(incoming_exec.get("stepStates") or {})

        for step in merged_steps:
            sid = step.get("id")
            if sid and sid in existing_step_states and sid not in incoming_step_states:
                incoming_step_states[sid] = existing_step_states[sid]

        incoming_exec["stepStates"] = incoming_step_states
        flow_out["execution"] = incoming_exec
    except Exception:
        logger.debug("Failed to merge execution.stepStates for incoming flow", exc_info=True)

    return flow_out


def persist_flow_json_and_emit_event(
    chat_id: UUID,
    project_id: UUID | None,
    flow_json: dict,
    existing_journey_id: UUID | None = None,
) -> tuple[UUID | None, dict | None]:
    """Create or update a journey's flow_json and return (journey_id, system_event).

    If `existing_journey_id` is provided, this will append a new `JourneyDraft`
    for that journey. Otherwise it will call the higher-level `create_journey`
    service to create a new journey and return the created id.
    """
    try:
        from app.services.journey_service import create_journey

        # Update existing journey by creating a new draft
        if existing_journey_id:
            with Session(engine) as session:
                existing_flow = None
                try:
                    latest_stmt = (
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == UUID(str(existing_journey_id)))
                        .order_by(desc(JourneyDraft.updated_at))
                    )
                    latest_draft = session.exec(latest_stmt).first()
                    if latest_draft and latest_draft.flow_json:
                        existing_flow = latest_draft.flow_json
                        if isinstance(existing_flow, str):
                            try:
                                existing_flow = json.loads(existing_flow)
                            except Exception:
                                existing_flow = None
                except Exception:
                    logger.debug("Failed to load latest draft for merge on journey %s", existing_journey_id, exc_info=True)

                try:
                    # convert incoming flow to workflow-definition shape before persisting
                    try:
                        flow_to_store = convert_flow_to_workflow_definition(flow_json)
                    except Exception:
                        flow_to_store = flow_json

                    if existing_flow:
                        flow_to_store = merge_incoming_flow_with_existing_step_state(existing_flow, flow_to_store)

                    _dump = json.dumps(flow_to_store, ensure_ascii=False)
                except Exception:
                    try:
                        _dump = str(flow_json)
                    except Exception:
                        _dump = "<unserializable>"
                logger.debug("Persisting new draft for existing journey %s: %s", existing_journey_id, _dump)
                new_draft = JourneyDraft(
                    journey_id=UUID(str(existing_journey_id)),
                    project_id=project_id,
                    flow_json=flow_to_store,
                    flow_metadata={},
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=datetime.now(timezone.utc),
                )
                session.add(new_draft)
                session.commit()

            system_event = {
                "type": "system_generated",
                "metadata": {
                    "event": "journey_created",
                    "journey_id": str(existing_journey_id),
                    "message": "Journey updated successfully and event sent to browser",
                },
            }
            return existing_journey_id, system_event

        # Create a new journey via the journey service
        try:
            # convert to workflow-definition for storage
            try:
                flow_to_store = convert_flow_to_workflow_definition(flow_json)
            except Exception:
                flow_to_store = flow_json
            _dump = json.dumps(flow_to_store, ensure_ascii=False)
        except Exception:
            try:
                _dump = str(flow_json)
            except Exception:
                _dump = "<unserializable>"
        logger.debug("Creating new journey for chat %s with flow_json=%s", chat_id, _dump)

        journey_dict = create_journey(
            chat_id=str(chat_id),
            flow_json=flow_to_store,
            project_id=str(project_id) if project_id else None,
        )

        new_jid = UUID(journey_dict["journey_id"])

        system_event = {
            "type": "system_generated",
            "metadata": {
                "event": "journey_created",
                "journey_id": str(new_jid),
                "message": "Journey created successfully and event sent to browser",
            },
        }

        return new_jid, system_event

    except Exception as e:
        logger.error("Failed to persist flow_json for chat %s: %s", chat_id, e, exc_info=True)
        raise


def create_journey_from_flow(chat_id: UUID, project_id: UUID | None, flow_json: dict) -> UUID:
    """Thin wrapper around `create_journey` that returns a UUID."""
    from app.services.journey_service import create_journey

    journey_dict = create_journey(
        chat_id=str(chat_id),
        flow_json=flow_json,
        project_id=str(project_id) if project_id else None,
    )
    return UUID(journey_dict["journey_id"])
def convert_flow_to_workflow_definition(flow_json: dict, workflow_id: str | None = None, title: str | None = None) -> dict:
    """Convert an existing `flow_json` into a workflow-definition schema.

    The function groups steps into `phases` (using `phaseId` when present),
    maps step fields to the requested shape, preserves edges if present, and
    emits an `execution` block with basic progress placeholders.

    Args:
        flow_json: Existing flow_json with `steps` (and optionally `edges`/`flow_metadata`).
        workflow_id: Optional id for the workflow (defaults to a deterministic id).
        title: Optional workflow title.

    Returns:
        A dict following the requested workflow-definition structure.
    """
    if not flow_json:
        flow_json = {"steps": []}

    if isinstance(flow_json, dict) and flow_json.get("$schema") == "workflow-definition":
        return flow_json

    incoming_title = (
        title
        or flow_json.get("workflow_title")
        or (flow_json.get("workflow") or {}).get("title")
    )

    steps = list(flow_json.get("steps", []) or [])
    phases_input = list(flow_json.get("phases", []) or [])

    # Build phases map from steps' phaseId or phase.phaseId or phaseTitle
    phases_map: dict = {}
    for s in steps:
        pid = s.get("phaseId") or (s.get("phase") or {}).get("phaseId")
        phase_num = None
        try:
            phase_num = int((s.get("phase") or {}).get("phaseNum") or s.get("phaseNum") or (None))
        except Exception:
            phase_num = None

        if not pid:
            # fallback to a synthetic phase id based on phase_num or 1
            pid = f"phase-{phase_num if phase_num else 1}"

        if pid not in phases_map:
            phases_map[pid] = {
                "id": pid,
                "phaseIndex": phase_num if phase_num is not None else (len(phases_map) + 1),
                "title": (s.get("phaseTitle") or (s.get("phase") or {}).get("phaseName") or f"Phase {len(phases_map)+1}"),
                "order": (phase_num if phase_num is not None else (len(phases_map) + 1)),
            }

    if not steps and phases_input:
        for p in phases_input:
            try:
                phase_num = p.get("phase_index") or p.get("phaseIndex") or p.get("order")
                try:
                    phase_num = int(phase_num)
                except Exception:
                    phase_num = None
                pid = p.get("id") or f"phase-{phase_num if phase_num is not None else (len(phases_map) + 1)}"
                if pid not in phases_map:
                    phases_map[pid] = {
                        "id": pid,
                        "phaseIndex": phase_num if phase_num is not None else (len(phases_map) + 1),
                        "title": p.get("phase_title") or p.get("title") or f"Phase {len(phases_map)+1}",
                        "order": phase_num if phase_num is not None else (len(phases_map) + 1),
                    }
                    if p.get("phase_desc") is not None:
                        phases_map[pid]["description"] = p.get("phase_desc")
                    if p.get("subphases") is not None:
                        phases_map[pid]["subphases"] = p.get("subphases")
            except Exception:
                continue

    # Create ordered phases list
    phases = sorted(list(phases_map.values()), key=lambda x: x.get("order", 0))

    # Map steps to target keys
    mapped_steps = []
    for s in sorted(steps, key=lambda x: x.get("order") or x.get("stepIndex") or 0):
        sid = s.get("id") or f"step-{s.get('stepIndex') or s.get('order') or uuid.uuid4()}"
        phase_id = s.get("phaseId") or (s.get("phase") or {}).get("phaseId") or (phases[0]["id"] if phases else None)
        step_index = s.get("stepIndex") or s.get("order") or None
        step_title = s.get("stepName") or s.get("step_full_name") or s.get("title")
        step_desc = s.get("stepDescription") or s.get("description") or ""

        # Build a small `phase` object to attach to each step for downstream consumers
        phase_info = None
        try:
            if phase_id and phases_map.get(phase_id):
                phase_info = phases_map.get(phase_id)
            else:
                # fallback to any phase metadata present on the step itself
                p = s.get("phase") or {}
                phase_info = {"phaseIndex": None, "title": None}
                try:
                    phase_info["phaseIndex"] = int(p.get("phaseNum") or s.get("phaseNum") or (None))
                except Exception:
                    phase_info["phaseIndex"] = None
                phase_info["title"] = p.get("phaseName") or s.get("phaseTitle") or None
        except Exception:
            phase_info = {"phaseIndex": None, "title": None}

        # normalize agent_matches to a JSON string (first match) to keep storage compact
        am_raw = s.get("agent_matches") or s.get("agentMatches")
        am_str = None
        if am_raw is not None:
            try:
                if isinstance(am_raw, str):
                    am_str = am_raw
                elif isinstance(am_raw, list) and len(am_raw) > 0:
                    am_str = json.dumps(am_raw[0], ensure_ascii=False)
                elif isinstance(am_raw, dict):
                    am_str = json.dumps(am_raw, ensure_ascii=False)
                else:
                    am_str = json.dumps(am_raw, ensure_ascii=False)
            except Exception:
                try:
                    am_str = str(am_raw)
                except Exception:
                    am_str = None

        mapped = {
            "id": sid,
            "phaseId": phase_id,
            "phase": {"phaseNum": (phase_info.get("phaseIndex") if phase_info else None), "phaseName": (phase_info.get("title") if phase_info else None)},
            "mapStepId": s.get("mapStepId"),
            "parentStepId": s.get("parentStepId"),
            "order": s.get("order") or (step_index if step_index is not None else 0),
            "stepIndex": step_index,
            "title": step_title,
            "description": step_desc,
            "Step No.": s.get("step_id") or f"Step: {step_index}" if step_index is not None else None,
            "Step Name": step_title,
            # avoid duplicate 'Description' key; keep canonical 'description' and display 'Step Name'
            "Pre-Requisite": s.get("stepPre-Requisite") or s.get("Pre-Requisite") or None,
            "count": s.get("count"),
            "status": s.get("status") or "",
            "stepType": s.get("stepType") or s.get("type") or "independent",
            "layout": s.get("layout") or {"rowIndex": 0},
            "agent": s.get("agent") or {"name": "", "model": ""},
            "agent_matches": am_str,
            "users": s.get("users") or [],
            "documents": s.get("documents") or [],
            # pass-through for optional icon field assigned during step creation
            "icon": s.get("icon"),
        }

        mapped_steps.append(mapped)

    # Basic execution block (placeholders). If step-level states are present, populate.
    execution = {
        "activePhaseId": phases[0]["id"] if phases else None,
        "status": "paused",
        "progress": {"success": 0, "warning": 0, "failed": 0, "percentage": 0, "timeElapsed": "00:00"},
        "stepStates": {},
    }

    # If steps contain execution hints (e.g., step.get('execution') or step.get('state')), aggregate them
    success = warning = failed = 0
    for ms in mapped_steps:
        st = ms.get("status") or ""
        if st.lower() == "success":
            success += 1
        elif st.lower() == "warning":
            warning += 1
        elif st.lower() == "failed":
            failed += 1

    total = len(mapped_steps)
    percentage = int((success / total) * 100) if total else 0
    execution["progress"] = {"success": success, "warning": warning, "failed": failed, "percentage": percentage, "timeElapsed": "00:00"}

    workflow_def = {
        "$schema": "workflow-definition",
        "version": "1",
        "workflow": {"id": workflow_id or "workflow-" + str(uuid.uuid4()), "title": incoming_title or "Workflow"},
        "phases": phases,
        "steps": mapped_steps,
        "execution": execution,
    }

    return workflow_def


def append_or_create_draft(
    journey_id: UUID,
    project_id: UUID | None,
    flow_json: dict | None = None,
    step_obj: dict | None = None,
    insert_index: int | None = None,
    flow_metadata: dict | None = None,
) -> None:
    """Append or merge a step into the latest JourneyDraft for the given journey_id.

    If `step_obj` is provided, it will be inserted/merged into the latest draft's
    `flow_json['steps']` at the 1-based `insert_index` (if provided) or appended.
    Otherwise, if `flow_json` is provided, a new draft is created with that flow.
    """
    try:
        # sanitize incoming step_obj and flow_json to avoid malformed strings
        def _sanitize_string(s: str) -> str:
            if not isinstance(s, str):
                return s
            # replace escaped-quote sequences like \" with plain "
            s = s.replace('\\"', '"')
            # remove non-printable control characters except common whitespace
            s = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", s)
            # normalize CRLF and trim
            s = s.replace('\r\n', '\n').replace('\r', '\n')
            return s.strip()

        def _sanitize_flow_data(obj):
            if obj is None:
                return obj
            if isinstance(obj, str):
                return _sanitize_string(obj)
            if isinstance(obj, dict):
                out = {}
                for k, v in obj.items():
                    # normalize agent_matches to a JSON string containing a single object
                    if k == "agent_matches":
                        try:
                            if isinstance(v, list) and len(v) > 0:
                                out[k] = json.dumps(_sanitize_flow_data(v[0]), ensure_ascii=False)
                            elif isinstance(v, dict):
                                out[k] = json.dumps(_sanitize_flow_data(v), ensure_ascii=False)
                            else:
                                out[k] = _sanitize_flow_data(v)
                        except Exception:
                            out[k] = ""
                    else:
                        out[k] = _sanitize_flow_data(v)
                return out
            if isinstance(obj, list):
                return [_sanitize_flow_data(x) for x in obj]
            return obj

        if step_obj is not None:
            step_obj = _sanitize_flow_data(step_obj)
            try:
                # normalize and validate using Pydantic StepModel
                from app.helpers.step_models import normalize_step_dict

                step_obj = normalize_step_dict(step_obj)
            except Exception:
                pass
        if flow_json is not None:
            flow_json = _sanitize_flow_data(flow_json)

        # helper to detect placeholder step names like "Step 1"
        def _is_placeholder_name(n: str) -> bool:
            if not n:
                return True
            try:
                ns = str(n).strip()
                if not ns:
                    return True
                # exact 'Step' patterns
                if re.match(r'^Step\s*\d+\s*$', ns, flags=re.IGNORECASE):
                    return True
                return False
            except Exception:
                return False

        # If caller provided an explicit flow_json (legacy), merge descriptions
        # from the latest draft (if any) to avoid losing stepDescription values
        if step_obj is None and flow_json is not None:
            with Session(engine) as session:
                # try to fetch latest existing draft for this journey
                try:
                    _jid = UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id
                except Exception:
                    _jid = journey_id

                stmt = (
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == _jid)
                    .order_by(
                        desc(JourneyDraft.updated_at),
                        desc(JourneyDraft.draft_id),
                    )
                )
                res = session.exec(stmt)
                existing = res.first()

                merged_flow = copy.deepcopy(flow_json)
                try:
                    prev_steps = []
                    if existing and existing.flow_json:
                        prev = existing.flow_json
                        if isinstance(prev, str):
                            try:
                                prev = json.loads(prev)
                            except Exception:
                                prev = {"steps": []}
                        prev_steps = list(prev.get("steps", []) or [])

                    prev_map = {}
                    for es in prev_steps:
                        try:
                            key = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            prev_map[int(key)] = es
                        except Exception:
                            continue

                    new_steps = list(merged_flow.get("steps", []) or [])
                    for ns in new_steps:
                        try:
                            key = ns.get("stepIndex") if ns.get("stepIndex") is not None else ns.get("order")
                            if key is None:
                                continue
                            ik = int(key)
                            # preserve non-empty stepDescription from previous
                            if (not ns.get("stepDescription") or str(ns.get("stepDescription")).strip() == "") and prev_map.get(ik):
                                prev_desc = prev_map[ik].get("stepDescription")
                                if prev_desc and str(prev_desc).strip() != "":
                                    ns["stepDescription"] = prev_desc
                            # preserve meaningful stepName (avoid placeholder like "Step 1")
                            try:
                                incoming_name = (ns.get("stepName") or "").strip()
                                prev_name = prev_map.get(ik, {}).get("stepName") if prev_map.get(ik) else None
                                if (_is_placeholder_name(incoming_name) and prev_name and not _is_placeholder_name(prev_name)):
                                    ns["stepName"] = prev_name
                                    # also preserve full name/id if present
                                    if prev_map[ik].get("step_full_name") and not ns.get("step_full_name"):
                                        ns["step_full_name"] = prev_map[ik].get("step_full_name")
                                    if prev_map[ik].get("step_id") and not ns.get("step_id"):
                                        ns["step_id"] = prev_map[ik].get("step_id")
                            except Exception:
                                pass
                        except Exception:
                            continue

                    merged_flow["steps"] = new_steps
                except Exception:
                    logger.debug("Failed to merge step descriptions from existing draft", exc_info=True)

                try:
                    # convert merged flow into workflow-definition for consistent storage
                    try:
                        merged_to_store = convert_flow_to_workflow_definition(merged_flow)
                    except Exception:
                        merged_to_store = merged_flow
                except Exception:
                    merged_to_store = merged_flow

                new_draft = JourneyDraft(
                    journey_id=journey_id,
                    project_id=project_id,
                    flow_json=merged_to_store,
                    flow_metadata=flow_metadata if flow_metadata is not None else {},
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=datetime.now(timezone.utc),
                )
                try:
                    _dump = json.dumps(merged_to_store, ensure_ascii=False)
                except Exception:
                    try:
                        _dump = str(merged_to_store)
                    except Exception:
                        _dump = "<unserializable>"
                logger.debug("Persisting merged flow draft for journey %s: %s", journey_id, _dump)
                session.add(new_draft)
                session.commit()
                return UUID(str(journey_id)), {
                    "type": "system_generated",
                    "metadata": {
                        "event": "journey_created",
                        "journey_id": str(journey_id),
                        "message": "Journey updated (merged flow) and event available",
                    },
                }

        # If a single step_obj is supplied, merge into latest draft
        with Session(engine) as session:
            # Normalize journey_id to UUID for reliable comparisons
            try:
                _jid = UUID(str(journey_id))
            except Exception:
                _jid = journey_id

            stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == _jid)
                .order_by(
                    desc(JourneyDraft.updated_at),
                    desc(JourneyDraft.draft_id),
                )
            )
            result = session.exec(stmt)
            draft = result.first()

            # Debug incoming step index if provided
            try:
                incoming_idx = None
                if step_obj is not None:
                    incoming_idx = step_obj.get('stepIndex') or step_obj.get('order')
            except Exception:
                logger.exception("append_or_create_draft: failed to read incoming step index")
            now = datetime.now(timezone.utc)

            if draft:
                flow = draft.flow_json or {}
                if isinstance(flow, str):
                    try:
                        flow = json.loads(flow)
                    except Exception:
                        flow = {"steps": []}

                steps = list(flow.get("steps", []) or [])
                # Determine target index (0-based) from 1-based insert_index
                target_idx = None
                if insert_index is not None:
                    try:
                        target_idx = max(0, int(insert_index) - 1)
                    except Exception:
                        target_idx = None

                # Try to match existing step by numeric stepIndex/order
                matched = None
                # Log existing steps for diagnostics
                try:
                    existing_steps_summary = [
                        {"id": es.get("id"), "stepIndex": es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order"), "stepName": es.get("stepName")} for es in steps
                    ]
                    logger.debug(
                        "append_or_create_draft incoming_idx=%s insert_index=%s existing_steps=%s",
                        incoming_idx,
                        insert_index,
                        existing_steps_summary,
                    )
                except Exception:
                    logger.debug("append_or_create_draft: failed to summarize existing steps", exc_info=True)

                if step_obj is not None:
                    try:
                        incoming_numeric = int(step_obj.get("stepIndex", step_obj.get("order", -1)))
                    except Exception:
                        incoming_numeric = None

                    for es in steps:
                        try:
                            es_index = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            if es_index is None:
                                continue
                            if incoming_numeric is not None and int(es_index) == int(incoming_numeric):
                                # Safety: do not overwrite an existing step with an incoming step that lacks a stepName
                                incoming_name = (step_obj.get("stepName") or "").strip()
                                if not incoming_name:
                                    logger.debug(
                                        "Skipping merge for stepIndex=%s because incoming stepName is empty; will append/insert instead",
                                        incoming_numeric,
                                    )
                                    matched = None
                                    break
                                matched = es
                                break
                        except Exception:
                            continue

                if matched:
                    # Only merge/replace if incoming step has meaningful content.
                    incoming_has_content = False
                    try:
                        if step_obj is not None:
                            name = (step_obj.get("stepName") or "").strip()
                            step_desc = (step_obj.get("stepDescription") or "").strip()
                            am = step_obj.get("agent_matches")
                            if name or step_desc or (am is not None and am != "" and am != [] and am != {}):
                                incoming_has_content = True
                    except Exception:
                        incoming_has_content = True

                    if not incoming_has_content:
                        # Skip merging to avoid overwriting richer existing step with an empty payload
                        logger.debug(
                            "Skipping replacement of existing step id=%s stepIndex=%s because incoming step has no content",
                            matched.get("id"),
                            matched.get("stepIndex") if matched.get("stepIndex") is not None else matched.get("order"),
                        )
                        matched = None

                if matched:
                    # Preserve internal id if present
                    preserved_id = matched.get("id")
                    merged = {**matched, **(step_obj or {})}
                    if preserved_id:
                        merged["id"] = preserved_id
                    merged.setdefault("updated_at", now.isoformat())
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
                # Deepcopy flow to avoid accidental mutation of previous draft objects
                flow_out = copy.deepcopy(flow)
                # preserve non-empty stepDescription values from previous flow when possible
                try:
                    prev_steps = list(flow.get("steps", []) or [])
                    prev_map = {}
                    for es in prev_steps:
                        try:
                            key = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            prev_map[int(key)] = es
                        except Exception:
                            continue

                    # ensure steps is a fresh list
                    new_steps = []
                    for ns in steps:
                        try:
                            key = ns.get("stepIndex") if ns.get("stepIndex") is not None else ns.get("order")
                            if key is None:
                                new_steps.append(ns)
                                continue
                            ik = int(key)
                            if (not ns.get("stepDescription") or str(ns.get("stepDescription")).strip() == "") and prev_map.get(ik):
                                prev_desc = prev_map[ik].get("stepDescription")
                                if prev_desc and str(prev_desc).strip() != "":
                                    ns["stepDescription"] = prev_desc
                            # preserve meaningful stepName (avoid placeholder like "Step 1")
                            try:
                                incoming_name = (ns.get("stepName") or "").strip()
                                prev_name = prev_map.get(ik, {}).get("stepName") if prev_map.get(ik) else None
                                if (_is_placeholder_name(incoming_name) and prev_name and not _is_placeholder_name(prev_name)):
                                    ns["stepName"] = prev_name
                                    if prev_map[ik].get("step_full_name") and not ns.get("step_full_name"):
                                        ns["step_full_name"] = prev_map[ik].get("step_full_name")
                                    if prev_map[ik].get("step_id") and not ns.get("step_id"):
                                        ns["step_id"] = prev_map[ik].get("step_id")
                            except Exception:
                                pass
                        except Exception:
                            pass
                        new_steps.append(ns)

                    flow_out["steps"] = new_steps
                except Exception:
                    flow_out["steps"] = steps

                try:
                    try:
                        flow_out_to_store = convert_flow_to_workflow_definition(flow_out)
                    except Exception:
                        flow_out_to_store = flow_out
                except Exception:
                    flow_out_to_store = flow_out

                new_draft = JourneyDraft(
                    journey_id=UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id,
                    project_id=project_id,
                    flow_json=flow_out_to_store,
                    flow_metadata=flow_metadata if flow_metadata is not None else {},
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=now,
                )
                try:
                    _dump = json.dumps(flow_out_to_store, ensure_ascii=False)
                except Exception:
                    try:
                        _dump = str(flow_out_to_store)
                    except Exception:
                        _dump = "<unserializable>"
                logger.debug("Persisting updated draft for journey %s: %s", journey_id, _dump)
                session.add(new_draft)
                session.commit()
                return UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id, {
                    "type": "system_generated",
                    "metadata": {
                        "event": "journey_created",
                        "journey_id": str(journey_id),
                        "message": "Journey draft updated and event available",
                    },
                }

            # No existing draft: create a new draft with the supplied step
            new_flow = {"steps": [step_obj]} if step_obj is not None else (flow_json or {"steps": []})
            # If there is no draft but a previous draft exists historically, prefer its meaningful stepName
            if step_obj is not None:
                try:
                    # attempt to find any previous draft for this journey to recover meaningful names
                    prev_stmt = (
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == _jid)
                        .order_by(
                            desc(JourneyDraft.updated_at),
                            desc(JourneyDraft.draft_id),
                        )
                    )
                    prev = session.exec(prev_stmt).first()
                    if prev and getattr(prev, "flow_json", None):
                        prev_flow = prev.flow_json
                        if isinstance(prev_flow, str):
                            try:
                                prev_flow = json.loads(prev_flow)
                            except Exception:
                                prev_flow = {"steps": []}

                        prev_steps = list(prev_flow.get("steps", []) or [])
                        prev_map = {}
                        for es in prev_steps:
                            try:
                                key = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                                prev_map[int(key)] = es
                            except Exception:
                                continue

                        try:
                            incoming_key = step_obj.get("stepIndex") if step_obj.get("stepIndex") is not None else step_obj.get("order")
                            if incoming_key is not None:
                                ik = int(incoming_key)
                                prev_entry = prev_map.get(ik)
                                if prev_entry:
                                    prev_name = prev_entry.get("stepName")
                                    incoming_name = (step_obj.get("stepName") or "").strip()
                                    if (_is_placeholder_name(incoming_name) and prev_name and not _is_placeholder_name(prev_name)):
                                        step_obj["stepName"] = prev_name
                                        if prev_entry.get("step_full_name") and not step_obj.get("step_full_name"):
                                            step_obj["step_full_name"] = prev_entry.get("step_full_name")
                                        if prev_entry.get("step_id") and not step_obj.get("step_id"):
                                            step_obj["step_id"] = prev_entry.get("step_id")
                        except Exception:
                            pass
                except Exception:
                    logger.debug("No previous draft found or failed to recover previous step names", exc_info=True)
            try:
                try:
                    new_flow_to_store = convert_flow_to_workflow_definition(new_flow)
                except Exception:
                    new_flow_to_store = new_flow
            except Exception:
                new_flow_to_store = new_flow

            new_draft = JourneyDraft(
                journey_id=UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id,
                project_id=project_id,
                flow_json=new_flow_to_store,
                flow_metadata=flow_metadata if flow_metadata is not None else {},
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=now,
            )
            try:
                _dump = json.dumps(new_flow_to_store, ensure_ascii=False)
            except Exception:
                try:
                    _dump = str(new_flow_to_store)
                except Exception:
                    _dump = "<unserializable>"
                logger.debug("Persisting initial draft for journey %s: %s", journey_id, _dump)
                session.add(new_draft)
                session.commit()
                return UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id, {
                    "type": "system_generated",
                    "metadata": {
                        "event": "journey_created",
                        "journey_id": str(journey_id),
                        "message": "Initial journey draft created and event available",
                    },
                }
    except Exception as e:
        logger.error("Failed to append/create draft for journey %s: %s", journey_id, e, exc_info=True)
        raise
