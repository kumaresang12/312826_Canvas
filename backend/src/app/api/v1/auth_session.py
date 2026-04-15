"""Redis-backed auth session endpoints.

These endpoints allow the frontend to keep JWTs out of localStorage by storing
all token material in Redis and binding it to an HttpOnly cookie.
"""

from __future__ import annotations

import json
import logging
import secrets
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from redis.asyncio import Redis

from app.core.config import settings
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)

router = APIRouter()

_REDIS_CLIENT: Redis | None = None
_SESSION_KEY_PREFIX = "auth:session:"
_MIN_TTL_SECONDS = 300


class TokenSessionPayload(BaseModel):
    access_token: str = Field(min_length=1)
    refresh_token: str = Field(min_length=1)
    id_token: str = Field(min_length=1)
    expires_in: int = Field(gt=0)
    refresh_expires_in: int | None = Field(default=None, gt=0)


class TokenSessionResponse(BaseModel):
    access_token: str
    refresh_token: str
    id_token: str
    expires_in: int
    expires_at: int


def _get_redis_client() -> Redis:
    global _REDIS_CLIENT
    if _REDIS_CLIENT is None:
        _REDIS_CLIENT = Redis.from_url(settings.redis_url, decode_responses=True)
    return _REDIS_CLIENT


def _session_key(session_id: str) -> str:
    return f"{_SESSION_KEY_PREFIX}{session_id}"


def _new_session_id() -> str:
    return secrets.token_urlsafe(48)


def _ttl_seconds(payload: TokenSessionPayload) -> int:
    # Keep the session alive as long as the refresh token is valid where possible.
    if payload.refresh_expires_in:
        return max(payload.refresh_expires_in, _MIN_TTL_SECONDS)
    return max(payload.expires_in, _MIN_TTL_SECONDS)


def _expires_at(expires_in: int) -> int:
    now = int(datetime.now(tz=timezone.utc).timestamp())
    return now + max(expires_in, 0)


def _set_session_cookie(response: Response, session_id: str, max_age_seconds: int) -> None:
    response.set_cookie(
        key=settings.auth_session_cookie_name,
        value=session_id,
        max_age=max_age_seconds,
        httponly=True,
        secure=settings.auth_session_cookie_secure,
        samesite=settings.auth_session_cookie_samesite,
        domain=settings.auth_session_cookie_domain,
        path="/",
    )


def _delete_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.auth_session_cookie_name,
        httponly=True,
        secure=settings.auth_session_cookie_secure,
        samesite=settings.auth_session_cookie_samesite,
        domain=settings.auth_session_cookie_domain,
        path="/",
    )


async def _read_session_data(session_id: str) -> dict | None:
    redis_client = _get_redis_client()
    raw = await redis_client.get(_session_key(session_id))
    if not raw:
        return None
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except json.JSONDecodeError:
        logger.warning("Invalid JSON in auth session for session_id=%s", session_id)
        return None


async def _persist_session(
    session_id: str,
    payload: TokenSessionPayload,
) -> None:
    redis_client = _get_redis_client()
    session_payload = {
        "access_token": payload.access_token,
        "refresh_token": payload.refresh_token,
        "id_token": payload.id_token,
        "expires_in": payload.expires_in,
        "expires_at": _expires_at(payload.expires_in),
    }
    await redis_client.set(
        _session_key(session_id),
        json.dumps(session_payload),
        ex=_ttl_seconds(payload),
    )


async def _get_session_id(request: Request) -> str | None:
    cookie_value = request.cookies.get(settings.auth_session_cookie_name)
    if not cookie_value:
        return None
    return cookie_value.strip() or None


@router.post("/session", response_model=TokenSessionResponse, status_code=status.HTTP_200_OK)
async def create_or_update_session(payload: TokenSessionPayload, response: Response, request: Request) -> TokenSessionResponse:
    """Store token material in Redis and bind it to an HttpOnly session cookie."""
    try:
        print("Validating access token during session creation/update", payload.access_token, payload.expires_in)
        validate_access_token(payload.access_token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=f"Invalid token payload: {exc}") from exc

    session_id = await _get_session_id(request) or _new_session_id()
    await _persist_session(session_id, payload)
    _set_session_cookie(response, session_id, max_age_seconds=_ttl_seconds(payload))

    return TokenSessionResponse(
        access_token=payload.access_token,
        refresh_token=payload.refresh_token,
        id_token=payload.id_token,
        expires_in=payload.expires_in,
        expires_at=_expires_at(payload.expires_in),
    )


@router.get("/session", response_model=TokenSessionResponse, status_code=status.HTTP_200_OK)
async def get_session(request: Request) -> TokenSessionResponse:
    """Retrieve token material for the current auth session cookie."""
    session_id = await _get_session_id(request)
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session cookie is missing")

    session_data = await _read_session_data(session_id)
    if not session_data:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session not found")

    return TokenSessionResponse(
        access_token=str(session_data.get("access_token", "")),
        refresh_token=str(session_data.get("refresh_token", "")),
        id_token=str(session_data.get("id_token", "")),
        expires_in=int(session_data.get("expires_in", 0)),
        expires_at=int(session_data.get("expires_at", 0)),
    )


@router.post("/session/refresh", response_model=TokenSessionResponse, status_code=status.HTTP_200_OK)
async def refresh_session(request: Request, response: Response) -> TokenSessionResponse:
    """Refresh tokens server-side using the refresh token stored in Redis."""
    session_id = await _get_session_id(request)
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session cookie is missing")

    session_data = await _read_session_data(session_id)
    if not session_data:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session not found")

    refresh_token = str(session_data.get("refresh_token", "")).strip()
    if not refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token not found")

    token_url = f"{settings.keycloak_url}/realms/{settings.keycloak_realm}/protocol/openid-connect/token"
    form_data = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": settings.keycloak_client_id,
    }
    if settings.keycloak_client_secret:
        form_data["client_secret"] = settings.keycloak_client_secret

    async with httpx.AsyncClient(timeout=20.0) as client:
        kc_response = await client.post(
            token_url,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            data=form_data,
        )

    if not kc_response.is_success:
        logger.warning("Session refresh failed with Keycloak status=%s", kc_response.status_code)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token refresh failed")

    data = kc_response.json()
    next_payload = TokenSessionPayload(
        access_token=str(data.get("access_token", "")),
        refresh_token=str(data.get("refresh_token", "")),
        id_token=str(data.get("id_token", "")),
        expires_in=int(data.get("expires_in", 0)),
        refresh_expires_in=int(data.get("refresh_expires_in", 0)) if data.get("refresh_expires_in") else None,
    )

    try:
        validate_access_token(next_payload.access_token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=f"Invalid refreshed access token: {exc}") from exc

    await _persist_session(session_id, next_payload)
    _set_session_cookie(response, session_id, max_age_seconds=_ttl_seconds(next_payload))

    return TokenSessionResponse(
        access_token=next_payload.access_token,
        refresh_token=next_payload.refresh_token,
        id_token=next_payload.id_token,
        expires_in=next_payload.expires_in,
        expires_at=_expires_at(next_payload.expires_in),
    )


@router.delete("/session", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(request: Request, response: Response) -> Response:
    """Delete the current auth session from Redis and clear the cookie."""
    session_id = await _get_session_id(request)
    if session_id:
        redis_client = _get_redis_client()
        await redis_client.delete(_session_key(session_id))

    _delete_session_cookie(response)
    return response
