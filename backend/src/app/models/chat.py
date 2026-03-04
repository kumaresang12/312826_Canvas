from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class ChatSessionRequest(BaseModel):
    project_id: UUID


class ChatSessionResponse(BaseModel):
    chat_id: UUID
    project_id: UUID | None = None
    tenant_id: str
    user_id: str
    title: str | None = None
    status: str
    memory_id: UUID | None = None
    """Primary journey (most recently active); backward compatible."""
    journey_id: UUID | None = None
    """All journey IDs linked to this chat, ordered by last_activity_at desc (primary first)."""
    journey_ids: list[UUID] = []
    created_at: datetime
    last_activity_at: datetime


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

    message: str


class ChatStreamEvent(BaseModel):
    """Chat stream event with filtered fields."""

    type: str
    content: str | None = None


class ConversationMessage(BaseModel):
    """Represents a single message in conversation history."""

    message_id: UUID
    chat_id: UUID
    project_id: UUID | None = None
    tenant_id: str
    user_id: str
    role: str
    content: str
    type: str
    system_event: dict | None = None
    model_used: str | None = None
    token_count: int | None = None
    created_at: datetime


class ConversationHistoryResponse(BaseModel):
    """Response model for conversation history endpoint."""

    messages: list[ConversationMessage]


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