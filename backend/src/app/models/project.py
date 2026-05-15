from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator
from app.models.project_context import ProjectContextResponse


def _normalize_csv_field(value: str | list[str] | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned or None
    normalized = [item.strip() for item in value if isinstance(item, str) and item.strip()]
    return ",".join(normalized) if normalized else None


def _normalize_string_list_field(value: str | list[str] | None) -> list[str] | None:
    if value is None:
        return None
    if isinstance(value, str):
        parts = [item.strip() for item in value.split(",") if item.strip()]
        return parts or None
    normalized = [item.strip() for item in value if isinstance(item, str) and item.strip()]
    return normalized or None


class AttachmentMetadata(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    filename: str = Field(validation_alias=AliasChoices("filename", "name"))
    object_path: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("object_path", "objectPath"),
    )
    bucket_name: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("bucket_name", "bucket"),
    )
    content_type: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("content_type", "type"),
    )
    size: Optional[int] = None
    uploaded_by: Optional[str] = None
    uploaded_at: Optional[datetime] = None
    presigned_url: Optional[str] = None
    last_modified: Optional[int] = Field(
        default=None,
        validation_alias=AliasChoices("last_modified", "lastModified"),
    )

    @model_validator(mode="before")
    @classmethod
    def backfill_legacy_fields(cls, value: object) -> object:
        if not isinstance(value, dict):
            return value

        copied = dict(value)
        if "filename" not in copied and "name" in copied:
            copied["filename"] = copied["name"]
        if "content_type" not in copied and "type" in copied:
            copied["content_type"] = copied["type"]
        if "bucket_name" not in copied and "bucket" in copied:
            copied["bucket_name"] = copied["bucket"]

        return copied


class ProjectAttachmentCreateInput(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    file: str
    filename: Optional[str] = None
    content_type: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("content_type", "contentType", "type"),
    )


class ProjectAttachmentResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    filename: str = Field(validation_alias=AliasChoices("filename", "name"))
    size: Optional[int] = None
    uploaded_at: Optional[datetime] = None
    last_modified: Optional[int] = Field(
        default=None,
        validation_alias=AliasChoices("last_modified", "lastModified"),
    )

    
class ProjectChatSessionInfo(BaseModel):
    """Chat session info for a project, including last message time."""

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    chat_id: UUID = Field(validation_alias=AliasChoices("chat_id", "chatId"))
    title: Optional[str] = None
    last_accessed: Optional[datetime] = Field(
        default=None,
        validation_alias=AliasChoices("last_accessed", "lastAccessed"),
    )


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    project_id: UUID
    tenant_id: str
    chat_sessions: list[ProjectChatSessionInfo] = Field(
        default_factory=list,
        validation_alias=AliasChoices("chat_sessions", "chatSessions"),
    )
    journey_id: UUID | None = None

    project_name: str = Field(
        validation_alias=AliasChoices("project_name", "projectName")
    )
    client: Optional[str] = None
    industry: Optional[list[str]] = None
    team_members: list[ProjectTeamMember] = Field(
        default_factory=list,
        validation_alias=AliasChoices("team_members", "teamMembers"),
    )
    models: Optional[list[str]] = None
    agent_selection_policy: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "agent_selection_policy", "agentSelectionPolicy"
        ),
    )

    description: Optional[str] = None
    attachments: list[ProjectAttachmentResponse] = Field(default_factory=list)
    classification: str | None = None
    context: Optional[list[ProjectContextResponse]] = None


    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None

    status: Optional[str] = None
    project_type: Optional[str] = None
    current_version: int = Field(default=1)

    created_at: datetime
    updated_at: Optional[datetime] = None
    deleted_at: Optional[datetime] = None

class ProjectListByUserResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    created_by_me: list["ProjectResponse"] = Field(default_factory=list)
    assigned_to_me: list["ProjectResponse"] = Field(default_factory=list)


class ProjectCreateResponse(BaseModel):
    project_id: UUID


class ProjectGetRequest(BaseModel):
    project_id: UUID


class ProjectDropdownOptionResponse(BaseModel):
    key: str
    value: str


