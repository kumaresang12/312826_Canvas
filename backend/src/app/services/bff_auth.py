"""Server-side OIDC session management for the BFF flow.

The browser only receives an opaque HttpOnly cookie. Access tokens, refresh
tokens, and PKCE verifiers stay on the backend.
"""

from __future__ import annotations

import base64
import hashlib
import logging
import os
import secrets
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urlparse

import httpx
from fastapi import Request, Response
from jose import JWTError
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse, RedirectResponse

from app.core.config import settings
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)


def get_bff_client_id() -> str:
    return settings.keycloak_bff_client_id.strip() or settings.keycloak_client_id.strip()


def get_bff_client_secret() -> str:
    return settings.keycloak_bff_client_secret.strip() or settings.keycloak_client_secret.strip()


def _now_ts() -> int:
    return int(time.time())


def _urlsafe_b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def generate_session_id() -> str:
    return secrets.token_urlsafe(48)


def generate_state() -> str:
    return secrets.token_urlsafe(32)


def generate_code_verifier() -> str:
    return _urlsafe_b64(secrets.token_bytes(32))


def generate_code_challenge(verifier: str) -> str:
    return _urlsafe_b64(hashlib.sha256(verifier.encode("ascii")).digest())


def _normalize_roles(payload: dict) -> list[str]:
    roles: set[str] = set()

    raw_roles = payload.get("roles")
    if isinstance(raw_roles, list):
        roles.update(str(role).strip() for role in raw_roles if str(role).strip())

    realm_access = payload.get("realm_access")
    if isinstance(realm_access, dict):
        realm_roles = realm_access.get("roles")
        if isinstance(realm_roles, list):
            roles.update(str(role).strip() for role in realm_roles if str(role).strip())

    resource_access = payload.get("resource_access")
    if isinstance(resource_access, dict):
        for client_access in resource_access.values():
            if isinstance(client_access, dict):
                client_roles = client_access.get("roles")
                if isinstance(client_roles, list):
                    roles.update(str(role).strip() for role in client_roles if str(role).strip())

    return sorted(role for role in roles if role)


def _normalize_groups(payload: dict) -> list[str]:
    """Extract Keycloak group memberships from the JWT payload.

    Keycloak emits groups as full paths (e.g. ``/312826-RIAI-ump-N-marketeer``).
    We strip the leading slash so the frontend can compare plain group names
    (e.g. ``312826-RIAI-ump-N-marketeer``) without any path prefix gymnastics.
    """
    raw_groups = payload.get("groups")
    if not isinstance(raw_groups, list):
        return []
    return sorted(
        stripped
        for g in raw_groups
        if isinstance(g, str) and (stripped := g.lstrip("/").strip())
    )


class BFFAuthError(Exception):
    """Raised when the BFF cannot complete or refresh an auth session."""


class SessionUser(BaseModel):
    sub: str
    email: str | None = None
    email_verified: bool = False
    name: str | None = None
    preferred_username: str | None = None
    given_name: str | None = None
    family_name: str | None = None
    tenant: str | None = None
    roles: list[str] = Field(default_factory=list)
    groups: list[str] = Field(default_factory=list)


class AuthSession(BaseModel):
    session_id: str
    state: str | None = None
    code_verifier: str | None = None
    return_to: str = "/home"
    frontend_origin: str | None = None
    access_token: str | None = None
    refresh_token: str | None = None
    id_token: str | None = None
    expires_at: int | None = None
    refresh_expires_at: int | None = None
    user: SessionUser | None = None

    def is_authenticated(self) -> bool:
        return bool(self.refresh_token and self.user)

    def is_access_token_expired(self, skew_seconds: int = 30) -> bool:
        if not self.expires_at:
            return True
        return self.expires_at <= _now_ts() + skew_seconds

    def ttl_seconds(self) -> int:
        if self.refresh_expires_at:
            return max(self.refresh_expires_at - _now_ts(), 60)
        if self.expires_at:
            return max(self.expires_at - _now_ts(), 60)
        return 60


class KeycloakTokenSet(BaseModel):
    access_token: str
    refresh_token: str
    id_token: str | None = None
    expires_in: int
    refresh_expires_in: int | None = None


