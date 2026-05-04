"""Pydantic schemas for API request/response."""

from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class KeyDetailSchema(BaseModel):
    """Key-value detail for notification."""

    label: str
    value: str

    class Config:
        from_attributes = True


class AttachmentSchema(BaseModel):
    """File attachment for notification."""

    filename: str
    url: str
    size_bytes: int
    mime_type: str

    class Config:
        from_attributes = True


class NotificationListSchema(BaseModel):
    """Notification for list view."""

    id: UUID
    title: str
    description: str
    priority: str
    type: str
    org_name: str
    actor_name: Optional[str] = None
    action_url: Optional[str] = None
    action_label: Optional[str] = None
    detail_body: Optional[str] = None
    key_details: list[KeyDetailSchema] = Field(default_factory=list)
    read: bool
    created_at: datetime
    # Add any additional fields from PRD/Notification-Spec if missing

    class Config:
        from_attributes = True


class NotificationDetailSchema(NotificationListSchema):
    """Full notification detail."""

    source_product: str
    org_id: str
    recipient_user_id: str
    detail_body: Optional[str] = None
    notes: Optional[str] = None
    key_details: list[KeyDetailSchema] = Field(default_factory=list)
    attachments: list[AttachmentSchema] = Field(default_factory=list)
    actor_id: Optional[str] = None
    entity_id: Optional[str] = None
    entity_type: Optional[str] = None
    tags: list[str] = Field(default_factory=list)
    read_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    # Add any additional fields from PRD/Notification-Spec if missing

    class Config:
        from_attributes = True


class NotificationListResponseSchema(BaseModel):
    """Paginated list response."""

    items: list[NotificationListSchema]
    total: int
    page: int
    page_size: int
    has_more: bool


class NotificationEventEnvelopeSchema(BaseModel):
    """Tools/canvas envelope shape returned when format=event."""

    event_type: str
    description: str
    severity: str
    context: dict[str, Any]
    payload: dict[str, Any] = Field(default_factory=dict)


class NotificationEventListResponseSchema(BaseModel):
    """Paginated list response in event-envelope format."""

    items: list[NotificationEventEnvelopeSchema]
    total: int
    page: int
    page_size: int
    has_more: bool


class UnreadCountSchema(BaseModel):
    """Unread count response."""

    count: int


class NotificationCreateSchema(BaseModel):
    """Schema for publishing a new notification."""

    title: str = Field(..., max_length=500)
    description: str
    priority: str
    type: str = Field(..., max_length=100)
    source_product: str
    org_id: str
    org_name: str
    recipient_user_id: str
    action_url: Optional[str] = None
    action_label: Optional[str] = None
    detail_body: Optional[str] = None
    notes: Optional[str] = None
    key_details: list[KeyDetailSchema] = Field(default_factory=list)
    attachments: list[AttachmentSchema] = Field(default_factory=list)
    actor_name: Optional[str] = None
    actor_id: Optional[str] = None
    entity_id: Optional[str] = None
    entity_type: Optional[str] = None
    tags: list[str] = Field(default_factory=list)
    expires_at: Optional[datetime] = None
