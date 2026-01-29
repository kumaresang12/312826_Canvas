"""Auth endpoints (login, token validation) for testing authentication."""

import logging

import requests
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.keycloak_config import CLIENT_ID, CLIENT_SECRET, KEYCLOAK_URL, REALM
from app.models.auth import ChatRequest, LoginRequest, TokenValidateRequest
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)

# Note: This tag indicates these endpoints are for testing/development purposes
router = APIRouter(prefix="/auth", tags=["Auth"])

security = HTTPBearer()


@router.post("/login")
def login(payload: LoginRequest):
    """Login with username and password (Keycloak).

    **Testing Purpose Only**: Use this to obtain access tokens for testing other endpoints.
    """
    url = f"{KEYCLOAK_URL}/realms/{REALM}/protocol/openid-connect/token"

    data = {
        "grant_type": "password",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "username": payload.username,
        "password": payload.password,
    }

    try:
        response = requests.post(url, data=data, timeout=10)

        if response.status_code != 200:
            logger.error(f"Login failed: {response.json()}")
            raise HTTPException(
                status_code=response.status_code,
                detail=response.json(),
            )

        result = response.json()
        logger.info(f"Login successful for user: {payload.username}")
        return result

    except requests.RequestException as e:
        logger.error(f"Connection error during login: {e!s}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Keycloak service unavailable: {e!s}",
        ) from e


@router.post("/validate-token")
def validate_token(payload: TokenValidateRequest):
    """Validate a JWT token without authentication requirement.

    **Testing Purpose Only**: Use this to verify token validity independently.
    """
    try:
        # Input validation
        if not payload or not payload.token:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="Token field is required"
            )

        decoded_payload = validate_access_token(payload.token)

        logger.info(f"Token validation successful for user: {decoded_payload.get('sub')}")
        return {"valid": True, "payload": decoded_payload, "message": "Token is valid"}

    except ValueError as e:
        logger.warning(f"Token validation failed: {e!s}")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except Exception as e:
        logger.error(f"Unexpected error in validate_token: {e!s}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Token validation failed: {e!s}",
        ) from e


@router.post("/chat")
def chat(chat_request: ChatRequest, credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Chat endpoint that validates bearer token (Bearer <token>).

    **Testing Purpose Only**: Demonstrates token validation in a protected endpoint.
    Requires Authorization header: `Bearer <access_token>`
    """
    try:
        # Input validation
        if not chat_request or not chat_request.message:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="Message field is required"
            )

        if not credentials or not credentials.credentials:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Access token is required"
            )

        token = credentials.credentials.strip()

        # Validate token
        try:
            decoded_payload = validate_access_token(token)
        except ValueError as e:
            logger.warning(f"Token validation failed in chat: {e!s}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail=f"Authorization failed: {e!s}"
            ) from e

        # Extract user info safely
        try:
            user_name = decoded_payload.get(
                "name", decoded_payload.get("preferred_username", "User")
            )
            user_email = decoded_payload.get("email", "")
            user_roles = decoded_payload.get("realm_access", {}).get("roles", [])
        except Exception as e:
            logger.error(f"Error extracting user info: {e!s}")
            user_name = "User"
            user_email = ""
            user_roles = []

        # Build response
        response = {
            "status": "success",
            "message": "Authorization successful! You can access the chat feature.",
            "chat_response": f"Hi {user_name}! You said: '{chat_request.message}'. Your authentication is working perfectly.",
            "user_profile": {
                "name": user_name,
                "email": user_email,
                "verified_roles": user_roles,
                "user_id": decoded_payload.get("sub", ""),
                "session_id": decoded_payload.get("session_state", ""),
            },
            "token_info": {
                "issued_at": decoded_payload.get("iat"),
                "expires_at": decoded_payload.get("exp"),
                "issuer": decoded_payload.get("iss"),
                "token_type": decoded_payload.get("typ"),
            },
            "authorization_check": {
                "token_valid": True,
                "roles_verified": False,  # No role checking performed
                "access_granted": True,
            },
        }

        logger.info(f"Chat request successful for user: {decoded_payload.get('sub')}")
        return response

    except HTTPException:
        # Re-raise HTTPException as-is
        raise

    except Exception as e:
        logger.error(f"Unexpected error in chat endpoint: {e!s}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Chat service error: {e!s}"
        ) from e
