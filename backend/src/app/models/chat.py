from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class ChatSessionRequest(BaseModel):
    project_id: UUID


class ChatSessionResponse(BaseModel):
    chat_id: UUID
    project_id: UUID
    tenant_id: str
    user_id: str
    status: str
    memory_id: UUID | None = None
    created_at: datetime
    last_activity_at: datetime


class ChatSessionUpsertRequest(BaseModel):
    status: str | None = None
    memory_id: UUID | None = None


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
