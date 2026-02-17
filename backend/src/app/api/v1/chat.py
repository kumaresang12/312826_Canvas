"""Chat session endpoints."""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.models.chat import (
    ChatSessionPublicResponse,
    ChatStreamRequest,
    ConversationHistoryResponse,
    ConversationMessage,
)
from app.api.exceptions import DatabaseError
from app.services.chat_service import (
    get_chat_session_by_id,
    get_conversation_history,
    list_chat_sessions_for_user,
    log_conversation_message,
    stream_and_log_chat_completion,
    upsert_chat_session,
)
from app.services.project_service import create_project

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/playground/chat-session",
    response_model=ChatSessionPublicResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_playground_chat_session_handler(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a playground chat session. Returns only chat_id (no project_id)."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Creating playground chat session for tenant=%s, user=%s",
            tenant_id,
            user_id,
        )

        project_id = create_project(tenant_id)
        row = upsert_chat_session(
            project_id=str(project_id),
            tenant_id=tenant_id,
            user_id=user_id,
            status="Active",
            memory_id=None,
        )

        logger.info(
            "Playground chat session created: %s",
            row.get("chat_id"),
        )

        return ChatSessionPublicResponse(
            chat_id=row["chat_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            memory_id=row["memory_id"],
            created_at=row["created_at"],
            last_activity_at=row["last_activity_at"],
        )

    except HTTPException:
        raise
    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e
    except Exception as exc:
        logger.error("Failed to create playground chat session: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Playground chat session creation failed: {exc!s}",
        ) from exc


@router.get(
    "/chat-sessions/{chat_session_id}",
    response_model=ChatSessionPublicResponse,
    status_code=status.HTTP_200_OK,
)
async def get_chat_session_by_id_handler(
    chat_session_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve a chat session by chat_session_id. Response does not include project_id."""
    try:
        _tenant_id, user_id = extract_tenant_and_user(credentials)
        row = get_chat_session_by_id(str(chat_session_id), user_id)

        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        return ChatSessionPublicResponse(
            chat_id=row["chat_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            memory_id=row["memory_id"],
            created_at=row["created_at"],
            last_activity_at=row["last_activity_at"],
        )

    except HTTPException:
        raise
    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e
    except Exception as exc:
        logger.error("Failed to get chat session by id: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session retrieval failed: {exc!s}",
        ) from exc


@router.get(
    "/chat-sessions",
    response_model=list[ChatSessionResponse],
    status_code=status.HTTP_200_OK,
)
async def list_chat_sessions_handler(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return chat sessions for the authenticated tenant and user."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        logger.info(
            "Listing chat sessions for tenant=%s, user=%s", tenant_id, user_id
        )

        rows = list_chat_sessions_for_user(tenant_id=tenant_id, user_id=user_id)

        return [
            ChatSessionResponse(
                chat_id=row["chat_id"],
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                user_id=row["user_id"],
                title=row.get("title"),
                status=row["status"],
                memory_id=row["memory_id"],
                created_at=row["created_at"],
                last_activity_at=row["last_activity_at"],
            )
            for row in rows
        ]

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Failed to list chat sessions: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat sessions list failed: {exc!s}",
        ) from exc


@router.post(
    "/chat-sessions/{chat_session_id}/stream",
    status_code=status.HTTP_200_OK,
)
async def stream_chat_handler(
    chat_session_id: UUID,
    payload: ChatStreamRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Stream chat completions from Integration Hub.

    Uses only chat_session_id; project_id is resolved from the session.
    Accepts a message and streams back the AI response as server-sent events.
    """
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        row = get_chat_session_by_id(str(chat_session_id), user_id)
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )
        project_id = (
            UUID(row["project_id"])
            if isinstance(row["project_id"], str)
            else row["project_id"]
        )

        logger.info(
            "Streaming chat for tenant=%s, user=%s, message=%s",
            tenant_id,
            user_id,
            payload.message[:50],
        )

        try:
            log_conversation_message(
                chat_id=chat_session_id,
                project_id=project_id,
                tenant_id=tenant_id,
                message=payload.message,
                raw_message=payload.message,
                role="User",
                message_type="chat_message",
            )
        except (DatabaseError, Exception) as log_err:
            logger.warning(
                "Could not log user message to conversation_history (stream will continue): %s",
                log_err,
            )

        return StreamingResponse(
            stream_and_log_chat_completion(
                message=payload.message,
                chat_id=chat_session_id,
                project_id=project_id,
                tenant_id=tenant_id,
            ),
            media_type="text/event-stream",
        )

    except HTTPException:
        raise
    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e
    except Exception as exc:
        logger.error("Failed to stream chat: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                f"Chat stream failed: {exc!s}. "
                "Check backend logs. Common causes: missing conversation_history table (run migrations), "
                "invalid DB_URL, or Integration Hub unreachable (IH_URL, IH_TENANT_ID in .env)."
            ),
        ) from exc


@router.get(
    "/chat-sessions/{chat_session_id}/history",
    response_model=ConversationHistoryResponse,
    status_code=status.HTTP_200_OK,
)
async def get_chat_history_handler(
    chat_session_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve conversation history for a chat session. Uses only chat_session_id."""
    try:
        _tenant_id, user_id = extract_tenant_and_user(credentials)
        row = get_chat_session_by_id(str(chat_session_id), user_id)
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )
        project_id = row["project_id"]

        logger.info(
            "Retrieving conversation history for chat_session=%s",
            chat_session_id,
        )

        messages_data = get_conversation_history(str(chat_session_id), str(project_id))
        logger.info(
            "Retrieved %d messages for chat_session=%s",
            len(messages_data),
            chat_session_id,
        )

        # Convert to ConversationMessage objects
        messages = [
            ConversationMessage(
                message_id=msg["message_id"],
                chat_id=msg["chat_id"],
                project_id=msg["project_id"],
                tenant_id=msg["tenant_id"],
                role=msg["role"],
                content=msg["content"],
                type=msg["type"],
                model_used=msg["model_used"],
                token_count=msg["token_count"],
                created_at=msg["created_at"],
            )
            for msg in messages_data
        ]

        return ConversationHistoryResponse(messages=messages)

    except HTTPException:
        # Re-raise HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error("Failed to retrieve conversation history: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Conversation history retrieval failed: {exc!s}",
        ) from exc
 