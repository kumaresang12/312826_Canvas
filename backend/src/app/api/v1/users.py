"""User management endpoints.

Endpoints:
- POST /v1/users           (header: Authorization Bearer <token>) -> creates or updates user from JWT token
- GET /v1/users            (header: Authorization Bearer <token>) -> retrieves all users for requesting tenant
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel import Session

from app.core.security import extract_roles_from_token_payload, extract_tenant_and_user
from app.db.engine import engine
from app.models.user import UserCreate, UserResponse
from app.services.user_service import UserService
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)

router = APIRouter()


def _extract_roles_from_payload(payload: dict) -> list[str]:
    """Extract roles from an already validated JWT token payload."""
    # Reuse centralized role extraction to avoid drift across endpoints.
    return sorted(extract_roles_from_token_payload(payload))


def _extract_tenant_and_user_from_payload(payload: dict) -> tuple[str, str]:
    """Extract tenant_id and user_id from token payload claims."""
    issuer = payload.get("iss", "")
    tenant_id = (
        payload.get("tenant_id")
        or payload.get("tenant")
        or payload.get("tid")
        or payload.get("realm")
        or (issuer.rstrip("/").split("/realms/")[-1] if "/realms/" in issuer else None)
    )
    user_id = payload.get("sub") or payload.get("user_id")

    if not tenant_id or not user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not extract tenant_id or user_id from token",
        )

    return str(tenant_id), str(user_id)


@router.post(
    "/",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create or update user from JWT token",
    description="Creates a new user or updates an existing user based on JWT token payload. "
                "Extracts user information from the token and stores it in the database.",
)
async def create_or_update_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> UserResponse:
    """Create or update a user from JWT token payload.
    
    This endpoint accepts a JWT token and extracts user information to either
    create a new user record or update an existing one.
    
    Args:
        credentials: Authorization header credentials
        
    Returns:
        UserResponse: Created or updated user data
        
    Raises:
        HTTPException: If token is invalid or user creation fails
    """
    if credentials is None or not credentials.credentials.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization token is required",
        )

    token = credentials.credentials.strip()

    try:
        # Validate token and extract payload
        payload = validate_access_token(token)
    except ValueError as e:
        logger.warning(f"Token validation failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token: {e}",
        ) from e

    # Use the same token payload for identity and profile extraction.
    tenant_id, user_id = _extract_tenant_and_user_from_payload(payload)

    # Extract user information from the already validated payload.
    roles = _extract_roles_from_payload(payload)

    user_data = UserCreate(
        user_id=user_id,
        tenant_id=tenant_id,
        name=payload.get("name"),
        email=payload.get("email"),
        preferred_username=payload.get("preferred_username"),
        given_name=payload.get("given_name"),
        family_name=payload.get("family_name"),
        roles=roles,
        email_verified=payload.get("email_verified", False),
        region=payload.get("region"),
    )

    # Create or update user in database
    try:
        with Session(engine) as session:
            user_service = UserService(session)
            user = user_service.create_or_update_user(user_data)

            return UserResponse(
                user_id=user.user_id,
                tenant_id=user.tenant_id,
                name=user.name,
                email=user.email,
                preferred_username=user.preferred_username,
                given_name=user.given_name,
                family_name=user.family_name,
                roles=user.roles,
                email_verified=user.email_verified,
                region=user.region,
                created_at=user.created_at,
                updated_at=user.updated_at,
            )
    except ValueError as e:
        logger.error(f"Failed to create/update user: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to create user: {str(e)}",
        ) from e
    except Exception as e:
        logger.error(f"Unexpected error creating user: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create user",
        ) from e


@router.get(
    "/",
    response_model=list[UserResponse],
    summary="Get all users for requesting tenant",
    description="Retrieves all users belonging to the requesting tenant from JWT token",
)
async def get_tenant_users(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> list[UserResponse]:
    """Get all users for the requesting tenant.
    
    Args:
        credentials: Authorization header credentials
        
    Returns:
        list[UserResponse]: Users for the tenant
        
    Raises:
        HTTPException: If not authorized or retrieval fails
    """
    try:
        tenant_id, _ = extract_tenant_and_user(credentials)
    except HTTPException as e:
        raise e

    try:
        with Session(engine) as session:
            user_service = UserService(session)
            users = user_service.get_all_users_by_tenant(tenant_id)

            return [
                UserResponse(
                    user_id=user.user_id,
                    tenant_id=user.tenant_id,
                    name=user.name,
                    email=user.email,
                    preferred_username=user.preferred_username,
                    given_name=user.given_name,
                    family_name=user.family_name,
                    roles=user.roles,
                    email_verified=user.email_verified,
                    region=user.region,
                    created_at=user.created_at,
                    updated_at=user.updated_at,
                )
                for user in users
            ]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error retrieving tenant users: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve users",
        ) from e


