"""Chat session endpoints."""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError
from app.core.security import extract_tenant_and_user
from app.models.chat import ChatSessionResponse, ChatSessionUpsertRequest
from app.services.chat_service import get_chat_session, upsert_chat_session

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.put(
    "/projects/{project_id}/chat-session",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
    tags=["Chat"],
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

        status_value = payload.status or "Active"
        memory_id_value = payload.memory_id

        # Update or create DB chat_session row
        row = upsert_chat_session(
            project_id=str(project_id),
            tenant_id=tenant_id,
            user_id=user_id,
            status=status_value,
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
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
    tags=["Chat"],
)
async def get_chat_session_handler(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve an existing chat session by project_id and user_id.

    The user_id is extracted from the access token in the Authorization header.
    There must be only one chat_session entity for a given project_id and user_id combination.

    Args:
        project_id: UUID of the project (from URL path)
        credentials: Authorization bearer token (extracts user_id)

    Returns:
        ChatSessionResponse with the chat session details
    """
    try:
        # Extract user_id from access token
        _tenant_id, user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Retrieving chat session for project=%s, user=%s", project_id, user_id
        )

        # Retrieve chat_session from DB
        row = get_chat_session(str(project_id), user_id)
        logger.info(
            "Chat session retrieved successfully: %s for project: %s",
            row.get("chat_id"),
            project_id,
        )

        # Return the record as JSON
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

    except DatabaseError as e:
        logger.warning("Chat session not found: %s", e.message)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=e.message,
        ) from e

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
