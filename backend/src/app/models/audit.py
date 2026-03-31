from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field


class AuditEventResponse(BaseModel):
    id: UUID
    event_type: str
    event_version: str
    tenant_id: str
    user_id: str | None = None
    username: str | None = None
    resource_type: str
    resource_id: str
    project_id: UUID | None = None
    journey_id: UUID | None = None
    step_id: UUID | None = None
    event_data: dict[str, Any] = Field(default_factory=dict)
    occurred_at: datetime
    recorded_at: datetime
    classification: str
    trace_id: str | None = None
    request_id: str | None = None


class AuditEventListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    events: list[AuditEventResponse]