class SessionStore(Protocol):
    async def get(self, session_id: str) -> AuthSession | None: ...

    async def set(self, session: AuthSession, ttl_seconds: int) -> None: ...

    async def delete(self, session_id: str) -> None: ...


@dataclass
class _MemoryEntry:
    payload: AuthSession
    expires_at: int


@dataclass
class DownstreamCallResult:
    response: httpx.Response
    session: AuthSession
    refreshed: bool


class InMemorySessionStore:
    def __init__(self) -> None:
        self._entries: dict[str, _MemoryEntry] = {}

    async def get(self, session_id: str) -> AuthSession | None:
        entry = self._entries.get(session_id)
        if not entry:
            return None
        if entry.expires_at <= _now_ts():
            self._entries.pop(session_id, None)
            return None
        return entry.payload

    async def set(self, session: AuthSession, ttl_seconds: int) -> None:
        self._entries[session.session_id] = _MemoryEntry(
            payload=session,
            expires_at=_now_ts() + max(ttl_seconds, 60),
        )

    async def delete(self, session_id: str) -> None:
        self._entries.pop(session_id, None)


class RedisSessionStore:
    def __init__(self, redis_url: str) -> None:
        try:
            from redis.asyncio import Redis
        except ImportError as exc:  # pragma: no cover - depends on optional package
            raise RuntimeError("redis package is not installed") from exc

        self._client = Redis.from_url(
            redis_url,
            decode_responses=True,
            socket_connect_timeout=2,
            socket_keepalive_options={},
        )
        self._prefix = "auth:bff:session:"

    def _key(self, session_id: str) -> str:
        return f"{self._prefix}{session_id}"

    async def get(self, session_id: str) -> AuthSession | None:
        raw = await self._client.get(self._key(session_id))
        if not raw:
            return None
        try:
            return AuthSession.model_validate_json(raw)
        except Exception:
            logger.warning("Discarding corrupt auth session for %s", session_id)
            await self.delete(session_id)
            return None

    async def set(self, session: AuthSession, ttl_seconds: int) -> None:
        await self._client.set(
            self._key(session.session_id),
            session.model_dump_json(),
            ex=max(ttl_seconds, 60),
        )

    async def delete(self, session_id: str) -> None:
        await self._client.delete(self._key(session_id))

    async def ping(self) -> None:
        await self._client.ping()


_session_store: SessionStore | None = None


def get_session_store() -> SessionStore:
    global _session_store
    if _session_store is not None:
        return _session_store

    backend = settings.auth_session_store_backend.strip().lower()
    if backend == "redis" and settings.redis_url:
        try:
            _session_store = RedisSessionStore(settings.redis_url)
            logger.info("BFF auth session store configured for Redis")
            return _session_store
        except Exception as exc:  # pragma: no cover - optional dependency/runtime path
            logger.warning("Falling back to in-memory auth session store: %s", exc)

    _session_store = InMemorySessionStore()
    logger.info("BFF auth session store configured for in-memory mode")
    return _session_store


async def ensure_session_store_ready() -> None:
    """Validate the configured session store before serving requests."""
    store = get_session_store()
    if isinstance(store, RedisSessionStore):
        await store.ping()


def get_session_cookie(request: Request) -> str | None:
    raw = request.cookies.get(settings.auth_session_cookie_name)
    if not raw:
        return None
    value = raw.strip()
    return value or None


async def load_session(request: Request) -> AuthSession | None:
    session_id = get_session_cookie(request)
    if not session_id:
        return None
    return await get_session_store().get(session_id)


async def save_session(session: AuthSession, ttl_seconds: int | None = None) -> None:
    ttl = ttl_seconds if ttl_seconds is not None else session.ttl_seconds()
    await get_session_store().set(session, ttl)


async def delete_session(session_id: str | None) -> None:
    if session_id:
        await get_session_store().delete(session_id)


def _should_use_cross_site_cookie(request: Request | None, frontend_origin: str | None) -> bool:
    if not request or not frontend_origin:
        return False

    try:
        frontend_host = urlparse(frontend_origin).hostname
        backend_host = request.url.hostname
    except Exception:
        return False

    return bool(frontend_host and backend_host and frontend_host != backend_host)


