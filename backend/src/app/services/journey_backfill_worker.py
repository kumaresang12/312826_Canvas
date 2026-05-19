"""In-process periodic worker for journey visualization backfill."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import desc
from sqlmodel import Session, select

from app.core.config import settings
from app.db.engine import engine
from app.db.models import Journey, JourneyChatSession
from app.services.journey_backfill_service import backfill_completed_steps_for_journey
from app.services.visualization_service import VisualizationService
from app.utils.keycloak import get_client_credentials_access_token

logger = logging.getLogger(__name__)


def _resolve_interval_seconds() -> int:
    interval_min = int(getattr(settings, "journey_backfill_interval_minutes", 30) or 30)
    if interval_min <= 0:
        interval_min = 30
    return interval_min * 60


def _get_active_journey_targets() -> list[tuple[str, str, str]]:
    """Return (journey_id, tenant_id, user_id) targets for active journeys."""
    targets: list[tuple[str, str, str]] = []
    with Session(engine) as session:
        active_journeys = session.exec(
            select(Journey).where(Journey.status == "execution_started")
        ).all()

        for journey in active_journeys:
            journey_id = getattr(journey, "journey_id", None)
            tenant_id = str(getattr(journey, "tenant_id", "") or "").strip()
            if not journey_id or not tenant_id:
                continue

            link = session.exec(
                select(JourneyChatSession)
                .where(
                    JourneyChatSession.journey_id == journey_id,
                    JourneyChatSession.tenant_id == tenant_id,
                )
                .order_by(desc(JourneyChatSession.created_at))
            ).first()
            if not link:
                logger.debug(
                    "journey_backfill_worker.skip_missing_link journey_id=%s tenant_id=%s",
                    journey_id,
                    tenant_id,
                )
                continue

            user_id = str(getattr(link, "user_id", "") or "").strip()
            if not user_id:
                continue

            targets.append((str(journey_id), tenant_id, user_id))

    return targets


async def _run_single_tick() -> None:
    started_at = datetime.now(timezone.utc)
    targets = _get_active_journey_targets()
    logger.info(
        "journey_backfill_worker.tick_start started_at=%s active_journeys=%d",
        started_at.isoformat(),
        len(targets),
    )

    if not targets:
        logger.info("journey_backfill_worker.tick_end active_journeys=0 backfilled_total=0 errors=0")
        return

    # Obtain source access token via backend client_credentials, then
    # shared backfill path will exchange it for IH audience token.
    access_token = await get_client_credentials_access_token()
    if not access_token:
        logger.warning("journey_backfill_worker.no_access_token could not get client_credentials token")
        logger.info(
            "journey_backfill_worker.tick_end active_journeys=%d backfilled_total=0 errors=%d",
            len(targets),
            len(targets),
        )
        return

    total_backfilled = 0
    errors = 0
    for journey_id, tenant_id, user_id in targets:
        try:
            with Session(engine) as db_session:
                result = await backfill_completed_steps_for_journey(
                    journey_id=journey_id,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    access_token=access_token,
                    viz_service=VisualizationService(db_session),
                )

            backfilled_count = len(result.get("backfilled_steps", []))
            total_backfilled += backfilled_count
            logger.info(
                "journey_backfill_worker.journey_done journey_id=%s tenant_id=%s user_id=%s backfilled=%d ih_status=%s",
                journey_id,
                tenant_id,
                user_id,
                backfilled_count,
                result.get("ih_status"),
            )
        except HTTPException as exc:
            errors += 1
            logger.warning(
                "journey_backfill_worker.journey_http_error journey_id=%s tenant_id=%s user_id=%s status_code=%s detail=%s",
                journey_id,
                tenant_id,
                user_id,
                exc.status_code,
                exc.detail,
            )
        except Exception:
            errors += 1
            logger.exception(
                "journey_backfill_worker.journey_error journey_id=%s tenant_id=%s user_id=%s",
                journey_id,
                tenant_id,
                user_id,
            )

    logger.info(
        "journey_backfill_worker.tick_end active_journeys=%d backfilled_total=%d errors=%d",
        len(targets),
        total_backfilled,
        errors,
    )


async def run_journey_backfill_worker(stop_event: asyncio.Event) -> None:
    """Run periodic in-process worker until stop_event is set."""
    interval_seconds = _resolve_interval_seconds()
    logger.info(
        "journey_backfill_worker.started interval_seconds=%d",
        interval_seconds,
    )

    while not stop_event.is_set():
        try:
            await _run_single_tick()
        except Exception:
            logger.exception("journey_backfill_worker.tick_unhandled_error")

        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval_seconds)
        except asyncio.TimeoutError:
            continue

    logger.info("journey_backfill_worker.stopped")
