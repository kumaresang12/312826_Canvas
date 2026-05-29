"""User request and response models."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class UserBase(BaseModel):
    """Base user model with common fields."""

    user_id: str
    tenant_id: str
    name: Optional[str] = None
    email: Optional[str] = None
    preferred_username: Optional[str] = None
    given_name: Optional[str] = None
    family_name: Optional[str] = None
    roles: list[str] = []
    email_verified: bool = False
    region: Optional[str] = None
    display_name: Optional[str] = None


class UserCreate(UserBase):
    """User creation request model."""

    pass


class UserResponse(UserBase):
    """User response model with timestamps."""

    created_at: datetime
    updated_at: datetime

