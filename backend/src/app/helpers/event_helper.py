"""Fire-and-forget event helper for Canvas domain events.

All public ``fire_*`` functions schedule async work in the background and
return immediately so they never block an API response. If
``NOTIFICATION_ENABLED`` is false, every call is a silent no-op.

Event JSON shape published to /api/v1/event/publish:

    {
      "topic":        "canvas",
      "event_type":   "canvas.project.details_updated",
      "description":  "...",
      "severity":     "info",
      "context": {
        "tenant_id":   "...",
        "region":      "...",
        "user_id":     "...",
        "trace_id":    "...",
        "run_id":      "...",
        "actor_type":  "user",
        "status":      "success"
      },
      "payload":  { ... },
      "headers":  { "x-source": "canvas" },
      "key":      "<uuid>",
      "source_product": "canvas"
    }
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from typing import Any

import httpx

from app.utils.otel_helper import current_otel_trace_hex

logger = logging.getLogger(__name__)

_TOPIC = "canvas"
_SOURCE_PRODUCT = "canvas"
_ACTOR_TYPE_USER = "user"
_ACTOR_TYPE_SYSTEM = "system"
_DEFAULT_REGION = "us-east-1"


# ---------------------------------------------------------------------------
# Severity constants
# ---------------------------------------------------------------------------

class Severity:
    INFO = "info"
    WARN = "warn"
    ERROR = "error"


# ---------------------------------------------------------------------------
# Event types
# ---------------------------------------------------------------------------

class EventType:
    PROJECT_CREATED = "canvas.project.created"
    PROJECT_FAILED = "canvas.project.failed"
    PROJECT_DETAILS_UPDATED = "canvas.project.details_updated"
    TEAM_MEMBER_ADDED = "canvas.project.member_added"
    TEAM_MEMBER_REMOVED = "canvas.project.member_removed"
    PROJECT_ARCHIVED = "canvas.project.archived"
    PROJECT_RESTORED = "canvas.project.restored"
    JOURNEY_CREATED = "canvas.journey.created"
    JOURNEY_PHASE_ADDED = "canvas.journey_phase.added"
    JOURNEY_PHASE_UPDATED = "canvas.journey_phase.updated"
    JOURNEY_STEP_ADDED = "canvas.journey_step.added"
    JOURNEY_STEP_UPDATED = "canvas.journey_step.updated"
    JOURNEY_STEP_REMOVED = "canvas.journey_step.removed"
    JOURNEY_STEP_TEAM_MEMBER_ADDED = "canvas.journey_step.team_member.added"
    JOURNEY_STEP_TEAM_MEMBER_REMOVED = "canvas.journey_step.team_member.removed"
    JOURNEY_STEP_CREATION_FAILED = "canvas.journey_step.creation_failed"
    TASK_ASSIGNED = "canvas.task.assigned"
    TASK_UNASSIGNED = "canvas.task.unassigned"
    TASK_ASSIGN_FAILED = "canvas.task.assign_failed"
    SESSION_CREATED = "canvas.session.created"
    SESSION_UPDATED = "canvas.session.updated"
    SESSION_CREATE_FAILED = "canvas.session.create_failed"
    GENWIZARD_STEP_OUTPUT_RECEIVED = "canvas.journey_step.output_received"


# ---------------------------------------------------------------------------
# Event model
# ---------------------------------------------------------------------------

class Event:
    """Represents a single Canvas domain event ready to be published."""

    def __init__(
        self,
        *,
        topic: str,
        event_type: str,
        description: str,
        severity: str,
        tenant_id: str,
        region: str,
        user_id: str,
        actor_type: str = _ACTOR_TYPE_USER,
        status: str = "success",
        trace_id: str | None = None,
        run_id: str | None = None,
        payload: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
        source_product: str = _SOURCE_PRODUCT,
    ):
        self.topic = topic
        self.event_type = event_type
        self.description = description
        self.severity = severity
        self.tenant_id = tenant_id
        self.region = region
        self.user_id = user_id
        self.actor_type = actor_type
        self.status = status
        _caller_trace_id = trace_id
        _otel_hex = current_otel_trace_hex()
        self.trace_id = trace_id or _otel_hex
        self.run_id = run_id or str(uuid.uuid4())
        self.payload = payload or {}
        self.headers = headers or {"x-source": _SOURCE_PRODUCT}
        self.source_product = source_product
        self.key = str(uuid.uuid4())
        logger.info(
            "OTEL-TRACE site=event_helper event_type=%s | caller_trace_id=%s | "
            "otel_current_trace_id=%s | final_trace_id=%s | event_key=%s",
            event_type,
            _caller_trace_id or "<none>",
            _otel_hex or "<none>",
            self.trace_id or "<none>",
            self.key,
        )

    def to_payload(self) -> dict:
        return {
            "topic": self.topic,
            "event_type": self.event_type,
            "description": self.description,
            "severity": self.severity,
            "context": {
                "tenant_id": self.tenant_id,
                "region": self.region,
                "user_id": self.user_id,
                "trace_id": self.trace_id,
                "run_id": self.run_id,
                "actor_type": self.actor_type,
                "status": self.status,
            },
            "payload": self.payload,
            "headers": self.headers,
            "key": self.key,
            "source_product": self.source_product,
        }


# ---------------------------------------------------------------------------
# Internal plumbing
# ---------------------------------------------------------------------------

def _is_enabled() -> bool:
    try:
        from app.core.config import settings  # local import to avoid circular deps

        return bool(settings.notification_enabled)
    except Exception:
        return False


def _get_region(access_token: str | None = None) -> str:
    """Resolve region from token claims with config fallback."""
    try:
        if access_token:
            from app.utils.keycloak import validate_access_token

            payload = validate_access_token(access_token)
            claim_region = (
                payload.get("region")
                or payload.get("user_region")
                or payload.get("locale_region")
            )
            if isinstance(claim_region, str) and claim_region.strip():
                return claim_region.strip()
    except Exception:
        logger.debug("Unable to resolve event region from token; using fallback")

    return _DEFAULT_REGION


async def _publish(events: list[Event], access_token: str | None = None) -> None:
    """Publish events via Event Service API."""
    try:
        from app.core.config import settings

        publish_url = f"{settings.notification_service_base_url.rstrip('/')}/api/v1/event/publish"
        headers: dict[str, str] = {}
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"

        async with httpx.AsyncClient(timeout=10.0) as client:
            for event in events:
                try:
                    response = await client.post(
                        publish_url,
                        json=event.to_payload(),
                        headers=headers,
                    )
                    response.raise_for_status()
                    logger.info(
                        "Event published: event_type=%s tenant_id=%s key=%s",
                        event.event_type,
                        event.tenant_id,
                        event.key,
                    )
                except httpx.HTTPStatusError as exc:
                    response_body = ""
                    try:
                        # Keep logs compact while exposing validation details.
                        response_body = (exc.response.text or "")[:500]
                    except Exception:
                        response_body = ""
                    logger.warning(
                        "Event publish failed with status event_type=%s status=%s url=%s body=%s",
                        event.event_type,
                        exc.response.status_code,
                        str(exc.request.url),
                        response_body,
                    )
                except httpx.RequestError as exc:
                    logger.warning(
                        "Event publish request failed event_type=%s error=%s",
                        event.event_type,
                        str(exc),
                    )
                except Exception:
                    logger.exception(
                        "Failed to publish event event_type=%s",
                        event.event_type,
                    )
    except Exception:
        logger.exception("Event publisher error; events skipped")


def _fire(coro) -> None:
    """Schedule *coro* as a background task without awaiting it."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(coro)
    except RuntimeError:
        logger.debug("No running event loop; event skipped")
    except Exception:
        logger.exception("Failed to schedule event task")


