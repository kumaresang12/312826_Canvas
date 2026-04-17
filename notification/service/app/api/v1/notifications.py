"""REST API endpoints for notifications."""

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from ...dependencies import get_db
from ...schemas.notification import (
    NotificationDetailSchema,
    NotificationListResponseSchema,
    NotificationListSchema,
    UnreadCountSchema,
)
from ...services.notification_service import NotificationService

router = APIRouter(prefix="/notifications", tags=["notifications"])
logger = logging.getLogger(__name__)


def resolve_user_id(request: Request) -> str:
    """Resolve user id from request with stable precedence.

    Priority:
    1. X-User-ID header
    2. X-User-ID query param (legacy/dev compatibility)
    3. default fallback user
    """
    header_user_id = (request.headers.get("X-User-ID") or "").strip()
    if header_user_id:
        return header_user_id

    query_user_id = (request.query_params.get("X-User-ID") or "").strip()
    if query_user_id:
        return query_user_id

    return "user-042"


@router.get("", response_model=NotificationListResponseSchema)
async def list_notifications(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort: str = Query("newest", pattern="(newest|oldest)"),
    priority: Optional[list[str]] = Query(None),
    notification_type: Optional[list[str]] = Query(None, alias="type"),
    org_id: Optional[list[str]] = Query(None),
    status: Optional[list[str]] = Query(None),
    search: Optional[str] = Query(None),
    user_id: str = Depends(resolve_user_id),
) -> NotificationListResponseSchema:
    """List notifications for the authenticated user."""
    service = NotificationService(db)
    items, total = await service.list_notifications(
        recipient_user_id=user_id,
        page=page,
        page_size=page_size,
        sort=sort,
        priority=priority,
        notification_type=notification_type,
        org_id=org_id,
        status=status,
        search=search,
    )

    return NotificationListResponseSchema(
        items=[NotificationListSchema.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        has_more=(page * page_size) < total,
    )


@router.get("/unread-count", response_model=UnreadCountSchema)
async def get_unread_count(
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(resolve_user_id),
) -> UnreadCountSchema:
    """Get unread notification count for the authenticated user."""
    service = NotificationService(db)
    count = await service.get_unread_count(user_id)

    return UnreadCountSchema(count=count)


@router.post("/mark-all-read")
async def mark_all_read(
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(resolve_user_id),
) -> dict:
    """Mark all notifications as read for the authenticated user."""
    service = NotificationService(db)
    count = await service.mark_all_read(user_id)

    return {"count": count}


@router.get("/{notification_id}", response_model=NotificationDetailSchema)
async def get_notification(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> NotificationDetailSchema:
    """Retrieve a single notification with full details."""
    service = NotificationService(db)
    notification = await service.get_notification(notification_id)

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    return NotificationDetailSchema.model_validate(notification)


@router.patch("/{notification_id}/read")
async def mark_as_read(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> NotificationDetailSchema:
    """Mark a notification as read."""
    service = NotificationService(db)
    notification = await service.mark_as_read(notification_id)

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    return NotificationDetailSchema.model_validate(notification)


@router.patch("/{notification_id}/unread")
async def mark_as_unread(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> NotificationDetailSchema:
    """Mark a notification as unread."""
    service = NotificationService(db)
    notification = await service.mark_as_unread(notification_id)

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    return NotificationDetailSchema.model_validate(notification)


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Soft-delete a notification."""
    service = NotificationService(db)
    deleted = await service.delete_notification(notification_id)

    if not deleted:
        raise HTTPException(status_code=404, detail="Notification not found")

    return {"deleted": True}
