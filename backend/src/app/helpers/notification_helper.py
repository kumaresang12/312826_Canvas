"""Fire-and-forget notification helper for Canvas project events.

All public ``fire_*`` functions schedule async work in the background and
return immediately so they never block an API response.  If the
``reinvention_notifications`` library is not installed, or if
``NOTIFICATION_ENABLED`` is false, every call is a silent no-op.
"""

from __future__ import annotations

import asyncio
import logging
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


async def _publish(notifications: list) -> None:
    """Start a publisher, send *notifications*, then close it."""
    try:
        from reinvention_notifications import NotificationPublisher, SourceProduct
        from reinvention_notifications.config import NotificationConfig

        from app.core.config import settings

        config = NotificationConfig(
            kafka_brokers=settings.notification_kafka_brokers,
            kafka_security_protocol=settings.notification_kafka_security_protocol,
        )
        async with NotificationPublisher(
            source_product=SourceProduct.CANVAS,
            config=config,
        ) as publisher:
            for notif in notifications:
                try:
                    await publisher.send(notif)
                    logger.debug(
                        "Notification sent: type=%s recipient=%s",
                        getattr(notif, "type", "?"),
                        getattr(notif, "recipient_user_id", "?"),
                    )
                except Exception:
                    logger.exception(
                        "Failed to send notification type=%s",
                        getattr(notif, "type", "?"),
                    )
    except ImportError:
        logger.debug("reinvention_notifications not installed; notification skipped")
    except Exception:
        logger.exception("Notification publisher error; notifications skipped")


