from datetime import datetime

from pydantic import BaseModel


class ChatSessionRequest(BaseModel):
    tenant_id: str
    user_id: str
    context: str


class ChatSessionResponse(BaseModel):
    session_id: str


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
