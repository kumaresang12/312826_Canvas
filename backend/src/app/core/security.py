"""Security and authentication utilities.

This module contains security-related dependencies and utilities.
For Keycloak-based auth, see app/api/v1/auth.py and app/utils/keycloak.py
"""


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
