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
) -> Tuple[bool, UUID | None]:
    """Find matching step in latest JourneyDraft for project_id and persist visualization outputs.

    Returns (saved_flag, uuid_step)
    """
    visualization_saved = False
    uuid_step = None

    try:
        with Session(engine) as session:
            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.project_id == project_id)
                .order_by(desc(JourneyDraft.updated_at))
            )
            journey = session.exec(statement).first()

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
                for step_obj in steps:
                    step_id_val = step_obj.get("step_id")
                    if str(step_id_val) == str(event_step_id):
                        step_uuid = step_obj.get("id")
                        break

            if step_uuid:
                try:
                    uuid_step = uuid.UUID(str(step_uuid).strip())
                except Exception:
                    uuid_step = None

            # Validate message id
            message_uuid = uuid.UUID(str(message_id))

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

    except Exception as e:
        logger.error("Failed to save visualization for project %s: %s", project_id, e, exc_info=True)
        raise

    return visualization_saved, uuid_step
