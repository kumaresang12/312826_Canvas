"""Keycloak admin service utilities."""

from __future__ import annotations

import logging
import time

import requests

from app.core.config import settings
from app.core.keycloak_config import (
    ADMIN_CLIENT_ID,
    ADMIN_CLIENT_SECRET,
    ADMIN_PASSWORD,
    ADMIN_USERNAME,
    KEYCLOAK_URL,
    REALM,
)
from app.models.project import ProjectUserDropdownResponse

logger = logging.getLogger(__name__)

_TOKEN_CACHE: dict[str, float | str | None] = {
    "access_token": None,
    "expires_at": 0,
}


class KeycloakAdminError(Exception):
    """Raised when Keycloak admin API interaction fails."""


def _response_error_context(response: requests.Response | None) -> str:
    """Return a client-safe error context string containing only the HTTP status code."""
    if response is None:
        return ""
    return f" (status={response.status_code})"


def _request_admin_token() -> tuple[str, int]:
    token_url = f"{KEYCLOAK_URL}/realms/{REALM}/protocol/openid-connect/token"

    if ADMIN_CLIENT_SECRET:
        payload = {
            "grant_type": "client_credentials",
            "client_id": ADMIN_CLIENT_ID,
            "client_secret": ADMIN_CLIENT_SECRET,
        }
    elif ADMIN_USERNAME and ADMIN_PASSWORD:
        payload = {
            "grant_type": "password",
            "client_id": ADMIN_CLIENT_ID,
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD,
        }
    else:
        raise KeycloakAdminError(
            "Keycloak admin credentials are missing. Configure KEYCLOAK_ADMIN_CLIENT_ID and "
            "KEYCLOAK_ADMIN_CLIENT_SECRET."
        )

    verify_ssl = getattr(settings, "keycloak_verify_ssl", True)
    try:
        response = requests.post(token_url, data=payload, timeout=15, verify=verify_ssl)
        response.raise_for_status()
    except requests.HTTPError as e:
        resp = getattr(e, "response", None)
        if resp is not None:
            body_text = (resp.text or "").strip()
            body_text = body_text.replace("\r", " ").replace("\n", " ")
            if len(body_text) > 300:
                body_text = f"{body_text[:300]}..."
            logger.error(
                "Failed to fetch Keycloak admin token: status=%s, body=%s",
                resp.status_code,
                body_text,
            )
        else:
            logger.error("Failed to fetch Keycloak admin token: %s", e)
        raise KeycloakAdminError("Unable to authenticate with Keycloak admin API") from e
    except requests.RequestException as e:
        logger.error("Failed to fetch Keycloak admin token: %s", e)
        raise KeycloakAdminError("Unable to authenticate with Keycloak admin API") from e

    token_payload = response.json()
    access_token = token_payload.get("access_token")
    expires_in = int(token_payload.get("expires_in", 60))

    if not access_token:
        raise KeycloakAdminError("Keycloak admin token response missing access_token")

    return access_token, expires_in


def _get_cached_admin_token() -> str:
    now = time.time()
    cached_token = _TOKEN_CACHE.get("access_token")
    expires_at = _TOKEN_CACHE.get("expires_at")

    if cached_token and isinstance(expires_at, (int, float)) and now < float(expires_at):
        return str(cached_token)

    access_token, expires_in = _request_admin_token()
    _TOKEN_CACHE["access_token"] = access_token
    _TOKEN_CACHE["expires_at"] = now + max(expires_in - 30, 30)
    return access_token


