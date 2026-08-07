"""Fire-and-forget notification helper for Canvas project events.

All public ``fire_*`` functions schedule async work in the background and
return immediately so they never block an API response. If
``NOTIFICATION_ENABLED`` is false, every call is a silent no-op.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Optional

import httpx

logger = logging.getLogger(__name__)


# Cache user lookups within a request to avoid repeated DB queries
_user_cache: dict[tuple[str, str], Optional[str]] = {}
_project_name_cache: dict[tuple[str, str], Optional[str]] = {}


class Priority:
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class SourceProduct:
    CANVAS = "canvas"


async def _notify_session_shared(*, tenant_id: str, recipient_user_id: str, sender_user_id: str, chat_id: str, title: str, access_token: str | None = None) -> None:
    sender_name = _get_user_name(sender_user_id, tenant_id)
    notification = Notification(
        title="A session was shared with you",
        description=f"{sender_name} has shared a chat session with you.",
        priority=Priority.MEDIUM,
        type="session_shared", source_product=SourceProduct.CANVAS,
        org_id=tenant_id, org_name=tenant_id, recipient_user_id=recipient_user_id,
        action_url=f"/canvas/playground/{chat_id}", action_label="Open Link",
        detail_body="The shared view includes chat history and generated artifacts.",
        actor_id=sender_user_id, actor_name=sender_name, entity_id=chat_id,
        entity_type="chat_session", tags=["session", "share"],
        key_details=[KeyDetail(label="Session title", value=title)],
    )
    await _publish([notification], access_token=access_token)


def fire_session_shared(*, tenant_id: str, recipient_user_id: str, sender_user_id: str, chat_id: str, title: str, access_token: str | None = None) -> None:
    if _is_enabled():
        _fire(_notify_session_shared(tenant_id=tenant_id, recipient_user_id=recipient_user_id, sender_user_id=sender_user_id, chat_id=chat_id, title=title, access_token=access_token))


class KeyDetail:
    def __init__(self, *, label: str, value: str):
        self.label = label
        self.value = value

    def to_payload(self) -> dict[str, str]:
        return {"label": self.label, "value": self.value}


class Notification:
    def __init__(
        self,
        *,
        title: str,
        description: str,
        priority: str,
        type: str,
        source_product: str,
        org_id: str,
        org_name: str,
        recipient_user_id: str,
        action_url: str | None = None,
        action_label: str | None = None,
        detail_body: str | None = None,
        notes: str | None = None,
        key_details: list[KeyDetail] | None = None,
        attachments: list[dict] | None = None,
        actor_name: str | None = None,
        actor_id: str | None = None,
        entity_id: str | None = None,
        entity_type: str | None = None,
        tags: list[str] | None = None,
        expires_at: str | None = None,
    ):
        self.title = title
        self.description = description
        self.priority = priority
        self.type = type
        self.source_product = source_product
        self.org_id = org_id
        self.org_name = org_name
        self.recipient_user_id = recipient_user_id
        self.action_url = action_url
        self.action_label = action_label
        self.detail_body = detail_body
        self.notes = notes
        self.key_details = key_details or []
        self.attachments = attachments or []
        self.actor_name = actor_name
        self.actor_id = actor_id
        self.entity_id = entity_id
        self.entity_type = entity_type
        self.tags = tags or []
        self.expires_at = expires_at

    def to_payload(self) -> dict:
        payload = {
            "title": self.title,
            "description": self.description,
            "priority": self.priority,
            "type": self.type,
            "source_product": self.source_product,
            "org_id": self.org_id,
            "org_name": self.org_name,
            "recipient_user_id": self.recipient_user_id,
            "action_url": self.action_url,
            "action_label": self.action_label,
            "detail_body": self.detail_body,
            "notes": self.notes,
            "key_details": [item.to_payload() for item in self.key_details],
            "attachments": self.attachments,
            "actor_name": self.actor_name,
            "actor_id": self.actor_id,
            "entity_id": self.entity_id,
            "entity_type": self.entity_type,
            "tags": self.tags,
            "expires_at": self.expires_at,
        }
        return {k: v for k, v in payload.items() if v is not None}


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
        from sqlmodel import Session, select
        from app.db.engine import engine
        from app.db.models import User

        with Session(engine) as session:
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
    except Exception as e:
        logger.debug(f"Failed to resolve user name for {user_id}: {type(e).__name__}: {e}")
        _user_cache[cache_key] = None
        return user_id


def _first_non_empty_string(*values: object) -> str:
    for value in values:
        if value is None:
            continue
        text = str(value).strip()
        if text:
            return text
    return ""


def _get_project_name(project_id: str, tenant_id: str) -> str:
    cache_key = (project_id, tenant_id)
    if cache_key in _project_name_cache:
        return _project_name_cache[cache_key] or project_id

    try:
        from sqlmodel import select
        from app.db.models import Project
        from app.db.postgres import SessionLocal

        session = SessionLocal()
        try:
            project = session.exec(
                select(Project).where(
                    (Project.project_id == project_id) & (Project.tenant_id == tenant_id)
                )
            ).first()
            if project is not None:
                project_name = _first_non_empty_string(getattr(project, "project_name", None))
                if project_name:
                    _project_name_cache[cache_key] = project_name
                    return project_name
            _project_name_cache[cache_key] = None
            return project_id
        finally:
            session.close()
    except Exception as e:
        logger.debug(f"Failed to resolve project name for {project_id}: {type(e).__name__}: {e}")
        _project_name_cache[cache_key] = None
        return project_id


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
    """Publish notifications via Notification Service API."""
    try:
        from app.core.config import settings

        publish_url = f"{settings.notification_service_base_url.rstrip('/')}/api/v1/notifications/publish"
        headers: dict[str, str] = {}
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"

        async with httpx.AsyncClient(timeout=10.0) as client:
            for notif in notifications:
                try:
                    response = await client.post(
                        publish_url,
                        json=notif.to_payload(),
                        headers=headers,
                    )
                    response.raise_for_status()
                    logger.info(
                        "Notification sent: type=%s recipient=%s",
                        getattr(notif, "type", "?"),
                        getattr(notif, "recipient_user_id", "?"),
                    )
                except httpx.HTTPStatusError as exc:
                    logger.warning(
                        "Notification publish failed with status type=%s status=%s url=%s body=%s",
                        getattr(notif, "type", "?"),
                        exc.response.status_code,
                        str(exc.request.url),
                        exc.response.text[:500],
                    )
                except httpx.RequestError as exc:
                    logger.warning(
                        "Notification publish request failed type=%s error=%s",
                        getattr(notif, "type", "?"),
                        str(exc),
                    )
                except Exception:
                    logger.exception(
                        "Failed to send notification type=%s",
                        getattr(notif, "type", "?"),
                    )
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
    access_token: str | None = None,
) -> None:
    try:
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
        await _publish([notif], access_token=access_token)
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
    project_role: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    try:
        recipients = list({added_user_id, owner_user_id})
        notifications = [
            Notification(
                title="Team member added",
                description=f'{added_user_name} was added to "{project_name}" as {project_role}.',
                priority=Priority.MEDIUM,
                type="team_member_added",
                source_product=SourceProduct.CANVAS,
                org_id=tenant_id,
                org_name=tenant_id,
                recipient_user_id=recipient_id,
                action_url=f"/canvas/playground?project_id={project_id}",
                action_label="View project",
                detail_body=(
                    f'{actor_name} added {added_user_name} to project "{project_name}" as {project_role}. '
                    "Permissions and project visibility were updated for the new member."
                ),
                key_details=[
                    KeyDetail(label="Project", value=project_name),
                    KeyDetail(label="Added member", value=added_user_name),
                    KeyDetail(label="Role", value=project_role),
                ],
                actor_name=actor_name,
                actor_id=actor_id,
                entity_id=project_id,
                entity_type="project",
                tags=["project", "member", "added"],
            )
            for recipient_id in recipients
        ]
        await _publish(notifications, access_token=access_token)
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
        await _publish(notifications, access_token=access_token)
    except Exception:
        logger.exception("Error building team_member_removed notification")


async def _notify_project_role_changed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    affected_user_id: str,
    old_role: str,
    new_role: str,
    access_token: str | None = None,
) -> None:
    try:
        notif = Notification(
            title="Project role updated",
            description=f'Your role in "{project_name}" was changed to {new_role}.',
            priority=Priority.MEDIUM,
            type="project_role_changed",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=affected_user_id,
            action_url=f"/canvas/playground?project_id={project_id}",
            action_label="View project",
            detail_body=(
                f'{actor_name} changed your role in project "{project_name}" '
                f"from {old_role} to {new_role}. "
                "Project permissions were updated accordingly."
            ),
            key_details=[
                KeyDetail(label="Project", value=project_name),
                KeyDetail(label="Previous role", value=old_role),
                KeyDetail(label="New role", value=new_role),
            ],
            actor_name=actor_name,
            actor_id=actor_id,
            entity_id=project_id,
            entity_type="project",
            tags=["project", "member", "role", "updated"],
        )
        await _publish([notif], access_token=access_token)
    except Exception:
        logger.exception("Error building project_role_changed notification")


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
        await _publish(notifications, access_token=access_token)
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
        await _publish(notifications, access_token=access_token)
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
    project_role: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule team_member_added notifications to the added user and the project owner."""
    if not _is_enabled():
        return
    # Resolve names if they look like UUIDs
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    resolved_added_user_name = _get_user_name(added_user_id, tenant_id) if added_user_name == added_user_id else added_user_name
    logger.debug(
        f"fire_team_member_added: actor {actor_id} resolved from {actor_name} to {resolved_actor_name}, "
        f"added_user {added_user_id} resolved from {added_user_name} to {resolved_added_user_name}, role={project_role}"
    )
    _fire(
        _notify_team_member_added(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=resolved_actor_name,
            added_user_id=added_user_id,
            added_user_name=resolved_added_user_name,
            project_role=project_role,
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


def fire_project_role_changed(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    actor_id: str,
    actor_name: str,
    affected_user_id: str,
    old_role: str,
    new_role: str,
    access_token: str | None = None,
) -> None:
    """Schedule a project_role_changed notification to the affected user."""
    if not _is_enabled():
        return
    resolved_actor_name = _get_user_name(actor_id, tenant_id) if actor_name == actor_id else actor_name
    _fire(
        _notify_project_role_changed(
            tenant_id=tenant_id,
            project_id=project_id,
            project_name=project_name,
            actor_id=actor_id,
            actor_name=resolved_actor_name,
            affected_user_id=affected_user_id,
            old_role=old_role,
            new_role=new_role,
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


async def _notify_collaboration_invited(
    *,
    tenant_id: str,
    project_id: str,
    journey_id: str,
    step_id: str,
    collab_id: str | None = None,
    invited_user_id: str,
    inviter_user_id: str,
    inviter_name: str,
    project_name: str,
    chat_title: str,
    step_name: str,
    access_token: str | None = None,
) -> None:
    try:
        action_params = [f"project_id={project_id}"]
        if journey_id:
            action_params.append(f"journey_id={journey_id}")
        if step_id:
            action_params.append(f"step_id={step_id}")
        if collab_id:
            action_params.append(f"collab_id={collab_id}")

        # Build detail body, handling empty strings gracefully
        if inviter_name and project_name and step_name and chat_title:
            detail_body = (
                f'{inviter_name} invited you to collaborate on step "{step_name}" '
                f'for project "{project_name}" in chat "{chat_title}". '
            )
        elif inviter_name and project_name and step_name:
            detail_body = (
                f'{inviter_name} invited you to collaborate on step "{step_name}" '
                f'for project "{project_name}". '
            )
        elif inviter_name:
            detail_body = f'{inviter_name} invited you to collaborate on a canvas step.'
        else:
            detail_body = "You have been invited to collaborate on a canvas step."

        # Build key details, only including non-empty values
        key_details = []
        if project_name:
            key_details.append(KeyDetail(label="Project", value=project_name))
        if step_name:
            key_details.append(KeyDetail(label="Step", value=step_name))
        if inviter_name:
            key_details.append(KeyDetail(label="Invited by", value=inviter_name))
        key_details.append(KeyDetail(label="Step ID", value=step_id or ""))
        key_details.append(KeyDetail(label="Collab ID", value=collab_id or ""))

        notif = Notification(
            title="Collaboration invitation",
            description="You have been invited to collaborate on a canvas step.",
            priority=Priority.HIGH,
            type="collaboration_invited",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=invited_user_id,
            action_url=f"/canvas/playground?{'&'.join(action_params)}",
            action_label="Open canvas",
            detail_body=detail_body,
            key_details=key_details,
            actor_name=inviter_name if inviter_name else None,
            actor_id=inviter_user_id,
            entity_id=step_id,
            entity_type="journey_step",
            tags=["collaboration", "invite"],
        )
        await _publish([notif], access_token=access_token)
    except Exception:
        logger.exception("Error building collaboration_invited notification")


def fire_collaboration_invited(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    step_id: str,
    step_name: str,
    chat_title: str = "",
    collab_id: str | None = None,
    invited_user_id: str,
    inviter_user_id: str,
    inviter_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a collaboration_invited notification to the invited user.
    
    Args:
        project_name: Resolved project name (never UUID)
        step_name: Resolved step name (never UUID)
        inviter_name: Resolved inviter name (never UUID)
        
    Note: Caller is responsible for resolving all names. If lookup fails,
    pass a meaningful fallback like "Unknown project" rather than UUID.
    """
    if not _is_enabled():
        return
    logger.debug(
        f"fire_collaboration_invited: inviter={inviter_name} project={project_name} "
        f"step={step_name} chat_title={chat_title} collab_id={collab_id}"
    )
    _fire(
        _notify_collaboration_invited(
            tenant_id=tenant_id,
            project_id=project_id,
            journey_id=journey_id,
            step_id=step_id,
            collab_id=collab_id,
            invited_user_id=invited_user_id,
            inviter_user_id=inviter_user_id,
            inviter_name=inviter_name,
            project_name=project_name,
            chat_title=chat_title,
            step_name=step_name,
            access_token=access_token,
        )
    )


async def _notify_collaboration_revoked(
    *,
    tenant_id: str,
    project_id: str,
    journey_id: str,
    step_id: str,
    revoked_user_id: str,
    revoker_user_id: str,
    revoker_name: str,
    project_name: str,
    step_name: str,
    access_token: str | None = None,
) -> None:
    try:
        action_params = [f"project_id={project_id}"]
        if journey_id:
            action_params.append(f"journey_id={journey_id}")
        if step_id:
            action_params.append(f"step_id={step_id}")

        if revoker_name and project_name and step_name:
            detail_body = (
                f'{revoker_name} has removed your access to step "{step_name}" '
                f'in project "{project_name}".'
            )
        elif revoker_name and project_name:
            detail_body = (
                f'{revoker_name} has removed your access to a canvas step '
                f'in project "{project_name}".'
            )
        elif revoker_name:
            detail_body = f'{revoker_name} has removed your access to a canvas step.'
        else:
            detail_body = "Your access to a canvas step has been removed."

        key_details = []
        if project_name:
            key_details.append(KeyDetail(label="Project", value=project_name))
        if step_name:
            key_details.append(KeyDetail(label="Step", value=step_name))
        if revoker_name:
            key_details.append(KeyDetail(label="Removed by", value=revoker_name))

        notif = Notification(
            title="Access removed",
            description="Your access to a canvas step has been removed.",
            priority=Priority.HIGH,
            type="collaboration_revoked",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=revoked_user_id,
            action_url=f"/canvas/playground?{'&'.join(action_params)}",
            action_label="Open canvas",
            detail_body=detail_body,
            key_details=key_details,
            actor_name=revoker_name if revoker_name else None,
            actor_id=revoker_user_id,
            entity_id=step_id,
            entity_type="journey_step",
            tags=["collaboration", "revoke"],
        )
        await _publish([notif], access_token=access_token)
    except Exception:
        logger.exception("Error building collaboration_revoked notification")


def fire_collaboration_revoked(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    step_id: str,
    step_name: str,
    revoked_user_id: str,
    revoker_user_id: str,
    revoker_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a collaboration_revoked notification to the removed collaborator."""
    if not _is_enabled():
        return
    _fire(
        _notify_collaboration_revoked(
            tenant_id=tenant_id,
            project_id=project_id,
            journey_id=journey_id,
            step_id=step_id,
            revoked_user_id=revoked_user_id,
            revoker_user_id=revoker_user_id,
            revoker_name=revoker_name,
            project_name=project_name,
            step_name=step_name,
            access_token=access_token,
        )
    )


async def _notify_collaboration_left(
    *,
    tenant_id: str,
    project_id: str,
    journey_id: str,
    step_id: str,
    leaver_user_id: str,
    leaver_name: str,
    owner_user_id: str,
    project_name: str,
    step_name: str,
    access_token: str | None = None,
) -> None:
    try:
        action_params = [f"project_id={project_id}"]
        if journey_id:
            action_params.append(f"journey_id={journey_id}")
        if step_id:
            action_params.append(f"step_id={step_id}")

        if leaver_name and project_name and step_name:
            detail_body = (
                f'{leaver_name} has left the collaboration on step "{step_name}" '
                f'in project "{project_name}".'
            )
        elif leaver_name and project_name:
            detail_body = (
                f'{leaver_name} has left the collaboration on a canvas step '
                f'in project "{project_name}".'
            )
        elif leaver_name:
            detail_body = f'{leaver_name} has left the collaboration on a canvas step.'
        else:
            detail_body = "A collaborator has left the canvas step."

        key_details = []
        if project_name:
            key_details.append(KeyDetail(label="Project", value=project_name))
        if step_name:
            key_details.append(KeyDetail(label="Step", value=step_name))
        if leaver_name:
            key_details.append(KeyDetail(label="Left by", value=leaver_name))

        notif = Notification(
            title="Collaborator left",
            description="A collaborator has left the canvas step.",
            priority=Priority.MEDIUM,
            type="collaboration_left",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=owner_user_id,
            action_url=f"/canvas/playground?{'&'.join(action_params)}",
            action_label="Open canvas",
            detail_body=detail_body,
            key_details=key_details,
            actor_name=leaver_name if leaver_name else None,
            actor_id=leaver_user_id,
            entity_id=step_id,
            entity_type="journey_step",
            tags=["collaboration", "leave"],
        )
        await _publish([notif], access_token=access_token)
    except Exception:
        logger.exception("Error building collaboration_left notification")


def fire_collaboration_left(
    *,
    tenant_id: str,
    project_id: str,
    project_name: str,
    journey_id: str,
    step_id: str,
    step_name: str,
    leaver_user_id: str,
    leaver_name: str,
    owner_user_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a collaboration_left notification to the journey owner."""
    if not _is_enabled():
        return
    _fire(
        _notify_collaboration_left(
            tenant_id=tenant_id,
            project_id=project_id,
            journey_id=journey_id,
            step_id=step_id,
            leaver_user_id=leaver_user_id,
            leaver_name=leaver_name,
            owner_user_id=owner_user_id,
            project_name=project_name,
            step_name=step_name,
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
        await _publish([notif], access_token=access_token)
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
        await _publish([notif], access_token=access_token)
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


async def _notify_genwizard_step_output_received(
    *,
    tenant_id: str,
    recipient_user_id: str,
    chat_session_id: str,
    journey_id: str,
    step_id: str,
    step_title: str,
    incident_name: str,
    step_status: str,
    access_token: str | None = None,
) -> None:
    try:
        resolved_step_title = step_title.strip() if isinstance(step_title, str) else ""
        resolved_incident_name = incident_name.strip() if isinstance(incident_name, str) else ""
        if not resolved_step_title:
            resolved_step_title = "step"
        if not resolved_incident_name:
            resolved_incident_name = "this incident"
        notif = Notification(
            title="Step output received",
            description="Output for your step is ready to review.",
            priority=Priority.MEDIUM,
            type="genwizard_step_output_received",
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=recipient_user_id,
            action_url=(
                f"/canvas/playground?chat_id={chat_session_id}"
                f"&journey_id={journey_id}&step_id={step_id}"
            ),
            action_label="Open step",
            detail_body=(
                f'Output for "{resolved_step_title}" in incident "{resolved_incident_name}" is ready to review.'
            ),
            key_details=[
                KeyDetail(label="Incident", value=resolved_incident_name),
                KeyDetail(label="Journey ID", value=journey_id),
                KeyDetail(label="Step", value=resolved_step_title),
            ],
            actor_name="GenWizard",
            entity_id=step_id,
            entity_type="journey_step",
            tags=["genwizard", "step", "output", f"status:{step_status}"],
        )
        await _publish([notif], access_token=access_token)
    except Exception:
        logger.exception("Error building genwizard_step_output_received notification")


def fire_genwizard_step_output_received(
    *,
    tenant_id: str,
    recipient_user_id: str,
    chat_session_id: str,
    journey_id: str,
    step_id: str,
    step_title: str,
    incident_name: str,
    step_status: str,
    access_token: str | None = None,
) -> None:
    """Schedule a step-output-received notification for GenWizard testing flow."""
    if not _is_enabled():
        return

    _fire(
        _notify_genwizard_step_output_received(
            tenant_id=tenant_id,
            recipient_user_id=recipient_user_id,
            chat_session_id=chat_session_id,
            journey_id=journey_id,
            step_id=step_id,
            step_title=step_title,
            incident_name=incident_name,
            step_status=step_status,
            access_token=access_token,
        )
    )


# ---------------------------------------------------------------------------
# Shared: approver action request notification (approval + removal)
# ---------------------------------------------------------------------------

async def _notify_template_approver_action_requested(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    approver_id: str,
    creator_id: str,
    creator_name: str,
    task_id: str,
    title: str,
    description: str,
    detail_body: str,
    notif_type: str,
    action_label: str,
    key_details: list,
    tags: list[str],
    access_token: str | None = None,
) -> None:
    try:
        action_url = (
            f"/canvas/templates/{template_id}?task_id={task_id}"
            if task_id
            else f"/canvas/templates/{template_id}"
        )
        notif = Notification(
            title=title,
            description=description,
            priority=Priority.HIGH,
            type=notif_type,
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=approver_id,
            action_url=action_url,
            action_label=action_label,
            detail_body=detail_body,
            key_details=[kd for kd in key_details if kd is not None],
            actor_name=creator_name,
            actor_id=creator_id,
            entity_id=template_id,
            entity_type="journey_template",
            tags=tags,
        )
        await _publish([notif], access_token=access_token)
    except Exception:
        logger.exception("Error building %s notification", notif_type)


# ---------------------------------------------------------------------------
# Template approval request notification (to approver)
# ---------------------------------------------------------------------------

def fire_template_approval_requested(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    approver_id: str,
    creator_id: str,
    creator_name: str,
    project_id: str,
    project_name: str,
    task_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_approval_requested notification to the approver."""
    if not _is_enabled():
        return
    resolved_creator_name = (
        _get_user_name(creator_id, tenant_id) if creator_name == creator_id else creator_name
    )
    _fire(
        _notify_template_approver_action_requested(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            approver_id=approver_id,
            creator_id=creator_id,
            creator_name=resolved_creator_name,
            task_id=task_id,
            title="Template approval requested",
            description=f'{resolved_creator_name} requested approval for the public template "{template_name}".',
            detail_body=(
                f'{resolved_creator_name} submitted the journey template "{template_name}" '
                f'under project "{project_name}" for public visibility approval. '
                "Please review and approve or reject it."
            ),
            notif_type="template_approval_requested",
            action_label="Review template",
            key_details=[
                KeyDetail(label="Template", value=template_name),
                KeyDetail(label="Project", value=project_name),
                KeyDetail(label="Requested by", value=resolved_creator_name),
                KeyDetail(label="Task ID", value=task_id) if task_id else None,
            ],
            tags=["template", "approval", "requested"],
            access_token=access_token,
        )
    )


# ---------------------------------------------------------------------------
# Template removal request notification (to approver)
# ---------------------------------------------------------------------------

def fire_template_removal_requested(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    approver_id: str,
    creator_id: str,
    creator_name: str,
    task_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_removal_requested notification to the approver."""
    if not _is_enabled():
        return
    resolved_creator_name = (
        _get_user_name(creator_id, tenant_id) if creator_name == creator_id else creator_name
    )
    _fire(
        _notify_template_approver_action_requested(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            approver_id=approver_id,
            creator_id=creator_id,
            creator_name=resolved_creator_name,
            task_id=task_id,
            title="Template removal requested",
            description=f'{resolved_creator_name} requested removal of the public template "{template_name}".',
            detail_body=(
                f'{resolved_creator_name} has requested that the journey template "{template_name}" '
                "be removed from the public library. Please review and approve or deny the removal."
            ),
            notif_type="template_removal_requested",
            action_label="Review removal request",
            key_details=[
                KeyDetail(label="Template", value=template_name),
                KeyDetail(label="Requested by", value=resolved_creator_name),
                KeyDetail(label="Task ID", value=task_id) if task_id else None,
            ],
            tags=["template", "removal", "requested"],
            access_token=access_token,
        )
    )


# ---------------------------------------------------------------------------
# Shared: creator-facing template status change notification
# ---------------------------------------------------------------------------

async def _notify_template_creator_action(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    title: str,
    description: str,
    detail_body: str,
    notif_type: str,
    priority: Priority,
    key_details: list,
    tags: list[str],
    actor_name: str | None = None,
    access_token: str | None = None,
) -> None:
    try:
        action_url = f"/canvas/templates/{template_id}"
        notif = Notification(
            title=title,
            description=description,
            priority=priority,
            type=notif_type,
            source_product=SourceProduct.CANVAS,
            org_id=tenant_id,
            org_name=tenant_id,
            recipient_user_id=creator_id,
            action_url=action_url,
            action_label="View template",
            detail_body=detail_body,
            key_details=[kd for kd in key_details if kd is not None],
            actor_name=actor_name,
            entity_id=template_id,
            entity_type="journey_template",
            tags=tags,
        )
        await _publish([notif], access_token=access_token)
    except Exception:
        logger.exception("Error building %s notification", notif_type)


# ---------------------------------------------------------------------------
# Template creator notifications — all backed by _notify_template_creator_action
# ---------------------------------------------------------------------------

def fire_template_approved(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    approver_id: str,
    approver_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_approved notification to the template creator."""
    if not _is_enabled():
        return
    resolved = _get_user_name(approver_id, tenant_id) if approver_name == approver_id else approver_name
    _fire(
        _notify_template_creator_action(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=creator_id,
            title="Template approved",
            description=f'Your template "{template_name}" has been approved for public visibility.',
            detail_body=(
                f'{resolved} approved your journey template "{template_name}". '
                "It is now publicly visible in the shared library."
            ),
            notif_type="template_approved",
            priority=Priority.HIGH,
            key_details=[
                KeyDetail(label="Template", value=template_name),
                KeyDetail(label="Approved by", value=resolved),
            ],
            tags=["template", "approved"],
            actor_name=resolved,
            access_token=access_token,
        )
    )


def fire_template_rejected(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    approver_id: str,
    approver_name: str,
    comment: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_rejected notification to the template creator."""
    if not _is_enabled():
        return
    resolved = _get_user_name(approver_id, tenant_id) if approver_name == approver_id else approver_name
    _fire(
        _notify_template_creator_action(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=creator_id,
            title="Template rejected",
            description=f'Your template "{template_name}" was not approved.',
            detail_body=(
                f'{resolved} rejected your journey template "{template_name}". '
                f"Reason: {comment}"
            ),
            notif_type="template_rejected",
            priority=Priority.HIGH,
            key_details=[
                KeyDetail(label="Template", value=template_name),
                KeyDetail(label="Rejected by", value=resolved),
                KeyDetail(label="Reason", value=comment),
            ],
            tags=["template", "rejected"],
            actor_name=resolved,
            access_token=access_token,
        )
    )


def fire_template_submitted(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_submitted notification to the template creator."""
    if not _is_enabled():
        return
    _fire(
        _notify_template_creator_action(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=creator_id,
            title="Template Submitted",
            description=f'Your template "{template_name}" has been submitted successfully for approval.',
            detail_body=(
                f'Your journey template "{template_name}" has been submitted for public visibility approval. '
                "It is now pending review and is available in My Templates."
            ),
            notif_type="template_submitted",
            priority=Priority.MEDIUM,
            key_details=[
                KeyDetail(label="Template", value=template_name),
            ],
            tags=["template", "submitted"],
            access_token=access_token,
        )
    )


def fire_template_submission_failed(
    *,
    tenant_id: str,
    template_name: str,
    creator_id: str,
    source_draft_id: str,
    access_token: str | None = None,
) -> None:
    """Notify the creator when a journey-template submission cannot complete."""
    if not _is_enabled():
        return

    notification = Notification(
        title="Template Submission Failed",
        description="TEMPLATE SUBMISSION FAILED. PLEASE TRY AGAIN.",
        priority=Priority.HIGH,
        type="template_submission_failed",
        source_product=SourceProduct.CANVAS,
        org_id=tenant_id,
        org_name=tenant_id,
        recipient_user_id=creator_id,
        detail_body=(
            f'We could not submit your journey template "{template_name}". '
            "Please try again."
        ),
        key_details=[KeyDetail(label="Template", value=template_name)],
        entity_id=source_draft_id,
        entity_type="journey_template_submission",
        tags=["template", "submission_failed"],
    )
    _fire(_publish([notification], access_token=access_token))


def fire_template_disabled(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    approver_id: str,
    approver_name: str,
    reason: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_disabled notification to the template creator."""
    if not _is_enabled():
        return
    resolved = _get_user_name(approver_id, tenant_id) if approver_name == approver_id else approver_name
    _fire(
        _notify_template_creator_action(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=creator_id,
            title="Template disabled",
            description=f'Your template "{template_name}" has been disabled.',
            detail_body=(
                f'{resolved} disabled your journey template "{template_name}". '
                f"Reason: {reason}"
            ),
            notif_type="template_disabled",
            priority=Priority.HIGH,
            key_details=[
                KeyDetail(label="Template", value=template_name),
                KeyDetail(label="Disabled by", value=resolved),
                KeyDetail(label="Reason", value=reason),
            ],
            tags=["template", "disabled"],
            actor_name=resolved,
            access_token=access_token,
        )
    )


def fire_template_removal_submitted(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_removal_submitted confirmation to the creator (AC7)."""
    if not _is_enabled():
        return
    _fire(
        _notify_template_creator_action(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=creator_id,
            title="Removal request submitted",
            description=f'Your removal request for template "{template_name}" has been submitted.',
            detail_body=(
                f'Your request to remove the journey template "{template_name}" from the public library '
                "has been submitted. It will remain accessible until an admin confirms the request."
            ),
            notif_type="template_removal_submitted",
            priority=Priority.MEDIUM,
            key_details=[
                KeyDetail(label="Template", value=template_name),
            ],
            tags=["template", "removal", "submitted"],
            access_token=access_token,
        )
    )


def fire_template_removal_denied(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    approver_id: str,
    approver_name: str,
    comment: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_removal_denied notification to the creator (AC10)."""
    if not _is_enabled():
        return
    resolved = _get_user_name(approver_id, tenant_id) if approver_name == approver_id else approver_name
    _fire(
        _notify_template_creator_action(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=creator_id,
            title="Removal request denied",
            description=f'Your removal request for template "{template_name}" was denied.',
            detail_body=(
                f'{resolved} denied your removal request for the journey template "{template_name}". '
                f"The template remains published. Reason: {comment}"
            ),
            notif_type="template_removal_denied",
            priority=Priority.HIGH,
            key_details=[
                KeyDetail(label="Template", value=template_name),
                KeyDetail(label="Denied by", value=resolved),
                KeyDetail(label="Reason", value=comment),
            ],
            tags=["template", "removal", "denied"],
            actor_name=resolved,
            access_token=access_token,
        )
    )


def fire_template_reenabled(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    creator_id: str,
    approver_id: str,
    approver_name: str,
    access_token: str | None = None,
) -> None:
    """Schedule a template_reenabled notification to the creator (AC13)."""
    if not _is_enabled():
        return
    resolved = _get_user_name(approver_id, tenant_id) if approver_name == approver_id else approver_name
    _fire(
        _notify_template_creator_action(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=creator_id,
            title="Template re-enabled",
            description=f'Your template "{template_name}" has been re-enabled and is publicly visible.',
            detail_body=(
                f'{resolved} re-enabled your journey template "{template_name}". '
                "It is now publicly visible in the shared library."
            ),
            notif_type="template_reenabled",
            priority=Priority.HIGH,
            key_details=[
                KeyDetail(label="Template", value=template_name),
                KeyDetail(label="Re-enabled by", value=resolved),
            ],
            tags=["template", "reenabled"],
            actor_name=resolved,
            access_token=access_token,
        )
    )
