"""User Models."""

from datetime import datetime

from pydantic import BaseModel, EmailStr


class UserCreate(BaseModel):
    """Request model for creating a user."""

    email: EmailStr
    name: str
    password: str


class User(BaseModel):
    """User model."""

    id: str
    email: str
    name: str
    avatar_url: str | None = None
    created_at: datetime

