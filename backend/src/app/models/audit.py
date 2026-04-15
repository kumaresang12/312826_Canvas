from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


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


# ---------------------------------------------------------------------------
# Project activity log (grouped by category)
# ---------------------------------------------------------------------------


class ProjectAuditEntry(BaseModel):
    """A single activity entry in the project audit log."""

    message: str
    timestamp: datetime
    username: str


class ProjectAuditEventsGrouped(BaseModel):
    """Audit events grouped by activity category."""

    model_config = ConfigDict(populate_by_name=True)

    general: list[ProjectAuditEntry] = Field(default_factory=list)
    context: list[ProjectAuditEntry] = Field(default_factory=list)
    policies: list[ProjectAuditEntry] = Field(default_factory=list)
    team_members: list[ProjectAuditEntry] = Field(
        default_factory=list,
        serialization_alias="team-members",
    )
    chat_sessions: list[ProjectAuditEntry] = Field(
        default_factory=list,
        serialization_alias="chat-sessions",
    )


class ProjectAuditUser(BaseModel):
    """A user who appears in the project audit log."""

    username: str
    active: bool


class ProjectAuditLogResponse(BaseModel):
    """Response for GET /v1/projects/{project_id}/audit-events."""

    project_id: str
    audit_events: ProjectAuditEventsGrouped
    users: list[ProjectAuditUser] = Field(default_factory=list)
