"""SSE multiplexed streaming endpoint.

Provides ``GET /connect`` for establishing a persistent per-user SSE
connection and ``POST /refresh-token`` for updating the stored JWT
without dropping the connection.
"""

from __future__ import annotations

import asyncio
import logging
from typing import AsyncGenerator

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.services.sse_connection_manager import SSEConnection, SSEConnectionManager

logger = logging.getLogger(__name__)
security = HTTPBearer()
router = APIRouter()

HEARTBEAT_INTERVAL_SECONDS = 15


def _get_connection_manager(request: Request) -> SSEConnectionManager:
    return request.app.state.connection_manager


def _require_tenant_and_user(
    credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


async def _event_generator(
    conn: SSEConnection,
    request: Request,
    manager: SSEConnectionManager,
) -> AsyncGenerator[str, None]:
    """Async generator that yields SSE events from the connection queue.

    Emits a heartbeat comment every ``HEARTBEAT_INTERVAL_SECONDS`` to keep
    the connection alive through proxies/load-balancers.
    """
    try:
        while True:
            if await request.is_disconnected():
                break

            try:
                event = await asyncio.wait_for(
                    conn.queue.get(), timeout=HEARTBEAT_INTERVAL_SECONDS
                )
            except asyncio.TimeoutError:
                # Heartbeat — SSE comment line (ignored by clients)
                yield ": heartbeat\n\n"
                continue

            if event is None:
                # Sentinel — connection evicted or server shutting down
                break

            yield event.to_sse_string()
    finally:
        await manager.disconnect(conn)


@router.get("/connect")
async def sse_connect(
    request: Request,
    last_event_id: str | None = Query(None, alias="last_event_id"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Establish a persistent multiplexed SSE connection.

    The client should include ``Authorization: Bearer <token>`` and may pass
    ``?last_event_id=<id>`` to replay missed events after a reconnect.
    """
    tenant_id, user_id = _require_tenant_and_user(credentials)
    manager = _get_connection_manager(request)

    conn = await manager.connect(
        user_id=user_id,
        tenant_id=tenant_id,
        access_token=credentials.credentials,
        last_event_id=last_event_id,
    )

    return StreamingResponse(
        _event_generator(conn, request, manager),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@router.post("/refresh-token")
async def refresh_token(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Update the stored JWT for all connections of the calling user.

    Called by the frontend when a token is about to expire so that
    in-flight IH calls can use the new token.
    """
    tenant_id, user_id = _require_tenant_and_user(credentials)
    manager = _get_connection_manager(request)
    manager.update_token(user_id, credentials.credentials)
    return JSONResponse(content={"status": "token_updated"})
