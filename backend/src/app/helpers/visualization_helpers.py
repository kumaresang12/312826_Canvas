import json
import logging
import uuid
from typing import Tuple
from uuid import UUID
from datetime import datetime, timezone

from sqlmodel import Session, select, desc

from app.db.engine import engine
from app.db.models import JourneyDraft
from app.services.visualization_service import VisualizationService

logger = logging.getLogger(__name__)


def extract_visualization_content(visualization_output: str) -> dict:
    html_output = None
    md_output = None

    try:
        if isinstance(visualization_output, str):
            viz_data = json.loads(visualization_output)
            if isinstance(viz_data, dict):
                html_output = viz_data.get("html_content")
                md_output = viz_data.get("md_content")

                if html_output is None and md_output is None:
                    html_output = visualization_output
            else:
                html_output = visualization_output
    except (json.JSONDecodeError, TypeError):
        html_output = visualization_output

    return {"html_output": html_output, "md_output": md_output}


def save_visualization_for_step(
    message_id: str,
    project_id,
    event_data: dict,
    chat_id: str | None = None,
) -> Tuple[bool, UUID | None]:
    """Find matching step in latest JourneyDraft for project_id and persist visualization outputs.

    Returns (saved_flag, uuid_step)
    """
    visualization_saved = False
    uuid_step = None

    try:
        with Session(engine) as session:
            journey = None

            journey_id_in = (event_data.get("journey_id") or (event_data.get("metadata") or {}).get("journey_id"))
            # Prefer explicit chat_id passed from the streaming context, then fall back to event metadata
            chat_id_in = (
                chat_id
                or event_data.get("chat_id")
                or (event_data.get("metadata") or {}).get("chat_id")
                or (event_data.get("metadata") or {}).get("session_id")
            )

            if chat_id_in:
                try:
                    c_uuid = uuid.UUID(str(chat_id_in))
                    from app.db.models import JourneyChatSession

                    statement = (
                        select(JourneyDraft)
                        .join(JourneyChatSession, JourneyChatSession.journey_id == JourneyDraft.journey_id)
                        .where(JourneyChatSession.chat_id == c_uuid)
                        .order_by(desc(JourneyDraft.updated_at))
                    )
                    journey = session.exec(statement).first()
                    if journey:
                        logger.debug("Found JourneyDraft by chat_id %s (preferred chat_id=%s)", chat_id_in, chat_id)
                except Exception:
                    logger.debug("Failed to lookup JourneyDraft by chat_id", exc_info=True)

            if journey is None and journey_id_in:
                try:
                    j_uuid = uuid.UUID(str(journey_id_in))
                    statement = (
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == j_uuid)
                        .order_by(desc(JourneyDraft.updated_at))
                    )
                    journey = session.exec(statement).first()
                    if journey:
                        logger.debug("Found JourneyDraft by journey_id %s", journey_id_in)
                except Exception:
                    logger.debug("Failed to lookup JourneyDraft by journey_id", exc_info=True)

            if journey is None and project_id:
                try:
                    proj_uuid = uuid.UUID(str(project_id))
                    statement = (
                        select(JourneyDraft)
                        .where(JourneyDraft.project_id == proj_uuid)
                        .order_by(desc(JourneyDraft.updated_at))
                    )
                    journey = session.exec(statement).first()
                    if journey:
                        logger.debug("Found JourneyDraft by project_id %s", project_id)
                except Exception:
                    logger.debug("Failed to lookup JourneyDraft by project_id", exc_info=True)

            journey_id_val = None
            flow_json = None
            step_uuid = None

            if journey:
                journey_id_val = getattr(journey, "journey_id", None)
                flow_json = getattr(journey, "flow_json", None) or getattr(journey, "flow", None)

            if isinstance(flow_json, str):
                try:
                    flow_json = json.loads(flow_json)
                except Exception:
                    flow_json = None

            event_step_id = event_data.get("step_id")

            if flow_json and event_step_id and isinstance(flow_json, dict):
                steps = flow_json.get("steps", [])
                # Normalize incoming step identifier and try several matching strategies
                def _extract_step_number(s):
                    try:
                        import re as _re
                        m = _re.search(r"(\d+)", str(s))
                        if m:
                            return int(m.group(1))
                    except Exception:
                        return None
                    return None

                incoming_number = _extract_step_number(event_step_id)

                for step_obj in steps:
                    try:
                        # direct match on step_id
                        step_id_val = step_obj.get("step_id")
                        if step_id_val and str(step_id_val) == str(event_step_id):
                            step_uuid = step_obj.get("id")
                            break

                        # match by numeric stepIndex/order if available
                        if incoming_number is not None:
                            es_index = step_obj.get("stepIndex") if step_obj.get("stepIndex") is not None else step_obj.get("order")
                            try:
                                if es_index is not None and int(es_index) == int(incoming_number):
                                    step_uuid = step_obj.get("id")
                                    break
                            except Exception:
                                pass

                        # match by step_full_name or stepName
                        if step_obj.get("step_full_name") and str(step_obj.get("step_full_name")) == str(event_step_id):
                            step_uuid = step_obj.get("id")
                            break
                        if step_obj.get("stepName") and str(step_obj.get("stepName")) == str(event_step_id):
                            step_uuid = step_obj.get("id")
                            break
                    except Exception:
                        continue

            if step_uuid:
                try:
                    uuid_step = uuid.UUID(str(step_uuid).strip())
                except Exception:
                    uuid_step = None

            # Validate/normalize message id if present
            message_uuid = None
            if message_id:
                try:
                    message_uuid = uuid.UUID(str(message_id))
                except Exception:
                    logger.debug("Invalid message_id provided to save_visualization_for_step: %s", message_id, exc_info=True)
                    message_uuid = None

            with Session(engine) as vis_session:
                vis_service = VisualizationService(vis_session)

                extracted = extract_visualization_content(event_data.get("output", ""))
                html_output = extracted["html_output"]
                md_output = extracted["md_output"]

                if uuid_step is not None:
                    if html_output:
                        vis_service.store_visual_output(
                            message_id=message_uuid,
                            visualization_type="html",
                            visualization_output=html_output,
                            raw_output=event_data,
                            step_id=uuid_step,
                            journey_id=journey_id_val,
                        )
                        visualization_saved = True

                    if md_output:
                        vis_service.store_visual_output(
                            message_id=message_uuid,
                            visualization_type="markdown",
                            visualization_output=md_output,
                            raw_output=event_data,
                            step_id=uuid_step,
                            journey_id=journey_id_val,
                        )
                        visualization_saved = True
                else:
                    logger.debug("No step UUID resolved for event step_id=%s; skipping visualization persist", event_step_id)

    except Exception as e:
        logger.error("Failed to save visualization for project %s: %s", project_id, e, exc_info=True)
        raise

    return visualization_saved, uuid_step
