"""Shared services for journey step visualization backfill from Integration Hub."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status

from app.core.config import settings
from app.helpers.authorization_helpers import get_journey_id_linked_to_step
from app.services.ih_service import get_ih_journey_status, get_ih_step_output
from app.services.journey_service import get_workflowid_for_journey
from app.services.visualization_service import VisualizationService
from app.utils.keycloak import exchange_token_for_access

logger = logging.getLogger(__name__)


def _map_step_uuid_to_ih_step_id(flow_json: dict[str, Any], step_uuid: UUID) -> str | None:
    steps_in_flow = flow_json.get("steps", []) if isinstance(flow_json, dict) else []
    for step in steps_in_flow:
        if not isinstance(step, dict):
            continue
        if str(step.get("id") or "").strip() == str(step_uuid):
            return str(step.get("step_id") or "").strip() or None
    return None


def _build_step_id_map(flow_json: dict[str, Any]) -> tuple[dict[str, UUID], list[str]]:
    step_id_to_uuid: dict[str, UUID] = {}
    all_step_ids: list[str] = []

    steps_in_flow = flow_json.get("steps", []) if isinstance(flow_json, dict) else []
    for step in steps_in_flow:
        if not isinstance(step, dict):
            continue

        ih_step_id = str(step.get("step_id") or "").strip()
        uuid_text = str(step.get("id") or "").strip()

        if ih_step_id:
            all_step_ids.append(ih_step_id)

        if not ih_step_id or not uuid_text:
            continue

        try:
            step_id_to_uuid[ih_step_id] = UUID(uuid_text)
        except ValueError:
            logger.warning(
                "Skipping invalid step UUID %s for ih_step_id=%s",
                uuid_text,
                ih_step_id,
            )

    return step_id_to_uuid, all_step_ids


def _build_raw_output(step_id: str, step_data: dict[str, Any]) -> dict[str, Any]:
    return {
        "step_id": step_id,
        "status": step_data.get("status"),
        "output": step_data.get("output"),
        "error": step_data.get("error"),
        "duration_ms": step_data.get("duration_ms"),
        "agent_used": step_data.get("agent_used"),
        "started_at": step_data.get("started_at"),
        "completed_at": step_data.get("completed_at"),
    }


async def _exchange_ih_token(access_token: str | None) -> str | None:
    if not access_token:
        return None
    try:
        return await exchange_token_for_access(access_token, audience=settings.ih_audience)
    except Exception:
        logger.warning("IH backfill: token exchange failed", exc_info=True)
        return None


async def _fetch_and_store_step_visualization(
    *,
    workflow_id: str,
    ih_step_id: str,
    step_uuid: UUID,
    journey_id: UUID | None,
    ih_access_token: str | None,
    viz_service: VisualizationService,
) -> bool:
    try:
        step_data = await get_ih_step_output(
            workflow_id=workflow_id,
            step_id=ih_step_id,
            ih_access_token=ih_access_token,
            tenant_id=settings.ih_tenant_id,
        )
    except HTTPException as exc:
        logger.warning(
            "IH backfill: get_ih_step_output failed for step=%s ih_step=%s (status=%s)",
            step_uuid,
            ih_step_id,
            exc.status_code,
        )
        return False

    output_text = step_data.get("output") if isinstance(step_data, dict) else None
    if not output_text:
        logger.debug(
            "IH backfill: IH returned no output for step=%s ih_step=%s",
            step_uuid,
            ih_step_id,
        )
        return False

    try:
        viz_service.store_visual_output(
            step_id=step_uuid,
            visualization_output=output_text,
            journey_id=journey_id,
            raw_output=_build_raw_output(ih_step_id, step_data),
            visualization_type="markdown",
        )
    except Exception:
        logger.warning(
            "IH backfill: store_visual_output failed for step=%s",
            step_uuid,
            exc_info=True,
        )
        return False

    return True


async def backfill_missing_visualization_for_step(
    *,
    step_uuid: UUID,
    tenant_id: str,
    user_id: str,
    access_token: str | None,
    viz_service: VisualizationService,
) -> bool:
    """Backfill one step visualization from IH when local visualization is missing."""
    journey_id = get_journey_id_linked_to_step(
        viz_service.db,
        step_id=step_uuid,
        tenant_id=tenant_id,
    )
    if journey_id is None:
        logger.debug("IH backfill: no journey found for step_id=%s", step_uuid)
        return False

    try:
        workflow_id, flow_json = get_workflowid_for_journey(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )
    except Exception:
        logger.debug(
            "IH backfill: no IH workflow for journey=%s step=%s",
            journey_id,
            step_uuid,
            exc_info=True,
        )
        return False

    ih_step_id = _map_step_uuid_to_ih_step_id(flow_json, step_uuid)
    if not ih_step_id:
        logger.debug(
            "IH backfill: could not map step UUID=%s to IH step_id in flow_json (journey=%s)",
            step_uuid,
            journey_id,
        )
        return False

    ih_access_token = await _exchange_ih_token(access_token)
    if not ih_access_token:
        logger.warning("IH backfill: missing IH access token for step=%s", step_uuid)
        return False

    backfilled = await _fetch_and_store_step_visualization(
        workflow_id=workflow_id,
        ih_step_id=ih_step_id,
        step_uuid=step_uuid,
        journey_id=journey_id,
        ih_access_token=ih_access_token,
        viz_service=viz_service,
    )
    if backfilled:
        logger.info(
            "IH backfill: backfilled visualization for step=%s ih_step=%s (journey=%s)",
            step_uuid,
            ih_step_id,
            journey_id,
        )

    return backfilled


async def backfill_completed_steps_for_journey(
    *,
    journey_id: str,
    tenant_id: str,
    user_id: str,
    access_token: str | None,
    viz_service: VisualizationService,
    ih_access_token: str | None = None,
) -> dict[str, Any]:
    """Backfill missing visualizations for IH-completed steps in a journey."""
    workflow_id, flow_json = get_workflowid_for_journey(
        journey_id=journey_id,
        tenant_id=tenant_id,
        user_id=user_id,
    )

    if ih_access_token is None:
        ih_access_token = await _exchange_ih_token(access_token)
    if not ih_access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Failed to exchange token for Integration Hub access",
        )

    ih_status_data = await get_ih_journey_status(
        workflow_id=workflow_id,
        ih_access_token=ih_access_token,
        tenant_id=settings.ih_tenant_id,
    )

    steps_completed_count = int(ih_status_data.get("steps_completed", 0))
    ih_journey_status = str(ih_status_data.get("status", "unknown"))

    step_id_to_uuid, all_step_ids = _build_step_id_map(flow_json)
    ih_completed_step_ids = [f"step_{i}" for i in range(1, steps_completed_count + 1)]

    try:
        journey_uuid = UUID(journey_id)
    except ValueError:
        journey_uuid = None

    backfilled_steps: list[str] = []
    for ih_step_id in ih_completed_step_ids:
        step_uuid = step_id_to_uuid.get(ih_step_id)
        if not step_uuid:
            logger.debug(
                "IH backfill: no UUID mapping for step_id=%s in flow_json (journey=%s); skipping",
                ih_step_id,
                journey_id,
            )
            continue

        existing = viz_service.get_latest_visualization_by_step_id(step_uuid)
        if existing:
            logger.debug(
                "IH backfill: visualization already exists for step_id=%s; skipping",
                ih_step_id,
            )
            continue

        created = await _fetch_and_store_step_visualization(
            workflow_id=workflow_id,
            ih_step_id=ih_step_id,
            step_uuid=step_uuid,
            journey_id=journey_uuid,
            ih_access_token=ih_access_token,
            viz_service=viz_service,
        )
        if not created:
            continue

        backfilled_steps.append(ih_step_id)
        logger.info(
            "IH backfill: backfilled visualization for step_id=%s (journey=%s)",
            ih_step_id,
            journey_id,
        )

    ih_completed_set = set(ih_completed_step_ids)
    remaining_steps = [sid for sid in all_step_ids if sid not in ih_completed_set]

    return {
        "backfilled_steps": backfilled_steps,
        "remaining_steps": remaining_steps,
        "ih_status": ih_journey_status,
    }
