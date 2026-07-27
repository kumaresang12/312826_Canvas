from __future__ import annotations

from dataclasses import dataclass
from typing import Final
from urllib.parse import quote

import httpx
from fastapi import HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials

from app.core.config import settings
from app.services.opa_policy_engine import OpaDecision, _build_opa_decision_url, _parse_opa_decision_response
from app.utils.keycloak import validate_access_token


PROJECT_OWNER_ROLE_ID: Final[str] = "c2000000-0000-4000-8000-000000000001"
PROJECT_EDITOR_ROLE_ID: Final[str] = "c2000000-0000-4000-8000-000000000002"
PROJECT_MEMBER_ROLE_ID: Final[str] = "c2000000-0000-4000-8000-000000000003"

WORKSPACE_ID_HEADER: Final[str] = "X-Canvas-Workspace-Id"

_ROLE_ID_TO_NAME: Final[dict[str, str]] = {
    PROJECT_OWNER_ROLE_ID: "owner",
    PROJECT_EDITOR_ROLE_ID: "editor",
    PROJECT_MEMBER_ROLE_ID: "member",
}

_LEGACY_SCOPE_ALIASES: Final[dict[str, frozenset[str]]] = {
    "project.archive": frozenset({"project.archive"}),
    "project.archived": frozenset({"project.archive"}),
    "project.metadata.view": frozenset({"project.metadata.view"}),
    "project.v": frozenset({"project.metadata.view"}),
    "project.metadata.edit": frozenset({"project.metadata.edit"}),
    "project.e": frozenset({"project.metadata.edit"}),
    "project.member.manage": frozenset({"project.member.manage"}),
    "project.manage": frozenset({"project.member.manage"}),
    "project.delete": frozenset({"project.delete"}),
    "project.d": frozenset({"project.delete"}),
    "project.session.create": frozenset({"project.session.create"}),
    "project.journey.create": frozenset({"project.journey.create"}),
    "project.c": frozenset({"project.session.create", "project.journey.create"}),
    "project.journey.view_all": frozenset({"project.journey.view_all"}),
    "project.session.view_all": frozenset({"project.session.view_all"}),
    "project.view_all": frozenset({"project.journey.view_all", "project.session.view_all"}),
}


@dataclass(frozen=True)
class WorkspaceAccess:
    workspace_id: str
    user_email: str
    role_id: str | None
    role_name: str | None
    scopes: list[str]
    allowed_actions: frozenset[str]
    source: str


@dataclass(frozen=True)
class WorkspaceIdentityContext:
    tenant_id: str
    user_id: str
    user_email: str
    access_token: str
    jwt_claims: dict


def project_role_name_for_role_id(role_id: str | None) -> str | None:
    if role_id is None:
        return None
    return _ROLE_ID_TO_NAME.get(str(role_id).strip())


def allowed_actions_for_role_id(role_id: str | None) -> frozenset[str]:
    del role_id
    return frozenset()


def _pick_primary_role_id(payload: object) -> str | None:
    if not isinstance(payload, dict):
        return None
    user_roles = payload.get("user_roles")
    if not isinstance(user_roles, list):
        return None
    for user_role in user_roles:
        if not isinstance(user_role, dict):
            continue
        role_id = user_role.get("role_id")
        role_id_text = str(role_id or "").strip()
        if role_id_text in _ROLE_ID_TO_NAME:
            return role_id_text
    return None


def _extract_construct_scopes(payload: object) -> list[str]:
    if not isinstance(payload, dict):
        return []
    scopes = payload.get("scopes")
    if not isinstance(scopes, dict):
        return []
    construct_scopes = scopes.get("construct")
    if not isinstance(construct_scopes, list):
        return []
    return sorted({str(scope).strip() for scope in construct_scopes if str(scope).strip()})


def _normalize_scope_action(scope: object) -> frozenset[str]:
    if scope is None:
        return frozenset()
    normalized = str(scope).strip().lower()
    if not normalized:
        return frozenset()
    if normalized in _LEGACY_SCOPE_ALIASES:
        return _LEGACY_SCOPE_ALIASES[normalized]
    return frozenset({normalized})


def normalize_construct_actions(scopes: list[str] | None) -> frozenset[str]:
    if not scopes:
        return frozenset()
    actions: set[str] = set()
    for scope in scopes:
        actions.update(_normalize_scope_action(scope))
    return frozenset(sorted(actions))


def _extract_tenant_id_from_claims(payload: dict) -> str | None:
    issuer = str(payload.get("iss") or "")
    tenant_id = (
        payload.get("tenant_id")
        or payload.get("tenant")
        or payload.get("tid")
        or payload.get("realm")
        or (issuer.rstrip("/").split("/realms/")[-1] if "/realms/" in issuer else None)
    )
    if tenant_id is None:
        return None
    tenant_id_text = str(tenant_id).strip()
    return tenant_id_text or None