def _fire(coro) -> None:
    """Schedule *coro* as a background task without awaiting it."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(coro)
    except RuntimeError:
        logger.debug("No running event loop; notification skipped")
    except Exception:
        logger.exception("Failed to schedule notification task")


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
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

        notif = Notification(
            title="Project details updated",
            description="Project details have been updated.",
            priority=Priority.MEDIUM,
            type="project_details_updated",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=owner_user_id,
            action_url=f"/canvas/playground?project_id={project_id}",
            action_label="Open project",
            detail_body=(
                f'{actor_name} updated project details for "{project_name}". '
                "Review the latest project metadata, policy, and team configuration."
            ),
            key_details=[
                KeyDetail(label="Project", value=project_name),
                KeyDetail(label="Updated by", value=actor_name),
            ],
            actor_name=actor_name,
            actor_id=actor_id,
            entity_id=project_id,
            entity_type="project",
            tags=["project", "update"],
        )
        await _publish([notif])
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
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

        recipients = list({added_user_id, owner_user_id})
        notifications = [
            Notification(
                title="Team member added",
                description="A new team member was added.",
                priority=Priority.MEDIUM,
                type="team_member_added",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url=f"/canvas/playground?project_id={project_id}",
                action_label="View project",
                detail_body=(
                    f'{actor_name} added {added_user_name} to project "{project_name}". '
                    "Permissions and project visibility were updated for the new member."
                ),
                key_details=[
                    KeyDetail(label="Project", value=project_name),
                    KeyDetail(label="Added member", value=added_user_name),
                ],
                actor_name=actor_name,
                actor_id=actor_id,
                entity_id=project_id,
                entity_type="project",
                tags=["project", "member", "added"],
            )
            for recipient_id in recipients
        ]
        await _publish(notifications)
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
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

        recipients = list({removed_user_id, owner_user_id})
        notifications = [
            Notification(
                title="Team member removed",
                description="A team member was removed.",
                priority=Priority.MEDIUM,
                type="team_member_removed",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url=f"/canvas/playground?project_id={project_id}",
                action_label="View project",
                detail_body=(
                    f'{actor_name} removed {removed_user_name} from project "{project_name}". '
                    "Project access and assignment visibility were updated accordingly."
                ),
                key_details=[
                    KeyDetail(label="Project", value=project_name),
                    KeyDetail(label="Removed member", value=removed_user_name),
                ],
                actor_name=actor_name,
                actor_id=actor_id,
                entity_id=project_id,
                entity_type="project",
                tags=["project", "member", "removed"],
            )
            for recipient_id in recipients
        ]
        await _publish(notifications)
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
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

        recipients = list({owner_user_id} | set(all_member_user_ids))
        notifications = [
            Notification(
                title="Project archived",
                description="The project has been archived.",
                priority=Priority.HIGH,
                type="project_archived",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url="/canvas/projects",
                action_label="View projects",
                detail_body=(
                    f'{actor_name} archived project "{project_name}". '
                    "The project is now read-only in active views and moved under archived projects."
                ),
                key_details=[
                    KeyDetail(label="Project", value=project_name),
                    KeyDetail(label="Archived by", value=actor_name),
                ],
                actor_name=actor_name,
                actor_id=actor_id,
                entity_id=project_id,
                entity_type="project",
                tags=["project", "archived"],
            )
            for recipient_id in recipients
        ]
        await _publish(notifications)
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
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

        recipients = list({owner_user_id} | set(all_member_user_ids))
        notifications = [
            Notification(
                title="Project restored",
                description="The project has been restored.",
                priority=Priority.HIGH,
                type="project_restored",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url=f"/canvas/playground?project_id={project_id}",
                action_label="View project",
                detail_body=(
                    f'{actor_name} restored project "{project_name}". '
                    "The project is active again and available in normal project listings."
                ),
                key_details=[
                    KeyDetail(label="Project", value=project_name),
                    KeyDetail(label="Restored by", value=actor_name),
                ],
                actor_name=actor_name,
                actor_id=actor_id,
                entity_id=project_id,
                entity_type="project",
                tags=["project", "restored"],
            )
            for recipient_id in recipients
        ]
        await _publish(notifications)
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
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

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

        notif = Notification(
            title="Task assigned",
            description="You have been assigned a new task.",
            priority=Priority.HIGH,
            type="task_assigned",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=assigned_user_id,
            action_url=f"/canvas/playground?{'&'.join(action_params)}",
            action_label="Open task",
            detail_body=(
                f'{actor_name} assigned you a "{task_type}" worklist task in phase "{phase_name}" '
                f'for step "{step_name}" under project "{project_name}".'
            ),
            key_details=_build_task_key_details(
                key_detail_cls=KeyDetail,
                project_id=project_id,
                project_name=project_name,
                journey_id=journey_id,
                phase_id=phase_id,
                phase_name=phase_name,
                step_id=step_id,
                step_name=step_name,
                task_id=task_id,
                task_type=task_type,
                task_status=task_status,
                chat_id=chat_id,
            ),
            actor_name=actor_name,
            actor_id=actor_id,
            entity_id=project_id,
            entity_type="task",
            tags=["task", "assigned"],
        )
        await _publish([notif])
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
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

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

        notif = Notification(
            title="Task unassigned",
            description="You have been removed from a task.",
            priority=Priority.MEDIUM,
            type="task_unassigned",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=unassigned_user_id,
            action_url=f"/canvas/playground?{'&'.join(action_params)}",
            action_label="Open project",
            detail_body=(
                f'{actor_name} removed your "{task_type}" worklist assignment in phase "{phase_name}" '
                f'for step "{step_name}" under project "{project_name}".'
            ),
            key_details=_build_task_key_details(
                key_detail_cls=KeyDetail,
                project_id=project_id,
                project_name=project_name,
                journey_id=journey_id,
                phase_id=phase_id,
                phase_name=phase_name,
                step_id=step_id,
                step_name=step_name,
                task_id=task_id,
                task_type=task_type,
                task_status=task_status,
                chat_id=chat_id,
            ),
            actor_name=actor_name,
            actor_id=actor_id,
            entity_id=project_id,
            entity_type="task",
            tags=["task", "unassigned"],
        )
        await _publish([notif])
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
        )
    )
