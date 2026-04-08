"""Per-user multiplexed SSE connection manager.

Manages persistent Server-Sent Event connections keyed by ``user_id``.
Each user may have up to ``MAX_CONNECTIONS_PER_USER`` concurrent SSE
connections (e.g. multiple browser tabs).  Events are buffered per-user
so that reconnecting clients can replay missed events via
``Last-Event-ID``.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

MAX_CONNECTIONS_PER_USER = 3
MAX_BUFFER_SIZE = 500


@dataclass
class SSEEvent:
    """A single event destined for an SSE stream."""

    event_id: str
    chat_id: str | None
    event_type: str
    data: dict
    timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def to_sse_string(self) -> str:
        """Serialize to the SSE wire format (``id:`` + ``data:`` lines)."""
        payload = {**self.data, "event_id": self.event_id}
        if self.chat_id:
            payload["chat_id"] = self.chat_id
        return f"id: {self.event_id}\ndata: {json.dumps(payload)}\n\n"


@dataclass
class SSEConnection:
    """Represents a single user→server SSE connection."""

    connection_id: str
    user_id: str
    tenant_id: str
    queue: asyncio.Queue[SSEEvent | None]
    created_at: datetime
    last_event_id: str | None = None
    access_token: str = ""


class SSEConnectionManager:
    """Manages per-user multiplexed SSE connections and event buffers."""

    def __init__(self) -> None:
        self._connections: dict[str, list[SSEConnection]] = {}
        self._buffers: dict[str, deque[SSEEvent]] = {}
        self._lock = asyncio.Lock()

    # ------------------------------------------------------------------
    # Connection lifecycle
    # ------------------------------------------------------------------

    async def connect(
        self,
        user_id: str,
        tenant_id: str,
        access_token: str,
        last_event_id: str | None = None,
    ) -> SSEConnection:
        """Register a new SSE connection for *user_id*.

        If the user already has ``MAX_CONNECTIONS_PER_USER`` connections the
        oldest one is evicted (sent a ``None`` sentinel so its generator
        closes gracefully).

        If *last_event_id* is provided, buffered events after that ID are
        enqueued for immediate replay.
        """
        conn = SSEConnection(
            connection_id=uuid.uuid4().hex,
            user_id=user_id,
            tenant_id=tenant_id,
            queue=asyncio.Queue(),
            created_at=datetime.now(timezone.utc),
            last_event_id=last_event_id,
            access_token=access_token,
        )

        async with self._lock:
            conns = self._connections.setdefault(user_id, [])

            # Evict oldest if at capacity
            while len(conns) >= MAX_CONNECTIONS_PER_USER:
                evicted = conns.pop(0)
                logger.info(
                    "Evicting oldest SSE connection %s for user %s",
                    evicted.connection_id,
                    user_id,
                )
                await evicted.queue.put(None)

            conns.append(conn)

            # Replay buffered events after last_event_id
            if last_event_id and user_id in self._buffers:
                replay = False
                for event in self._buffers[user_id]:
                    if replay:
                        await conn.queue.put(event)
                    elif event.event_id == last_event_id:
                        replay = True  # start replaying from the *next* event

        logger.info(
            "SSE connection %s established for user %s (replay_from=%s)",
            conn.connection_id,
            user_id,
            last_event_id,
        )
        return conn

    async def disconnect(self, conn: SSEConnection) -> None:
        """Remove a connection from the registry.  Buffer is preserved."""
        async with self._lock:
            conns = self._connections.get(conn.user_id, [])
            self._connections[conn.user_id] = [
                c for c in conns if c.connection_id != conn.connection_id
            ]
            if not self._connections[conn.user_id]:
                del self._connections[conn.user_id]

        logger.info(
            "SSE connection %s disconnected for user %s",
            conn.connection_id,
            conn.user_id,
        )

    # ------------------------------------------------------------------
    # Event publishing
    # ------------------------------------------------------------------

    async def publish(self, user_id: str, event: SSEEvent) -> None:
        """Buffer *event* and push it to all active connections for *user_id*."""
        async with self._lock:
            buf = self._buffers.setdefault(
                user_id, deque(maxlen=MAX_BUFFER_SIZE)
            )
            buf.append(event)

            for conn in self._connections.get(user_id, []):
                try:
                    conn.queue.put_nowait(event)
                except asyncio.QueueFull:
                    logger.warning(
                        "Queue full for connection %s — dropping event %s",
                        conn.connection_id,
                        event.event_id,
                    )

    # ------------------------------------------------------------------
    # Queries
    # ------------------------------------------------------------------

    def has_active_connection(self, user_id: str) -> bool:
        return bool(self._connections.get(user_id))

    def get_token(self, user_id: str) -> str | None:
        """Return the most recently stored access token for *user_id*."""
        conns = self._connections.get(user_id, [])
        if conns:
            return conns[-1].access_token
        return None

    def update_token(self, user_id: str, token: str) -> None:
        """Update the stored access token on all connections for *user_id*."""
        for conn in self._connections.get(user_id, []):
            conn.access_token = token

    # ------------------------------------------------------------------
    # Shutdown
    # ------------------------------------------------------------------

    async def shutdown(self) -> None:
        """Send ``None`` sentinel to every connection so generators exit."""
        async with self._lock:
            for conns in self._connections.values():
                for conn in conns:
                    try:
                        await conn.queue.put(None)
                    except Exception:
                        pass
            self._connections.clear()
        logger.info("SSEConnectionManager shut down — all connections closed")
