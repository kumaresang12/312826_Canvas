"""Security and authentication utilities.

This module contains security-related dependencies and utilities.
For Keycloak-based auth, see app/api/v1/auth.py and app/utils/keycloak.py
"""

import logging
from collections.abc import Iterable

from fastapi import HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)

# Maps Keycloak built-in/system role names to the application role names
# used in require_any_role() calls.  Add entries here whenever a Keycloak
# role should be treated as equivalent to an application-level role.
_KEYCLOAK_ROLE_ALIASES: dict[str, str] = {
    "realm-admin": "admin",
    "manage-users": "manager",
}


def _normalize_roles(raw_roles: object) -> set[str]:
    if isinstance(raw_roles, str):
        cleaned = raw_roles.strip().lower()
        return {cleaned} if cleaned else set()

    if isinstance(raw_roles, Iterable):
        normalized: set[str] = set()
        for role in raw_roles:
            if isinstance(role, str) and role.strip():
                normalized.add(role.strip().lower())
        return normalized

    return set()


def extract_roles_from_token_payload(payload: dict) -> set[str]:
    roles = set()

    roles.update(_normalize_roles(payload.get("roles")))

    realm_access = payload.get("realm_access")
    if isinstance(realm_access, dict):
        roles.update(_normalize_roles(realm_access.get("roles")))

    resource_access = payload.get("resource_access")
    if isinstance(resource_access, dict):
        for client_access in resource_access.values():
            if isinstance(client_access, dict):
                roles.update(_normalize_roles(client_access.get("roles")))

    return roles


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


def extract_tenant_and_user(
    credentials: HTTPAuthorizationCredentials | None,
) -> tuple[str, str | None]:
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
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header is required",
        )

    token = credentials.credentials.strip()

    try:
        payload = validate_access_token(token)
    except ValueError as e:
        logger.warning(f"Token validation failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid access token: {e}",
        ) from e

    issuer = payload.get("iss", "")

    tenant_id = (
        payload.get("tenant_id")
        or payload.get("tenant")
        or payload.get("tid")
        or payload.get("realm")  # Keycloak often includes realm
        or (issuer.rstrip("/").split("/realms/")[-1] if "/realms/" in issuer else None)
    )

    user_id = payload.get("sub") or payload.get("user_id") or payload.get("uid")

    if not tenant_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="tenant_id not found in token payload",
        )
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="user_id not found in token payload",
        )

    return tenant_id, user_id


def require_any_role(
    credentials: HTTPAuthorizationCredentials | None,
    allowed_roles: set[str],
) -> tuple[str, str | None]:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header is required",
        )

    token = credentials.credentials.strip()

    try:
        payload = validate_access_token(token)
    except ValueError as e:
        logger.warning(f"Token validation failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid access token: {e}",
        ) from e

    issuer = payload.get("iss", "")
    tenant_id = (
        payload.get("tenant_id")
        or payload.get("tenant")
        or payload.get("tid")
        or payload.get("realm")
        or (issuer.rstrip("/").split("/realms/")[-1] if "/realms/" in issuer else None)
    )
    user_id = payload.get("sub") or payload.get("user_id") or payload.get("uid")

    if not tenant_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="tenant_id not found in token payload",
        )
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="user_id not found in token payload",
        )

    token_roles = extract_roles_from_token_payload(payload)
    normalized_allowed_roles = {role.strip().lower() for role in allowed_roles if role and role.strip()}

    logger.info("Token roles: %s", token_roles)
    logger.info("Token payload keys: %s", list(payload.keys()))

    effective_roles = token_roles

    # If the token contains no roles (mapper not configured in Keycloak),
    # fall back to the Keycloak Admin API to look up the user's actual roles.
    if not token_roles:
        logger.info(
            "No roles in token for user %s — falling back to Keycloak Admin API role lookup",
            user_id,
        )
        try:
            from app.services.keycloak_admin_service import get_user_roles_from_admin_api  # noqa: PLC0415
            effective_roles = get_user_roles_from_admin_api(str(user_id))
        except Exception as exc:  # pragma: no cover
            logger.warning("Admin API role lookup failed: %s", exc)
            effective_roles = set()

    # Apply alias mapping so Keycloak system roles are treated as app roles.
    effective_roles = {_KEYCLOAK_ROLE_ALIASES.get(r, r) for r in effective_roles}
    logger.info("Effective roles after alias mapping: %s", effective_roles)

    if not effective_roles.intersection(normalized_allowed_roles):
        logger.info(
            "Access denied - required roles %s not in effective roles %s",
            normalized_allowed_roles,
            effective_roles,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions to list Keycloak users",
        )

    return tenant_id, user_id
