"""BFF reverse proxy → UMP API.

Mounts at /v1/ump/{path:path} so that BFFSessionRefreshMiddleware runs
first and injects `Authorization: Bearer <access_token>` from the
server-side session.  The browser only sends a session cookie; by the
time the request reaches this handler the Bearer is already in the
request headers.

We stream the full response back — including SSE (text/event-stream)
for the AG-UI /v1/briefs:stream endpoint.
"""
from __future__ import annotations

import logging
import os

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import Response, StreamingResponse
from starlette.background import BackgroundTask

logger = logging.getLogger(__name__)

router = APIRouter(tags=["UMP Proxy"])

_DROP_REQUEST_HEADERS = frozenset(
    {"host", "content-length", "transfer-encoding", "connection", "keep-alive"}
)
_DROP_RESPONSE_HEADERS = frozenset(
    {
        "transfer-encoding",
        "content-encoding",
        "content-length",
        "connection",
        "keep-alive",
    }
)


def _ump_api_url() -> str:
    url = os.getenv("UMP_API_URL", "").rstrip("/")
    if not url:
        raise RuntimeError("UMP_API_URL env var is not configured on the canvas-backend")
    return url


@router.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def ump_proxy(path: str, request: Request) -> Response:
    """Forward every /v1/ump/{path} request to the UMP API.

    BFFSessionRefreshMiddleware has already injected the Bearer token, so
    we just copy headers (including Authorization) + body to the upstream
    and stream back whatever it returns.
    """
    target = f"{_ump_api_url()}/{path}"
    if request.url.query:
        target = f"{target}?{request.url.query}"

    forward_headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in _DROP_REQUEST_HEADERS
    }

    body = await request.body()

    client = httpx.AsyncClient(timeout=httpx.Timeout(300.0))
    try:
        upstream_req = client.build_request(
            method=request.method,
            url=target,
            headers=forward_headers,
            content=body,
        )
        upstream_resp = await client.send(upstream_req, stream=True)
    except Exception:
        await client.aclose()
        logger.exception("UMP proxy error — %s %s", request.method, target)
        return Response(status_code=502, content="Upstream service unavailable")

    resp_headers = {
        k: v
        for k, v in upstream_resp.headers.items()
        if k.lower() not in _DROP_RESPONSE_HEADERS
    }

    async def _cleanup() -> None:
        await upstream_resp.aclose()
        await client.aclose()

    return StreamingResponse(
        upstream_resp.aiter_bytes(),
        status_code=upstream_resp.status_code,
        headers=resp_headers,
        media_type=upstream_resp.headers.get("content-type"),
        background=BackgroundTask(_cleanup),
    )
