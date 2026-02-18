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
    ChatSessionUpdateRequest,
    ChatStreamRequest,
    ConversationHistoryResponse,
    ConversationMessage,
)
from app.services.chat_service import (
    get_chat_sessions_for_user,
    get_chat_session_by_id,
    get_conversation_history,
    list_chat_sessions_for_user,
    log_conversation_message,
    stream_and_log_chat_completion,
    update_chat_session,
    create_chat_session,
)

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


def _require_tenant_and_user(
    credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
    """Extract tenant/user and ensure both are present."""
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


@router.post(
    "/",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_chat_session_handler(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a new chat session for a user.

    Creates a new chat session for the authenticated user with project_id initially set to NULL.
    No payload required.
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)
        logger.info(
            "Creating chat session for tenant=%s, user=%s",
            tenant_id,
            user_id,
        )

        # Create new DB chat_session row with project_id as NULL and default status
        row = create_chat_session(
            tenant_id=tenant_id,
            user_id=user_id,
            status="Active",
            memory_id=None,
        )
        logger.info(
            "Chat session created successfully: %s",
            row.get("chat_id"),
        )

        # Return the created record as JSON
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
        logger.error("Failed to create chat session: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session creation failed: {exc!s}",
        ) from exc


@router.put(
    "/{chat_id}",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def update_chat_session_handler(
    chat_id: UUID,
    payload: ChatSessionUpdateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Update an existing chat session.

    Updates specified fields (project_id, memory_id, status) of an existing chat session.
    At least one field must be provided in the payload.

    Args:
        chat_id: UUID of the chat session to update (from URL path)
        payload: Optional fields to update (project_id, memory_id, status)
        credentials: Authorization bearer token

    Returns:
        The updated ChatSessionResponse
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)
        logger.info(
            "Updating chat session %s for tenant=%s, user=%s",
            chat_id,
            tenant_id,
            user_id,
        )

        # Validate that at least one field is provided for update
        if payload.project_id is None and payload.memory_id is None and payload.status is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No fields provided for update. At least one field (project_id, memory_id, or status) must be provided.",
            )

        # Update DB chat_session row with provided fields
        row = update_chat_session(
            chat_id=str(chat_id),
            project_id=str(payload.project_id) if payload.project_id else None,
            memory_id=str(payload.memory_id) if payload.memory_id else None,
            status=payload.status,
        )
        logger.info(
            "Chat session updated successfully: %s",
            row.get("chat_id"),
        )

        # Return the updated record as JSON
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
        logger.error("Failed to update chat session: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session update failed: {exc!s}",
        ) from exc


@router.get(
    "/",
    status_code=status.HTTP_200_OK,
)
async def get_chat_session_handler(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve all chat sessions for the authenticated user.

    The user_id and tenant_id are extracted from the access token in the Authorization header.
    Returns a list of all chat sessions for the user and tenant.

    Args:
        credentials: Authorization bearer token (extracts user_id and tenant_id)

    Returns:
        List of ChatSessionResponse objects for the user
    """
    try:
        # Extract user_id and tenant_id from access token
        tenant_id, user_id = _require_tenant_and_user(credentials)
        logger.info(
            "Retrieving all chat sessions for tenant=%s, user=%s", tenant_id, user_id
        )

        # Retrieve all chat_sessions from DB for this user and tenant
        rows = get_chat_sessions_for_user(tenant_id, user_id)

        chat_sessions = [
            ChatSessionResponse(
                chat_id=row["chat_id"],
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                user_id=row["user_id"],
                status=row["status"],
                memory_id=row["memory_id"],
                created_at=row["created_at"],
                last_activity_at=row["last_activity_at"],
            )
            for row in rows
        ]

        logger.info(
            "Retrieved %d chat sessions for tenant=%s, user=%s",
            len(chat_sessions),
            tenant_id,
            user_id,
        )

        # Return the list of chat sessions
        return {"data": chat_sessions, "count": len(chat_sessions)}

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
    "/{chat_id}",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def get_chat_session_by_id_handler(
    chat_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve a single chat session by ID for the authenticated user.

    The user_id and tenant_id are extracted from the access token in the Authorization header.
    Validates that the chat session exists and belongs to the authenticated user.

    Args:
        chat_id: UUID of the chat session (from URL path)
        credentials: Authorization bearer token (extracts user_id and tenant_id)

    Returns:
        ChatSessionResponse object if found

    Raises:
        HTTPException: 404 if chat session not found or doesn't belong to user
        HTTPException: 401 if token validation fails
        HTTPException: 500 if retrieval fails
    """
    try:
        # Extract user_id and tenant_id from access token
        tenant_id, user_id = _require_tenant_and_user(credentials)
        logger.info(
            "Retrieving chat session %s for tenant=%s, user=%s",
            chat_id,
            tenant_id,
            user_id,
        )

        # Retrieve chat_session from DB for this specific ID, user, and tenant
        row = get_chat_session_by_id(str(chat_id), tenant_id, user_id)

        if not row:
            logger.warning(
                "Chat session %s not found for tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        logger.info(
            "Retrieved chat session %s for tenant=%s, user=%s",
            chat_id,
            tenant_id,
            user_id,
        )

        # Return the chat session
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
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
        logger.error("Failed to retrieve chat session: %s", exc)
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
    "/{chat_id}/stream",
    status_code=status.HTTP_200_OK,
)
async def stream_chat_handler(
    chat_id: UUID,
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
        chat_id: UUID of the chat session
        payload: ChatStreamRequest with message field
        credentials: Authorization bearer token

    Returns:
        StreamingResponse with SSE events
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)
        logger.info(
            "Streaming chat for tenant=%s, user=%s, chat_id=%s, message=%s",
            tenant_id,
            user_id,
            chat_id,
            payload.message[:50],  # Log first 50 chars
        )

        # Retrieve chat session to get project_id
        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        
        if not chat_session:
            logger.warning(
                "Chat session %s not found for tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )
        
        # Extract project_id from chat session (can be None)
        project_id = chat_session.get("project_id")

        # Log message to conversation history
        log_conversation_message(
            chat_id=chat_id,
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
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
            ),
            media_type="text/event-stream",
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
        logger.error("Failed to stream chat: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat stream failed: {exc!s}",
        ) from exc


@router.get(
    "/{chat_id}/history",
    response_model=ConversationHistoryResponse,
    status_code=status.HTTP_200_OK,
)
async def get_chat_history_handler(
    chat_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve conversation history for a chat session.

    Returns all messages (user and assistant) for the given chat session,
    ordered by creation time. User and tenant are validated from the access token.

    Args:
        chat_id: UUID of the chat session (from URL path)
        credentials: Authorization bearer token

    Returns:
        ConversationHistoryResponse with list of conversation messages
    """
    try:
        # Extract and validate access token
        tenant_id, _ = _require_tenant_and_user(credentials)
        logger.info(
            "Retrieving conversation history for chat_session=%s",
            chat_id,
        )

        # Retrieve conversation history from DB
        messages_data = get_conversation_history(str(chat_id), str(tenant_id))
        logger.info(
            "Retrieved %d messages for chat_session=%s",
            len(messages_data),
            chat_id,
        )

        # Convert to ConversationMessage objects
        messages = [
            ConversationMessage(
                message_id=msg["message_id"],
                chat_id=msg["chat_id"],
                project_id=msg["project_id"],
                tenant_id=msg["tenant_id"],
                user_id=msg["user_id"],
                role=msg["role"],
                content=msg["content"],
                type=msg["type"],
                system_event=msg["system_event"],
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
 