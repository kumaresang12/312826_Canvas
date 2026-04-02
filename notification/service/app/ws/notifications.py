"""WebSocket endpoints for real-time notifications."""

import json
import logging
from typing import Set

from fastapi import APIRouter, WebSocketDisconnect, WebSocket, status

router = APIRouter(prefix="/ws/v1", tags=["websocket"])
logger = logging.getLogger(__name__)

# Global set of active WebSocket connections
active_connections: Set[WebSocket] = set()


@router.websocket("/notifications")
async def websocket_notifications(websocket: WebSocket) -> None:
    """WebSocket endpoint for real-time notifications.

    Clients connect and receive push notifications as they are created.
    """
    await websocket.accept()
    active_connections.add(websocket)
    logger.info("WebSocket client connected. Active connections: %d", len(active_connections))

    try:
        while True:
            # Keep the connection alive, waiting for incoming messages
            # In a real app, you might receive commands like ping/pong
            data = await websocket.receive_text()
            message = json.loads(data)

            if message.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        active_connections.discard(websocket)
        logger.info("WebSocket client disconnected. Active connections: %d", len(active_connections))
    except Exception as exc:
        logger.exception("WebSocket error: %s", exc)
        active_connections.discard(websocket)


async def broadcast_notification(notification_data: dict) -> None:
    """Broadcast a notification to all connected WebSocket clients.

    Args:
        notification_data: The notification to broadcast as a dictionary.
    """
    message_json = json.dumps({
        "event": "new_notification",
        "data": notification_data,
    })

    # Disconnect list for broken connections
    disconnected = []

    for connection in active_connections:
        try:
            await connection.send_text(message_json)
        except Exception as exc:
            logger.warning("Failed to send to WebSocket: %s", exc)
            disconnected.append(connection)

    # Clean up disconnected clients
    for connection in disconnected:
        active_connections.discard(connection)
