"""Service for GenWizard webhook operations."""

from __future__ import annotations

import json
import logging
import os
import ipaddress
from datetime import datetime, timezone
from urllib.parse import urlparse
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import desc
from sqlmodel import Session, select

from app.db.engine import engine
from app.db.models import ChatSession, Journey, JourneyChatSession, JourneyDraft
from app.core.config import settings
from app.services.hitl_service import forward_response_to_execution
from app.services.ih_service import send_step_output
from app.services.visualization_service import VisualizationService
from app.utils.keycloak import exchange_token_for_access

logger = logging.getLogger(__name__)

FETCH_TIMEOUT_SECONDS = 20.0
MAX_MARKDOWN_BYTES = 2 * 1024 * 1024
DEFAULT_ALLOWED_PRESIGNED_HOSTS = {
    "dhuat-agentmanagerstandalonestaging.atrmywizard-aiops.com",
}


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

    env_hosts = {
        h.strip().lower()
        for h in str(os.environ.get("GENWIZ_PRESIGNED_ALLOWED_HOSTS") or "").split(",")
        if h.strip()
    }
    allowed_hosts = set(DEFAULT_ALLOWED_PRESIGNED_HOSTS)
    allowed_hosts.update(env_hosts)

    if hostname not in allowed_hosts:
        raise ValueError("presigned_url host is not in allowlist")

    try:
        host_ip = ipaddress.ip_address(hostname)
    except ValueError:
        host_ip = None

    if host_ip is not None and (
        host_ip.is_private
        or host_ip.is_loopback
        or host_ip.is_link_local
        or host_ip.is_unspecified
        or host_ip.is_multicast
        or host_ip.is_reserved
    ):
        raise ValueError("presigned_url host ip is not allowed")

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
    ) -> dict[str, Any]:
        """Process an incoming GenWizard webhook payload.

        Required behavior:
        1. Resolve conversation_id -> chat session -> journey -> latest draft/flow_json.
        2. Resolve IH step_id -> internal step UUID via flow_json.
        3. Parse pre-signed URL from payload.data.output, fetch markdown.
        4. Persist markdown as visualization output for resolved step UUID.
        5. Update step status in draft flow_json.
        6. Notify IH using existing HITL resolution functionality.
        7. Send markdown to IH step output PUT endpoint.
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

        ih_step_id = str(payload.get("step_id") or "").strip()
        if not ih_step_id:
            raise ValueError("step_id is required")

        data_block = payload.get("data")
        if not isinstance(data_block, dict):
            raise ValueError("payload.data must be an object")

        output_text = data_block.get("output")
        if not isinstance(output_text, str) or not output_text.strip():
            raise ValueError("payload.data.output must be a non-empty JSON string")

        output_json = _parse_output_json(output_text)
        presigned_url = _extract_presigned_url(output_json)
        output_status = str(output_json.get("status") or "succeeded").strip().lower()
        step_status = "completed" if output_status in {"succeeded", "completed", "success"} else output_status

        logger.info(
            "GenWizard webhook received: tenant_id=%s conversation_id=%s ih_step_id=%s status=%s",
            tenant_id_text,
            conversation_id_text,
            ih_step_id,
            output_status,
        )

        with Session(engine) as db_session:
            chat_session = db_session.exec(
                select(ChatSession).where(
                    ChatSession.chat_id == conversation_id,
                    ChatSession.tenant_id == tenant_id_text,
                    ChatSession.is_deleted == False,  # noqa: E712
                )
            ).first()
            if chat_session is None:
                raise LookupError("conversation_id does not map to an active chat session")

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
            draft = db_session.exec(
                select(JourneyDraft)
                .join(Journey, Journey.journey_id == JourneyDraft.journey_id)
                .where(JourneyDraft.journey_id == journey_id)
                .where(Journey.tenant_id == tenant_id_text)
                .order_by(desc(JourneyDraft.updated_at))
            ).first()
            if draft is None:
                raise LookupError("No journey draft found for conversation_id")

            flow_json = draft.flow_json if isinstance(draft.flow_json, dict) else {}
            step_uuid, step_node = _resolve_step_uuid_from_ih_step_id(flow_json, ih_step_id)

            markdown = await _download_markdown(presigned_url)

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

            step_node["status"] = step_status
            step_node["execution_ended_at"] = datetime.now(timezone.utc).isoformat()
            draft.flow_json = flow_json
            db_session.add(draft)
            db_session.commit()
            db_session.refresh(draft)

            workflow_id = str(draft.ih_workflow_id or "").strip() or str(journey_id)

        ih_access_token = None
        try:
            ih_access_token = await exchange_token_for_access(
                access_token,
                audience=settings.ih_audience,
            )
            if not ih_access_token:
                logger.warning(
                    "IH token exchange returned empty token for journey_id=%s step_uuid=%s",
                    journey_id,
                    step_uuid,
                )
        except Exception as exc:
            logger.warning(
                "IH token exchange failed for journey_id=%s step_uuid=%s: %s",
                journey_id,
                step_uuid,
                exc,
            )

        await forward_response_to_execution(
            workflow_id,
            {
                "step_id": ih_step_id,
                "scenario": "execution_complete",
                "provided_inputs": {
                    "status": step_status,
                    "source": "genwizard_webhook",
                },
            },
            ih_access_token=ih_access_token,
        )

        ih_put_response = await send_step_output(
            journey_id=journey_id,
            step_id=step_uuid,
            markdown_output=markdown,
            access_token=access_token,
        )

        return {
            "status": "processed",
            "conversation_id": conversation_id_text,
            "journey_id": str(journey_id),
            "draft_id": str(draft.draft_id),
            "ih_step_id": ih_step_id,
            "step_uuid": str(step_uuid),
            "ih_put_synced": ih_put_response is not None,
        }
