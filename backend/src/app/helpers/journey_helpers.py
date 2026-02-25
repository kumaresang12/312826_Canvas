import logging
import json
import copy
from uuid import UUID
import uuid
from datetime import datetime, timezone
import re

from sqlmodel import Session, select, desc

from app.services.journey_service import create_journey
from app.db.engine import engine
from app.db.models import JourneyDraft

logger = logging.getLogger(__name__)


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
        # Update existing journey by creating a new draft
        if existing_journey_id:
            with Session(engine) as session:
                new_draft = JourneyDraft(
                    journey_id=UUID(str(existing_journey_id)),
                    project_id=project_id,
                    flow_json=flow_json,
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
        journey_dict = create_journey(
            chat_id=str(chat_id),
            flow_json=flow_json,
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
    journey_dict = create_journey(
        chat_id=str(chat_id),
        flow_json=flow_json,
        project_id=str(project_id) if project_id else None,
    )
    return UUID(journey_dict["journey_id"])


def append_or_create_draft(
    journey_id: UUID,
    project_id: UUID | None,
    flow_json: dict | None = None,
    step_obj: dict | None = None,
    insert_index: int | None = None,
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
                    .order_by(desc(JourneyDraft.updated_at))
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

                new_draft = JourneyDraft(
                    journey_id=journey_id,
                    project_id=project_id,
                    flow_json=merged_flow,
                    flow_metadata={},
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=datetime.now(timezone.utc),
                )
                session.add(new_draft)
                session.commit()
            return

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
                .order_by(desc(JourneyDraft.updated_at))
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

                new_draft = JourneyDraft(
                    journey_id=UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id,
                    project_id=project_id,
                    flow_json=flow_out,
                    flow_metadata={},
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=now,
                )
                session.add(new_draft)
                session.commit()
                return

            # No existing draft: create a new draft with the supplied step
            new_flow = {"steps": [step_obj]} if step_obj is not None else (flow_json or {"steps": []})
            new_draft = JourneyDraft(
                journey_id=UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id,
                project_id=project_id,
                flow_json=new_flow,
                flow_metadata={},
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=now,
            )
            session.add(new_draft)
            session.commit()
            return
    except Exception as e:
        logger.error("Failed to append/create draft for journey %s: %s", journey_id, e, exc_info=True)
        raise
