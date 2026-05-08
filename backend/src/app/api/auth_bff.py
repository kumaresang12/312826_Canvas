"""Backend-for-frontend auth routes.

The frontend only navigates to /login and calls /api/* or /v1/auth/me with the
opaque session cookie. The backend owns the PKCE verifier, code exchange,
refresh token, and JWT validation lifecycle.
"""

from __future__ import annotations

from urllib.parse import urlencode, urlparse

import httpx
from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel

from app.core.config import settings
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
)

router = APIRouter(tags=["BFF Auth"])


class AuthMeResponse(BaseModel):
    authenticated: bool
    user: dict | None


_FRONTEND_BASE_COOKIE_NAME = "canvas_frontend_base"
_ALLOWED_FRONTEND_BASE_PREFIXES = (
    "http://localhost",
    "https://localhost",
    "http://127.0.0.1",
    "https://127.0.0.1",
)


def _is_allowed_frontend_base(frontend_base: str | None) -> bool:
    value = (frontend_base or "").strip().rstrip("/")
    if not value:
        return False
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return False
    return any(value.startswith(prefix) for prefix in _ALLOWED_FRONTEND_BASE_PREFIXES)


def _set_frontend_base_cookie(response: Response, frontend_base: str) -> None:
    response.set_cookie(
        key=_FRONTEND_BASE_COOKIE_NAME,
        value=frontend_base.strip().rstrip("/"),
        max_age=max(settings.auth_session_ttl_seconds, 60),
        httponly=True,
        secure=settings.auth_session_cookie_secure,
        samesite=settings.auth_session_cookie_samesite,
        domain=settings.auth_session_cookie_domain,
        path=settings.auth_session_cookie_path,
    )


def _get_frontend_base_cookie(request: Request) -> str | None:
    value = (request.cookies.get(_FRONTEND_BASE_COOKIE_NAME) or "").strip().rstrip("/")
    if _is_allowed_frontend_base(value):
        return value
    return None


def _clear_frontend_base_cookie(response: Response) -> None:
    response.delete_cookie(
        key=_FRONTEND_BASE_COOKIE_NAME,
        httponly=True,
        secure=settings.auth_session_cookie_secure,
        samesite=settings.auth_session_cookie_samesite,
        domain=settings.auth_session_cookie_domain,
        path=settings.auth_session_cookie_path,
    )


def _build_frontend_redirect_url(return_to: str | None, request: Request) -> str:
    frontend_base = _get_frontend_base_cookie(request)
    if not frontend_base:
        return frontend_redirect_url(return_to, request=request)
    return f"{frontend_base}{normalize_return_to(return_to)}"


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
        )

    if downstream_call.response.status_code == status.HTTP_401_UNAUTHORIZED:
        await delete_session(downstream_call.session.session_id)
        clear_session_cookie(response)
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
    frontend_base: str | None = None,
) -> RedirectResponse:
    session = await load_session(request)
    if not session:
        session = AuthSession(session_id=generate_session_id())

    session.return_to = normalize_return_to(return_to)
    session.state = generate_state()
    session.code_verifier = generate_code_verifier()

    await save_session(session, ttl_seconds=settings.auth_pre_auth_ttl_seconds)

    response = RedirectResponse(
        url=_authorization_url(request, session.state, generate_code_challenge(session.code_verifier)),
        status_code=302,
    )
    set_session_cookie(response, session.session_id, settings.auth_pre_auth_ttl_seconds)
    if _is_allowed_frontend_base(frontend_base):
        _set_frontend_base_cookie(response, (frontend_base or "").strip())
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
        return RedirectResponse(url=_build_frontend_redirect_url("/", request), status_code=302)

    if error:
        await delete_session(session.session_id)
        redirect = RedirectResponse(url=_build_frontend_redirect_url("/", request), status_code=302)
        clear_session_cookie(redirect)
        return redirect

    if not code or not state or not session.state or state != session.state or not session.code_verifier:
        await delete_session(session.session_id)
        redirect = RedirectResponse(url=_build_frontend_redirect_url("/", request), status_code=302)
        clear_session_cookie(redirect)
        return redirect

    try:
        token_set = await exchange_code_for_tokens(request, code, session.code_verifier)
        apply_token_set(session, token_set)
        await save_session(session)
    except BFFAuthError as exc:
        await delete_session(session.session_id)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    redirect = RedirectResponse(
        url=_build_frontend_redirect_url(session.return_to, request),
        status_code=302,
    )
    set_session_cookie(redirect, session.session_id, session.ttl_seconds())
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
        _build_frontend_redirect_url(redirect_target, request)
        if return_to is not None
        else _build_frontend_redirect_url("/", request)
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
    _clear_frontend_base_cookie(sso_response)
    return sso_response


@router.get("/v1/auth/me", response_model=AuthMeResponse)
async def auth_me(
    request: Request,
    response: Response,
    frontend_base: str | None = None,
) -> AuthMeResponse:
    if _is_allowed_frontend_base(frontend_base):
        _set_frontend_base_cookie(response, (frontend_base or "").strip())

    session = await load_session(request)
    if not session or not session.is_authenticated():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    try:
        session = await ensure_fresh_session(session)
    except BFFAuthError as exc:
        await delete_session(session.session_id)
        clear_session_cookie(response)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    set_session_cookie(response, session.session_id, session.ttl_seconds())
    user_payload = session.user.model_dump() if session.user else None
    if user_payload:
        user_payload.setdefault("id", user_payload.get("sub"))
    return AuthMeResponse(
        authenticated=True,
        user=user_payload,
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