"""Backend-for-frontend auth routes.

The frontend only navigates to /login and calls /api/* or /v1/auth/me with the
opaque session cookie. The backend owns the PKCE verifier, code exchange,
refresh token, and JWT validation lifecycle.
"""

from __future__ import annotations

from datetime import datetime, timezone
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel
from sqlmodel import Session as DBSession

import logging

from app.core.config import settings
from app.db.engine import engine
from app.models.user import UserCreate
from app.services.user_service import UserService
from app.services.bff_auth import (
    AuthSession,
    BFFAuthError,
    apply_token_set,
    build_login_redirect_response,
    build_user,
    call_downstream_with_refresh_retry,
    clear_session_cookie,
    delete_session,
    ensure_fresh_session,
    exchange_code_for_tokens,
    frontend_redirect_url,
    get_bff_client_id,
    get_session_store,
    generate_code_challenge,
    generate_code_verifier,
    generate_session_id,
    generate_state,
    get_post_logout_redirect_uri,
    get_redirect_uri,
    keycloak_authorize_endpoint,
    keycloak_logout_endpoint,
    keycloak_userinfo_endpoint,
    load_session,
    normalize_return_to,
    save_session,
    set_session_cookie,
    refresh_session_tokens,
    infer_frontend_base_from_request,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["BFF Auth"])


def _epoch_to_iso(ts: int | None) -> str | None:
    """Convert a Unix-epoch integer (seconds) to an ISO 8601 UTC string."""
    if ts is None:
        return None
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _fetch_preferred_language(user_id: str | None, tenant_id: str | None) -> str:
    """Return the stored preferred_language for the user, defaulting to 'en'."""
    if not user_id or not tenant_id:
        return "en"
    try:
        with DBSession(engine) as db:
            user = UserService(db).get_user_by_id(user_id, tenant_id)
            return (user.preferred_language or "en") if user else "en"
    except Exception:
        logger.warning("Failed to fetch preferred_language for user=%s", user_id, exc_info=True)
        return "en"


class AuthMeResponse(BaseModel):
    authenticated: bool
    user: dict | None
    access_token_expires_at: str | None = None
    refresh_token_expires_at: str | None = None


def _frontend_redirect_to_origin(
    frontend_origin: str | None,
    return_to: str | None = None,
) -> str:
    """Build a frontend redirect URL using the stored app origin."""
    if not frontend_origin:
        return normalize_return_to(return_to)
    base = frontend_origin.rstrip("/")
    path = normalize_return_to(return_to)
    return f"{base}{path}"


async def ensure_bff_session_via_userinfo(request: Request, response: Response) -> None:
    """Validate current BFF session by calling userinfo with refresh-and-retry."""
    session = getattr(request.state, "auth_session", None)
    if not session or not session.is_authenticated() or not session.access_token:
        return

    async def call_userinfo(access_token: str) -> httpx.Response:
        async with httpx.AsyncClient(timeout=20.0, verify=settings.keycloak_verify_ssl) as client:
            return await client.get(
                keycloak_userinfo_endpoint(),
                headers={"Authorization": f"Bearer {access_token}"},
            )

    try:
        downstream_call = await call_downstream_with_refresh_retry(session, call_userinfo)
    except BFFAuthError as e:
        await delete_session(session.session_id)
        clear_session_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    if downstream_call.refreshed:
        set_session_cookie(
            response,
            downstream_call.session.session_id,
            downstream_call.session.ttl_seconds(),
            request=request,
            frontend_origin=downstream_call.session.frontend_origin,
        )

    if downstream_call.response.status_code == status.HTTP_401_UNAUTHORIZED:
        await delete_session(downstream_call.session.session_id)
        clear_session_cookie(response, request=request, frontend_origin=downstream_call.session.frontend_origin)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired",
        )


