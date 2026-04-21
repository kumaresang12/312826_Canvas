"""WebSocket endpoints for real-time notifications."""

import json
import logging
from collections import defaultdict
from typing import DefaultDict

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..security import extract_tenant_and_user_from_payload, validate_access_token

router = APIRouter(prefix="/ws/v1", tags=["websocket"])
logger = logging.getLogger(__name__)

# WebSocket connections keyed by (tenant_id, user_id)
active_connections: DefaultDict[tuple[str, str], set[WebSocket]] = defaultdict(set)


@router.websocket("/notifications")
async def websocket_notifications(websocket: WebSocket) -> None:
    """WebSocket endpoint for real-time notifications.

    Clients connect and receive push notifications as they are created.
    """
    bearer = None
    auth_header = websocket.headers.get("authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        bearer = auth_header[7:].strip()

    # Browser clients can pass token via query string:
    # ws://host/ws/v1/notifications?access_token=<jwt>
    if not bearer:
        bearer = (websocket.query_params.get("access_token") or "").strip() or None

    # Browser clients can pass token via Sec-WebSocket-Protocol: bearer,<token>
    if not bearer:
        protocol_header = websocket.headers.get("sec-websocket-protocol", "")
        protocols = [part.strip() for part in protocol_header.split(",") if part.strip()]
        if len(protocols) >= 2 and protocols[0].lower() == "bearer":
            bearer = protocols[1]

    if not bearer:
        await websocket.close(code=1008, reason="Missing access token")
        return

    try:
        payload = await validate_access_token(bearer)
        tenant_id, user_id = extract_tenant_and_user_from_payload(payload)
    except ValueError as exc:
        logger.warning("WebSocket authentication failed: %s", exc)
        await websocket.close(code=1008, reason="Unauthorized")
        return

    connection_key = (tenant_id, user_id)

    await websocket.accept()
    active_connections[connection_key].add(websocket)
    logger.info(
        "WebSocket client connected: tenant=%s user=%s active=%d",
        tenant_id,
        user_id,
        len(active_connections[connection_key]),
    )

    try:
        while True:
            # Keep the connection alive, waiting for incoming messages
            # In a real app, you might receive commands like ping/pong
            data = await websocket.receive_text()
            message = json.loads(data)

            if message.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        active_connections[connection_key].discard(websocket)
        if not active_connections[connection_key]:
            del active_connections[connection_key]
        logger.info(
            "WebSocket client disconnected: tenant=%s user=%s",
            tenant_id,
            user_id,
        )
    except Exception as exc:
        logger.exception("WebSocket error: %s", exc)
        active_connections[connection_key].discard(websocket)
        if not active_connections[connection_key]:
            del active_connections[connection_key]


async def broadcast_notification(notification_data: dict) -> None:
    """Broadcast a notification to scoped WebSocket clients.

    Args:
        notification_data: The notification payload dictionary.
    """
    tenant_id = str(notification_data.get("org_id") or "")
    user_id = str(notification_data.get("recipient_user_id") or "")
    if not tenant_id or not user_id:
        logger.warning("Skipping websocket broadcast; org_id or recipient_user_id missing")
        return

    connection_key = (tenant_id, user_id)
    targets = list(active_connections.get(connection_key, set()))
    if not targets:
        return

    message_json = json.dumps({
        "event": "new_notification",
        "data": notification_data,
    })

    # Disconnect list for broken connections
    disconnected = []

    for connection in targets:
        try:
            await connection.send_text(message_json)
        except Exception as exc:
            logger.warning("Failed to send to WebSocket: %s", exc)
            disconnected.append(connection)

    # Clean up disconnected clients
    for connection in disconnected:
        active_connections[connection_key].discard(connection)

    if connection_key in active_connections and not active_connections[connection_key]:
        del active_connections[connection_key]
