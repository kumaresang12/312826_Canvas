from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field
from typing import Optional



class ProjectResponse(BaseModel):
    project_id: UUID
    tenant_id: str

    chat_session_id: Optional[UUID] = None
    
    journey_id: Optional[UUID] = None

    Project_name: str
    servicesInScope: Optional[str] = None
    client: Optional[str] = None
    industry: Optional[str] = None
    teamMembers: list[str] = Field(default_factory=list)
    models: Optional[str] = None
    agentSelectionPolicy: Optional[str] = None

    description: Optional[str] = None
    purpose: Optional[str] = None
    classification: Optional[str] = None

    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None

    status: Optional[str] = None  

    current_version: int = Field(default=1)

    created_at: datetime
    updated_at: Optional[datetime] = None
    deleted_at: Optional[datetime] = None
    class Config:
        from_attributes = True  # Allows ORM → Pydantic conversion


class ProjectCreateResponse(BaseModel):
    project_id: UUID


class ProjectGetRequest(BaseModel):
    project_id: UUID


class ProjectCreateRequest(BaseModel):
    Project_name: str
    servicesInScope: Optional[str] = None
    client: Optional[str] = None
    industry: Optional[str] = None
    teamMembers: list[str] = Field(default_factory=list)
    models: Optional[str] = None
    agentSelectionPolicy: Optional[str] = None

    description: Optional[str] = None
    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None


class ProjectUpdateRequest(BaseModel):
    Project_name: Optional[str] = None
    servicesInScope: Optional[str] = None
    client: Optional[str] = None
    industry: Optional[str] = None
    teamMembers: Optional[list[str]] = None
    models: Optional[str] = None
    agentSelectionPolicy: Optional[str] = None

    description: Optional[str] = None
    purpose: Optional[str] = None
    classification_type: Optional[str] = None
    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None
    status: Optional[str] = None
