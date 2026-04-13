"""SQLAlchemy ORM models for notifications."""

from datetime import datetime
from uuid import UUID as UUIDType

from sqlalchemy import TIMESTAMP, Index, String, Text, Boolean, ForeignKey
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    """Base class for all ORM models."""


class Notification(Base):
    """Notification ORM model."""

    __tablename__ = "notifications"

    id: Mapped[UUIDType] = mapped_column(UUID(as_uuid=True), primary_key=True)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    priority: Mapped[str] = mapped_column(String(10), nullable=False)
    type: Mapped[str] = mapped_column(String(100), nullable=False)
    source_product: Mapped[str] = mapped_column(String(100), nullable=False)
    org_id: Mapped[str] = mapped_column(String(100), nullable=False)
    org_name: Mapped[str] = mapped_column(String(255), nullable=False)
    recipient_user_id: Mapped[str] = mapped_column(String(100), nullable=False)
    read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    action_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    action_label: Mapped[str | None] = mapped_column(String(100), nullable=True)
    detail_body: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    actor_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    actor_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    entity_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    entity_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    tags: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True), nullable=False, default=datetime.utcnow
    )
    read_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(TIMESTAMP(timezone=True), nullable=True)
    # Add any additional fields from PRD/Notification-Spec if missing

    # Relationships
    key_details: Mapped[list["NotificationKeyDetail"]] = relationship(
        back_populates="notification",
        cascade="all, delete-orphan",
        foreign_keys="NotificationKeyDetail.notification_id",
    )
    attachments: Mapped[list["NotificationAttachment"]] = relationship(
        back_populates="notification",
        cascade="all, delete-orphan",
        foreign_keys="NotificationAttachment.notification_id",
    )

    __table_args__ = (
        Index(
            "idx_notifications_recipient",
            "recipient_user_id",
            "created_at",
        ),
        Index("idx_notifications_org", "org_id", "created_at"),
        Index("idx_notifications_unread", "recipient_user_id", "read"),
        Index("idx_notifications_expires", "expires_at"),
    )


class NotificationKeyDetail(Base):
    """Key-value detail for a notification."""

    __tablename__ = "notification_key_details"

    id: Mapped[UUIDType] = mapped_column(UUID(as_uuid=True), primary_key=True)
    notification_id: Mapped[UUIDType] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("notifications.id", ondelete="CASCADE"),
        nullable=False,
    )
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    sort_order: Mapped[int] = mapped_column(default=0, nullable=False)

    # Relationship
    notification: Mapped[Notification] = relationship(
        back_populates="key_details",
        foreign_keys=[notification_id],
    )


class NotificationAttachment(Base):
    """File attachment for a notification."""

    __tablename__ = "notification_attachments"

    id: Mapped[UUIDType] = mapped_column(UUID(as_uuid=True), primary_key=True)
    notification_id: Mapped[UUIDType] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("notifications.id", ondelete="CASCADE"),
        nullable=False,
    )
    filename: Mapped[str] = mapped_column(String(500), nullable=False)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    size_bytes: Mapped[int] = mapped_column(nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)

    # Relationship
    notification: Mapped[Notification] = relationship(
        back_populates="attachments",
        foreign_keys=[notification_id],
    )
