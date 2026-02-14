"""Chat session endpoints."""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.models.chat import (
    ChatSessionGetResponse,
    ChatSessionResponse,
    ChatSessionUpsertRequest,
    ChatStreamRequest,
    ConversationHistoryResponse,
    ConversationMessage,
)
from app.services.chat_service import (
    get_chat_session,
    get_conversation_history,
    list_chat_sessions_for_user,
    log_conversation_message,
    stream_and_log_chat_completion,
    upsert_chat_session,
)

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.put(
    "/projects/{project_id}/chat-session",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def upsert_chat_session_handler(
    project_id: UUID,
    payload: ChatSessionUpsertRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Update or create a chat session for a project and user.

    Payload: { "status": "active" (optional), "memory_id": "<uuid>" (optional) }

    If a chat session exists for project_id + user_id, update status, memory_id,
    and last_activity_at. If none exists, create a new one.
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Upserting chat session for tenant=%s, user=%s, project=%s",
            tenant_id,
            user_id,
            project_id,
        )

        status = payload.status or "Active"
        memory_id_value = payload.memory_id

        # Update or create DB chat_session row
        row = upsert_chat_session(
            project_id=str(project_id),
            tenant_id=tenant_id,
            user_id=user_id,
            status=status,
            memory_id=str(memory_id_value) if memory_id_value else None,
        )
        logger.info(
            "Chat session upserted successfully: %s for project: %s",
            row.get("chat_id"),
            project_id,
        )

        # Return the inserted record as JSON
        return ChatSessionResponse(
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
        logger.error("Failed to upsert chat session: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session upsert failed: {exc!s}",
        ) from exc


@router.get(
    "/projects/{project_id}/chat-session",
    response_model=ChatSessionGetResponse,
    status_code=status.HTTP_200_OK,
)
async def get_chat_session_handler(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve an existing chat session by project_id and user_id.

    The user_id is extracted from the access token in the Authorization header.
    Returns 200 with found=True if chat session exists, found=False otherwise.

    Args:
        project_id: UUID of the project (from URL path)
        credentials: Authorization bearer token (extracts user_id)

    Returns:
        ChatSessionGetResponse with found flag and optional chat session details
    """
    try:
        # Extract user_id from access token
        _tenant_id, user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Retrieving chat session for project=%s, user=%s", project_id, user_id
        )

        # Retrieve chat_session from DB
        row = get_chat_session(str(project_id), user_id)

        if row is None:
            logger.info(
                "No chat session found for project=%s, user=%s", project_id, user_id
            )
            return ChatSessionGetResponse(data=None, found=False)

        logger.info(
            "Chat session retrieved successfully: %s for project: %s",
            row.get("chat_id"),
            project_id,
        )

        # Create ChatSessionResponse from row data
        chat_session = ChatSessionResponse(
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

        # Return the record with data and found=True
        return ChatSessionGetResponse(data=chat_session, found=True)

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
        logger.error("Failed to retrieve chat session: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session retrieval failed: {exc!s}",
        ) from exc


@router.get(
    "/projects/chat-sessions",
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
    "/projects/{project_id}/chat-sessions/{chat_session_id}/stream",
    status_code=status.HTTP_200_OK,
)
async def stream_chat_handler(
    project_id: UUID,
    chat_session_id: UUID,
    payload: ChatStreamRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Stream chat completions from Integration Hub.

    Accepts a message and streams back the AI response as server-sent events.
    The message is logged to conversation history as type "chatMessage", then
    sent to Integration Hub along with formatted conversation context.
    
    The assistant's response is streamed back to the client and logged with
    its type determined by the event types received (chatMessage or workflowJson).
    
    Each streamed event contains only 'type' and optional 'content' fields.

    Args:
        project_id: UUID of the project
        chat_session_id: UUID of the chat session
        payload: ChatStreamRequest with message field
        credentials: Authorization bearer token

    Returns:
        StreamingResponse with SSE events
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Streaming chat for tenant=%s, user=%s, message=%s",
            tenant_id,
            user_id,
            payload.message[:50],  # Log first 50 chars
        )

        # Log message to conversation history
        log_conversation_message(
            chat_id=chat_session_id,
            project_id=project_id,
            tenant_id=tenant_id,
            message=payload.message,
            raw_message=payload.message,
            role="User",
            message_type="chat_message",
        )

        # Stream from Integration Hub and log assistant response
        return StreamingResponse(
            stream_and_log_chat_completion(
                message=payload.message,
                chat_id=chat_session_id,
                project_id=project_id,
                tenant_id=tenant_id,
            ),
            media_type="text/event-stream",
        )

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error("Failed to stream chat: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat stream failed: {exc!s}",
        ) from exc


@router.get(
    "/projects/{project_id}/chat-sessions/{chat_session_id}/history",
    response_model=ConversationHistoryResponse,
    status_code=status.HTTP_200_OK,
)
async def get_chat_history_handler(
    project_id: UUID,
    chat_session_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve conversation history for a chat session.

    Returns all messages (user and assistant) for the given project and chat session,
    ordered by creation time.

    Args:
        project_id: UUID of the project (from URL path)
        chat_session_id: UUID of the chat session (from URL path)
        credentials: Authorization bearer token

    Returns:
        ConversationHistoryResponse with list of conversation messages
    """
    try:
        # Extract and validate access token
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Retrieving conversation history for project=%s, chat_session=%s",
            project_id,
            chat_session_id,
        )

        # Retrieve conversation history from DB
        messages_data = get_conversation_history(str(chat_session_id), str(project_id))
        logger.info(
            "Retrieved %d messages for chat_session=%s, project=%s",
            len(messages_data),
            chat_session_id,
            project_id,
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
 