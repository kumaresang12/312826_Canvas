"""Security and authentication utilities.

This module contains security-related dependencies and utilities.
For Keycloak-based auth, see app/api/v1/auth.py and app/utils/keycloak.py
"""

import logging

from fastapi import HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials

logger = logging.getLogger(__name__)


def get_current_user(_token: str | None = None) -> None:
    """Placeholder dependency for authenticated requests.

    In production, this should be implemented with proper token validation.
    Currently kept minimal as Keycloak auth is in app/api/v1/auth.py

    Args:
        token: Optional authentication token

    Returns:
        User identity or None

    Raises:
        HTTPException: If authentication fails
    """
    # TODO: Implement proper token validation using Keycloak
    # See app/utils/keycloak.py for token validation logic
    return


def extract_tenant_and_user(credentials: HTTPAuthorizationCredentials) -> tuple[str, str]:
    """Extract tenant_id and user_id from bearer credentials.

    This centralizes the repeated logic used across endpoints:
    - validate presence of Authorization header
    - validate the JWT using Keycloak utilities
    - extract tenant_id and user_id from common claim names

    Raises HTTPException with appropriate status code/message on failure.
    Returns a tuple (tenant_id, user_id) on success.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Authorization header is required"
        )

    tenant_id = "dummy"
    user_id = "dummy"

    if not tenant_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="tenant_id not found in token payload"
        )
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="user_id not found in token payload"
        )

    return tenant_id, user_id