# ---------------------------------------------------------------------------
# Async event builders
# ---------------------------------------------------------------------------

async def _emit_project_details_updated(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.PROJECT_DETAILS_UPDATED,
            description="Project details have been updated.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "owner_user_id": owner_user_id,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building project_details_updated event")


async def _emit_project_created(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.PROJECT_CREATED,
            description="A new project has been created.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "owner_user_id": owner_user_id,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building project_created event")


async def _emit_project_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.PROJECT_FAILED,
            description="A project operation has failed.",
            severity=Severity.ERROR,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            status="failure",
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "owner_user_id": owner_user_id,
                "error_message": error_message,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building project_failed event")


async def _emit_genwizard_step_output_received(
    *,
    tenant_id: str,
    recipient_user_id: str,
    chat_session_id: str,
    journey_id: str,
    step_id: str,
    step_status: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.GENWIZARD_STEP_OUTPUT_RECEIVED,
            description="GenWizard step output was received.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=recipient_user_id,
            actor_type=_ACTOR_TYPE_SYSTEM,
            payload={
                "recipient_user_id": recipient_user_id,
                "chat_session_id": chat_session_id,
                "journey_id": journey_id,
                "step_id": step_id,
                "step_status": step_status,
                "actor_name": "GenWizard",
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building genwizard_step_output_received event")


async def _emit_team_member_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    added_user_id: str,
    added_user_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.TEAM_MEMBER_ADDED,
            description="A new team member was added to the project.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "added_user_id": added_user_id,
                "added_user_name": added_user_name,
                "owner_user_id": owner_user_id,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building team_member_added event")


async def _emit_team_member_removed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    removed_user_id: str,
    removed_user_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.TEAM_MEMBER_REMOVED,
            description="A team member was removed from the project.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "removed_user_id": removed_user_id,
                "removed_user_name": removed_user_name,
                "owner_user_id": owner_user_id,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building team_member_removed event")


async def _emit_project_archived(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    all_member_user_ids: list[str],
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.PROJECT_ARCHIVED,
            description="The project has been archived.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "owner_user_id": owner_user_id,
                "all_member_user_ids": all_member_user_ids,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building project_archived event")


async def _emit_project_restored(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    all_member_user_ids: list[str],
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.PROJECT_RESTORED,
            description="The project has been restored.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "owner_user_id": owner_user_id,
                "all_member_user_ids": all_member_user_ids,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building project_restored event")


async def _emit_task_assigned(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_id: str,
    chat_id: str,
    task_status: str,
    task_type: str,
    assigned_user_id: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.TASK_ASSIGNED,
            description="A worklist task has been assigned to a user.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "task_id": task_id,
                "chat_id": chat_id,
                "task_status": task_status,
                "task_type": task_type,
                "assigned_user_id": assigned_user_id,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building task_assigned event")


async def _emit_task_unassigned(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_id: str,
    chat_id: str,
    task_status: str,
    task_type: str,
    unassigned_user_id: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.TASK_UNASSIGNED,
            description="A user has been removed from a worklist task.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "task_id": task_id,
                "chat_id": chat_id,
                "task_status": task_status,
                "task_type": task_type,
                "unassigned_user_id": unassigned_user_id,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building task_unassigned event")


async def _emit_journey_created(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    chat_id: str,
    phase_count: int,
    step_count: int,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_CREATED,
            description="A journey has been created.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "chat_id": chat_id,
                "phase_count": phase_count,
                "step_count": step_count,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_created event")


async def _emit_journey_phase_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    phase_order: int | None,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_PHASE_ADDED,
            description="A new phase has been added to the journey.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "phase_order": phase_order,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_phase_added event")


async def _emit_journey_phase_updated(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    changed_fields: list[str],
    changes: dict[str, Any],
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_PHASE_UPDATED,
            description="A journey phase has been updated.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "changed_fields": changed_fields,
                "changes": changes,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_phase_updated event")


async def _emit_journey_step_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    step_index: int | None,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_STEP_ADDED,
            description="A new step has been added to the journey.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "step_index": step_index,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_step_added event")


async def _emit_journey_step_updated(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    changed_fields: list[str],
    changes: dict[str, Any],
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_STEP_UPDATED,
            description="A journey step has been updated.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "changed_fields": changed_fields,
                "changes": changes,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_step_updated event")


async def _emit_journey_step_removed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_STEP_REMOVED,
            description="A step has been removed from the journey.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_step_removed event")


async def _emit_journey_step_team_member_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    added_user_id: str,
    added_user_name: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_STEP_TEAM_MEMBER_ADDED,
            description="A team member has been assigned to a journey step.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "added_user_id": added_user_id,
                "added_user_name": added_user_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_step_team_member_added event")


async def _emit_journey_step_team_member_removed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    removed_user_id: str,
    removed_user_name: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_STEP_TEAM_MEMBER_REMOVED,
            description="A team member has been removed from a journey step.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "removed_user_id": removed_user_id,
                "removed_user_name": removed_user_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_step_team_member_removed event")


async def _emit_journey_step_creation_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    actor_id: str,
    actor_name: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.JOURNEY_STEP_CREATION_FAILED,
            description="Journey step creation has failed.",
            severity=Severity.ERROR,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            status="failure",
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "error_message": error_message,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building journey_step_creation_failed event")


async def _emit_task_assign_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_id: str,
    task_type: str,
    target_user_id: str,
    actor_id: str,
    actor_name: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.TASK_ASSIGN_FAILED,
            description="Task assignment has failed.",
            severity=Severity.ERROR,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            status="failure",
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "journey_id": journey_id,
                "phase_id": phase_id,
                "phase_name": phase_name,
                "step_id": step_id,
                "step_name": step_name,
                "task_id": task_id,
                "task_type": task_type,
                "target_user_id": target_user_id,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "error_message": error_message,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building task_assign_failed event")


async def _emit_session_created(
    *,
    tenant_id: str,
    chat_id: str,
    project_id: str,
    project_name: str,
    session_type: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.SESSION_CREATED,
            description="A chat session has been created.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "chat_id": chat_id,
                "project_id": project_id,
                "project_name": project_name,
                "session_type": session_type,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building session_created event")


async def _emit_session_updated(
    *,
    tenant_id: str,
    chat_id: str,
    project_id: str,
    project_name: str,
    session_type: str,
    changed_fields: list[str],
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.SESSION_UPDATED,
            description="A chat session has been updated.",
            severity=Severity.INFO,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            payload={
                "chat_id": chat_id,
                "project_id": project_id,
                "project_name": project_name,
                "session_type": session_type,
                "changed_fields": changed_fields,
                "actor_id": actor_id,
                "actor_name": actor_name,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building session_updated event")


async def _emit_session_create_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    session_type: str,
    actor_id: str,
    actor_name: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    try:
        event = Event(
            topic=_TOPIC,
            event_type=EventType.SESSION_CREATE_FAILED,
            description="Chat session creation has failed.",
            severity=Severity.ERROR,
            tenant_id=tenant_id,
            region=_get_region(access_token),
            user_id=actor_id,
            status="failure",
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "session_type": session_type,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "error_message": error_message,
            },
        )
        await _publish([event], access_token=access_token)
    except Exception:
        logger.exception("Error building session_create_failed event")


# ---------------------------------------------------------------------------
# Public fire-and-forget API
# ---------------------------------------------------------------------------

def fire_project_details_updated(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.project.details_updated event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.project.details_updated actor_id=%s project_id=%s",
        actor_id,
        project_id,
    )
    _fire(
        _emit_project_details_updated(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            owner_user_id=owner_user_id,
            access_token=access_token,
        )
    )


def fire_project_created(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.project.created event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.project.created actor_id=%s project_id=%s",
        actor_id,
        project_id,
    )
    _fire(
        _emit_project_created(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            owner_user_id=owner_user_id,
            access_token=access_token,
        )
    )


def fire_project_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.project.failed event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.project.failed actor_id=%s project_id=%s",
        actor_id,
        project_id,
    )
    _fire(
        _emit_project_failed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            owner_user_id=owner_user_id,
            error_message=error_message,
            access_token=access_token,
        )
    )


def fire_genwizard_step_output_received(
    *,
    tenant_id: str,
    recipient_user_id: str,
    chat_session_id: str,
    journey_id: str,
    step_id: str,
    step_status: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_step.output_received event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_step.output_received tenant_id=%s recipient_user_id=%s journey_id=%s step_id=%s",
        tenant_id,
        recipient_user_id,
        journey_id,
        step_id,
    )
    _fire(
        _emit_genwizard_step_output_received(
            tenant_id=tenant_id,
            recipient_user_id=recipient_user_id,
            chat_session_id=chat_session_id,
            journey_id=journey_id,
            step_id=step_id,
            step_status=step_status,
            access_token=access_token,
        )
    )


def fire_team_member_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    added_user_id: str,
    added_user_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.project.member_added event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.project.member_added actor_id=%s project_id=%s added_user_id=%s",
        actor_id,
        project_id,
        added_user_id,
    )
    _fire(
        _emit_team_member_added(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            added_user_id=added_user_id,
            added_user_name=added_user_name,
            owner_user_id=owner_user_id,
            access_token=access_token,
        )
    )


def fire_team_member_removed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    removed_user_id: str,
    removed_user_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.project.member_removed event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.project.member_removed actor_id=%s project_id=%s removed_user_id=%s",
        actor_id,
        project_id,
        removed_user_id,
    )
    _fire(
        _emit_team_member_removed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            removed_user_id=removed_user_id,
            removed_user_name=removed_user_name,
            owner_user_id=owner_user_id,
            access_token=access_token,
        )
    )


def fire_project_archived(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    all_member_user_ids: list[str],
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.project.archived event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.project.archived actor_id=%s project_id=%s",
        actor_id,
        project_id,
    )
    _fire(
        _emit_project_archived(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            owner_user_id=owner_user_id,
            all_member_user_ids=all_member_user_ids,
            access_token=access_token,
        )
    )


def fire_project_restored(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    owner_user_id: str,
    all_member_user_ids: list[str],
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.project.restored event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.project.restored actor_id=%s project_id=%s",
        actor_id,
        project_id,
    )
    _fire(
        _emit_project_restored(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            owner_user_id=owner_user_id,
            all_member_user_ids=all_member_user_ids,
            access_token=access_token,
        )
    )


def fire_task_assigned(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_id: str,
    chat_id: str,
    task_status: str,
    task_type: str,
    assigned_user_id: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.task.assigned event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.task.assigned actor_id=%s task_id=%s assigned_user_id=%s",
        actor_id,
        task_id,
        assigned_user_id,
    )
    _fire(
        _emit_task_assigned(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            task_id=task_id,
            chat_id=chat_id,
            task_status=task_status,
            task_type=task_type,
            assigned_user_id=assigned_user_id,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_task_unassigned(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_id: str,
    chat_id: str,
    task_status: str,
    task_type: str,
    unassigned_user_id: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.task.unassigned event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.task.unassigned actor_id=%s task_id=%s unassigned_user_id=%s",
        actor_id,
        task_id,
        unassigned_user_id,
    )
    _fire(
        _emit_task_unassigned(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            task_id=task_id,
            chat_id=chat_id,
            task_status=task_status,
            task_type=task_type,
            unassigned_user_id=unassigned_user_id,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_created(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    chat_id: str,
    phase_count: int,
    step_count: int,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey.created event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey.created actor_id=%s journey_id=%s chat_id=%s",
        actor_id,
        journey_id,
        chat_id,
    )
    _fire(
        _emit_journey_created(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            chat_id=chat_id,
            phase_count=phase_count,
            step_count=step_count,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_phase_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    phase_order: int | None,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_phase.added event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_phase.added actor_id=%s journey_id=%s phase_id=%s",
        actor_id,
        journey_id,
        phase_id,
    )
    _fire(
        _emit_journey_phase_added(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            phase_order=phase_order,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_phase_updated(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    changed_fields: list[str],
    changes: dict[str, Any],
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_phase.updated event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_phase.updated actor_id=%s journey_id=%s phase_id=%s",
        actor_id,
        journey_id,
        phase_id,
    )
    _fire(
        _emit_journey_phase_updated(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            changed_fields=changed_fields,
            changes=changes,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_step_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    step_index: int | None,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_step.added event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_step.added actor_id=%s journey_id=%s step_id=%s",
        actor_id,
        journey_id,
        step_id,
    )
    _fire(
        _emit_journey_step_added(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            step_index=step_index,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_step_updated(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    changed_fields: list[str],
    changes: dict[str, Any],
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_step.updated event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_step.updated actor_id=%s journey_id=%s step_id=%s",
        actor_id,
        journey_id,
        step_id,
    )
    _fire(
        _emit_journey_step_updated(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            changed_fields=changed_fields,
            changes=changes,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_step_removed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_step.removed event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_step.removed actor_id=%s journey_id=%s step_id=%s",
        actor_id,
        journey_id,
        step_id,
    )
    _fire(
        _emit_journey_step_removed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_step_team_member_added(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    added_user_id: str,
    added_user_name: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_step.team_member.added event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_step.team_member.added actor_id=%s journey_id=%s step_id=%s added_user_id=%s",
        actor_id,
        journey_id,
        step_id,
        added_user_id,
    )
    _fire(
        _emit_journey_step_team_member_added(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            added_user_id=added_user_id,
            added_user_name=added_user_name,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_step_team_member_removed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    removed_user_id: str,
    removed_user_name: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_step.team_member.removed event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_step.team_member.removed actor_id=%s journey_id=%s step_id=%s removed_user_id=%s",
        actor_id,
        journey_id,
        step_id,
        removed_user_id,
    )
    _fire(
        _emit_journey_step_team_member_removed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            removed_user_id=removed_user_id,
            removed_user_name=removed_user_name,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_journey_step_creation_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    actor_id: str,
    actor_name: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.journey_step.creation_failed event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.journey_step.creation_failed actor_id=%s journey_id=%s step_id=%s",
        actor_id,
        journey_id,
        step_id,
    )
    _fire(
        _emit_journey_step_creation_failed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            actor_id=actor_id,
            actor_name=actor_name,
            error_message=error_message,
            access_token=access_token,
        )
    )


def fire_task_assign_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_id: str,
    task_type: str,
    target_user_id: str,
    actor_id: str,
    actor_name: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.task.assign_failed event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.task.assign_failed actor_id=%s task_id=%s target_user_id=%s",
        actor_id,
        task_id,
        target_user_id,
    )
    _fire(
        _emit_task_assign_failed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            journey_id=journey_id,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            task_id=task_id,
            task_type=task_type,
            target_user_id=target_user_id,
            actor_id=actor_id,
            actor_name=actor_name,
            error_message=error_message,
            access_token=access_token,
        )
    )


def fire_session_created(
    *,
    tenant_id: str,
    chat_id: str,
    project_id: str,
    project_name: str,
    session_type: str,
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.session.created event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.session.created actor_id=%s chat_id=%s project_id=%s",
        actor_id,
        chat_id,
        project_id,
    )
    _fire(
        _emit_session_created(
            tenant_id=tenant_id,
            chat_id=chat_id,
            project_id=project_id,
            project_name=project_name,
            session_type=session_type,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_session_updated(
    *,
    tenant_id: str,
    chat_id: str,
    project_id: str,
    project_name: str,
    session_type: str,
    changed_fields: list[str],
    actor_id: str,
    actor_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.session.updated event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.session.updated actor_id=%s chat_id=%s project_id=%s",
        actor_id,
        chat_id,
        project_id,
    )
    _fire(
        _emit_session_updated(
            tenant_id=tenant_id,
            chat_id=chat_id,
            project_id=project_id,
            project_name=project_name,
            session_type=session_type,
            changed_fields=changed_fields,
            actor_id=actor_id,
            actor_name=actor_name,
            access_token=access_token,
        )
    )


def fire_session_create_failed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    session_type: str,
    actor_id: str,
    actor_name: str,
    error_message: str,
    access_token: str | None = None,
) -> None:
    """Schedule a canvas.session.create_failed event."""
    if not _is_enabled():
        return
    logger.info(
        "Event scheduled: event_type=canvas.session.create_failed actor_id=%s project_id=%s",
        actor_id,
        project_id,
    )
    _fire(
        _emit_session_create_failed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            session_type=session_type,
            actor_id=actor_id,
            actor_name=actor_name,
            error_message=error_message,
            access_token=access_token,
        )
    )