def set_session_cookie(
    response: Response,
    session_id: str,
    max_age_seconds: int,
    request: Request | None = None,
    frontend_origin: str | None = None,
) -> None:
    secure = settings.auth_session_cookie_secure
    samesite = settings.auth_session_cookie_samesite
    if _should_use_cross_site_cookie(request, frontend_origin):
        secure = True
        samesite = "none"

    response.set_cookie(
        key=settings.auth_session_cookie_name,
        value=session_id,
        max_age=max(max_age_seconds, 60),
        httponly=True,
        secure=secure,
        samesite=samesite,
        domain=settings.auth_session_cookie_domain,
        path=settings.auth_session_cookie_path,
    )


def clear_session_cookie(
    response: Response,
    request: Request | None = None,
    frontend_origin: str | None = None,
) -> None:
    secure = settings.auth_session_cookie_secure
    samesite = settings.auth_session_cookie_samesite
    if _should_use_cross_site_cookie(request, frontend_origin):
        secure = True
        samesite = "none"

    response.delete_cookie(
        key=settings.auth_session_cookie_name,
        httponly=True,
        secure=secure,
        samesite=samesite,
        domain=settings.auth_session_cookie_domain,
        path=settings.auth_session_cookie_path,
    )


def normalize_return_to(return_to: str | None) -> str:
    if not return_to:
        return "/home"
    if not return_to.startswith("/"):
        return "/home"
    if return_to.startswith("//"):
        return "/home"
    return return_to


def infer_frontend_base_from_request(request: Request) -> str | None:
    referer = request.headers.get("referer", "").strip()
    if referer:
        parsed = urlparse(referer)
        if parsed.scheme and parsed.netloc:
            if "/riai/canvas-web" in parsed.path:
                return f"{parsed.scheme}://{parsed.netloc}/riai/canvas-web"
            return f"{parsed.scheme}://{parsed.netloc}"

    origin = request.headers.get("origin", "").strip()
    if origin:
        parsed = urlparse(origin)
        if parsed.scheme and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}"

    return None


def frontend_redirect_url(return_to: str | None, request: Request | None = None) -> str:
    base = settings.frontend_app_url.strip().rstrip("/")
    if request and (not base or base == "http://localhost:3000"):
        inferred_base = infer_frontend_base_from_request(request)
        if inferred_base:
            base = inferred_base.rstrip("/")

    if not base:
        base = "http://localhost:3000"

    normalized_return_to = normalize_return_to(return_to)

    parsed_base = urlparse(base)
    base_path = parsed_base.path.rstrip("/")
    if base_path and base_path != "/":
        if normalized_return_to == base_path:
            normalized_return_to = "/"
        elif normalized_return_to.startswith(f"{base_path}/"):
            normalized_return_to = normalized_return_to[len(base_path) :]

    return f"{base}{normalized_return_to}"


def keycloak_authorize_endpoint() -> str:
    return f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}/protocol/openid-connect/auth"


def keycloak_token_endpoint() -> str:
    return f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}/protocol/openid-connect/token"


def keycloak_logout_endpoint() -> str:
    return f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}/protocol/openid-connect/logout"


def keycloak_userinfo_endpoint() -> str:
    return f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}/protocol/openid-connect/userinfo"


def get_redirect_uri(request: Request) -> str:
    configured_redirect_uri = settings.redirect_uri.strip()
    if configured_redirect_uri:
        parsed = urlparse(configured_redirect_uri)
        # BFF flow requires backend callback for code exchange. If configured
        # redirect points to the frontend app callback route, force backend callback.
        if "/canvas-web/" not in parsed.path:
            return configured_redirect_uri
    return str(request.url_for("auth_callback"))


def get_post_logout_redirect_uri(request: Request | None = None) -> str:
    if settings.post_logout_redirect_uri.strip():
        return settings.post_logout_redirect_uri.strip()
    return frontend_redirect_url("/", request=request)