class ProjectClientDropdownResponse(BaseModel):
    client_id: int
    client_name: str


class ProjectIndustryDropdownResponse(BaseModel):
    id: int
    key: str
    value: str
    description: str
    code: str
    is_active: bool


class ProjectModelDropdownResponse(BaseModel):
    id: int
    key: str
    value: str
    provider: str
    description: str
    max_tokens: int
    is_active: bool


class ProjectRoleDropdownResponse(BaseModel):
    role_id: str | int
    role_name: str
    description: str


class ProjectCapabilitiesResponse(BaseModel):
    project_id: UUID
    view_metadata: bool
    edit_metadata: bool
    manage_members: bool
    archive_project: bool
    delete_project: bool


class ProjectAgentSelectionPolicyDropdownResponse(BaseModel):
    id: int
    key: str
    value: str
    description: str


class ProjectTeamMemberCapabilities(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    view_metadata: bool = False
    edit_metadata: bool = False
    manage_members: bool = False
    archive_project: bool = False
    delete_project: bool = False


class ProjectTeamMember(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    # Stored JSONB uses user_id; clients may send id or user_id on PUT.
    id: str = Field(validation_alias=AliasChoices("id", "userId", "user_id"))
    first_name: str = Field(validation_alias=AliasChoices("first_name", "firstName"))
    last_name: str = Field(validation_alias=AliasChoices("last_name", "lastName"))
    role: str
    role_id: Optional[str] = Field(default=None, validation_alias=AliasChoices("role_id", "roleId"))
    email: str = Field(validation_alias=AliasChoices("email", "email"))
    capabilities: Optional[ProjectTeamMemberCapabilities] = None


class ProjectTeamMemberDropdownResponse(ProjectTeamMember):
    pass


class ProjectUserDropdownResponse(BaseModel):
    id: str
    username: str | None = None
    email: str | None = None
    first_name: str | None = Field(default=None, alias="firstName")
    last_name: str | None = Field(default=None, alias="lastName")


class ProjectCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    chat_session_id: Optional[UUID] = Field(
        default=None,
        validation_alias=AliasChoices("chat_session_id", "chatSessionId"),
    )

    project_name: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("project_name", "projectName"),
    )
    client: Optional[str] = None
    industry: Optional[list[str]] = None
    team_members: list[ProjectTeamMember] = Field(
        default_factory=list,
        validation_alias=AliasChoices("team_members", "teamMembers"),
    )
    models: Optional[list[str]] = None
    agent_selection_policy: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "agent_selection_policy", "agentSelectionPolicy"
        ),
    )

    description: Optional[str] = None
    attachments: list[ProjectAttachmentCreateInput] = Field(default_factory=list)
    project_start_date: Optional[datetime] = None
    project_end_date: Optional[datetime] = None

    @field_validator("industry", mode="before")
    @classmethod
    def normalize_industry(
        cls, value: str | list[str] | None
    ) -> list[str] | None:
        return _normalize_string_list_field(value)

    @field_validator("models", mode="before")
    @classmethod
    def normalize_models(cls, value: str | list[str] | None) -> list[str] | None:
        return _normalize_string_list_field(value)


class ProjectUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    project_name: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("project_name", "projectName"),
    )
    client: Optional[str] = None
    industry: Optional[list[str]] = None
    team_members: Optional[list[ProjectTeamMember]] = Field(
        default=None,
        validation_alias=AliasChoices("team_members", "teamMembers"),
    )
    models: Optional[list[str]] = None
    agent_selection_policy: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices(
            "agent_selection_policy", "agentSelectionPolicy"
        ),
    )

    description: Optional[str] = None
    attachments: Optional[list[AttachmentMetadata]] = None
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

    @field_validator("industry", mode="before")
    @classmethod
    def normalize_industry(
        cls, value: str | list[str] | None
    ) -> list[str] | None:
        return _normalize_string_list_field(value)

    @field_validator("models", mode="before")
    @classmethod
    def normalize_models(cls, value: str | list[str] | None) -> list[str] | None:
        return _normalize_string_list_field(value)
