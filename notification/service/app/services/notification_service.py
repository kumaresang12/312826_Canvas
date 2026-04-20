"""Notification business logic service."""

import logging
from datetime import datetime
from typing import Optional
from uuid import UUID, uuid4

from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..models.notification import (
    Notification,
    NotificationAttachment,
    NotificationKeyDetail,
)
from ..schemas.notification import (
    AttachmentSchema,
    KeyDetailSchema,
    NotificationCreateSchema,
)

logger = logging.getLogger(__name__)


class NotificationService:
    """Service for notification operations."""

    def __init__(self, db: AsyncSession) -> None:
        """Initialize service with database session."""
        self.db = db

    async def create_notification(
        self, data: NotificationCreateSchema
    ) -> Notification:
        """Create a new notification."""
        notification = Notification(
            id=uuid4(),
            title=data.title,
            description=data.description,
            priority=data.priority,
            type=data.type,
            source_product=data.source_product,
            org_id=data.org_id,
            org_name=data.org_name,
            recipient_user_id=data.recipient_user_id,
            action_url=data.action_url,
            action_label=data.action_label,
            detail_body=data.detail_body,
            notes=data.notes,
            actor_name=data.actor_name,
            actor_id=data.actor_id,
            entity_id=data.entity_id,
            entity_type=data.entity_type,
            tags=data.tags,
            expires_at=data.expires_at,
            created_at=datetime.utcnow(),
        )

        # Add key details
        for i, detail in enumerate(data.key_details):
            key_detail = NotificationKeyDetail(
                id=uuid4(),
                notification_id=notification.id,
                label=detail.label,
                value=detail.value,
                sort_order=i,
            )
            notification.key_details.append(key_detail)

        # Add attachments
        for attachment in data.attachments:
            attach_obj = NotificationAttachment(
                id=uuid4(),
                notification_id=notification.id,
                filename=attachment.filename,
                url=attachment.url,
                size_bytes=attachment.size_bytes,
                mime_type=attachment.mime_type,
            )
            notification.attachments.append(attach_obj)

        self.db.add(notification)
        await self.db.commit()
        await self.db.refresh(notification)

        logger.info("Created notification %s", notification.id)
        return notification

    def _notification_lookup_query(
        self,
        notification_id: UUID,
        recipient_user_id: str | None = None,
        tenant_id: str | None = None,
    ):
        """Build a notification lookup query with optional caller scoping."""
        filters = [
            Notification.id == notification_id,
            Notification.deleted_at.is_(None),
        ]
        if recipient_user_id:
            filters.append(Notification.recipient_user_id == recipient_user_id)
        if tenant_id:
            filters.append(Notification.org_id == tenant_id)

        return (
            select(Notification)
            .where(and_(*filters))
            .options(
                selectinload(Notification.key_details),
                selectinload(Notification.attachments),
            )
        )

    async def list_notifications(
        self,
        recipient_user_id: str,
        page: int = 1,
        page_size: int = 20,
        sort: str = "newest",
        priority: Optional[list[str]] = None,
        notification_type: Optional[list[str]] = None,
        org_id: Optional[list[str]] = None,
        status: Optional[list[str]] = None,
        search: Optional[str] = None,
    ) -> tuple[list[Notification], int]:
        """List notifications for a user with filtering and pagination."""
        # Base query
        stmt = select(Notification).where(
            and_(
                Notification.recipient_user_id == recipient_user_id,
                Notification.deleted_at.is_(None),
            )
        )

        # Apply filters
        filters = []

        if priority:
            filters.append(Notification.priority.in_(priority))

        if notification_type:
            filters.append(Notification.type.in_(notification_type))

        if org_id:
            filters.append(Notification.org_id.in_(org_id))

        if status:
            status_filters = []
            if "read" in status:
                status_filters.append(Notification.read.is_(True))
            if "unread" in status:
                status_filters.append(Notification.read.is_(False))
            if status_filters:
                filters.append(or_(*status_filters))

        if search:
            search_term = f"%{search}%"
            filters.append(
                or_(
                    Notification.title.ilike(search_term),
                    Notification.description.ilike(search_term),
                )
            )

        if filters:
            stmt = stmt.where(and_(*filters))

        # Count total
        count_stmt = select(func.count()).select_from(Notification).where(
            and_(
                Notification.recipient_user_id == recipient_user_id,
                Notification.deleted_at.is_(None),
            )
        )
        if filters:
            count_stmt = count_stmt.where(and_(*filters))
        total_result = await self.db.execute(count_stmt)
        total = total_result.scalar() or 0

        # Apply sorting
        if sort == "oldest":
            stmt = stmt.order_by(Notification.created_at.asc())
        else:  # newest first (default)
            stmt = stmt.order_by(desc(Notification.created_at))

        # Apply pagination
        offset = (page - 1) * page_size
        stmt = (
            stmt.offset(offset)
            .limit(page_size)
            .options(
                selectinload(Notification.key_details),
                selectinload(Notification.attachments),
            )
        )

        result = await self.db.execute(stmt)
        items = result.unique().scalars().all()

        return list(items), total

    async def get_notification(
        self,
        notification_id: UUID,
        recipient_user_id: str | None = None,
        tenant_id: str | None = None,
    ) -> Optional[Notification]:
        """Retrieve a single notification with all details."""
        stmt = self._notification_lookup_query(
            notification_id,
            recipient_user_id=recipient_user_id,
            tenant_id=tenant_id,
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def mark_as_read(
        self,
        notification_id: UUID,
        recipient_user_id: str | None = None,
        tenant_id: str | None = None,
    ) -> Optional[Notification]:
        """Mark a notification as read."""
        notification = await self.get_notification(
            notification_id,
            recipient_user_id=recipient_user_id,
            tenant_id=tenant_id,
        )
        if notification:
            notification.read = True
            notification.read_at = datetime.utcnow()
            self.db.add(notification)
            await self.db.commit()
            await self.db.refresh(notification)
            logger.info("Marked notification %s as read", notification_id)
        return notification

    async def mark_as_unread(
        self,
        notification_id: UUID,
        recipient_user_id: str | None = None,
        tenant_id: str | None = None,
    ) -> Optional[Notification]:
        """Mark a notification as unread."""
        notification = await self.get_notification(
            notification_id,
            recipient_user_id=recipient_user_id,
            tenant_id=tenant_id,
        )
        if notification:
            notification.read = False
            notification.read_at = None
            self.db.add(notification)
            await self.db.commit()
            await self.db.refresh(notification)
            logger.info("Marked notification %s as unread", notification_id)
        return notification

    async def mark_all_read(
        self,
        recipient_user_id: str,
        tenant_id: str | None = None,
    ) -> int:
        """Mark all notifications as read for a user."""
        filters = [
            Notification.recipient_user_id == recipient_user_id,
            Notification.read.is_(False),
            Notification.deleted_at.is_(None),
        ]
        if tenant_id:
            filters.append(Notification.org_id == tenant_id)

        stmt = select(Notification).where(and_(*filters))
        result = await self.db.execute(stmt)
        notifications = result.scalars().all()

        now = datetime.utcnow()
        for notif in notifications:
            notif.read = True
            notif.read_at = now

        if notifications:
            self.db.add_all(notifications)
            await self.db.commit()
            logger.info(
                "Marked %d notifications as read for user %s",
                len(notifications),
                recipient_user_id,
            )

        return len(notifications)

    async def get_unread_count(
        self,
        recipient_user_id: str,
        tenant_id: str | None = None,
    ) -> int:
        """Get unread notification count for a user."""
        filters = [
            Notification.recipient_user_id == recipient_user_id,
            Notification.read.is_(False),
            Notification.deleted_at.is_(None),
        ]
        if tenant_id:
            filters.append(Notification.org_id == tenant_id)

        stmt = select(func.count()).select_from(Notification).where(and_(*filters))
        result = await self.db.execute(stmt)
        return result.scalar() or 0

    async def delete_notification(
        self,
        notification_id: UUID,
        recipient_user_id: str | None = None,
        tenant_id: str | None = None,
    ) -> bool:
        """Soft-delete a notification."""
        notification = await self.get_notification(
            notification_id,
            recipient_user_id=recipient_user_id,
            tenant_id=tenant_id,
        )
        if notification:
            notification.deleted_at = datetime.utcnow()
            self.db.add(notification)
            await self.db.commit()
            logger.info("Deleted notification %s", notification_id)
            return True
        return False