def extract_workspace_identity_context(
    credentials: HTTPAuthorizationCredentials | None,
) -> WorkspaceIdentityContext:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header is required",
        )

    access_token = credentials.credentials.strip()
    try:
        jwt_claims = validate_access_token(access_token)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid access token: {exc}",
        ) from exc

    tenant_id = _extract_tenant_id_from_claims(jwt_claims)
    user_id = str(jwt_claims.get("sub") or jwt_claims.get("user_id") or jwt_claims.get("uid") or "").strip()
    user_email = str(jwt_claims.get("email") or jwt_claims.get("preferred_username") or "").strip().lower()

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
    if not user_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="user email not found in token payload",
        )

    return WorkspaceIdentityContext(
        tenant_id=tenant_id,
        user_id=user_id,
        user_email=user_email,
        access_token=access_token,
        jwt_claims=jwt_claims,
    )


def _workspace_access_url(workspace_id: str, user_email: str) -> str:
    base = settings.control_plane_api_url.strip().rstrip("/")
    if not base:
        raise RuntimeError("CONTROL_PLANE_API_URL must be configured")
    return f"{base}/v1/workspaces/{quote(workspace_id.strip(), safe='')}/my-access/{quote(user_email.strip(), safe='@')}"


def fetch_workspace_access(
    *,
    workspace_id: str,
    user_email: str,
    access_token: str | None = None,
) -> WorkspaceAccess:
    workspace_id_text = str(workspace_id).strip()
    user_email_text = str(user_email).strip().lower()
    if not workspace_id_text:
        raise RuntimeError("workspace_id is required")
    if not user_email_text:
        raise RuntimeError("user_email is required")

    headers = {"Accept": "application/json"}
    if access_token:
        headers["Authorization"] = f"Bearer {access_token.strip()}"

    response = httpx.get(
        _workspace_access_url(workspace_id_text, user_email_text),
        headers=headers,
        timeout=settings.control_plane_request_timeout_seconds,
    )
    response.raise_for_status()
    payload = response.json() or {}

    role_id = _pick_primary_role_id(payload)
    construct_scopes = _extract_construct_scopes(payload)
    return WorkspaceAccess(
        workspace_id=workspace_id_text,
        user_email=user_email_text,
        role_id=role_id,
        role_name=project_role_name_for_role_id(role_id),
        scopes=construct_scopes,
        allowed_actions=normalize_construct_actions(construct_scopes),
        source="control-plane",
    )


def evaluate_workspace_permission(
    *,
    tenant_id: str,
    workspace_access: WorkspaceAccess,
    action: str,
    api_uri: str,
    api_verb: str,
    jwt_claims: dict | None = None,
    access_token: str | None = None,
) -> OpaDecision:
    role_id = workspace_access.role_id
    if not role_id:
        return OpaDecision(allow=False, matched_roles=[], source="fallback")

    payload: dict[str, object] = {
        "data": {
            "api": {
                "uri": api_uri,
                "verb": api_verb.upper(),
            },
            "access_context": {
                "category": "workspaces",
                "id": workspace_access.workspace_id,
                "action": action,
                "role": role_id,
            },
        }
    }
    if jwt_claims:
        payload["data"]["jwt"] = jwt_claims

    if settings.opa_url:
        headers = {"Content-Type": "application/json"}
        if access_token:
            headers["Authorization"] = f"Bearer {access_token.strip()}"
        response = None
        try:
            response = httpx.post(
                _build_opa_decision_url(),
                json=payload,
                headers=headers,
                timeout=settings.opa_request_timeout_seconds,
            )
            response.raise_for_status()
            decision = _parse_opa_decision_response(response.json())
            allow = decision == "allow"
            return OpaDecision(
                allow=allow,
                matched_roles=[role_id] if allow else [],
                source="opa",
            )
        except (httpx.HTTPError, ValueError):
            pass

    allow = action in workspace_access.allowed_actions
    return OpaDecision(
        allow=allow,
        matched_roles=[role_id] if allow else [],
        source="fallback",
    )


def workspace_capabilities(workspace_access: WorkspaceAccess) -> dict[str, bool]:
    allowed_actions = workspace_access.allowed_actions
    return {
        "can_view": "project.metadata.view" in allowed_actions,
        "can_edit": "project.metadata.edit" in allowed_actions,
        "can_manage_members": "project.member.manage" in allowed_actions,
        "can_archive": "project.archive" in allowed_actions,
        "can_delete": "project.delete" in allowed_actions,
        "can_restore": "project.archive" in allowed_actions,
        "can_create_session": "project.session.create" in allowed_actions,
        "can_create_journey": "project.journey.create" in allowed_actions,
        "can_view_all_journeys": "project.journey.view_all" in allowed_actions,
        "can_view_all_sessions": "project.session.view_all" in allowed_actions,
    }


def require_workspace_permission(
    *,
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
    action: str,
) -> None:
    workspace_id = str(request.headers.get(WORKSPACE_ID_HEADER) or "").strip()
    if not workspace_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing workspace ID header",
        )

    identity = extract_workspace_identity_context(credentials)
    decision = evaluate_workspace_permission(
        tenant_id=identity.tenant_id,
        workspace_access=None,
        action=action,
        api_uri=request.url.path,
        api_verb=request.method,
        jwt_claims={
            "azp": identity.jwt_claims.get("azp"),
            "aud": identity.jwt_claims.get("aud"),
        },
        access_token=identity.access_token,
    )
    if not decision.allow:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Permission denied",
        )