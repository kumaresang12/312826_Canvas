"""Chat session endpoints."""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.models.chat import ChatSessionRequest, ChatSessionResponse
from app.services.chat_service import mock_integration_hub_call
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/session",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Chat"],
)
async def create_chat_session(
    req: ChatSessionRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a new chat session.

    Validates JWT token and creates a session via Integration Hub.

    Args:
        req: Chat session request containing tenant_id, user_id, and context
        credentials: Bearer token from Authorization header

    Returns:
        Created session response with session_id

    Raises:
        HTTPException: If token validation fails or session creation fails
    """
    try:
        # Extract and validate access token
        if not credentials or not credentials.credentials:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Access token is required",
            )

        token = credentials.credentials.strip()

        # Validate JWT token and extract user_id and tenant_id
        decoded_payload = validate_access_token(token)
        logger.info(f"Token validated for user: {decoded_payload.get('sub')}")
        user_id = decoded_payload.get("sub", "")
        tenant_id = decoded_payload.get("tenant_id", "")

        # Generate a new journey_id
        journey_id = str(uuid.uuid4())

        # Call Integration Hub (currently mocked)
        # TODO: Replace with actual HTTP request when endpoint is available
        # POST to integrationHub/v1/afal/chat/sessions
        hub_response = mock_integration_hub_call(
            _tenant_id=tenant_id,
            _user_id=user_id,
            _context=req.context,
            _journey_id=journey_id,
            _access_token=token,
        )

        logger.info(
            f"Chat session created successfully: {hub_response.session_id} "
            f"for tenant: {tenant_id}, user: {user_id}"
        )

        # Return session_id to client
        return ChatSessionResponse(session_id=hub_response.session_id)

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
