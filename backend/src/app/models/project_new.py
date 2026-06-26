"""Pydantic models for POST /v1/projects/ endpoint."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from app.models.project import ProjectChatSessionInfo


class ContextAttachmentInput(BaseModel):
    """Attachment from context payload (contains documentFile)."""
    model_config = ConfigDict(populate_by_name=True)
    
    document_file: str = Field(alias="documentFile")


class ProjectContextInput(BaseModel):
    """Context input from the request payload."""
    model_config = ConfigDict(populate_by_name=True, extra="forbid")
    
    context_title: str = Field(alias="contextTitle")
    context_description: Optional[str] = Field(default=None, alias="contextDescription")
    status: Optional[str] = None
    attachments: Optional[list[ContextAttachmentInput]] = None


class ProjectTeamMemberInput(BaseModel):
    """Team member input from the request payload."""
    model_config = ConfigDict(populate_by_name=True)
    
    user_id: str = Field(validation_alias=AliasChoices("userId", "id", "user_id"))
    first_name: str = Field(validation_alias=AliasChoices("firstName", "first_name"))
    last_name: str = Field(validation_alias=AliasChoices("lastName", "last_name"))
    role: str
    email: Optional[str] = None


class ItsmConfigInput(BaseModel):
    """ITSM GitHub credentials. Persisted as `Project.external_config['itsm']`."""
    model_config = ConfigDict(populate_by_name=True)

    github_url: str = Field(alias="githubUrl")
    github_branch: str = Field(alias="githubBranch")
    github_token: str = Field(alias="githubToken")


class CreateProjectRequest(BaseModel):
    """Request body for POST /v1/projects/"""
    model_config = ConfigDict(populate_by_name=True)

    project_name: str = Field(alias="projectName")
    project_type: str = Field(alias="projectType")
    project_description: Optional[str] = Field(default=None, alias="projectDescription")
    client: Optional[str] = None
    industry: Optional[list[str]] = None
    project_start_date: Optional[datetime] = Field(default=None, alias="projectStartDate")
    project_end_date: Optional[datetime] = Field(default=None, alias="projectEndDate")
    team_members: Optional[list[ProjectTeamMemberInput]] = Field(default=None, alias="teamMembers")
    models: Optional[list[str]] = None
    agent_selection_policy: Optional[str] = Field(default=None, alias="agentSelectionPolicy")
    chat_session_id: Optional[UUID] = Field(default=None, alias="chatSessionId")
    itsm_config: Optional[ItsmConfigInput] = Field(default=None, alias="itsmConfig")


class UpdateProjectRequest(BaseModel):
    """Request body for PUT /v1/projects/edit/{project_id}."""
    model_config = ConfigDict(populate_by_name=True)

    project_name: Optional[str] = Field(alias="projectName")
    project_type: Optional[str] = Field(alias="projectType")
    project_description: Optional[str] = Field(default=None, alias="projectDescription")
    client: Optional[str] = None
    industry: Optional[list[str]] = None
    project_start_date: Optional[datetime] = Field(default=None, alias="projectStartDate")
    project_end_date: Optional[datetime] = Field(default=None, alias="projectEndDate")
    team_members: Optional[list[ProjectTeamMemberInput]] = Field(default=None, alias="teamMembers")
    models: Optional[list[str]] = None
    agent_selection_policy: Optional[str] = Field(default=None, alias="agentSelectionPolicy")
    itsm_config: Optional[ItsmConfigInput] = Field(default=None, alias="itsmConfig")


class ContextAttachmentResponse(BaseModel):
    """Attachment response with processed document info."""
    document_id: str
    minio_path: str
    status: str


class ProjectContextResponse(BaseModel):
    """Project context response."""
    context_id: UUID
    project_id: UUID
    context_title: str
    context_description: Optional[str] = None
    status: Optional[str] = None
    attachments: list[ContextAttachmentResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class ProjectContextEntityResponse(BaseModel):
    """Project context entity shape from `project_context` table."""

    model_config = ConfigDict(from_attributes=True)

    context_id: UUID
    project_id: UUID
    context_title: str
    context_description: Optional[str] = None
    status: Optional[str] = None
    ingestion_id: Optional[str] = None
    attachments: list[dict] = Field(default_factory=list)
    presigned_urls: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class CreateProjectResponse(BaseModel):
    """Response from POST /v1/projects/"""

    model_config = ConfigDict(populate_by_name=True)

    project_id: UUID
    em_project_id: str
    chat_sessions: list[ProjectChatSessionInfo] = Field(
        default_factory=list,
        validation_alias=AliasChoices("chat_sessions", "chatSessions"),
    )


class UpdateProjectResponse(BaseModel):
    """Response from PUT /v1/projects/edit/{project_id}."""
    project_id: UUID


class ProjectJourneyInfo(BaseModel):
    """Lightweight journey entry surfaced on the project detail response.

    Visibility is enforced server-side: Project Owners see every journey
    in the project (AC5), Editors and Members only see journeys they are
    explicitly assigned to via JourneyCollaborator (AC6).
    """

    model_config = ConfigDict(populate_by_name=True)

    journey_id: UUID
    status: Optional[str] = None
    summary: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class ProjectPermissionsBlock(BaseModel):
    """Caller-scoped role + capability flags injected into the project response.

    The UI uses these flags to disable actions the caller's role cannot
    perform.  Server-side enforcement of those actions still goes through
    OPA on the relevant write endpoints — this block is advisory, never
    the source of truth.
    """

    role: str
    capabilities: dict[str, bool] = Field(default_factory=dict)


class ProjectEntityResponse(BaseModel):
    """Complete project entity response for authorized users."""

    model_config = ConfigDict(from_attributes=True)

    project_id: UUID
    tenant_id: str
    user_id: Optional[str] = None
    created_by: Optional[str] = None
    chat_session_id: Optional[UUID] = None
    project_name: str
    status: str
    project_type: Optional[str] = None
    client: Optional[str] = None
    industry: list[str] = Field(default_factory=list)
    team_members: list[dict] = Field(default_factory=list)
    context: list[ProjectContextEntityResponse] = Field(default_factory=list)
    chat_sessions: list[ProjectChatSessionInfo] = Field(
        default_factory=list,
        validation_alias=AliasChoices("chat_sessions", "chatSessions"),
    )
    journeys: list[ProjectJourneyInfo] = Field(default_factory=list)
    models: list[str] = Field(default_factory=list)
    agent_selection_policy: Optional[str] = None
    attachments: list[dict] = Field(default_factory=list)
    description: Optional[str] = None
    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None
    em_project_id: str
    ingestion_id: list[str] = Field(default_factory=list)
    classification: Optional[str] = None
    external_config: Optional[dict] = None
    current_version: int
    created_at: datetime
    updated_at: datetime
    deleted_at: Optional[datetime] = None
    permissions: Optional[ProjectPermissionsBlock] = None