def build_user(payload: dict) -> SessionUser:
    issuer = str(payload.get("iss") or "")
    tenant = (
        payload.get("tenant_id")
        or payload.get("tenant")
        or payload.get("tid")
        or payload.get("realm")
        or (issuer.rstrip("/").split("/realms/")[-1] if "/realms/" in issuer else None)
    )
    jwt_groups = _normalize_groups(payload)
    # UMP_EXTRA_GROUPS — comma-separated groups injected server-side for
    # environments where the Keycloak client lacks a groups mapper.
    # Safe for sandbox: the UMP API still enforces its own group gate.
    extra = [g.strip() for g in os.getenv("UMP_EXTRA_GROUPS", "").split(",") if g.strip()]
    merged_groups = sorted(set(jwt_groups) | set(extra))
    return SessionUser(
        sub=str(payload.get("sub") or ""),
        email=str(payload.get("email") or "") or None,
        email_verified=bool(payload.get("email_verified", False)),
        name=str(payload.get("name") or "") or None,
        preferred_username=str(payload.get("preferred_username") or "") or None,
        given_name=str(payload.get("given_name") or "") or None,
        family_name=str(payload.get("family_name") or "") or None,
        tenant=str(tenant) if tenant else None,
        roles=_normalize_roles(payload),
        groups=merged_groups,
    )


def apply_token_set(session: AuthSession, token_set: KeycloakTokenSet) -> AuthSession:
    try:
        payload = validate_access_token(token_set.access_token)
    except (ValueError, JWTError) as exc:
        raise BFFAuthError(f"Invalid access token returned from Keycloak: {exc}") from exc

    now = _now_ts()
    session.access_token = token_set.access_token
    session.refresh_token = token_set.refresh_token
    session.id_token = token_set.id_token
    session.expires_at = now + token_set.expires_in

    refresh_ttl = token_set.refresh_expires_in or token_set.expires_in
    session.refresh_expires_at = now + max(refresh_ttl, 60)
    session.user = build_user(payload)
    session.state = None
    session.code_verifier = None

    return session


async def exchange_code_for_tokens(request: Request, code: str, code_verifier: str) -> KeycloakTokenSet:
    client_id = get_bff_client_id()
    client_secret = get_bff_client_secret()
    form_data = {
        "grant_type": "authorization_code",
        "code": code,
        "client_id": client_id,
        "redirect_uri": get_redirect_uri(request),
        "code_verifier": code_verifier,
    }
    if client_secret:
        form_data["client_secret"] = client_secret

    async with httpx.AsyncClient(timeout=20.0, verify=settings.keycloak_verify_ssl) as client:
        response = await client.post(
            keycloak_token_endpoint(),
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            data=form_data,
        )

    if not response.is_success:
        raise BFFAuthError(f"Code exchange failed with status {response.status_code}: {response.text}")

    return KeycloakTokenSet.model_validate(response.json())


async def refresh_session_tokens(session: AuthSession) -> AuthSession:
    if not session.refresh_token:
        raise BFFAuthError("No refresh token available for the current session")

    client_id = get_bff_client_id()
    client_secret = get_bff_client_secret()

    form_data = {
        "grant_type": "refresh_token",
        "refresh_token": session.refresh_token,
        "client_id": client_id,
    }
    if client_secret:
        form_data["client_secret"] = client_secret

    async with httpx.AsyncClient(timeout=20.0, verify=settings.keycloak_verify_ssl) as client:
        response = await client.post(
            keycloak_token_endpoint(),
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            data=form_data,
        )

    if not response.is_success:
        raise BFFAuthError(
            f"Refresh token grant failed with status {response.status_code}: {response.text}"
        )

    token_set = KeycloakTokenSet.model_validate(response.json())
    refreshed = apply_token_set(session, token_set)
    await save_session(refreshed)
    return refreshed


async def ensure_fresh_session(session: AuthSession) -> AuthSession:
    if session.is_access_token_expired():
        return await refresh_session_tokens(session)
    return session


