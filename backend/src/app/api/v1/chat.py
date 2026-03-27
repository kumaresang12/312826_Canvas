"""Chat session endpoints."""

import json
import logging
from uuid import UUID

from fastapi import APIRouter, Body, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError
from app.core.security import extract_tenant_and_user
from app.models.chat import (
    ChatSessionRequest,
    ChatSessionResponse,
    ChatSessionTitleUpdateRequest,
    ChatSessionUpdateRequest,
    ChatStreamRequest,
    ConversationHistoryResponse,
    ConversationMessage,
)
from app.services.chat_service import (
    delete_chat_session,
    get_chat_session_by_id,
    get_conversation_history,
    list_chat_sessions_for_user,
    log_conversation_message,
    rename_chat_session_title,
    stream_and_log_chat_completion,
    update_chat_session,
    create_chat_session,
    _is_first_message,
    _log_project_context_message,
    _format_message_with_project_context,
)
from app.services.project_service_new import get_project_context_for_ih
from app.services.audit_service import emit_audit_event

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
    "",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_chat_session_handler(
    payload: ChatSessionRequest | None = Body(default=None),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a new chat session for a user.

    Creates a new chat session for the authenticated user.
    Accepts an optional payload with project_id; when omitted or null, project_id remains NULL.
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Create new DB chat_session row with project_id as NULL and default status
        row = create_chat_session(
            tenant_id=tenant_id,
            user_id=user_id,
            status="Active",
            memory_id=None,
            project_id=str(payload.project_id) if payload and payload.project_id else None,
        )

        emit_audit_event(
            event_type="session.created",
            resource_type="chat_session",
            resource_id=str(row["chat_id"]),
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=row.get("project_id"),
            event_data={
                "session_context": "project_linked_on_create"
                if row.get("project_id")
                else "created"
            },
        )

        # Return the created record as JSON (new sessions have no journey links)
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            memory_id=row["memory_id"],
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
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

        # Validate that at least one field has a non-None value for update
        if all(value is None for value in (payload.project_id, payload.memory_id, payload.status)):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No fields provided for update. At least one field (project_id, memory_id, or status) must be provided.",
            )

        # Verify ownership before update to prevent unauthorized modification
        existing_chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not existing_chat_session:
            logger.warning(
                "Unauthorized update attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Update DB chat_session row with provided fields
        row = update_chat_session(
            chat_id=str(chat_id),
            project_id=str(payload.project_id) if payload.project_id else None,
            memory_id=str(payload.memory_id) if payload.memory_id else None,
            status=payload.status,
        )

        changed_fields = [
            field_name
            for field_name, field_value in {
                "project_id": payload.project_id,
                "memory_id": payload.memory_id,
                "status": payload.status,
            }.items()
            if field_value is not None
        ]

        emit_audit_event(
            event_type="session.updated",
            resource_type="chat_session",
            resource_id=str(chat_id),
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=row.get("project_id"),
            event_data={
                "session_context": "project_linked" if payload.project_id else "updated",
                "changed_fields": changed_fields,
            },
        )

        # Return the updated record as JSON
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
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
    "",
    status_code=status.HTTP_200_OK,
)
async def list_chat_sessions_handler(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return chat sessions for the authenticated tenant and user."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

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
                journey_ids=row.get("journey_ids", []),
                journey_status=row.get("journey_status"),
                journey_step_statuses=row.get("journey_step_statuses", []),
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


        # Return the chat session
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            memory_id=row["memory_id"],
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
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
    
    On first message in a project-scoped chat: project context is logged separately
    and included with the user message to IH with a separating marker.
    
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
        
        # Check if this is the first message in a project-scoped chat
        message_to_send = payload.message
        if project_id and _is_first_message(chat_id, tenant_id):
            logger.info(
                "First message detected in project-scoped chat %s, project_id=%s. "
                "Fetching and injecting project context.",
                chat_id,
                project_id,
            )
            
            # Fetch project context
            project_context = get_project_context_for_ih(project_id, tenant_id)
            
            if project_context:
                # Log project context as a special system message
                _log_project_context_message(
                    chat_id=chat_id,
                    project_id=project_id,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    project_context=project_context,
                )
                logger.debug(
                    "Logged project context for chat %s: %s",
                    chat_id,
                    json.dumps(project_context, default=str),
                )
                
                # Format message with project context for IH
                message_to_send = _format_message_with_project_context(
                    payload.message,
                    project_context,
                )
                logger.debug(
                    "Formatted message with project context for IH: %s",
                    message_to_send[:200],
                )

        # Log user message to conversation history
        user_message_id = log_conversation_message(
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            message=payload.message,
            raw_message=json.dumps({"message": payload.message, "project_id": str(project_id) if project_id else None}),
            role="User",
            message_type="chat_message",
        )

        # Stream from Integration Hub and log assistant response
        return StreamingResponse(
            stream_and_log_chat_completion(
                message=message_to_send,
                access_token=credentials.credentials,
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                user_message_id=user_message_id,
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
    response_model_by_alias=True,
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
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Verify ownership before fetching history
        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not chat_session:
            logger.warning(
                "Unauthorized history access attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Retrieve conversation history from DB
        messages_data = get_conversation_history(
            str(chat_id),
            str(tenant_id),
            user_id=user_id,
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
                source=msg["source"],
                system_event=msg["system_event"],
                model_used=msg["model_used"],
                token_count=msg["token_count"],
                minio_bucket_name=msg["minio_bucket_name"],
                document_path=msg["document_path"],
                mcp_ui=msg.get("mcp_ui"),
                time_taken_ms=msg.get("time_taken_ms"),
                created_at=msg["created_at"],
                chain_of_thought=msg.get("chain_of_thought", []),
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
 
@router.post("/{chat_id}/custom", status_code=status.HTTP_201_CREATED)
async def add_custom_message(
    chat_id: UUID,
    payload: ChatStreamRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Add a custom message to the conversation history.

    This endpoint allows adding a custom message (e.g., from a tool or system event)
    to the conversation history of a chat session. The message is logged with role "System"
    and type "custom_message". User and tenant are validated from the access token.

    Args:
        chat_id: UUID of the chat session (from URL path)
        payload: ChatStreamRequest with message field
        credentials: Authorization bearer token
    Returns:
        201 Created if the message was successfully logged
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Verify ownership before adding message
        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not chat_session:
            logger.warning(
                "Unauthorized custom message add attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Log custom message to conversation history
        log_conversation_message(
            chat_id=chat_id,
            project_id=chat_session.get("project_id"),
            tenant_id=tenant_id,
            user_id=user_id,
            message=payload.message,
            raw_message=payload.message,
            role="User",
            message_type="chat_message",
        )

        return {"status": True, "detail": "Custom message added to conversation history"}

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
        logger.error("Failed to add custom message: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Adding custom message failed: {exc!s}",
        ) from exc
    


@router.put(
    "/rename/{chat_id}",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def rename_chat_session_title_handler(    
    chat_id: UUID,
    payload: ChatSessionTitleUpdateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Update the title of an existing chat session.

    Updates the title of an existing chat session. The user must be authenticated and
    authorized to modify the chat session. The new title is provided in the request body.

    Args:
        chat_id: UUID of the chat session to update (from URL path)
        payload: ChatSessionTitleUpdateRequest with the new title
        credentials: Authorization bearer token"""

    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Strip whitespace (Pydantic already enforces min_length=1 and max_length=255)
        title = payload.title.strip()
        if not title:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Title cannot be empty.",
            )

        # Verify ownership before update to prevent unauthorized modification
        existing_chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not existing_chat_session:
            logger.warning(
                "Unauthorized title update attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Update DB chat_session row with new title
        row = rename_chat_session_title(
            chat_id=str(chat_id),
            title=title,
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
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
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
        logger.error("Failed to update chat session title: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session title update failed: {exc!s}",
        ) from exc

@router.delete(
    "/{chat_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_chat_session_handler(
    chat_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Soft-delete a chat session by ID for the authenticated user.

    Marks the chat session and its associated conversation messages as deleted
    without physically removing any records from the database.

    Args:
        chat_id: UUID of the chat session to delete (from URL path)
        credentials: Authorization bearer token

    Returns:
        204 No Content on success
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Verify the chat session exists and belongs to the authenticated user
        existing_chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not existing_chat_session:
            logger.warning(
                "Unauthorized delete attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Soft-delete the chat session and associated messages
        delete_chat_session(str(chat_id), tenant_id, user_id)

        return None

    except HTTPException:
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except DatabaseError as exc:
        logger.warning("Delete chat session failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found",
        ) from exc

    except Exception as exc:
        logger.error("Failed to delete chat session: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session deletion failed: {exc!s}",
        ) from exc