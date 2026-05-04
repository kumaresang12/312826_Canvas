"""Fire-and-forget event helper for Canvas project and worklist events.

All public ``fire_*`` functions schedule async work in the background and
return immediately so they never block an API response. If
``NOTIFICATION_ENABLED`` is false, every call is a silent no-op.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any
from typing import Optional

logger = logging.getLogger(__name__)


# Cache user lookups within a request to avoid repeated DB queries
_user_cache: dict[tuple[str, str], Optional[str]] = {}


def _get_user_name(user_id: str, tenant_id: str) -> str:
    """Resolve user ID to user name, with caching and fallback.
    
    Args:
        user_id: User ID (UUID)
        tenant_id: Tenant ID
        
    Returns:
        User name if found, otherwise returns the user_id
    """
    # Check cache first
    cache_key = (user_id, tenant_id)
    if cache_key in _user_cache:
        cached_name = _user_cache[cache_key]
        return cached_name if cached_name else user_id
    
    try:
        from sqlmodel import select
        from app.db.models import User
        from app.db.postgres import SessionLocal
        
        session = SessionLocal()
        try:
            query = select(User).where(
                (User.user_id == user_id) & (User.tenant_id == tenant_id)
            )
            user = session.exec(query).first()
            if user:
                # Try to get the best available name field
                if user.name:
                    _user_cache[cache_key] = user.name
                    logger.debug(f"Resolved user {user_id} to name: {user.name}")
                    return user.name
                elif user.display_name:
                    _user_cache[cache_key] = user.display_name
                    logger.debug(f"Resolved user {user_id} to display_name: {user.display_name}")
                    return user.display_name
                elif user.preferred_username:
                    _user_cache[cache_key] = user.preferred_username
                    logger.debug(f"Resolved user {user_id} to preferred_username: {user.preferred_username}")
                    return user.preferred_username
                elif user.email:
                    _user_cache[cache_key] = user.email
                    logger.debug(f"Resolved user {user_id} to email: {user.email}")
                    return user.email
                else:
                    logger.debug(f"User {user_id} found but no name fields available")
                    _user_cache[cache_key] = None
                    return user_id
            else:
                logger.debug(f"User {user_id} not found in database for tenant {tenant_id}")
                _user_cache[cache_key] = None
                return user_id
        finally:
            session.close()
    except Exception as e:
        logger.debug(f"Failed to resolve user name for {user_id}: {type(e).__name__}: {e}")
        _user_cache[cache_key] = None
        return user_id


# ---------------------------------------------------------------------------
# Internal plumbing
# ---------------------------------------------------------------------------

def _is_enabled() -> bool:
    try:
        from app.core.config import settings  # local import to avoid circular deps

        return bool(settings.notification_enabled)
    except Exception:
        return False


async def _publish(notifications: list, access_token: str | None = None) -> None:
    """Backward-compatible shim kept for callers not migrated yet."""
    try:
        logger.warning("_publish() is deprecated in notification_helper and should not be used")
    except Exception:
        logger.exception("Deprecated notification publish shim failed")


def _fire(coro) -> None:
    """Schedule *coro* as a background task without awaiting it."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(coro)
    except RuntimeError:
        logger.debug("No running event loop; notification skipped")
    except Exception:
        logger.exception("Failed to schedule notification task")


def _tools_region() -> str | None:
    try:
        from app.core.config import settings

        region = str(settings.tools_region or "").strip()
        return region or None
    except Exception:
        return None


async def _dispatch_event(
    *,
    event_type: str,
    tenant_id: str,
    actor_id: str,
    recipient_user_id: str,
    payload: dict[str, Any],
    access_token: str | None = None,
    workflow_id: str | None = None,
    step_id: str | None = None,
) -> None:
    try:
        from event_library import EventContext, send_event

        context_kwargs: dict[str, Any] = {
            "tenant_id": tenant_id,
            "user_id": actor_id,
            "actor_type": "user",
            "status": "success",
            "source": "canvas.notification_helper",
        }
        region = _tools_region()
        if region:
            context_kwargs["region"] = region
        if access_token:
            context_kwargs["jwt_token"] = access_token
        if workflow_id:
            context_kwargs["workflow_id"] = workflow_id
        if step_id:
            context_kwargs["step_id"] = step_id

        await send_event(
            event_type=event_type,
            context=EventContext(**context_kwargs),
            payload={**payload, "recipient_user_id": recipient_user_id},
        )
        logger.debug("Event sent: type=%s recipient=%s", event_type, recipient_user_id)
    except Exception:
        logger.exception("Failed to dispatch event type=%s recipient=%s", event_type, recipient_user_id)


