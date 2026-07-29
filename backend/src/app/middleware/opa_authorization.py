from __future__ import annotations

import logging
from dataclasses import dataclass
from uuid import uuid4

import httpx
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.core.config import settings
from app.services.bff_auth import load_session

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AuthorizationDecision:
    allow: bool
    reason: str | None = None


def _build_decision_url() -> str:
    base = settings.opa_url.strip().rstrip("/")
    path = settings.opa_project_decision_path.strip().lstrip("/")
    if not base:
        return ""
    if path.startswith("v1/policies/"):
        return f"{base}/{path}"
    return f"{base}/v1/data/{path}"


def _extract_action(request: Request) -> str:
    requested_action = request.headers.get("X-Canvas-Action", "").strip()
    if requested_action:
        return requested_action
    return f"{request.method.upper()}:{request.url.path}"


def _extract_trace_id(request: Request) -> str:
    trace_id = request.headers.get("X-Trace-Id", "").strip()
    if trace_id:
        return trace_id
    return str(uuid4())


def _is_project_request(path: str, action: str) -> bool:
    normalized_path = path.strip().lower()
    normalized_action = action.strip().lower()

    if normalized_path.startswith("/v1/projects") or normalized_path.startswith("/api/v1/projects"):
        return True

    if normalized_action.startswith("project."):
        return True

    if ":/v1/projects" in normalized_action or ":/api/v1/projects" in normalized_action:
        return True

    return False


def _should_skip_authorization(request: Request) -> bool:
    path = request.url.path
    if request.method.upper() == "OPTIONS":
        return True

    if path == "/health" or path.startswith("/v1/health"):
        return True

    public_paths = {
        "/",
        "/docs",
        "/redoc",
        "/openapi.json",
    }
    public_prefixes = (
        "/v1/auth/",
        "/login",
        "/logout",
        "/auth/callback",
        "/assets/",
    )

    return path in public_paths or any(path.startswith(prefix) for prefix in public_prefixes)


class OPAAuthorizationMiddleware(BaseHTTPMiddleware):
    """Centralized authorization middleware backed by security-api / OPA.

    This middleware runs on authenticated API requests and fails closed:
    if the authorization service is unavailable, the request is denied.
    """

    async def _request_decision(
        self,
        *,
        url: str,
        payload: dict,
        trace_id: str,
    ) -> AuthorizationDecision:
        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "X-Trace-Id": trace_id,
        }

        try:
            async with httpx.AsyncClient(timeout=settings.opa_request_timeout_seconds) as client:
                response = await client.post(url, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            logger.error("OPA decision request failed (trace_id=%s): %s", trace_id, exc)
            return AuthorizationDecision(allow=False, reason="Authorization service unavailable")

        if response.status_code >= 400:
            logger.warning(
                "OPA decision request returned HTTP %s (trace_id=%s)",
                response.status_code,
                trace_id,
            )
            return AuthorizationDecision(allow=False, reason="Authorization service unavailable")

        try:
            body = response.json()
        except ValueError:
            logger.warning("OPA decision response was not JSON (trace_id=%s)", trace_id)
            return AuthorizationDecision(allow=False, reason="Authorization service unavailable")

        result = body.get("result") if isinstance(body, dict) else None
        if not isinstance(result, dict):
            result = body if isinstance(body, dict) else {}

        decision = str(result.get("decision") or result.get("allow") or "").strip().lower()
        allow = decision in {"allow", "true"}

        reasons = result.get("reasons")
        if isinstance(reasons, list) and reasons:
            reason = "; ".join(str(item) for item in reasons)
        else:
            reason = str(result.get("reason") or "").strip() or None

        return AuthorizationDecision(allow=allow, reason=reason)

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        action = _extract_action(request)
        if not (path.startswith("/api/") or path.startswith("/v1/")):
            return await call_next(request)

        if _should_skip_authorization(request):
            return await call_next(request)

        if settings.opa_project_rbac_demo_mode and not _is_project_request(path, action):
            return await call_next(request)

        decision_url = _build_decision_url()
        if not decision_url:
            # No authorization endpoint configured; keep behavior unchanged.
            return await call_next(request)

        session = getattr(request.state, "auth_session", None)
        if not session:
            session = await load_session(request)

        if not session or not session.is_authenticated() or not session.user:
            # Route-level auth should return 401 when required.
            return await call_next(request)

        trace_id = _extract_trace_id(request)
        workspace_id = request.headers.get("X-Canvas-Workspace-Id", "").strip()
        role_id = request.headers.get("X-Canvas-Role-Id", "").strip()

        payload = {
            "data": {
                "jwt": {
                    "sub": session.user.sub,
                    "email": session.user.email,
                    "roles": session.user.roles,
                },
                "api": {
                    "uri": request.url.path,
                    "verb": request.method.upper(),
                },
                "access_context": {
                    "category": "workspaces",
                    "id": workspace_id,
                    "action": action,
                    "role": role_id,
                },
                "trace_context": {
                    "trace_id": trace_id,
                },
            }
        }

        decision = await self._request_decision(url=decision_url, payload=payload, trace_id=trace_id)
        if not decision.allow:
            detail = decision.reason or "Access denied"
            return JSONResponse(
                status_code=403,
                content={
                    "detail": detail,
                    "trace_id": trace_id,
                },
            )

        request.state.authorization_decision = {
            "allow": True,
            "trace_id": trace_id,
            "decision_url": decision_url,
        }
        response = await call_next(request)
        response.headers.setdefault("X-Trace-Id", trace_id)
        return response
