"""REST API endpoints for notifications."""

import logging
from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...dependencies import get_db
from ...security import extract_tenant_and_user_from_payload, validate_access_token
from ...schemas.notification import (
    NotificationDetailSchema,
    NotificationListResponseSchema,
    NotificationListSchema,
    UnreadCountSchema,
)
from ...services.notification_service import NotificationService

router = APIRouter(prefix="/notifications", tags=["notifications"])
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class RequestContext:
    """Resolved request identity for notification access."""

    user_id: str
    tenant_id: str | None = None


async def resolve_request_context(request: Request) -> RequestContext:
    """Resolve request identity with auth-first precedence.

    Priority:
    1. Bearer token claims
    2. X-User-ID / X-Org-ID headers
    3. X-User-ID / org_id query params (legacy/dev compatibility)
    4. default fallback user
    """
    auth_header = (request.headers.get("authorization") or "").strip()
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            try:
                payload = await validate_access_token(token)
                tenant_id, user_id = extract_tenant_and_user_from_payload(payload)
            except ValueError as exc:
                raise HTTPException(status_code=401, detail=str(exc)) from exc
            return RequestContext(user_id=user_id, tenant_id=tenant_id)

    header_user_id = (request.headers.get("X-User-ID") or "").strip()
    if header_user_id:
        return RequestContext(
            user_id=header_user_id,
            tenant_id=(request.headers.get("X-Org-ID") or "").strip() or None,
        )

    query_user_id = (request.query_params.get("X-User-ID") or "").strip()
    if query_user_id:
        return RequestContext(
            user_id=query_user_id,
            tenant_id=(request.query_params.get("org_id") or "").strip() or None,
        )

    if settings.debug:
        return RequestContext(user_id="user-042")

    raise HTTPException(status_code=401, detail="Authentication required")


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
    request_context: RequestContext = Depends(resolve_request_context),
) -> NotificationListResponseSchema:
    """List notifications for the authenticated user."""
    service = NotificationService(db)
    effective_org_ids = org_id or ([] if request_context.tenant_id is None else [request_context.tenant_id])
    items, total = await service.list_notifications(
        recipient_user_id=request_context.user_id,
        page=page,
        page_size=page_size,
        sort=sort,
        priority=priority,
        notification_type=notification_type,
        org_id=effective_org_ids or None,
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
    request_context: RequestContext = Depends(resolve_request_context),
) -> UnreadCountSchema:
    """Get unread notification count for the authenticated user."""
    service = NotificationService(db)
    count = await service.get_unread_count(
        recipient_user_id=request_context.user_id,
        tenant_id=request_context.tenant_id,
    )

    return UnreadCountSchema(count=count)


@router.post("/mark-all-read")
async def mark_all_read(
    db: AsyncSession = Depends(get_db),
    request_context: RequestContext = Depends(resolve_request_context),
) -> dict:
    """Mark all notifications as read for the authenticated user."""
    service = NotificationService(db)
    count = await service.mark_all_read(
        recipient_user_id=request_context.user_id,
        tenant_id=request_context.tenant_id,
    )

    return {"count": count}


@router.get("/{notification_id}", response_model=NotificationDetailSchema)
async def get_notification(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    request_context: RequestContext = Depends(resolve_request_context),
) -> NotificationDetailSchema:
    """Retrieve a single notification with full details."""
    service = NotificationService(db)
    notification = await service.get_notification(
        notification_id,
        recipient_user_id=request_context.user_id,
        tenant_id=request_context.tenant_id,
    )

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    return NotificationDetailSchema.model_validate(notification)


@router.patch("/{notification_id}/read")
async def mark_as_read(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    request_context: RequestContext = Depends(resolve_request_context),
) -> NotificationDetailSchema:
    """Mark a notification as read."""
    service = NotificationService(db)
    notification = await service.mark_as_read(
        notification_id,
        recipient_user_id=request_context.user_id,
        tenant_id=request_context.tenant_id,
    )

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    return NotificationDetailSchema.model_validate(notification)


@router.patch("/{notification_id}/unread")
async def mark_as_unread(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    request_context: RequestContext = Depends(resolve_request_context),
) -> NotificationDetailSchema:
    """Mark a notification as unread."""
    service = NotificationService(db)
    notification = await service.mark_as_unread(
        notification_id,
        recipient_user_id=request_context.user_id,
        tenant_id=request_context.tenant_id,
    )

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    return NotificationDetailSchema.model_validate(notification)


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    request_context: RequestContext = Depends(resolve_request_context),
) -> dict:
    """Soft-delete a notification."""
    service = NotificationService(db)
    deleted = await service.delete_notification(
        notification_id,
        recipient_user_id=request_context.user_id,
        tenant_id=request_context.tenant_id,
    )

    if not deleted:
        raise HTTPException(status_code=404, detail="Notification not found")

    return {"deleted": True}
