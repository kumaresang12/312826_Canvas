"""Chat session endpoints."""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError
from app.core.security import extract_tenant_and_user
from app.models.chat import ChatSessionRequest, ChatSessionResponse
from app.services.chat_service import create_chat_session, get_chat_session

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/sessions",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Chat"],
)
async def create_chat_session_handler(
    req: ChatSessionRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a new chat session and persist it to Postgres.

    Payload: { "project_id": "<uuid>" }

    Token validation is shown commented below (to mimic project API comment style).
    For now tenant_id and user_id are populated with placeholder values until
    token validation is enabled.
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = extract_tenant_and_user(credentials)
        logger.info(
            f"Creating chat session for tenant={tenant_id}, user={user_id}, project={req.project_id}"
        )

        # Create DB chat_session row
        row = create_chat_session(str(req.project_id), tenant_id, user_id)
        logger.info(
            f"Chat session created successfully: {row.get('chat_id')} for project: {req.project_id}"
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
        logger.warning(f"Token validation failed: {e!s}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error(f"Failed to create chat session: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session creation failed: {exc!s}",
        ) from exc


@router.get(
    "/{project_id}",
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
        logger.info(f"Retrieving chat session for project={project_id}, user={user_id}")

        # Retrieve chat_session from DB
        row = get_chat_session(str(project_id), user_id)
        logger.info(
            f"Chat session retrieved successfully: {row.get('chat_id')} for project: {project_id}"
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
        logger.warning(f"Chat session not found: {e.message}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=e.message,
        ) from e

    except ValueError as e:
        logger.warning(f"Token validation failed: {e!s}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error(f"Failed to retrieve chat session: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session retrieval failed: {exc!s}",
        ) from exc
