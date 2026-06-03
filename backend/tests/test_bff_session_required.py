"""RIAI-5824 — BFFSessionRefreshMiddleware must emit a machine-readable
`session_required` code on /v1/ump/* when the BFF session is gone, so the SPA
can transparently re-run SSO instead of leaking the upstream UMP 401. Non-UMP
paths (/api/*, public /v1/*) must keep their exact prior behaviour.
"""
import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from starlette.requests import Request
from starlette.responses import PlainTextResponse

from app.services import bff_auth
from app.services.bff_auth import BFFAuthError, BFFSessionRefreshMiddleware

SENTINEL_STATUS = 222  # distinct so "passed through to call_next" is unambiguous


def _make_request(path: str) -> Request:
    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": path,
            "headers": [],
            "query_string": b"",
            "scheme": "http",
            "server": ("testserver", 80),
        }
    )


def _call_next() -> AsyncMock:
    return AsyncMock(return_value=PlainTextResponse("downstream", status_code=SENTINEL_STATUS))


def _middleware() -> BFFSessionRefreshMiddleware:
    return BFFSessionRefreshMiddleware(app=MagicMock())


def _body(response) -> dict:
    return json.loads(bytes(response.body))


# --------------------------------------------------------------------------- #
# No session at all                                                           #
# --------------------------------------------------------------------------- #
@pytest.mark.asyncio
async def test_ump_path_no_session_returns_session_required():
    call_next = _call_next()
    with patch.object(bff_auth, "load_session", AsyncMock(return_value=None)):
        resp = await _middleware().dispatch(
            _make_request("/v1/ump/v1/briefs/brief-abc:submit"), call_next
        )
    assert resp.status_code == 401
    assert _body(resp) == {"detail": "Authentication required", "code": "session_required"}
    call_next.assert_not_awaited()  # must NOT forward to the UMP proxy


@pytest.mark.asyncio
async def test_api_path_no_session_unchanged():
    """/api/* keeps the legacy body — no `code` field (no non-UMP regression)."""
    call_next = _call_next()
    with patch.object(bff_auth, "load_session", AsyncMock(return_value=None)):
        resp = await _middleware().dispatch(_make_request("/api/example"), call_next)
    assert resp.status_code == 401
    assert _body(resp) == {"detail": "Authentication required"}
    assert "code" not in _body(resp)
    call_next.assert_not_awaited()


@pytest.mark.asyncio
async def test_public_v1_path_no_session_passes_through():
    """Non-UMP /v1/* may be public — still delegated to route-level security."""
    call_next = _call_next()
    with patch.object(bff_auth, "load_session", AsyncMock(return_value=None)):
        resp = await _middleware().dispatch(_make_request("/v1/auth/me"), call_next)
    assert resp.status_code == SENTINEL_STATUS
    call_next.assert_awaited_once()


@pytest.mark.asyncio
async def test_non_matching_path_passes_through():
    call_next = _call_next()
    with patch.object(bff_auth, "load_session", AsyncMock(return_value=None)) as load:
        resp = await _middleware().dispatch(_make_request("/health"), call_next)
    assert resp.status_code == SENTINEL_STATUS
    call_next.assert_awaited_once()
    load.assert_not_awaited()  # short-circuits before even loading a session


# --------------------------------------------------------------------------- #
# Session exists but its refresh token is spent                               #
# --------------------------------------------------------------------------- #
def _expired_session() -> MagicMock:
    session = MagicMock()
    session.is_authenticated.return_value = True
    session.is_access_token_expired.return_value = True
    session.session_id = "sid-123"
    session.frontend_origin = None
    return session


@pytest.mark.asyncio
async def test_ump_path_refresh_failure_returns_session_required():
    call_next = _call_next()
    with (
        patch.object(bff_auth, "load_session", AsyncMock(return_value=_expired_session())),
        patch.object(bff_auth, "refresh_session_tokens", AsyncMock(side_effect=BFFAuthError("spent"))),
        patch.object(bff_auth, "delete_session", AsyncMock()),
        patch.object(bff_auth, "clear_session_cookie", MagicMock()),
    ):
        resp = await _middleware().dispatch(_make_request("/v1/ump/v1/briefs:stream"), call_next)
    assert resp.status_code == 401
    assert _body(resp) == {"detail": "Session expired", "code": "session_required"}
    call_next.assert_not_awaited()


@pytest.mark.asyncio
async def test_api_path_refresh_failure_unchanged():
    call_next = _call_next()
    with (
        patch.object(bff_auth, "load_session", AsyncMock(return_value=_expired_session())),
        patch.object(bff_auth, "refresh_session_tokens", AsyncMock(side_effect=BFFAuthError("spent"))),
        patch.object(bff_auth, "delete_session", AsyncMock()),
        patch.object(bff_auth, "clear_session_cookie", MagicMock()),
    ):
        resp = await _middleware().dispatch(_make_request("/api/example"), call_next)
    assert resp.status_code == 401
    assert _body(resp) == {"detail": "Session expired"}
    assert "code" not in _body(resp)
