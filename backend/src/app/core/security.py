"""Security and authentication utilities.

This module contains security-related dependencies and utilities.
For Keycloak-based auth, see app/api/v1/auth.py and app/utils/keycloak.py
"""

import logging
import os
from collections.abc import Iterable

import requests
from fastapi import HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from app.utils.keycloak import validate_access_token

from app.core.config import settings

logger = logging.getLogger(__name__)

_BYPASS_TENANT = "local"
_BYPASS_USER = "local-dev-user"
_BYPASS_NAME = "Local Dev User"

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
    if settings.bypass_auth:
        return _BYPASS_TENANT, _BYPASS_USER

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


async def extract_tenant_and_user_from_cookie_or_bearer(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = None,
) -> tuple[str, str]:
    """Extract tenant_id and user_id preferring BFF session cookie.

    Resolution order:
    1) request.state.auth_session (set by BFF middleware when available)
    2) session cookie via BFF session store lookup
    3) optional Authorization: Bearer fallback for compatibility
    """
    if settings.bypass_auth:
        return _BYPASS_TENANT, _BYPASS_USER

    session = getattr(request.state, "auth_session", None)

    if session and getattr(session, "user", None):
        tenant_id = getattr(session.user, "tenant", None)
        user_id = getattr(session.user, "sub", None)
        if tenant_id and user_id:
            return str(tenant_id), str(user_id)

    # Lazy import to avoid introducing an import cycle at module load time.
    from app.services.bff_auth import load_session  # noqa: PLC0415

    loaded_session = await load_session(request)
    if loaded_session and loaded_session.user:
        tenant_id = loaded_session.user.tenant
        user_id = loaded_session.user.sub
        if tenant_id and user_id:
            return str(tenant_id), str(user_id)

    if credentials:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="user_id not found in token payload",
            )
        return str(tenant_id), str(user_id)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required: missing session cookie or bearer token",
    )

    
def extract_tenant_user_and_info(
    credentials: HTTPAuthorizationCredentials | None,
) -> tuple[str, str, str]:
    """Extract tenant_id, user_id, and actor display name from bearer credentials."""
    if settings.bypass_auth:
        return _BYPASS_TENANT, _BYPASS_USER, _BYPASS_NAME

    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header is required",
        )

    token = credentials.credentials.strip()

    try:
        payload = validate_access_token(token)
    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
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

    given_name = str(payload.get("given_name") or "").strip()
    family_name = str(payload.get("family_name") or "").strip()
    preferred_username = str(payload.get("preferred_username") or "").strip()
    full_name = str(payload.get("name") or "").strip()

    actor_name = (
        full_name
        or f"{given_name} {family_name}".strip()
        or preferred_username
        or str(user_id)
    )

    return str(tenant_id), str(user_id), actor_name



def require_any_role(
    credentials: HTTPAuthorizationCredentials | None,
    allowed_roles: set[str],
) -> tuple[str, str | None]:
    if settings.bypass_auth:
        return _BYPASS_TENANT, _BYPASS_USER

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


async def require_any_role_from_cookie_or_bearer(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
    allowed_roles: set[str],
) -> tuple[str, str]:
    """Authorize a request using BFF session cookie or bearer token roles."""
    if settings.bypass_auth:
        return _BYPASS_TENANT, _BYPASS_USER

    normalized_allowed_roles = {
        role.strip().lower() for role in allowed_roles if role and role.strip()
    }

    # Prefer BFF session when available.
    session = getattr(request.state, "auth_session", None)

    if not session:
        from app.services.bff_auth import load_session  # noqa: PLC0415

        session = await load_session(request)

    if session and getattr(session, "user", None):
        tenant_id = str(getattr(session.user, "tenant", "") or "")
        user_id = str(getattr(session.user, "sub", "") or "")
        if tenant_id and user_id:
            session_roles = {
                str(role).strip().lower()
                for role in getattr(session.user, "roles", [])
                if str(role).strip()
            }

            if not session_roles:
                logger.info(
                    "No roles in BFF session for user %s — falling back to Keycloak Admin API role lookup",
                    user_id,
                )
                try:
                    from app.services.keycloak_admin_service import get_user_roles_from_admin_api  # noqa: PLC0415

                    session_roles = {
                        str(role).strip().lower()
                        for role in get_user_roles_from_admin_api(user_id)
                        if str(role).strip()
                    }
                except Exception as exc:  # pragma: no cover
                    logger.warning("Admin API role lookup failed: %s", exc)
                    session_roles = set()

            effective_roles = {_KEYCLOAK_ROLE_ALIASES.get(r, r) for r in session_roles}
            if effective_roles.intersection(normalized_allowed_roles):
                return tenant_id, user_id

            logger.info(
                "Access denied - required roles %s not in effective roles %s",
                normalized_allowed_roles,
                effective_roles,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )

    # Fallback to bearer token authorization.
    tenant_id, user_id = require_any_role(credentials, allowed_roles)
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="user_id not found in token payload",
        )
    return str(tenant_id), str(user_id)


