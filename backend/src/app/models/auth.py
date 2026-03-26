"""Auth request and response models."""

from pydantic import BaseModel


class LoginRequest(BaseModel):
    """Login request with username and password."""

    username: str
    password: str


class TokenValidateRequest(BaseModel):
    """Token validation request."""

    token: str


class UserInfoResponse(BaseModel):
    """User info extracted from token."""

    name: str | None = None
    email: str | None = None
    user_id: str | None = None
    roles: list[str] = []


class ChatRequest(BaseModel):
    """Chat message request."""

    message: str
