from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from datetime import datetime
    from uuid import UUID

from pydantic import BaseModel, Field


class ProjectResponse(BaseModel):
    project_id: UUID
    tenant_id: str
    chat_session_id: UUID | None = None
    journey_id: UUID | None = None
    title: str | None = None
    classification: str | None = None
    current_version: int = Field(default=1)
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None


class ProjectCreateResponse(BaseModel):
    project_id: UUID


class ProjectGetRequest(BaseModel):
    project_id: UUID
