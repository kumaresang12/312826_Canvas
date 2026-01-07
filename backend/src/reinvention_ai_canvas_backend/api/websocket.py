"""
Canvas WebSocket Handler for Real-time Collaboration
"""

import json
from datetime import datetime
from typing import Any

import structlog
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

logger = structlog.get_logger(__name__)
websocket_router = APIRouter()


class ConnectionManager:
    """Manages WebSocket connections for real-time collaboration."""

    def __init__(self) -> None:
        # canvas_id -> list of websocket connections
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, canvas_id: str) -> None:
        """Accept a new WebSocket connection."""
        await websocket.accept()
        if canvas_id not in self.active_connections:
            self.active_connections[canvas_id] = []
        self.active_connections[canvas_id].append(websocket)
        logger.info("WebSocket connected", canvas_id=canvas_id)

    def disconnect(self, websocket: WebSocket, canvas_id: str) -> None:
        """Remove a WebSocket connection."""
        if canvas_id in self.active_connections:
            self.active_connections[canvas_id].remove(websocket)
            if not self.active_connections[canvas_id]:
                del self.active_connections[canvas_id]
        logger.info("WebSocket disconnected", canvas_id=canvas_id)

    async def broadcast(self, canvas_id: str, message: dict[str, Any], exclude: WebSocket | None = None) -> None:
        """Broadcast a message to all connections for a canvas."""
        if canvas_id not in self.active_connections:
            return

        for connection in self.active_connections[canvas_id]:
            if connection != exclude:
                try:
                    await connection.send_json(message)
                except Exception as e:
                    logger.error("Failed to send message", error=str(e))

    def get_connection_count(self, canvas_id: str) -> int:
        """Get the number of connections for a canvas."""
        return len(self.active_connections.get(canvas_id, []))


manager = ConnectionManager()


@websocket_router.websocket("/canvas/{canvas_id}")
async def canvas_websocket(websocket: WebSocket, canvas_id: str) -> None:
    """WebSocket endpoint for real-time canvas collaboration."""
    await manager.connect(websocket, canvas_id)

    # Notify others of new connection
    await manager.broadcast(
        canvas_id,
        {
            "type": "user_joined",
            "timestamp": datetime.utcnow().isoformat(),
            "connections": manager.get_connection_count(canvas_id),
        },
        exclude=websocket,
    )

    try:
        while True:
            # Receive message from client
            data = await websocket.receive_text()
            message = json.loads(data)

            # Add timestamp
            message["timestamp"] = datetime.utcnow().isoformat()

            # Handle different message types
            match message.get("type"):
                case "node_created" | "node_updated" | "node_deleted":
                    # Broadcast node changes
                    await manager.broadcast(canvas_id, message, exclude=websocket)

                case "connection_created" | "connection_deleted":
                    # Broadcast connection changes
                    await manager.broadcast(canvas_id, message, exclude=websocket)

                case "cursor_move":
                    # Broadcast cursor position (for showing other users' cursors)
                    await manager.broadcast(canvas_id, message, exclude=websocket)

                case "selection_change":
                    # Broadcast selection changes
                    await manager.broadcast(canvas_id, message, exclude=websocket)

                case "ping":
                    # Respond to ping with pong
                    await websocket.send_json({"type": "pong", "timestamp": message["timestamp"]})

                case _:
                    logger.warning("Unknown message type", type=message.get("type"))

    except WebSocketDisconnect:
        manager.disconnect(websocket, canvas_id)
        # Notify others of disconnection
        await manager.broadcast(
            canvas_id,
            {
                "type": "user_left",
                "timestamp": datetime.utcnow().isoformat(),
                "connections": manager.get_connection_count(canvas_id),
            },
        )
    except Exception as e:
        logger.error("WebSocket error", error=str(e))
        manager.disconnect(websocket, canvas_id)

