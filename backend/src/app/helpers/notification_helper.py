"""Fire-and-forget notification helper for Canvas project events.

All public ``fire_*`` functions schedule async work in the background and
return immediately so they never block an API response.  If the
``reinvention_notifications`` library is not installed, or if
``NOTIFICATION_ENABLED`` is false, every call is a silent no-op.
"""

from __future__ import annotations

import asyncio
import logging

logger = logging.getLogger(__name__)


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
            description=f'Details were updated for project "{project_name}".',
            priority=Priority.MEDIUM,
            type="project_details_updated",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=owner_user_id,
            action_url=f"/canvas/playground?project_id={project_id}",
            action_label="Open project",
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
                description=f'{added_user_name} was added to "{project_name}".',
                priority=Priority.MEDIUM,
                type="team_member_added",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url=f"/canvas/playground?project_id={project_id}",
                action_label="View project",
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
                description=f'{removed_user_name} was removed from "{project_name}".',
                priority=Priority.MEDIUM,
                type="team_member_removed",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url=f"/canvas/playground?project_id={project_id}",
                action_label="View project",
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
                description=f'Project "{project_name}" has been archived.',
                priority=Priority.HIGH,
                type="project_archived",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url="/canvas/projects",
                action_label="View projects",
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
                description=f'Project "{project_name}" has been restored.',
                priority=Priority.HIGH,
                type="project_restored",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url=f"/canvas/playground?project_id={project_id}",
                action_label="View project",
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
    _fire(
        _notify_project_details_updated(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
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
    _fire(
        _notify_team_member_added(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            added_user_id=added_user_id,
            added_user_name=added_user_name,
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
    _fire(
        _notify_team_member_removed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            removed_user_id=removed_user_id,
            removed_user_name=removed_user_name,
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
    _fire(
        _notify_project_archived(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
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
    _fire(
        _notify_project_restored(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=actor_name,
            owner_user_id=owner_user_id,
            all_member_user_ids=all_member_user_ids,
        )
    )


async def _notify_task_assigned(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_type: str,
    assigned_user_id: str,
    actor_id: str,
    actor_name: str,
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

        notif = Notification(
            title="Task assigned",
            description=f'You have been assigned a "{task_type}" task in "{project_name}".',
            priority=Priority.HIGH,
            type="task_assigned",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=assigned_user_id,
            action_url=f"/canvas/playground?project_id={project_id}",
            action_label="Open task",
            key_details=[
                KeyDetail(label="Project", value=project_name),
                KeyDetail(label="Phase", value=f"{phase_name} ({phase_id})" if phase_id else phase_name),
                KeyDetail(label="Step", value=f"{step_name} ({step_id})" if step_id else step_name),
                KeyDetail(label="Task type", value=task_type),
            ],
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
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_type: str,
    assigned_user_id: str,
    actor_id: str,
    actor_name: str,
) -> None:
    """Schedule a task_assigned notification to the assigned user."""
    if not _is_enabled():
        return
    _fire(
        _notify_task_assigned(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            task_type=task_type,
            assigned_user_id=assigned_user_id,
            actor_id=actor_id,
            actor_name=actor_name,
        )
    )


async def _notify_task_unassigned(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_type: str,
    unassigned_user_id: str,
    actor_id: str,
    actor_name: str,
) -> None:
    try:
        from reinvention_notifications import KeyDetail, Notification, Priority, SourceProduct

        notif = Notification(
            title="Task unassigned",
            description=f'You have been removed from a "{task_type}" task in "{project_name}".',
            priority=Priority.MEDIUM,
            type="task_unassigned",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=unassigned_user_id,
            action_url=f"/canvas/playground?project_id={project_id}",
            action_label="Open project",
            key_details=[
                KeyDetail(label="Project", value=project_name),
                KeyDetail(label="Phase", value=f"{phase_name} ({phase_id})" if phase_id else phase_name),
                KeyDetail(label="Step", value=f"{step_name} ({step_id})" if step_id else step_name),
                KeyDetail(label="Task type", value=task_type),
            ],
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
    phase_id: str,
    phase_name: str,
    step_id: str,
    step_name: str,
    task_type: str,
    unassigned_user_id: str,
    actor_id: str,
    actor_name: str,
) -> None:
    """Schedule a task_unassigned notification to the user who was removed from the task."""
    if not _is_enabled():
        return
    _fire(
        _notify_task_unassigned(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            phase_id=phase_id,
            phase_name=phase_name,
            step_id=step_id,
            step_name=step_name,
            task_type=task_type,
            unassigned_user_id=unassigned_user_id,
            actor_id=actor_id,
            actor_name=actor_name,
        )
    )
