"""Service for IH (Integration Hub) webhook operations."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from sqlalchemy import desc
from sqlmodel import Session, select

from app.db.engine import engine
from app.db.models import ChatSession, Journey, JourneyChatSession, JourneyDraft, JourneyStepExecution
from app.helpers import event_helper
from app.helpers.notification_helper import fire_genwizard_step_output_received
from app.helpers.visualization_helpers import save_visualization_for_step
from app.services.genwizard_service import (
    _download_markdown,
    _iter_flow_steps,
    _resolve_step_uuid_from_ih_step_id,
    resolve_step_title_from_flow_json,
)

logger = logging.getLogger(__name__)


def _resolve_draft_by_workflow_id(
    db_session: Session,
    workflow_id: str,
    tenant_id: str,
) -> JourneyDraft:
    draft = db_session.exec(
        select(JourneyDraft)
        .join(Journey, Journey.journey_id == JourneyDraft.journey_id)
        .where(JourneyDraft.ih_workflow_id == workflow_id)
        .where(Journey.tenant_id == tenant_id)
        .order_by(desc(JourneyDraft.updated_at))
    ).first()
    if draft is None:
        raise LookupError(f"No journey draft found for workflow_id={workflow_id}")
    return draft


def _resolve_chat_session_for_journey(
    db_session: Session,
    journey_id: UUID,
    tenant_id: str,
) -> tuple[UUID, str, str]:
    """Returns (chat_id, recipient_user_id, incident_name)."""
    journey_chat_link = db_session.exec(
        select(JourneyChatSession)
        .where(
            JourneyChatSession.journey_id == journey_id,
            JourneyChatSession.tenant_id == tenant_id,
        )
        .order_by(desc(JourneyChatSession.created_at))
    ).first()
    if journey_chat_link is None:
        raise LookupError(f"No chat session linked to journey_id={journey_id}")

    chat_id = journey_chat_link.chat_id

    chat_session = db_session.exec(
        select(ChatSession).where(
            ChatSession.chat_id == chat_id,
            ChatSession.tenant_id == tenant_id,
            ChatSession.is_deleted == False,  # noqa: E712
        )
    ).first()

    recipient_user_id = ""
    incident_name = str(chat_id)
    if chat_session:
        recipient_user_id = str(chat_session.user_id or "").strip()
        incident_name = str(chat_session.title or "").strip() or str(chat_id)

    return chat_id, recipient_user_id, incident_name


def _extract_output_content(payload: dict[str, Any]) -> str | dict[str, Any]:
    """Extract output content from payload — supports both raw output and presigned_url."""
    data_block = payload.get("data")
    if isinstance(data_block, dict):
        output_text = data_block.get("output")
        if isinstance(output_text, str) and output_text.strip():
            try:
                parsed = json.loads(output_text)
                if isinstance(parsed, dict) and parsed.get("presigned_url"):
                    return parsed
            except json.JSONDecodeError:
                pass
            return output_text

    raw_output = payload.get("output")
    if isinstance(raw_output, str) and raw_output.strip():
        try:
            parsed = json.loads(raw_output)
            if isinstance(parsed, dict) and parsed.get("presigned_url"):
                return parsed
        except json.JSONDecodeError:
            pass
        return raw_output

    raise ValueError("No output content found. Provide 'output' or 'data.output' in payload.")


class IHWebhookService:
    """Handles IH adhoc webhook business logic."""

    async def handle_step_output(
        self,
        payload: dict[str, Any],
        *,
        access_token: str,
        tenant_id: str,
    ) -> dict[str, Any]:
        """Process an incoming IH step output webhook.

        1. Resolve workflow_id → JourneyDraft → journey_id, project_id, flow_json
        2. Resolve step_id → Canvas step UUID via flow_json
        3. Resolve chat session for notification context
        4. Extract/fetch output content (raw or presigned_url)
        5. Delegate to save_visualization_for_step() for type detection + persistence
        6. Update step execution status to completed
        7. Fire notification

        Raises:
            ValueError: On missing or invalid fields.
            LookupError: When mapping cannot be resolved.
        """
        tenant_id_text = str(tenant_id or "").strip()
        if not tenant_id_text:
            raise ValueError("tenant_id is required")

        workflow_id = str(payload.get("workflow_id") or "").strip()
        if not workflow_id:
            raise ValueError("workflow_id is required")

        ih_step_id = str(payload.get("step_id") or "").strip()
        if not ih_step_id:
            raise ValueError("step_id is required")

        step_status = str(payload.get("step_status") or "completed").strip() or "completed"

        # --- 1. Resolve JourneyDraft by ih_workflow_id ---
        with Session(engine) as db_session:
            draft = _resolve_draft_by_workflow_id(db_session, workflow_id, tenant_id_text)
            journey_id = draft.journey_id
            project_id = draft.project_id
            flow_json = draft.flow_json if isinstance(draft.flow_json, dict) else {}

            # --- 2. Resolve step UUID from flow_json ---
            step_uuid, step_node = _resolve_step_uuid_from_ih_step_id(flow_json, ih_step_id)
            step_title = resolve_step_title_from_flow_json(flow_json, ih_step_id)

            # --- 3. Resolve chat session ---
            chat_id, recipient_user_id, incident_name = _resolve_chat_session_for_journey(
                db_session, journey_id, tenant_id_text
            )

        # --- 4. Extract/fetch output content ---
        output_content = _extract_output_content(payload)

        if isinstance(output_content, dict) and output_content.get("presigned_url"):
            presigned_url = str(output_content["presigned_url"]).strip()
            try:
                output_content = await _download_markdown(presigned_url)
            except Exception as exc:
                raise ValueError(f"Failed to fetch content from presigned_url: {exc}") from exc

        # --- 5. Call save_visualization_for_step ---
        event_data = {
            "step_id": ih_step_id,
            "output": output_content,
            "journey_id": str(journey_id),
            "chat_id": str(chat_id),
        }

        logger.info(
            "IH webhook: invoking save_visualization_for_step | workflow_id=%s step_id=%s step_uuid=%s",
            workflow_id,
            ih_step_id,
            step_uuid,
        )

        visualization_saved = False
        try:
            result = await save_visualization_for_step(
                message_id=None,
                project_id=project_id,
                event_data=event_data,
                chat_id=str(chat_id),
            )
            if isinstance(result, (list, tuple)) and len(result) >= 2:
                visualization_saved = bool(result[0])
            elif isinstance(result, bool):
                visualization_saved = result
        except Exception:
            logger.exception(
                "IH webhook: save_visualization_for_step failed | workflow_id=%s step_uuid=%s",
                workflow_id,
                step_uuid,
            )

        # --- 6. Update step execution status ---
        with Session(engine) as db_session:
            step_execution = db_session.exec(
                select(JourneyStepExecution)
                .where(JourneyStepExecution.journey_id == journey_id)
                .where(JourneyStepExecution.step_id == step_uuid)
            ).first()

            now = datetime.now(timezone.utc)

            if step_execution:
                step_execution.status = step_status
                step_execution.execution_ended_at = now
                step_execution.updated_at = now
                db_session.add(step_execution)
            else:
                step_execution = JourneyStepExecution(
                    journey_id=journey_id,
                    step_id=step_uuid,
                    status=step_status,
                    execution_ended_at=now,
                    updated_at=now,
                )
                db_session.add(step_execution)

            # Update flow_json step node status
            draft = db_session.exec(
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_id)
                .order_by(desc(JourneyDraft.updated_at))
            ).first()

            if draft and isinstance(draft.flow_json, dict):
                for step in _iter_flow_steps(draft.flow_json):
                    if str(step.get("id") or "").strip() == str(step_uuid):
                        step["status"] = step_status
                        step["execution_ended_at"] = now.isoformat()
                        break
                db_session.add(draft)

            db_session.commit()

        # --- 7. Fire notifications ---
        try:
            if recipient_user_id:
                fire_genwizard_step_output_received(
                    tenant_id=tenant_id_text,
                    recipient_user_id=recipient_user_id,
                    chat_session_id=str(chat_id),
                    journey_id=str(journey_id),
                    step_id=str(step_uuid),
                    step_title=step_title,
                    incident_name=incident_name,
                    step_status=step_status,
                    access_token=access_token,
                )
                event_helper.fire_genwizard_step_output_received(
                    tenant_id=tenant_id_text,
                    recipient_user_id=recipient_user_id,
                    chat_session_id=str(chat_id),
                    journey_id=str(journey_id),
                    step_id=str(step_uuid),
                    step_status=step_status,
                    access_token=access_token,
                )
        except Exception:
            logger.exception(
                "IH webhook: notification failed | journey_id=%s step_uuid=%s",
                journey_id,
                step_uuid,
            )

        return {
            "status": "processed",
            "workflow_id": workflow_id,
            "journey_id": str(journey_id),
            "step_id": ih_step_id,
            "step_uuid": str(step_uuid),
            "step_title": step_title,
            "visualization_saved": visualization_saved,
            "step_status": step_status,
        }