def _authorization_url(request: Request, state: str, code_challenge: str) -> str:
    params = {
        "client_id": get_bff_client_id(),
        "redirect_uri": get_redirect_uri(request),
        "response_type": "code",
        "scope": "openid profile email",
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    if settings.keycloak_identity_provider.strip():
        params["kc_idp_hint"] = settings.keycloak_identity_provider.strip()
    return f"{keycloak_authorize_endpoint()}?{urlencode(params)}"


@router.get("/login")
async def login(
    request: Request,
    return_to: str | None = None,
    frontend_origin: str | None = None,
) -> RedirectResponse:
    session = await load_session(request)
    if not session:
        session = AuthSession(session_id=generate_session_id())

    session.return_to = normalize_return_to(return_to)
    # Use passed frontend_origin, or infer from request if not provided
    session.frontend_origin = frontend_origin or infer_frontend_base_from_request(request)
    session.state = generate_state()
    session.code_verifier = generate_code_verifier()

    await save_session(session, ttl_seconds=settings.auth_pre_auth_ttl_seconds)

    response = RedirectResponse(
        url=_authorization_url(request, session.state, generate_code_challenge(session.code_verifier)),
        status_code=302,
    )
    set_session_cookie(
        response,
        session.session_id,
        settings.auth_pre_auth_ttl_seconds,
        request=request,
        frontend_origin=session.frontend_origin,
    )
    return response


@router.get("/auth/callback", name="auth_callback")
async def auth_callback(
    request: Request,
    response: Response,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    error_description: str | None = None,
) -> RedirectResponse:
    session = await load_session(request)
    if not session:
        redirect_url = _frontend_redirect_to_origin(None, "/")
        return RedirectResponse(url=redirect_url, status_code=302)

    if error:
        await delete_session(session.session_id)
        redirect_url = _frontend_redirect_to_origin(session.frontend_origin, "/")
        redirect = RedirectResponse(url=redirect_url, status_code=302)
        clear_session_cookie(redirect, request=request, frontend_origin=session.frontend_origin)
        return redirect

    if not code or not state or not session.state or state != session.state or not session.code_verifier:
        await delete_session(session.session_id)
        redirect_url = _frontend_redirect_to_origin(session.frontend_origin, "/")
        redirect = RedirectResponse(url=redirect_url, status_code=302)
        clear_session_cookie(redirect, request=request, frontend_origin=session.frontend_origin)
        return redirect

    try:
        token_set = await exchange_code_for_tokens(request, code, session.code_verifier)
        apply_token_set(session, token_set)
        await save_session(session)
    except BFFAuthError as exc:
        await delete_session(session.session_id)
        clear_session_cookie(response, request=request, frontend_origin=session.frontend_origin)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    # Hydrate user profile into the database on every successful login.
    if session.user and session.user.tenant:
        try:
            given = session.user.given_name or ""
            family = session.user.family_name or ""
            derived_display = f"{given} {family}".strip() or session.user.name or session.user.preferred_username
            user_data = UserCreate(
                user_id=session.user.sub,
                tenant_id=session.user.tenant,
                name=session.user.name,
                email=session.user.email,
                preferred_username=session.user.preferred_username,
                given_name=session.user.given_name,
                family_name=session.user.family_name,
                display_name=derived_display,
                roles=session.user.roles,
                email_verified=session.user.email_verified,
            )
            with DBSession(engine) as db:
                UserService(db).create_or_update_user(user_data)
        except Exception:
            logger.exception("Failed to upsert user profile on login for sub=%s", session.user.sub)

    redirect_url = _frontend_redirect_to_origin(session.frontend_origin, session.return_to)
    redirect = RedirectResponse(url=redirect_url, status_code=302)
    set_session_cookie(
        redirect,
        session.session_id,
        session.ttl_seconds(),
        request=request,
        frontend_origin=session.frontend_origin,
    )
    return redirect


@router.get("/logout")
async def logout(request: Request, return_to: str | None = None) -> RedirectResponse:
    session = await load_session(request)
    session_id = session.session_id if session else None
    if session_id:
        await delete_session(session_id)

    redirect_target = return_to or "/"
    # Respect explicit return_to (including "/") so callers can avoid stale config fallbacks.
    post_logout_redirect_uri = (
        frontend_redirect_url(redirect_target, request=request)
        if return_to is not None
        else get_post_logout_redirect_uri(request=request)
    )
    params = {"post_logout_redirect_uri": post_logout_redirect_uri}
    if session and session.id_token:
        params["id_token_hint"] = session.id_token

    if not settings.keycloak_url.strip():
        # Dev/local fallback: no Keycloak, redirect straight to login.
        dev_response = build_login_redirect_response(redirect_target)
        clear_session_cookie(dev_response)
        return dev_response

    sso_response = RedirectResponse(
        url=f"{keycloak_logout_endpoint()}?{urlencode(params)}",
        status_code=302,
    )
    clear_session_cookie(sso_response)
    return sso_response


@router.get("/v1/auth/me", response_model=AuthMeResponse)
async def auth_me(request: Request, response: Response) -> AuthMeResponse:
    # Prefer the session already refreshed by BFFSessionRefreshMiddleware to avoid
    # a second Keycloak token-refresh call on the same request.
    session = getattr(request.state, "auth_session", None)
    if not session:
        session = await load_session(request)
    if not session or not session.is_authenticated():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    # Only call ensure_fresh_session when middleware did NOT already refresh
    # (i.e. the session was not attached via request.state.auth_session).
    if not getattr(request.state, "auth_session", None):
        try:
            session = await ensure_fresh_session(session)
        except BFFAuthError as exc:
            await delete_session(session.session_id)
            clear_session_cookie(response, request=request, frontend_origin=session.frontend_origin)
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    set_session_cookie(
        response,
        session.session_id,
        session.ttl_seconds(),
        request=request,
        frontend_origin=session.frontend_origin,
    )
    user_payload = session.user.model_dump() if session.user else None
    if user_payload:
        user_payload.setdefault("id", user_payload.get("sub"))
        user_payload["preferred_language"] = _fetch_preferred_language(
            user_payload.get("sub"), user_payload.get("tenant")
        )
    return AuthMeResponse(
        authenticated=True,
        user=user_payload,
        access_token_expires_at=_epoch_to_iso(session.expires_at),
        refresh_token_expires_at=_epoch_to_iso(session.refresh_expires_at),
    )


@router.post("/v1/auth/refresh")
async def auth_refresh(request: Request, response: Response) -> AuthMeResponse:
    """Proactively refresh the BFF session tokens.

    Called by the frontend's idle-session manager shortly before the refresh
    token expires, but only when the user is still active.  Returns updated
    expiry timestamps so the client can reschedule its idle timer.
    """
    session = getattr(request.state, "auth_session", None)
    if not session:
        session = await load_session(request)

    if not session or not session.is_authenticated():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    try:
        session = await refresh_session_tokens(session)
    except BFFAuthError as exc:
        await delete_session(session.session_id)
        clear_session_cookie(response, request=request, frontend_origin=session.frontend_origin)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from exc

    set_session_cookie(
        response,
        session.session_id,
        session.ttl_seconds(),
        request=request,
        frontend_origin=session.frontend_origin,
    )
    user_payload = session.user.model_dump() if session.user else None
    if user_payload:
        user_payload.setdefault("id", user_payload.get("sub"))
        user_payload["preferred_language"] = _fetch_preferred_language(
            user_payload.get("sub"), user_payload.get("tenant")
        )
    return AuthMeResponse(
        authenticated=True,
        user=user_payload,
        access_token_expires_at=_epoch_to_iso(session.expires_at),
        refresh_token_expires_at=_epoch_to_iso(session.refresh_expires_at),
    )


@router.get("/api/example")
async def api_example(request: Request, response: Response) -> JSONResponse:
    session = getattr(request.state, "auth_session", None)
    if not session:
        session = await load_session(request)
    if not session or not session.is_authenticated() or not session.access_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    async def call_userinfo(access_token: str) -> httpx.Response:
        async with httpx.AsyncClient(timeout=20.0, verify=settings.keycloak_verify_ssl) as client:
            return await client.get(
                keycloak_userinfo_endpoint(),
                headers={"Authorization": f"Bearer {access_token}"},
            )

    downstream_response = await call_userinfo(session.access_token)

    # If the downstream API rejects the access token, refresh server-side and retry once.
    if downstream_response.status_code == status.HTTP_401_UNAUTHORIZED:
        try:
            session = await refresh_session_tokens(session)
        except BFFAuthError as exc:
            await delete_session(session.session_id)
            clear_session_cookie(response)
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

        downstream_response = await call_userinfo(session.access_token or "")
        set_session_cookie(response, session.session_id, session.ttl_seconds())

    if not downstream_response.is_success:
        raise HTTPException(
            status_code=downstream_response.status_code,
            detail=downstream_response.text,
        )

    payload = downstream_response.json()
    user = session.user.model_dump() if session.user else build_user(payload).model_dump()
    return JSONResponse(
        status_code=200,
        content={
            "message": "BFF downstream call completed with server-side tokens only",
            "user": user,
            "downstream": payload,
        },
    )

# This API is created only for testing in local for downstream APIs using Bearer token
@router.get("/v1/auth/token")
async def get_bearer_token(request: Request, response: Response) -> JSONResponse:
    """Return the current session's access token (bearer token).

    Intended for developer / API-testing workflows where callers hold a valid
    session cookie and need the raw JWT to call downstream services directly.
    Automatically refreshes the access token when it is close to expiry.
    """
    cookie_session_id = request.cookies.get(settings.auth_session_cookie_name)
    header_session_id = request.headers.get("x-session-id", "").strip() or None
    session_lookup_id = cookie_session_id or header_session_id
    if not session_lookup_id:
        raw_cookie_header = request.headers.get("cookie")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "message": f"Missing cookie: {settings.auth_session_cookie_name}",
                "hint": "For Bruno/local testing you can send X-Session-Id with the raw session value.",
                "raw_cookie_header": raw_cookie_header,
            },
        )

    session = getattr(request.state, "auth_session", None)
    if not session:
        session = await load_session(request) if cookie_session_id else await get_session_store().get(session_lookup_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session not found for provided cookie/header. Log in against this backend and retry.",
        )

    if not session.access_token and not session.refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session exists but has no auth tokens. Complete login flow again.",
        )

    if session.is_access_token_expired():
        if not session.refresh_token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Access token expired and no refresh token is available.",
            )
        try:
            session = await refresh_session_tokens(session)
        except BFFAuthError as exc:
            await delete_session(session.session_id)
            clear_session_cookie(response, request=request, frontend_origin=session.frontend_origin)
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    if not session.access_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No access token available")

    set_session_cookie(
        response,
        session.session_id,
        session.ttl_seconds(),
        request=request,
        frontend_origin=session.frontend_origin,
    )
    return JSONResponse(
        status_code=200,
        content={"access_token": session.access_token, "token_type": "Bearer"},
    )