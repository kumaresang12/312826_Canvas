"""In-process periodic worker for journey visualization backfill."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import desc, text
from sqlmodel import Session, select

from app.core.config import settings
from app.db.engine import engine
from app.db.models import Journey, JourneyChatSession
from app.models.journey import JourneyStatus
from app.services.journey_backfill_service import backfill_completed_steps_for_journey
from app.services.ih_service import get_ih_journey_status
from app.services.journey_service import get_workflowid_for_journey, update_journey_status
from app.services.visualization_service import VisualizationService
from app.utils.keycloak import exchange_token_for_access, get_client_credentials_access_token

logger = logging.getLogger(__name__)


_TERMINAL_IH_STATUSES = {"completed", "failed"}


def _journey_lock_key(journey_id: str) -> str:
    return f"journey_backfill:{journey_id}"


def _journey_run_age_minutes(journey: Journey) -> float | None:
    started_at = getattr(journey, "execution_started_at", None) or getattr(journey, "created_at", None)
    if not isinstance(started_at, datetime):
        return None
    elapsed = datetime.now(timezone.utc) - started_at
    return elapsed.total_seconds() / 60.0


def _is_waiting_for_hitl(ih_status_data: dict) -> bool:
    if bool(ih_status_data.get("awaiting_selection")):
        return True
    if ih_status_data.get("awaiting_approval_for") not in (None, "", []):
        return True
    status_value = str(ih_status_data.get("status") or "").strip().lower()
    return status_value in {"awaiting_selection", "awaiting_approval", "hitl", "waiting_for_hitl"}


def _has_failed_steps(ih_status_data: dict) -> bool:
    try:
        return int(ih_status_data.get("steps_failed", 0) or 0) > 0
    except Exception:
        return False


def _is_journey_terminal(ih_status_data: dict) -> bool:
    return str(ih_status_data.get("status") or "").strip().lower() in _TERMINAL_IH_STATUSES


def _acquire_journey_lock(session: Session, journey_id: str) -> bool:
    bind = session.get_bind()
    dialect_name = str(getattr(getattr(bind, "dialect", None), "name", "")).lower()
    if dialect_name != "postgresql":
        return True

    lock_key = _journey_lock_key(journey_id)
    result = session.exec(
        text("SELECT pg_try_advisory_lock(hashtext(:lock_key)) AS acquired"),
        params={"lock_key": lock_key},
    )
    acquired = result.first()
    if acquired is None:
        return False
    if isinstance(acquired, bool):
        return acquired
    if isinstance(acquired, tuple):
        return bool(acquired[0])
    return bool(getattr(acquired, "acquired", acquired))


def _release_journey_lock(session: Session, journey_id: str) -> None:
    bind = session.get_bind()
    dialect_name = str(getattr(getattr(bind, "dialect", None), "name", "")).lower()
    if dialect_name != "postgresql":
        return

    lock_key = _journey_lock_key(journey_id)
    try:
        session.exec(text("SELECT pg_advisory_unlock(hashtext(:lock_key))"), params={"lock_key": lock_key})
    except Exception:
        logger.debug("journey_backfill_worker.release_lock_failed journey_id=%s", journey_id, exc_info=True)


def _journey_is_eligible_for_sync(journey: Journey, ih_status_data: dict) -> tuple[bool, str]:
    status = str(getattr(journey, "status", "") or "").strip().lower()
    if status != "execution_started":
        return False, f"journey_status={status or 'missing'}"

    age_minutes = _journey_run_age_minutes(journey)
    if age_minutes is None:
        return False, "missing_execution_started_at"
    if age_minutes < 30.0:
        return False, f"age_minutes={age_minutes:.1f}"

    if _is_waiting_for_hitl(ih_status_data):
        return False, "awaiting_hitl"

    if _has_failed_steps(ih_status_data):
        return False, f"steps_failed={ih_status_data.get('steps_failed')}"

    return True, "eligible"


def _sync_terminal_journey_status(
    *,
    journey_id: str,
    tenant_id: str,
    user_id: str,
    ih_status_data: dict,
) -> None:
    ih_status = str(
        ih_status_data.get("status")
        or ih_status_data.get("ih_status")
        or ""
    ).strip().lower()
    if ih_status == "completed":
        update_journey_status(
            journey_id=journey_id,
            tenant_id=tenant_id,
            user_id=user_id,
            new_status=JourneyStatus.EXECUTION_COMPLETED,
        )
        return
    if ih_status == "failed":
        update_journey_status(
            journey_id=journey_id,
            tenant_id=tenant_id,
            user_id=user_id,
            new_status=JourneyStatus.EXECUTION_FAILED,
        )
        return


def _resolve_interval_seconds() -> int:
    interval_min = int(getattr(settings, "journey_backfill_interval_minutes", 30) or 30)
    if interval_min <= 0:
        interval_min = 30
    return interval_min * 60


async def _get_ih_access_token(source_token: str | None) -> str | None:
    if not source_token:
        return None
    exchanged = await exchange_token_for_access(source_token, audience=settings.ih_audience)
    if exchanged:
        return exchanged

    # Some environments may not allow token-exchange for service accounts.
    # Fallback to source token so backfill can continue when IH accepts it.
    logger.warning("journey_backfill_worker.ih_token_exchange_failed_using_source_token")
    return source_token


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
        duration_ms = int((datetime.now(timezone.utc) - started_at).total_seconds() * 1000)
        logger.info(
            "journey_backfill_worker.tick_end active_journeys=0 backfilled_total=0 errors=0 duration_ms=%d",
            duration_ms,
        )
        return

    # Obtain source access token via backend client_credentials once per tick,
    # then reuse it for IH token exchange in the per-journey work.
    source_token = await get_client_credentials_access_token()
    if not source_token:
        logger.warning("journey_backfill_worker.no_access_token could not get client_credentials token")
        duration_ms = int((datetime.now(timezone.utc) - started_at).total_seconds() * 1000)
        logger.info(
            "journey_backfill_worker.tick_end active_journeys=%d backfilled_total=0 errors=%d duration_ms=%d",
            len(targets),
            len(targets),
            duration_ms,
        )
        return

    total_backfilled = 0
    errors = 0
    for journey_id, tenant_id, user_id in targets:
        try:
            with Session(engine) as db_session:
                if not _acquire_journey_lock(db_session, journey_id):
                    logger.info(
                        "journey_backfill_worker.lock_busy journey_id=%s tenant_id=%s user_id=%s",
                        journey_id,
                        tenant_id,
                        user_id,
                    )
                    continue

                try:
                    journey = db_session.exec(
                        select(Journey).where(
                            Journey.journey_id == UUID(journey_id),
                            Journey.tenant_id == tenant_id,
                        )
                    ).first()
                    if journey is None:
                        logger.debug(
                            "journey_backfill_worker.missing_journey journey_id=%s tenant_id=%s",
                            journey_id,
                            tenant_id,
                        )
                        continue

                    ih_access_token = await _get_ih_access_token(source_token)
                    if not ih_access_token:
                        logger.warning(
                            "journey_backfill_worker.no_ih_access_token journey_id=%s tenant_id=%s user_id=%s",
                            journey_id,
                            tenant_id,
                            user_id,
                        )
                        errors += 1
                        continue

                    workflow_id, _flow_json = get_workflowid_for_journey(
                        journey_id=journey_id,
                        tenant_id=tenant_id,
                        user_id=user_id,
                    )
                    ih_status_data = await get_ih_journey_status(
                        workflow_id=workflow_id,
                        ih_access_token=ih_access_token,
                        tenant_id=settings.ih_tenant_id,
                    )

                    eligible, reason = _journey_is_eligible_for_sync(journey, ih_status_data)
                    if not eligible:
                        logger.info(
                            "journey_backfill_worker.skip_ineligible journey_id=%s tenant_id=%s user_id=%s reason=%s ih_status=%s",
                            journey_id,
                            tenant_id,
                            user_id,
                            reason,
                            ih_status_data.get("status"),
                        )
                        if _is_journey_terminal(ih_status_data):
                            _sync_terminal_journey_status(
                                journey_id=journey_id,
                                tenant_id=tenant_id,
                                user_id=user_id,
                                ih_status_data=ih_status_data,
                            )
                        continue

                    result = await backfill_completed_steps_for_journey(
                        journey_id=journey_id,
                        tenant_id=tenant_id,
                        user_id=user_id,
                        access_token=source_token,
                        ih_access_token=ih_access_token,
                        viz_service=VisualizationService(db_session),
                    )

                    backfilled_count = len(result.get("backfilled_steps", []))
                    total_backfilled += backfilled_count
                    if str(result.get("ih_status") or "").strip().lower() in _TERMINAL_IH_STATUSES:
                        _sync_terminal_journey_status(
                            journey_id=journey_id,
                            tenant_id=tenant_id,
                            user_id=user_id,
                            ih_status_data=result,
                        )
                    logger.info(
                        "journey_backfill_worker.journey_done journey_id=%s tenant_id=%s user_id=%s backfilled=%d ih_status=%s",
                        journey_id,
                        tenant_id,
                        user_id,
                        backfilled_count,
                        result.get("ih_status"),
                    )
                finally:
                    _release_journey_lock(db_session, journey_id)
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

    duration_ms = int((datetime.now(timezone.utc) - started_at).total_seconds() * 1000)
    logger.info(
        "journey_backfill_worker.tick_end active_journeys=%d backfilled_total=%d errors=%d duration_ms=%d",
        len(targets),
        total_backfilled,
        errors,
        duration_ms,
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
