from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.helpers.translation_helpers import validate_language_code


class ChatSessionRequest(BaseModel):
    project_id: UUID | None = None
    journey_ids: list[UUID] = Field(default_factory=list)
    created_from: str | None = None
    preferred_language: str | None = None

    @field_validator("preferred_language", mode="before")
    @classmethod
    def check_preferred_language(cls, v: str | None) -> str | None:
        return validate_language_code(v)

    @model_validator(mode="after")
    def validate_journey_ids_requires_project_id(self) -> "ChatSessionRequest":
        if self.journey_ids and self.project_id is None:
            raise ValueError("project_id is required when journey_ids are provided")
        return self


class ChatSessionResponse(BaseModel):
    chat_id: UUID
    project_id: UUID | None = None
    tenant_id: str
    user_id: str
    title: str | None = None
    status: str
    type: str = "standard-chat"
    created_from: str | None = None
    memory_id: UUID | None = None
    """Journey IDs linked to this chat, ordered by last_activity_at desc."""
    journey_ids: list[UUID] = Field(default_factory=list)
    """Execution status of the most recent linked journey."""
    journey_status: str | None = None
    """Per-step execution statuses from the latest journey draft flow_json."""
    journey_step_statuses: list[dict[str, Any]] = Field(default_factory=list)
    """Source type of the most recent linked journey (e.g., 'gitlab', 'minio')."""
    journey_source_type: str | None = None
    """Repository configuration of the most recent linked journey."""
    journey_repo_config: dict | None = None
    collaboration: list["ChatCollaborationInfo"] = Field(default_factory=list)
    """Template ID if this chat's backing journey belongs to a journey template."""
    template_id: str | None = None
    created_at: datetime
    last_activity_at: datetime


class ChatCollaborationInfo(BaseModel):
    collab_id: UUID
    step_id: UUID | None = None
    collab_status: str
    collab_role: str


class ChatSessionGetResponse(BaseModel):
    """Response model for GET chat session endpoint.

    Wrapped response with data (chat session entity) and found flag.
    Data is null if no chat session exists.
    """

    data: ChatSessionResponse | None = None
    found: bool


class ChatSessionUpdateRequest(BaseModel):
    project_id: UUID | None = None
    memory_id: UUID | None = None
    status: str | None = None


class ChatStreamRequest(BaseModel):
    """Request model for chat streaming."""

    model_config = ConfigDict(populate_by_name=True)

    message: str
    share_project_context: bool = False
    model: str | None = None
    ask_mode: bool = False
    version_id: UUID | None = None
    preferred_language: str | None = None
    # Set by the frontend when the user explicitly confirms a guardrails
    # context-switch confirmation card. When True the rails skip the
    # context-switch check for this turn and let the message through.
    guardrails_confirmed: bool = False
    # Optional flag — when True together with guardrails_confirmed, the
    # chat handler treats this turn as a context reset (prior conversation
    # history is excluded from downstream IH context for the turn).
    reset_context: bool = False
    # When set, guardrails checks this text instead of `message`.
    # Empty string "" means the message is system-generated (no user input) — skip guardrails.
    # None (default) means check `message` as usual.
    guardrails_message: str | None = None


class ChatSnapBackRequest(BaseModel):
    """Request body for the snap-back endpoint.

    Sent when the user dismisses a guardrails context-switch confirmation by
    choosing "Snap back" — the pivoting message is discarded but a system
    event is logged into ``conversation_history`` so the chat keeps a
    visible audit trail.
    """

    model_config = ConfigDict(populate_by_name=True)

    discarded_message: str = Field(..., description="The user message that triggered the context-switch warning.")
    rule: str | None = Field(default=None, description="Guardrails rule that fired (e.g. 'prompt_context_switch').")
    reason: str | None = Field(default=None, description="LLM-generated reason shown in the original confirmation card.")
    action: str | None = Field(default=None, description="Action taken: 'snap_back' (default) or 'new_project'.")

    @field_validator("preferred_language", mode="before")
    @classmethod
    def check_preferred_language(cls, v: str | None) -> str | None:
        return validate_language_code(v)


class ChatStreamEvent(BaseModel):
    """Chat stream event with filtered fields."""

    type: str
    content: str | None = None


class ConversationMessage(BaseModel):
    """Represents a single message in conversation history."""

    model_config = ConfigDict(populate_by_name=True)

    message_id: UUID
    chat_id: UUID
    project_id: UUID | None = None
    tenant_id: str
    user_id: str
    role: str
    content: str
    type: str
    source: str | None = None
    system_event: dict | None = None
    model_used: str | None = None
    token_count: int | None = None
    minio_bucket_name: str | None = None
    document_path: str | None = None
    mcp_ui: str | None = Field(default=None, alias="mcp-ui")
    time_taken_ms: int | None = None
    created_at: datetime
    chain_of_thought: list[dict[str, str]] | None = Field(default_factory=list)
    ask_mode: bool = False
    msg_seq: int | None = None
    version_id: UUID | None = None
    is_draft: bool = False
    version_tag: str | None = None


class ConversationHistoryResponse(BaseModel):
    """Response model for conversation history endpoint."""

    messages: list[ConversationMessage]
    boundary_message_id: str | None = None


class IntegrationHubRequest(BaseModel):
    """Request model for Integration Hub chat sessions."""

    tenant_id: str
    user_id: str
    context: str
    journey_id: str


class IntegrationHubResponse(BaseModel):
    """Response model from Integration Hub chat sessions."""

    session_id: str
    status: str
    expires_at: datetime


class ChatSessionTitleUpdateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)

