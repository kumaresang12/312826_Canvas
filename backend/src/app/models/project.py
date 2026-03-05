from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


class AttachmentMetadata(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str
    size: int
    type: str
    last_modified: int = Field(
        validation_alias=AliasChoices("last_modified", "lastModified")
    )


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    project_id: UUID
    tenant_id: str
    chat_session_id: Optional[UUID] = None
    chat_session_ids: list[UUID] = Field(default_factory=list)
    journey_id: Optional[UUID] = None

    project_name: str = Field(
        validation_alias=AliasChoices("project_name", "Project_name", "projectName")
    )
    services_in_scope: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "services_in_scope", "servicesInScope", "servicesInscope"
        ),
    )
    client: Optional[str] = None
    industry: Optional[str] = None
    team_members: list[str] = Field(
        default_factory=list,
        validation_alias=AliasChoices("team_members", "teamMembers"),
    )
    models: Optional[str] = None
    agent_selection_policy: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "agent_selection_policy", "agentSelectionPolicy"
        ),
    )

    description: Optional[str] = None
    attachments: list[AttachmentMetadata] = Field(default_factory=list)
    purpose: Optional[str] = None
    classification: Optional[str] = None

    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None

    status: Optional[str] = None
    current_version: int = Field(default=1)

    created_at: datetime
    updated_at: Optional[datetime] = None
    deleted_at: Optional[datetime] = None


class ProjectCreateResponse(BaseModel):
    project_id: UUID


class ProjectGetRequest(BaseModel):
    project_id: UUID


class ProjectCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    project_name: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("project_name", "Project_name", "projectName"),
    )
    services_in_scope: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "services_in_scope", "servicesInScope", "servicesInscope"
        ),
    )
    client: Optional[str] = None
    industry: Optional[str] = None
    team_members: list[str] = Field(
        default_factory=list,
        validation_alias=AliasChoices("team_members", "teamMembers"),
    )
    models: Optional[str] = None
    agent_selection_policy: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "agent_selection_policy", "agentSelectionPolicy"
        ),
    )

    description: Optional[str] = None
    attachments: list[AttachmentMetadata] = Field(default_factory=list)
    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None


class ProjectUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    project_name: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("project_name", "Project_name", "projectName"),
    )
    services_in_scope: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "services_in_scope", "servicesInScope", "servicesInscope"
        ),
    )
    client: Optional[str] = None
    industry: Optional[str] = None
    team_members: Optional[list[str]] = Field(
        default=None,
        validation_alias=AliasChoices("team_members", "teamMembers"),
    )
    models: Optional[str] = None
    agent_selection_policy: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "agent_selection_policy", "agentSelectionPolicy"
        ),
    )

    description: Optional[str] = None
    attachments: Optional[list[AttachmentMetadata]] = None
    purpose: Optional[str] = None
    classification: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "classification",
            "classification_type",
            "classificationType",
        ),
    )
    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None
    status: Optional[str] = None