def _build_task_key_details(
    *,
    key_detail_cls,
    project_id: str,
    project_name: str,
    journey_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_id: str,
    task_type: str,
    task_status: str,
    chat_id: str,
):
    """Build task key details for API consumers and task-context reconstruction."""
    return [
        key_detail_cls(label="Project", value=project_name),
        key_detail_cls(label="Project ID", value=project_id),
        key_detail_cls(label="Journey ID", value=journey_id),
        key_detail_cls(label="Phase", value=f"{phase_name} ({phase_id})" if phase_id else phase_name),
        key_detail_cls(label="Phase ID", value=phase_id),
        key_detail_cls(label="Step", value=f"{step_name} ({step_id})" if step_id else step_name),
        key_detail_cls(label="Step ID", value=step_id),
        key_detail_cls(label="Task ID", value=task_id),
        key_detail_cls(label="Task type", value=task_type),
        key_detail_cls(label="Task status", value=task_status),
        key_detail_cls(label="Chat ID", value=chat_id),
    ]


# ---------------------------------------------------------------------------
# Notification builders
# ---------------------------------------------------------------------------

async def _notify_project_details_updated(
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
        await _dispatch_event(
            event_type="canvas.project.details_updated",
            tenant_id=tenant_id,
            actor_id=actor_id,
            recipient_user_id=owner_user_id,
            access_token=access_token,
            payload={
                "project_id": project_id,
                "project_name": project_name,
                "actor_name": actor_name,
                "updated_by_user_id": actor_id,
                "action_url": f"/canvas/playground?project_id={project_id}",
                "action_label": "Open project",
            },
        )
    except Exception:
        logger.exception("Error building project_details_updated notification")


async def _notify_team_member_added(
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
        recipients = list({added_user_id, owner_user_id})
        for recipient_id in recipients:
            await _dispatch_event(
                event_type="canvas.project.team_member_added",
                tenant_id=tenant_id,
                actor_id=actor_id,
                recipient_user_id=recipient_id,
                access_token=access_token,
                payload={
                    "project_id": project_id,
                    "project_name": project_name,
                    "actor_name": actor_name,
                    "added_user_id": added_user_id,
                    "added_user_name": added_user_name,
                    "owner_user_id": owner_user_id,
                    "action_url": f"/canvas/playground?project_id={project_id}",
                    "action_label": "View project",
                },
            )
    except Exception:
        logger.exception("Error building team_member_added notification")


async def _notify_team_member_removed(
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
        recipients = list({removed_user_id, owner_user_id})
        for recipient_id in recipients:
            await _dispatch_event(
                event_type="canvas.project.team_member_removed",
                tenant_id=tenant_id,
                actor_id=actor_id,
                recipient_user_id=recipient_id,
                access_token=access_token,
                payload={
                    "project_id": project_id,
                    "project_name": project_name,
                    "actor_name": actor_name,
                    "removed_user_id": removed_user_id,
                    "removed_user_name": removed_user_name,
                    "owner_user_id": owner_user_id,
                    "action_url": f"/canvas/playground?project_id={project_id}",
                    "action_label": "View project",
                },
            )
    except Exception:
        logger.exception("Error building team_member_removed notification")


async def _notify_project_archived(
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
        recipients = list({owner_user_id} | set(all_member_user_ids))
        for recipient_id in recipients:
            await _dispatch_event(
                event_type="canvas.project.archived",
                tenant_id=tenant_id,
                actor_id=actor_id,
                recipient_user_id=recipient_id,
                access_token=access_token,
                payload={
                    "project_id": project_id,
                    "project_name": project_name,
                    "actor_name": actor_name,
                    "owner_user_id": owner_user_id,
                    "member_user_ids": sorted(set(all_member_user_ids)),
                    "action_url": "/canvas/projects",
                    "action_label": "View projects",
                },
            )
    except Exception:
        logger.exception("Error building project_archived notification")


async def _notify_project_restored(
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
        recipients = list({owner_user_id} | set(all_member_user_ids))
        for recipient_id in recipients:
            await _dispatch_event(
                event_type="canvas.project.restored",
                tenant_id=tenant_id,
                actor_id=actor_id,
                recipient_user_id=recipient_id,
                access_token=access_token,
                payload={
                    "project_id": project_id,
                    "project_name": project_name,
                    "actor_name": actor_name,
                    "owner_user_id": owner_user_id,
                    "member_user_ids": sorted(set(all_member_user_ids)),
                    "action_url": f"/canvas/playground?project_id={project_id}",
                    "action_label": "View project",
                },
            )
    except Exception:
        logger.exception("Error building project_restored notification")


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
    """Schedule a project_details_updated notification to the project owner."""
    if not _is_enabled():
        return
    # Resolve actor name if it looks like a UUID
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    logger.debug(f"fire_project_details_updated: actor_id={actor_id}, actor_name={actor_name}, resolved={resolved_actor_name}")
    _fire(
        _notify_project_details_updated(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=resolved_actor_name,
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
    """Schedule team_member_added notifications to the added user and the project owner."""
    if not _is_enabled():
        return
    # Resolve names if they look like UUIDs
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    resolved_added_user_name = _get_user_name(added_user_id, tenant_id) if added_user_name == added_user_id else added_user_name
    logger.debug(f"fire_team_member_added: actor {actor_id} resolved from {actor_name} to {resolved_actor_name}, added_user {added_user_id} resolved from {added_user_name} to {resolved_added_user_name}")
    _fire(
        _notify_team_member_added(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=resolved_actor_name,
            added_user_id=added_user_id,
            added_user_name=resolved_added_user_name,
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
    """Schedule team_member_removed notifications to the removed user and the project owner."""
    if not _is_enabled():
        return
    # Resolve names if they look like UUIDs
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    resolved_removed_user_name = _get_user_name(removed_user_id, tenant_id) if removed_user_name == removed_user_id else removed_user_name
    logger.debug(f"fire_team_member_removed: actor {actor_id} resolved from {actor_name} to {resolved_actor_name}, removed_user {removed_user_id} resolved from {removed_user_name} to {resolved_removed_user_name}")
    _fire(
        _notify_team_member_removed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=resolved_actor_name,
            removed_user_id=removed_user_id,
            removed_user_name=resolved_removed_user_name,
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
    """Schedule project_archived notifications to the owner and all team members."""
    if not _is_enabled():
        return
    # Resolve actor name if it looks like a UUID
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    logger.debug(f"fire_project_archived: actor {actor_id} resolved from {actor_name} to {resolved_actor_name}")
    _fire(
        _notify_project_archived(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=resolved_actor_name,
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
    """Schedule project_restored notifications to the owner and all team members."""
    if not _is_enabled():
        return
    # Resolve actor name if it looks like a UUID
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    logger.debug(f"fire_project_restored: actor {actor_id} resolved from {actor_name} to {resolved_actor_name}")
    _fire(
        _notify_project_restored(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=resolved_actor_name,
            owner_user_id=owner_user_id,
            all_member_user_ids=all_member_user_ids,
            access_token=access_token,
        )
    )


async def _notify_task_assigned(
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
        action_params = [f"project_id={project_id}"]
        if chat_id:
            action_params.append(f"chat_id={chat_id}")
        if journey_id:
            action_params.append(f"journey_id={journey_id}")
        if phase_id:
            action_params.append(f"phase_id={phase_id}")
        if step_id:
            action_params.append(f"step_id={step_id}")
        if task_id:
            action_params.append(f"task_id={task_id}")

        await _dispatch_event(
            event_type="canvas.task.assigned",
            tenant_id=tenant_id,
            actor_id=actor_id,
            recipient_user_id=assigned_user_id,
            access_token=access_token,
            workflow_id=journey_id or None,
            step_id=step_id or None,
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
                "actor_name": actor_name,
                "assigned_user_id": assigned_user_id,
                "action_url": f"/canvas/playground?{'&'.join(action_params)}",
                "action_label": "Open task",
            },
        )
    except Exception:
        logger.exception("Error building task_assigned notification")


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
    """Schedule a task_assigned notification to the assigned user."""
    if not _is_enabled():
        return
    # Resolve actor name if it looks like a UUID
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    logger.debug(f"fire_task_assigned: actor {actor_id} resolved from {actor_name} to {resolved_actor_name}")
    _fire(
        _notify_task_assigned(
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
            actor_name=resolved_actor_name,
            access_token=access_token,
        )
    )


async def _notify_task_unassigned(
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
        action_params = [f"project_id={project_id}"]
        if chat_id:
            action_params.append(f"chat_id={chat_id}")
        if journey_id:
            action_params.append(f"journey_id={journey_id}")
        if phase_id:
            action_params.append(f"phase_id={phase_id}")
        if step_id:
            action_params.append(f"step_id={step_id}")
        if task_id:
            action_params.append(f"task_id={task_id}")

        await _dispatch_event(
            event_type="canvas.task.unassigned",
            tenant_id=tenant_id,
            actor_id=actor_id,
            recipient_user_id=unassigned_user_id,
            access_token=access_token,
            workflow_id=journey_id or None,
            step_id=step_id or None,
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
                "actor_name": actor_name,
                "unassigned_user_id": unassigned_user_id,
                "action_url": f"/canvas/playground?{'&'.join(action_params)}",
                "action_label": "Open project",
            },
        )
    except Exception:
        logger.exception("Error building task_unassigned notification")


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
    """Schedule a task_unassigned notification to the user who was removed from the task."""
    if not _is_enabled():
        return
    # Resolve actor name if it looks like a UUID
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    logger.debug(f"fire_task_unassigned: actor {actor_id} resolved from {actor_name} to {resolved_actor_name}")
    _fire(
        _notify_task_unassigned(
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
            actor_name=resolved_actor_name,
            access_token=access_token,
        )
    )
