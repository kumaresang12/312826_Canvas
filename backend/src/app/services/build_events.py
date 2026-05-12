"""
In-process SSE event bus for agent build status streaming.
Multi-pod note: requires sticky sessions on the ingress (nginx affinity cookie) so the
pod running the build also serves the SSE client.
"""

import asyncio
import logging
from collections import defaultdict

logger = logging.getLogger(__name__)

# agent_id -> list of asyncio.Queue (one per connected SSE client)
_queues: dict[str, list[asyncio.Queue]] = defaultdict(list)

# agent_id -> last terminal event, so late-connecting clients get immediate result
_terminal: dict[str, dict] = {}

TERMINAL_TYPES = frozenset({"ready", "failed"})


def subscribe(agent_id: str) -> asyncio.Queue:
    """Register a new SSE client for an agent's build events."""
    q: asyncio.Queue = asyncio.Queue(maxsize=64)
    _queues[agent_id].append(q)
    return q


def unsubscribe(agent_id: str, q: asyncio.Queue) -> None:
    """Remove a client queue when the SSE connection closes."""
    bucket = _queues.get(agent_id)
    if bucket and q in bucket:
        bucket.remove(q)
    if not _queues.get(agent_id):
        _queues.pop(agent_id, None)


def emit(agent_id: str, event: dict) -> None:
    """
    Push an event to all queues subscribed to agent_id.
    Safe to call from async context (event-loop thread).
    Stores terminal events so late-connecting clients receive them immediately.
    """
    if event.get("type") in TERMINAL_TYPES:
        _terminal[agent_id] = event

    for q in list(_queues.get(agent_id, [])):
        try:
            q.put_nowait(event)
        except asyncio.QueueFull:
            logger.warning("Build event queue full for agent %s — dropping event", agent_id)


def get_terminal(agent_id: str) -> dict | None:
    """Return the last terminal event for an agent, or None if still in progress."""
    return _terminal.get(agent_id)


def clear(agent_id: str) -> None:
    """Remove all state for an agent — call at the start of every rebuild."""
    _queues.pop(agent_id, None)
    _terminal.pop(agent_id, None)