def exchange_token_for_audience(
    access_token: str,
    audience_key: str,
    x_api_key: str | None = None,
) -> str:
    """Exchange access token for a new token with specified audience.

    Performs Keycloak token exchange to retrieve a new access token
    with the specified audience (EM for Enterprise Memory or IH for Integration Hub).

    Args:
        access_token: The current access token to exchange
        audience_key: Target audience key - either 'EM' or 'IH'

    Returns:
        New access token with specified audience

    Raises:
        ValueError: If audience_key is not 'EM' or 'IH'
        HTTPException: If token exchange fails
    """
    if settings.bypass_auth:
        return access_token

    # Validate audience key
    if audience_key not in ("EM", "IH"):
        raise ValueError(f"Invalid audience_key: {audience_key}. Must be 'EM' or 'IH'")

    # Map audience key to environment variable name
    audience_map = {
        "EM": os.getenv("EM_AUDIENCE", ""),
        "IH": os.getenv("IH_AUDIENCE", ""),
    }

    target_audience = audience_map.get(audience_key)
    if not target_audience:
        raise ValueError(f"Audience value not configured for {audience_key}_AUDIENCE")

    # Get Keycloak configuration from environment
    keycloak_url = os.getenv("KEYCLOAK_URL", "")
    keycloak_realm = os.getenv("KEYCLOAK_REALM", "")
    client_id = os.getenv("KEYCLOAK_CLIENT_ID", "")
    client_secret = os.getenv("KEYCLOAK_CLIENT_SECRET", "")

    if not all([keycloak_url, keycloak_realm, client_id, client_secret]):
        logger.error("Missing Keycloak configuration in environment variables")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Keycloak configuration is missing",
        )

    # Construct token exchange endpoint URL
    token_url = (
        f"{keycloak_url.rstrip('/')}/realms/{keycloak_realm}/protocol/openid-connect/token"
    )

    # Prepare token exchange request data
    token_exchange_data = {
        "client_id": client_id,
        "client_secret": client_secret,
        "subject_token": access_token,
        "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "scope": "openid roles",
        "audience": target_audience,
        "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
    }

    request_headers = {"content-type": "application/x-www-form-urlencoded"}
    if x_api_key:
        request_headers["x-api-key"] = x_api_key

    try:
        response = requests.post(
            token_url,
            data=token_exchange_data,
            headers=request_headers,
            timeout=10,
        )
        response.raise_for_status()
    except requests.exceptions.RequestException as e:
        error_detail: object = f"Failed to exchange token for {audience_key} audience"
        response_status = status.HTTP_401_UNAUTHORIZED
        if hasattr(e, "response") and e.response is not None:
            response_status = e.response.status_code or response_status
            try:
                error_detail = e.response.json()
            except ValueError:
                error_detail = e.response.text or str(e)

        logger.error("Token exchange failed for audience %s: %s", audience_key, error_detail)
        raise HTTPException(
            status_code=response_status,
            detail=error_detail,
        ) from e

    try:
        response_data = response.json()
        new_token = response_data.get("access_token")

        if not new_token:
            logger.error(
                f"No access_token in token exchange response for {audience_key}"
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token exchange did not return an access token",
            )

        logger.info(f"Successfully exchanged token for {audience_key} audience")
        return new_token

    except ValueError as e:
        logger.error(f"Failed to parse token exchange response: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Invalid response from token exchange endpoint",
        ) from e
