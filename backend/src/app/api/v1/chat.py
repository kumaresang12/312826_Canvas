"""Chat session endpoints."""

import logging

from fastapi import APIRouter, status

from app.models.chat import ChatSessionRequest, ChatSessionResponse
from app.services.chat_service import create_session

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post(
    "/sessions",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Chat"],
)
async def create_chat_session(req: ChatSessionRequest):
    """Create a new chat session.

    Args:
        req: Chat session request containing optional user_id

    Returns:
        Created session response with session_id

    Note:
        Service logic not yet implemented (placeholder)
    """
    try:
        result = create_session(req)
        logger.info(f"Chat session created: {result}")
        return ChatSessionResponse(session_id=None)
    except Exception as exc:
        logger.error(f"Failed to create chat session: {exc}")
        raise
