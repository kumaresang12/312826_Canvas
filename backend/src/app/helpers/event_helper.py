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
    PROJECT_DETAILS_UPDATED = "canvas.project.details_updated"
    TEAM_MEMBER_ADDED = "canvas.project.member_added"
    TEAM_MEMBER_REMOVED = "canvas.project.member_removed"
    PROJECT_ARCHIVED = "canvas.project.archived"
    PROJECT_RESTORED = "canvas.project.restored"
    TASK_ASSIGNED = "canvas.task.assigned"
    TASK_UNASSIGNED = "canvas.task.unassigned"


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
        self.trace_id = trace_id or str(uuid.uuid4())
        self.run_id = run_id or str(uuid.uuid4())
        self.payload = payload or {}
        self.headers = headers or {"x-source": _SOURCE_PRODUCT}
        self.source_product = source_product
        self.key = str(uuid.uuid4())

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
                    logger.debug(
                        "Event published: event_type=%s tenant_id=%s",
                        event.event_type,
                        event.tenant_id,
                    )
                except httpx.HTTPStatusError as exc:
                    logger.warning(
                        "Event publish failed with status event_type=%s status=%s url=%s",
                        event.event_type,
                        exc.response.status_code,
                        str(exc.request.url),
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
    logger.debug("fire_event project_details_updated: actor_id=%s", actor_id)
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
    logger.debug("fire_event team_member_added: actor_id=%s added_user_id=%s", actor_id, added_user_id)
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
    logger.debug("fire_event team_member_removed: actor_id=%s removed_user_id=%s", actor_id, removed_user_id)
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
    logger.debug("fire_event project_archived: actor_id=%s project_id=%s", actor_id, project_id)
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
    logger.debug("fire_event project_restored: actor_id=%s project_id=%s", actor_id, project_id)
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
    logger.debug("fire_event task_assigned: actor_id=%s assigned_user_id=%s task_id=%s", actor_id, assigned_user_id, task_id)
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
    logger.debug("fire_event task_unassigned: actor_id=%s unassigned_user_id=%s task_id=%s", actor_id, unassigned_user_id, task_id)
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
