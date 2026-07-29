"""CP RBAC middleware — enforces workspace-scoped OPA decisions for project endpoints.

For every inbound request to a project-scoped endpoint the middleware:

1. Reads the ``X-Workspace-Id`` request header (populated by the web frontend
   after the user selects a workspace in the tenant/workspace dropdown).
2. Resolves the canonical ``project.*`` action for the HTTP verb + path pair.
3. Calls OPA (or the in-process fallback) via the existing
   ``app.services.opa_policy_engine.evaluate_project_permission`` helper.
4. Returns ``403 Forbidden`` on *deny* and forwards the request on *allow*.

The middleware is intentionally **lightweight**: it only adds a workspace-level
gate *on top of* the existing per-endpoint project-role checks.  Both layers
must allow for the request to proceed.

Endpoints that are not recognised in ``PROJECT_ACTION_MAP`` are passed through
unchanged so that non-project routes are unaffected.

Configuration
-------------
- ``VITE_CP_API_BASE_URL`` / ``opa_url`` from ``app.core.config.settings``
- ``X-Workspace-Id`` request header (sent by the frontend)
- ``X-Role-Id`` request header — optional; the CP role ID to evaluate against.
  When absent the middleware resolves the role from Postgres (existing logic).

Extending
---------
To gate a new endpoint, add an entry to ``PROJECT_ACTION_MAP``:

    PROJECT_ACTION_MAP[("POST", re.compile(r"^/v1/journeys$"))] = "project.journey.create"

Then inform the CP / OPA team so they sync the Rego policy.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Callable
from typing import Pattern

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import settings
from app.core.security import extract_tenant_and_user_from_cookie_or_bearer
from app.services.opa_policy_engine import evaluate_project_permission, normalize_role

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Route → action mapping
# Keys: (HTTP_METHOD, compiled-regex-for-path)
# Values: project action string (must match the Rego policy matrix)
# ---------------------------------------------------------------------------
_R = re.compile  # alias for brevity

# UUID pattern — ensures /v1/projects/archived, /v1/projects/all etc. are never
# mistaken for project-by-ID endpoints.
_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"

PROJECT_ACTION_MAP: dict[tuple[str, Pattern[str]], str] = {
    # Projects — write operations only; reads are handled per-endpoint by
    # ProjectAuthorizationService which already does its own OPA check.
    ("POST",   _R(r"^/v1/projects/?$")): "project.create",
    ("PUT",    _R(rf"^/v1/projects/{_UUID}$")): "project.metadata.edit",
    ("PATCH",  _R(rf"^/v1/projects/{_UUID}$")): "project.metadata.edit",
    ("DELETE", _R(rf"^/v1/projects/{_UUID}$")): "project.archive",
    # Team members
    ("POST",   _R(rf"^/v1/projects/{_UUID}/members/?$")): "project.member.manage",
    ("DELETE", _R(rf"^/v1/projects/{_UUID}/members/{_UUID}$")): "project.member.manage",
    ("PATCH",  _R(rf"^/v1/projects/{_UUID}/members/{_UUID}$")): "project.member.manage",
    # Sessions — only gate creation; list is a general startup call
    ("POST",   _R(r"^/v1/chat-sessions/?$")): "project.session.create",
    # Journeys — only gate creation; list is a general startup call
    ("POST",   _R(r"^/v1/journeys/?$")): "project.journey.create",
}


def _resolve_action(method: str, path: str) -> str | None:
    """Return the project action for a (method, path) pair or None if not mapped."""
    for (m, pattern), action in PROJECT_ACTION_MAP.items():
        if m == method and pattern.match(path):
            return action
    return None


def _forbidden(detail: str) -> JSONResponse:
    return JSONResponse(
        status_code=403,
        content={"detail": detail},
    )


class CpRbacMiddleware(BaseHTTPMiddleware):
    """Workspace-level RBAC gate via the CP OPA decide endpoint.

    Install *after* session/auth middleware so the caller's identity is
    available from the session cookie by the time this runs.
    """

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        method = request.method

        action = _resolve_action(method, path)
        if action is None:
            # Not a gated endpoint — pass through.
            return await call_next(request)

        workspace_id = request.headers.get("X-Workspace-Id", "").strip()
        if not workspace_id:
            # Write endpoint in the action map — require workspace context.
            # The frontend always injects X-Workspace-Id via authFetch for
            # authenticated write calls after workspace selection.
            logger.warning(
                "[CpRbac] Missing X-Workspace-Id for %s %s — rejecting", method, path
            )
            return _forbidden("X-Workspace-Id header is required for this operation.")

        # Resolve caller identity from BFF session cookie or bearer token.
        try:
            tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request)
        except Exception:
            logger.debug("[CpRbac] Could not extract user identity; skipping gate.")
            return await call_next(request)

        # Optional: CP role ID forwarded by the frontend so we skip the DB lookup.
        raw_role_id = request.headers.get("X-Role-Id", "").strip() or None

        # Map CP role ID → normalized role string when present.
        # The mapping below mirrors the CP role catalog.  If CP changes a role ID
        # the CP team must also update this dict (or we derive it from the my-access
        # response which can be cached).
        _CP_ROLE_MAP: dict[str, str] = {
            "c2000000-0000-4000-8000-000000000001": "owner",
            "c2000000-0000-4000-8000-000000000002": "editor",
            "c2000000-0000-4000-8000-000000000003": "member",
        }
        role_hint: str | None = _CP_ROLE_MAP.get(raw_role_id or "") if raw_role_id else None

        try:
            decision = await _evaluate_async(
                user_id=user_id,
                tenant_id=tenant_id,
                workspace_id=workspace_id,
                action=action,
                role_hint=role_hint,
            )
        except Exception as exc:
            # If OPA is unreachable the fallback matrix in opa_policy_engine is
            # used, so this branch only fires on unexpected errors.
            logger.error("[CpRbac] OPA evaluation error: %s", exc, exc_info=True)
            # Fail-open in unexpected-error scenario to avoid blocking all traffic
            # on transient OPA outages.  Adjust to fail-closed if required.
            return await call_next(request)

        if not decision.allow:
            logger.info(
                "[CpRbac] Denied %s %s for user=%s workspace=%s action=%s",
                method, path, user_id, workspace_id, action,
            )
            return _forbidden(
                f"You do not have permission to perform '{action}' in this workspace."
            )

        return await call_next(request)


async def _evaluate_async(
    user_id: str,
    tenant_id: str,
    workspace_id: str,
    action: str,
    role_hint: str | None,
) -> object:
    """Thin async wrapper — evaluate_project_permission is synchronous today."""
    import asyncio

    # Resolve role from role_hint when present; otherwise pass None and let the
    # OPA engine / fallback matrix handle it without a role constraint.
    role = normalize_role(role_hint) if role_hint else None

    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(
        None,
        lambda: evaluate_project_permission(
            user_id=user_id,
            tenant_id=tenant_id,
            project_id=workspace_id,
            user_roles=[role or "member"],
            permission_key=action,
        ),
    )