async def call_downstream_with_refresh_retry(
    session: AuthSession,
    call_with_access_token: Callable[[str], Awaitable[httpx.Response]],
) -> DownstreamCallResult:
    """Call a downstream API and retry once after refresh when it returns 401.

    This keeps refresh-and-retry behavior consistent across BFF handlers.
    """
    if not session.access_token:
        raise BFFAuthError("No access token available for downstream API call")

    response = await call_with_access_token(session.access_token)
    if response.status_code != 401:
        return DownstreamCallResult(response=response, session=session, refreshed=False)

    refreshed_session = await refresh_session_tokens(session)
    if not refreshed_session.access_token:
        raise BFFAuthError("Refresh completed without an access token")

    retry_response = await call_with_access_token(refreshed_session.access_token)
    return DownstreamCallResult(response=retry_response, session=refreshed_session, refreshed=True)


def build_login_redirect_response(return_to: str | None = None) -> RedirectResponse:
    return RedirectResponse(url=frontend_redirect_url(return_to or "/"), status_code=302)


def clear_session_response(return_to: str | None = None) -> RedirectResponse:
    response = build_login_redirect_response(return_to)
    clear_session_cookie(response)
    return response


class BFFSessionRefreshMiddleware(BaseHTTPMiddleware):
    """Refresh expired BFF sessions before protected /api/* handlers run.

    The middleware never exposes tokens to the browser. It only keeps the
    server-side session fresh so downstream calls can stay cookie-based.
    """

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        is_api_path = path.startswith("/api/")
        is_v1_path = path.startswith("/v1/")
        # The UMP reverse proxy is mounted at /v1/ump/*. Unlike other /v1
        # routes (which may be public and let route-level security decide),
        # everything under /v1/ump is BFF-protected and must have a live
        # server-side session — the upstream UMP API only accepts the Bearer
        # this middleware injects. When the session is missing or can no longer
        # be refreshed we surface a machine-readable `code: session_required`
        # so the SPA can transparently re-run the SSO flow (RIAI-5824) instead
        # of leaking the upstream "Authorization header missing" 401 to the
        # browser. Non-UMP responses below are deliberately left byte-identical.
        is_ump_path = is_v1_path and (path.startswith("/v1/ump/") or path == "/v1/ump")

        if not (is_api_path or is_v1_path):
            return await call_next(request)

        session = await load_session(request)
        if not session or not session.is_authenticated():
            # /api/* and /v1/ump/* are BFF-protected and should fail fast
            # without a session. Other /v1/* may include public endpoints, so
            # let route-level security decide.
            if is_ump_path:
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Authentication required", "code": "session_required"},
                )
            if is_api_path:
                return JSONResponse(status_code=401, content={"detail": "Authentication required"})
            return await call_next(request)

        refreshed = False
        if session.is_access_token_expired():
            try:
                session = await refresh_session_tokens(session)
                refreshed = True
            except BFFAuthError:
                await delete_session(session.session_id)
                content: dict[str, str] = {"detail": "Session expired"}
                if is_ump_path:
                    # Same re-auth signal as the no-session branch: the session
                    # existed but its refresh token is spent, so re-login is the
                    # only recovery. Other paths keep the legacy body unchanged.
                    content["code"] = "session_required"
                response = JSONResponse(status_code=401, content=content)
                clear_session_cookie(response, request=request, frontend_origin=session.frontend_origin)
                return response

        # Backward compatibility: many existing /v1 handlers still depend on
        # HTTP Bearer auth. Inject Authorization from the server-side session so
        # frontend remains cookie-only.
        headers = list(request.scope.get("headers", []))
        has_authorization = any(name.lower() == b"authorization" for name, _ in headers)
        if not has_authorization and session.access_token:
            headers.append((b"authorization", f"Bearer {session.access_token}".encode("utf-8")))
            request.scope["headers"] = headers

        request.state.auth_session = session
        response = await call_next(request)
        # Do NOT re-set the cookie if the handler deleted the session (e.g. /logout).
        session_still_exists = await get_session_store().get(session.session_id) is not None
        if refreshed and session_still_exists:
            set_session_cookie(
                response,
                session.session_id,
                session.ttl_seconds(),
                request=request,
                frontend_origin=session.frontend_origin,
            )
        await save_session(session)
        return response

    async def _is_session_deleted(self, session_id: str) -> bool:
        """Return True if the session was deleted during this request (e.g. by /logout)."""
        return await get_session_store().get(session_id) is None