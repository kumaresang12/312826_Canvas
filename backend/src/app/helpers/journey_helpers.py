import logging
import json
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
                    out[k] = _sanitize_flow_data(v)
                return out
            if isinstance(obj, list):
                return [_sanitize_flow_data(x) for x in obj]
            return obj

        if step_obj is not None:
            step_obj = _sanitize_flow_data(step_obj)
        if flow_json is not None:
            flow_json = _sanitize_flow_data(flow_json)

        # If caller provided an explicit flow_json (legacy), just create a new draft
        if step_obj is None and flow_json is not None:
            with Session(engine) as session:
                new_draft = JourneyDraft(
                    journey_id=journey_id,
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
            return

        # If a single step_obj is supplied, merge into latest draft
        with Session(engine) as session:
            # Normalize journey_id to UUID for reliable comparisons
            try:
                _jid = UUID(str(journey_id))
            except Exception:
                _jid = journey_id
            logger.info("append_or_create_draft: normalized journey_id=%s (type=%s)", _jid, type(_jid))

            stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == _jid)
                .order_by(desc(JourneyDraft.updated_at))
            )
            result = session.exec(stmt)
            draft = result.first()
            logger.info("append_or_create_draft: found existing draft=%s", bool(draft))

            now = datetime.now(timezone.utc)

            if draft:
                flow = draft.flow_json or {}
                logger.info("append_or_create_draft: raw flow type=%s", type(flow))
                if isinstance(flow, str):
                    try:
                        flow = json.loads(flow)
                    except Exception:
                        flow = {"steps": []}

                steps = list(flow.get("steps", []) or [])
                logger.info("append_or_create_draft: current steps_count=%s steps_ids=%s", len(steps), [s.get('stepIndex') or s.get('order') for s in steps])

                # Determine target index (0-based) from 1-based insert_index
                target_idx = None
                if insert_index is not None:
                    try:
                        target_idx = max(0, int(insert_index) - 1)
                    except Exception:
                        target_idx = None

                # Try to match existing step by numeric stepIndex/order
                matched = None
                if step_obj is not None:
                    for es in steps:
                        try:
                            es_index = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            if es_index is not None and int(es_index) == int(step_obj.get("stepIndex", step_obj.get("order", -1))):
                                matched = es
                                break
                        except Exception:
                            continue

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
                    logger.info("append_or_create_draft: matched existing step index=%s", matched.get('stepIndex') or matched.get('order'))
                else:
                    # Insert at target position if provided, otherwise append
                    logger.info("append_or_create_draft: target_idx=%s len(steps)=%s", target_idx, len(steps))
                    if target_idx is None or target_idx >= len(steps):
                        steps.append(step_obj)
                        logger.info("append_or_create_draft: appended step at end; new_count=%s", len(steps))
                    else:
                        steps.insert(target_idx, step_obj)
                        logger.info("append_or_create_draft: inserted step at pos=%s; new_count=%s", target_idx, len(steps))

                flow_out = dict(flow)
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
                logger.info("append_or_create_draft: committed new draft (updated existing) for journey_id=%s", _jid)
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
            logger.info("append_or_create_draft: committed new draft (created new) for journey_id=%s", journey_id)
            return
    except Exception as e:
        logger.error("Failed to append/create draft for journey %s: %s", journey_id, e, exc_info=True)
        raise
