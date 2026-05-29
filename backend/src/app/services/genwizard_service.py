"""Service for GenWizard webhook operations."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from urllib.parse import urlparse
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import desc
from sqlmodel import Session, select

from app.db.engine import engine
from app.db.models import ChatSession, Journey, JourneyChatSession, JourneyDraft, JourneyStepExecution
from app.helpers import event_helper
from app.helpers.notification_helper import fire_genwizard_step_output_received
from app.services.visualization_service import VisualizationService

logger = logging.getLogger(__name__)

FETCH_TIMEOUT_SECONDS = 20.0
MAX_MARKDOWN_BYTES = 2 * 1024 * 1024


def _parse_output_json(output_text: str) -> dict[str, Any]:
    try:
        parsed = json.loads(output_text)
    except json.JSONDecodeError as exc:
        raise ValueError("payload.data.output must be valid JSON string") from exc
    if not isinstance(parsed, dict):
        raise ValueError("payload.data.output must parse to a JSON object")
    return parsed


def _extract_presigned_url(output_json: dict[str, Any]) -> str:
    presigned_url = str(output_json.get("presigned_url") or "").strip()
    if not presigned_url:
        raise ValueError("presigned_url missing in payload.data.output")
    parsed = urlparse(presigned_url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("presigned_url must be an absolute http(s) URL")

    hostname = str(parsed.hostname or "").strip().lower()
    if not hostname:
        raise ValueError("presigned_url host is missing")

    return presigned_url


def _iter_flow_steps(flow_json: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not isinstance(flow_json, dict):
        return []

    steps = [step for step in list(flow_json.get("steps") or []) if isinstance(step, dict)]
    if steps:
        return steps

    nested: list[dict[str, Any]] = []
    for phase in list(flow_json.get("phases") or []):
        if not isinstance(phase, dict):
            continue
        for subphase in list(phase.get("subPhases") or []):
            if not isinstance(subphase, dict):
                continue
            for step in list(subphase.get("steps") or []):
                if isinstance(step, dict):
                    nested.append(step)
    return nested


def _resolve_step_uuid_from_ih_step_id(
    flow_json: dict[str, Any] | None,
    ih_step_id: str,
) -> tuple[UUID, dict[str, Any]]:
    ih_step_key = str(ih_step_id or "").strip()
    if not ih_step_key:
        raise ValueError("step_id is required")

    for step in _iter_flow_steps(flow_json):
        if str(step.get("step_id") or "").strip() != ih_step_key:
            continue
        step_uuid_text = str(step.get("id") or "").strip()
        if not step_uuid_text:
            raise ValueError(f"flow_json step missing UUID for ih step_id={ih_step_key}")
        try:
            return UUID(step_uuid_text), step
        except ValueError as exc:
            raise ValueError(f"flow_json step id is not a valid UUID for ih step_id={ih_step_key}") from exc

    raise LookupError(f"Could not find step UUID for ih step_id={ih_step_key}")


def _find_step_node_by_uuid(
    flow_json: dict[str, Any] | None,
    step_uuid: UUID,
) -> dict[str, Any] | None:
    """Return the flow_json step node for a given internal step UUID if present."""
    step_uuid_text = str(step_uuid)
    for step in _iter_flow_steps(flow_json):
        if str(step.get("id") or "").strip() == step_uuid_text:
            return step
    return None


def resolve_step_title_from_flow_json(flow_json: dict[str, Any] | None, step_identifier: str) -> str:
    """Resolve step title from flow_json by step_id/uuid text.

    Returns "step" when a matching node has no title or when no matching
    node is found.
    """
    identifier = str(step_identifier or "").strip()
    if not identifier:
        return "step"

    for step in _iter_flow_steps(flow_json):
        step_id_candidates = {
            str(step.get("step_id") or "").strip(),
            str(step.get("id") or "").strip(),
        }
        if identifier not in step_id_candidates:
            continue

        step_title = str(
            step.get("title")
            or step.get("stepName")
            or step.get("step_name")
            or step.get("name")
            or ""
        ).strip()
        return step_title or "step"

    return "step"


async def _download_markdown(presigned_url: str) -> str:
    timeout = httpx.Timeout(FETCH_TIMEOUT_SECONDS)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
        response = await client.get(presigned_url)
        response.raise_for_status()

    body = response.content or b""
    if len(body) > MAX_MARKDOWN_BYTES:
        raise ValueError("markdown artifact too large")
    return body.decode("utf-8", errors="replace")


class GenWizardService:
    """Handles GenWizard webhook business logic."""

    async def handle_webhook(
        self,
        payload: dict[str, Any],
        *,
        access_token: str,
        tenant_id: str,
        include_started_status: bool = False,
    ) -> dict[str, Any]:
        """Process an incoming GenWizard webhook payload.

        Required behavior:
        1. Validate conversation_id and data block from payload.
        2. Resolve conversation_id -> chat session -> journey -> latest draft/flow_json.
          3. Resolve the target step from journey_step_execution where status is hitl_awaiting.
              When ``include_started_status`` is True, ``started`` is also eligible.
        4. Extract pre-signed URL from payload.data.output and fetch markdown.
        5. Persist markdown as visualization output for the resolved step UUID.
        6. Update step status to "completed" in journey_step_execution and draft flow_json.
        7. Fire a notification to the chat session owner.

        Raises:
            ValueError: On missing or invalid fields in the request payload.
            LookupError: When the chat session, journey, draft, or target step cannot be found.
        """
        tenant_id_text = str(tenant_id or "").strip()
        if not tenant_id_text:
            raise ValueError("tenant_id is required")

        conversation_id_text = str(payload.get("conversation_id") or "").strip()
        if not conversation_id_text:
            raise ValueError("conversation_id is required")

        try:
            conversation_id = UUID(conversation_id_text)
        except ValueError as exc:
            raise ValueError("conversation_id must be a valid UUID") from exc

        data_block = payload.get("data")
        if not isinstance(data_block, dict):
            raise ValueError("payload.data must be an object")

        output_text = data_block.get("output")
        if not isinstance(output_text, str) or not output_text.strip():
            raise ValueError("payload.data.output must be a non-empty JSON string")

        output_json = _parse_output_json(output_text)
        presigned_url = _extract_presigned_url(output_json)

        logger.info(
            "GenWizard webhook processing: tenant_id=%s conversation_id=%s",
            tenant_id_text,
            conversation_id_text,
        )

        markdown_persisted = False

        with Session(engine) as db_session:
            # --- 1. Resolve chat session -----------------------------------------------
            chat_session = db_session.exec(
                select(ChatSession).where(
                    ChatSession.chat_id == conversation_id,
                    ChatSession.tenant_id == tenant_id_text,
                    ChatSession.is_deleted == False,  # noqa: E712
                )
            ).first()
            if chat_session is None:
                raise LookupError("conversation_id does not map to an active chat session")

            recipient_user_id = str(chat_session.user_id or "").strip()
            if not recipient_user_id:
                raise LookupError("Could not resolve chat owner user_id for conversation_id")
            incident_name = str(chat_session.title or "").strip() or conversation_id_text

            # --- 2. Resolve journey via chat link --------------------------------------
            journey_chat_link = db_session.exec(
                select(JourneyChatSession)
                .where(
                    JourneyChatSession.chat_id == conversation_id,
                    JourneyChatSession.tenant_id == tenant_id_text,
                )
                .order_by(desc(JourneyChatSession.created_at))
            ).first()
            if journey_chat_link is None:
                raise LookupError("No journey mapping found for conversation_id")

            journey_id = journey_chat_link.journey_id

            # --- 3. Resolve latest journey draft / flow_json ---------------------------
            draft = db_session.exec(
                select(JourneyDraft)
                .join(Journey, Journey.journey_id == JourneyDraft.journey_id)
                .where(JourneyDraft.journey_id == journey_id)
                .where(Journey.tenant_id == tenant_id_text)
                .order_by(desc(JourneyDraft.updated_at))
            ).first()
            if draft is None:
                raise LookupError("No journey draft found for conversation_id")

            # --- 4. Resolve target step from journey_step_execution ---------------------
            target_statuses = ["hitl_awaiting"]
            if include_started_status:
                target_statuses.append("started")

            hitl_step_execution = db_session.exec(
                select(JourneyStepExecution)
                .where(JourneyStepExecution.journey_id == journey_id)
                .where(JourneyStepExecution.status.in_(target_statuses))
                .order_by(desc(JourneyStepExecution.updated_at))
            ).first()
            if hitl_step_execution is None:
                if include_started_status:
                    raise LookupError(
                        "No step with hitl_awaiting or started status found in journey_step_execution"
                    )
                raise LookupError("No step with hitl_awaiting status found in journey_step_execution")

            step_uuid = hitl_step_execution.step_id
            request_id = None
            hitl_metadata = hitl_step_execution.step_metadata if isinstance(hitl_step_execution.step_metadata, dict) else {}
            hitl_state = hitl_metadata.get("_hitl") if isinstance(hitl_metadata, dict) else {}
            if isinstance(hitl_state, dict):
                request_id = hitl_state.get("request_id")
            request_id_text = str(request_id or "").strip() or None

            # --- 5. Load flow_json step node for metadata/status sync (best-effort) -----
            flow_json = draft.flow_json if isinstance(draft.flow_json, dict) else {}
            step_node = _find_step_node_by_uuid(flow_json, step_uuid)
            ih_step_id = str(step_uuid)
            if step_node is not None:
                ih_step_id = str(step_node.get("step_id") or step_node.get("id") or step_uuid).strip()
            step_title = resolve_step_title_from_flow_json(flow_json, str(step_uuid))

            logger.info(
                "GenWizard webhook: resolved target step from journey_step_execution "
                "uuid=%s ih_step_id=%s journey_id=%s statuses=%s",
                step_uuid,
                ih_step_id,
                journey_id,
                target_statuses,
            )

            # --- 6. Fetch markdown from presigned URL -----------------------------------
            try:
                markdown = await _download_markdown(presigned_url)
            except Exception as exc:
                raise ValueError(f"Failed to fetch markdown from presigned_url: {exc}") from exc

            # --- 7. Persist visualization -----------------------------------------------
            try:
                visualization_service = VisualizationService(db_session)
                visualization_service.store_visual_output(
                    step_id=step_uuid,
                    visualization_output=markdown,
                    journey_id=journey_id,
                    raw_output={
                        "conversation_id": conversation_id_text,
                        "ih_step_id": ih_step_id,
                        "output": output_json,
                    },
                    visualization_type="markdown",
                )
            except Exception as exc:
                raise ValueError(f"Failed to store visualization output: {exc}") from exc

            # --- 8. Update step status in journey_step_execution and flow_json ----------
            completion_ts = datetime.now(timezone.utc).isoformat()
            hitl_step_execution.status = "completed"
            hitl_step_execution.execution_ended_at = datetime.now(timezone.utc)
            hitl_step_execution.updated_at = datetime.now(timezone.utc)
            db_session.add(hitl_step_execution)

            if step_node is not None:
                step_node["status"] = "completed"
                step_node["execution_ended_at"] = completion_ts

            draft.flow_json = flow_json
            db_session.add(draft)
            db_session.commit()
            db_session.refresh(draft)
            markdown_persisted = True

        # --- 8. Fire notification/event to user (best-effort, non-blocking) ---------
        try:
            fire_genwizard_step_output_received(
                tenant_id=tenant_id_text,
                recipient_user_id=recipient_user_id,
                chat_session_id=conversation_id_text,
                journey_id=str(journey_id),
                step_id=str(step_uuid),
                step_title=step_title,
                incident_name=incident_name,
                step_status="completed",
                access_token=access_token,
            )
            event_helper.fire_genwizard_step_output_received(
                tenant_id=tenant_id_text,
                recipient_user_id=recipient_user_id,
                chat_session_id=conversation_id_text,
                journey_id=str(journey_id),
                step_id=str(step_uuid),
                step_status="completed",
                access_token=access_token,
            )
        except Exception:
            logger.exception(
                "GenWizard webhook: failed to schedule notification/event for journey=%s step=%s",
                journey_id,
                step_uuid,
            )

        return {
            "status": "processed",
            "conversation_id": conversation_id_text,
            "journey_id": str(journey_id),
            "draft_id": str(draft.draft_id),
            "ih_step_id": ih_step_id,
            "step_uuid": str(step_uuid),
            "request_id": request_id_text,
            "markdown_persisted": markdown_persisted,
            "step_status": "completed",
        }