def _fetch_keycloak_users_page(
    admin_token: str,
    first: int,
    max_results: int,
    search: str | None = None,
) -> list[dict]:
    users_url = f"{KEYCLOAK_URL}/admin/realms/{REALM}/users"
    params: dict[str, str | int] = {
        "first": max(first, 0),
        "max": min(max(max_results, 1), 500),
        "briefRepresentation": "true",
    }
    if search and search.strip():
        params["search"] = search.strip()

    headers = {"Authorization": f"Bearer {admin_token}"}
    verify_ssl = getattr(settings, "keycloak_verify_ssl", True)

    try:
        response = requests.get(
            users_url,
            headers=headers,
            params=params,
            timeout=20,
            verify=verify_ssl,
        )
        if response.status_code in (401, 403):
            _TOKEN_CACHE["access_token"] = None
            _TOKEN_CACHE["expires_at"] = 0
            body_text = (response.text or "").strip()
            body_text = body_text.replace("\r", " ").replace("\n", " ")
            if len(body_text) > 300:
                body_text = f"{body_text[:300]}..."
            logger.error(
                "Keycloak admin API denied access: status=%s, body=%s",
                response.status_code,
                body_text,
            )
            raise KeycloakAdminError(
                "Keycloak admin API denied access. Ensure service account has realm-management view-users/query-users permissions."
            )
        response.raise_for_status()
    except requests.HTTPError as e:
        resp = getattr(e, "response", None)
        if resp is not None:
            body_text = (resp.text or "").strip()
            body_text = body_text.replace("\r", " ").replace("\n", " ")
            if len(body_text) > 300:
                body_text = f"{body_text[:300]}..."
            logger.error(
                "Failed to fetch users from Keycloak admin API: status=%s, body=%s",
                resp.status_code,
                body_text,
            )
        else:
            logger.error("Failed to fetch users from Keycloak admin API: %s", e)
        raise KeycloakAdminError("Unable to fetch users from Keycloak") from e
    except requests.RequestException as e:
        logger.error("Failed to fetch users from Keycloak admin API: %s", e)
        raise KeycloakAdminError("Unable to fetch users from Keycloak") from e

    users = response.json()
    if not isinstance(users, list):
        raise KeycloakAdminError("Unexpected response from Keycloak users API")
    return users


def list_keycloak_users(
    search: str | None = None,
    first: int = 0,
    max_results: int = 100,
) -> list[ProjectUserDropdownResponse]:
    admin_token = _get_cached_admin_token()
    users = _fetch_keycloak_users_page(
        admin_token=admin_token,
        first=first,
        max_results=max_results,
        search=search,
    )

    return [
        ProjectUserDropdownResponse(
            id=str(user.get("id", "")),
            username=user.get("username"),
            email=user.get("email"),
            firstName=user.get("firstName"),
            lastName=user.get("lastName"),
        )
        for user in users
        if user.get("id")
    ]


def get_user_roles_from_admin_api(user_id: str) -> set[str]:
    """Fetch a user's effective roles from Keycloak Admin API.

    Returns a normalised set of lowercase role names drawn from:
    - realm-level role mappings
    - every client's role mappings

    This is used as a fallback when the access token does not contain role
    claims (e.g. when the Keycloak client has no role-mapper configured).
    """
    try:
        admin_token = _get_cached_admin_token()
    except KeycloakAdminError:
        logger.warning("Could not obtain admin token for role lookup of user %s", user_id)
        return set()

    verify_ssl = getattr(settings, "keycloak_verify_ssl", True)
    headers = {"Authorization": f"Bearer {admin_token}"}
    roles: set[str] = set()

    # Use the combined role-mappings endpoint which returns both realm and client roles.
    # Response structure:
    #   { "realmMappings": [...], "clientMappings": { "<clientId>": { "mappings": [...] } } }
    mappings_url = f"{KEYCLOAK_URL}/admin/realms/{REALM}/users/{user_id}/role-mappings"
    try:
        resp = requests.get(mappings_url, headers=headers, timeout=10, verify=verify_ssl)
        if resp.status_code == 200:
            data = resp.json()

            # Realm roles
            for role in data.get("realmMappings") or []:
                name = role.get("name", "")
                if name and not name.startswith("default-roles"):
                    roles.add(name.strip().lower())

            # Client roles (each client entry has a "mappings" list)
            for _client_id, client_data in (data.get("clientMappings") or {}).items():
                for role in (client_data.get("mappings") or []):
                    name = role.get("name", "")
                    if name:
                        roles.add(name.strip().lower())
        else:
            logger.warning(
                "Role-mappings API returned %s for user %s", resp.status_code, user_id
            )
    except Exception as exc:
        logger.warning("Failed to fetch role mappings for user %s: %s", user_id, exc)

    logger.info("Admin API roles for user %s: %s", user_id, roles)
    return roles


def list_all_keycloak_users() -> list[ProjectUserDropdownResponse]:
    admin_token = _get_cached_admin_token()
    page_size = 500
    first = 0
    aggregated_users: list[dict] = []

    while True:
        page = _fetch_keycloak_users_page(
            admin_token=admin_token,
            first=first,
            max_results=page_size,
        )
        aggregated_users.extend(page)

        if len(page) < page_size:
            break
        first += page_size

    return [
        ProjectUserDropdownResponse(
            id=str(user.get("id", "")),
            username=user.get("username"),
            email=user.get("email"),
            firstName=user.get("firstName"),
            lastName=user.get("lastName"),
        )
        for user in aggregated_users
        if user.get("id")
    ]
