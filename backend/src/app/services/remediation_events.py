"""
In-process SSE event bus for remediation stream events.

Keyed by chat_id (str).  All emitted SSE strings are buffered so that a
client reconnecting after a page refresh receives the full replay before
continuing to receive live events.

Multi-pod note: requires sticky sessions on the ingress (nginx ip-hash or
cookie affinity) so the pod running the IH stream also serves SSE clients.
"""

import asyncio
import logging
from collections import defaultdict

logger = logging.getLogger(__name__)

# chat_id -> list of asyncio.Queue (one per connected SSE client)
_queues: dict[str, list[asyncio.Queue]] = defaultdict(list)

# chat_id -> ordered list of every raw SSE string emitted (replay buffer)
_buffers: dict[str, list[str]] = defaultdict(list)

# chat_id -> True once the background task has finished
_done: dict[str, bool] = {}


def subscribe(chat_id: str) -> asyncio.Queue:
    """Register a new SSE client for a chat's remediation stream."""
    q: asyncio.Queue = asyncio.Queue(maxsize=512)
    _queues[chat_id].append(q)
    return q


def unsubscribe(chat_id: str, q: asyncio.Queue) -> None:
    """Remove a client queue when the SSE connection closes."""
    bucket = _queues.get(chat_id)
    if bucket and q in bucket:
        bucket.remove(q)
    if not _queues.get(chat_id):
        _queues.pop(chat_id, None)


def emit(chat_id: str, event: str) -> None:
    """Push a raw SSE string to all subscribers and append it to the replay buffer."""
    _buffers[chat_id].append(event)
    for q in list(_queues.get(chat_id, [])):
        try:
            q.put_nowait(event)
        except asyncio.QueueFull:
            logger.warning(
                "Remediation event queue full for chat %s — dropping event", chat_id
            )


def mark_done(chat_id: str) -> None:
    """Signal that the remediation stream has finished.

    Sends a None sentinel to all waiting consumers so they can close cleanly.
    Schedules the in-memory buffer for cleanup after a short delay so that
    late-connecting clients can still replay events, but memory is not held
    indefinitely.
    """
    _done[chat_id] = True
    for q in list(_queues.get(chat_id, [])):
        try:
            q.put_nowait(None)
        except asyncio.QueueFull:
            pass

    # Schedule buffer cleanup: keep replay available for 5 minutes after
    # completion, then release the memory.
    async def _delayed_clear() -> None:
        await asyncio.sleep(300)  # 5 minutes
        _buffers.pop(chat_id, None)
        # _done is intentionally kept: late-connecting clients (after buffer is
        # gone) still need is_done() == True so the SSE endpoint closes
        # immediately instead of waiting on a dead queue.
        logger.debug("Remediation buffer cleared for chat %s", chat_id)

    try:
        loop = asyncio.get_running_loop()
        loop.create_task(_delayed_clear())
    except RuntimeError:
        # No running loop (e.g. during tests); skip the cleanup task.
        pass


def is_done(chat_id: str) -> bool:
    """Return True if the remediation stream for this chat has finished."""
    return _done.get(chat_id, False)


def get_buffer(chat_id: str) -> list[str]:
    """Return a snapshot of all buffered SSE strings for replay."""
    return list(_buffers.get(chat_id, []))


def clear(chat_id: str) -> None:
    """Remove all state for a chat — call before starting a new remediation."""
    _queues.pop(chat_id, None)
    _buffers.pop(chat_id, None)
    _done.pop(chat_id, None)
