"""
Users API Endpoints
"""

from datetime import datetime
from uuid import uuid4

import structlog
from fastapi import APIRouter, HTTPException, status

from reinvention_ai_canvas_backend.models.users import User, UserCreate

logger = structlog.get_logger(__name__)
router = APIRouter()


@router.get("/me", response_model=User)
async def get_current_user() -> User:
    """Get current authenticated user."""
    # In production, this would get the user from the JWT token
    return User(
        id="user-1",
        email="user@example.com",
        name="Demo User",
        avatar_url=None,
        created_at=datetime.utcnow(),
    )


@router.post("/register", response_model=User, status_code=status.HTTP_201_CREATED)
async def register_user(data: UserCreate) -> User:
    """Register a new user."""
    user = User(
        id=str(uuid4()),
        email=data.email,
        name=data.name,
        avatar_url=None,
        created_at=datetime.utcnow(),
    )

    logger.info("User registered", user_id=user.id, email=user.email)
    return user

