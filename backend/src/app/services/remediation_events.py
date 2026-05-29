"""SSE event bus for remediation stream events.

When ``settings.redis_url`` is configured, events are published via Redis
Pub/Sub and buffered in a Redis List so that **any pod** can serve any SSE
client regardless of which pod is running the background IH task.

When Redis is not configured (local dev / single-pod), the original
in-process asyncio.Queue approach is used as a fallback — no infrastructure
change required to run locally.

Redis keys (all with a 1-hour TTL to avoid leaking memory on failed runs):
  remediation:buffer:{chat_id}   Redis List   — replay buffer (RPUSH / LRANGE)
    remediation:held:{chat_id}      Redis Hash   — staged HITL payloads keyed by request_id
  remediation:done:{chat_id}     Redis String — set to "1" when stream finishes
  Pub/Sub channel: remediation:events:{chat_id}
  Completion sentinel published to channel: ``\\x00DONE\\x00``
"""

import asyncio
import json
import logging
from collections import defaultdict
from typing import AsyncGenerator

logger = logging.getLogger(__name__)

_SENTINEL = "\x00DONE\x00"
_TTL = 3600  # seconds — all Redis keys expire after 1 hour


# ── Redis client (lazy singleton) ─────────────────────────────────────────────

_redis_client = None


def _get_redis():
    """Return the module-level async Redis client, or None when not configured."""
    global _redis_client
    if _redis_client is not None:
        return _redis_client

    try:
        from app.core.config import settings
        url = (settings.redis_url or "").strip()
        if not url:
            return None
        from redis.asyncio import Redis
        _redis_client = Redis.from_url(
            url,
            decode_responses=True,
            socket_connect_timeout=2,
            socket_keepalive=True,
        )
        return _redis_client
    except Exception:
        return None


# ── In-memory fallback state ──────────────────────────────────────────────────

# chat_id -> list of asyncio.Queue (one per connected SSE client)
_queues: dict[str, list[asyncio.Queue]] = defaultdict(list)

# chat_id -> ordered list of every raw SSE string emitted (replay buffer)
_buffers: dict[str, list[str]] = defaultdict(list)

# chat_id -> request_id -> list of raw SSE strings held until webhook release
_held_buffers: dict[str, dict[str, list[str]]] = defaultdict(dict)

# chat_id -> True once the background task has finished
_done: dict[str, bool] = {}


# ── Public async API ──────────────────────────────────────────────────────────

async def emit(chat_id: str, event: str) -> None:
    """Push a raw SSE string to the replay buffer and all live subscribers."""
    r = _get_redis()
    if r:
        buf_key = f"remediation:buffer:{chat_id}"
        await r.rpush(buf_key, event)
        await r.expire(buf_key, _TTL)
        await r.publish(f"remediation:events:{chat_id}", event)
    else:
        _buffers[chat_id].append(event)
        for q in list(_queues.get(chat_id, [])):
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                logger.warning("Remediation event queue full for chat %s — dropping event", chat_id)


async def stage_hitl_events(chat_id: str, request_id: str, events: list[str]) -> None:
    """Hold HITL SSE payloads until the webhook acknowledges completion."""
    if not events:
        return

    r = _get_redis()
    if r:
        held_key = f"remediation:held:{chat_id}"
        await r.hset(held_key, request_id, json.dumps(events))
        await r.expire(held_key, _TTL)
        return

    _held_buffers[chat_id][request_id] = list(events)


async def release_hitl_events(
    chat_id: str,
    request_id: str,
    *,
    step_id: str | None = None,
    step_uuid: str | None = None,
    completion_status: str = "completed",
) -> None:
    """Release staged HITL events and append a completion marker to the stream."""
    r = _get_redis()
    if r:
        held_key = f"remediation:held:{chat_id}"
        held_raw = await r.hget(held_key, request_id)
        await r.hdel(held_key, request_id)
        held_events = json.loads(held_raw) if held_raw else []
    else:
        held_events = list(_held_buffers.get(chat_id, {}).pop(request_id, []))

    for event in held_events:
        await emit(chat_id, event)

    completion_event = {
        "type": "system_generated",
        "metadata": {
            "event": "hitl_step_completed",
            "chat_id": chat_id,
            "request_id": request_id,
            "step_id": step_id,
            "step_uuid": step_uuid,
            "step_status": completion_status,
            "message": f"HITL step {step_id or step_uuid or request_id} {completion_status}",
        },
    }
    await emit(chat_id, f"data: {json.dumps(completion_event)}\n\n")


async def mark_done(chat_id: str) -> None:
    """Signal that the remediation stream has finished."""
    r = _get_redis()
    if r:
        done_key = f"remediation:done:{chat_id}"
        await r.set(done_key, "1", ex=_TTL)
        await r.publish(f"remediation:events:{chat_id}", _SENTINEL)
    else:
        _done[chat_id] = True
        for q in list(_queues.get(chat_id, [])):
            try:
                q.put_nowait(None)
            except asyncio.QueueFull:
                pass

        async def _delayed_clear() -> None:
            await asyncio.sleep(300)
            _buffers.pop(chat_id, None)
            _held_buffers.pop(chat_id, None)
            logger.debug("Remediation buffer cleared for chat %s", chat_id)

        try:
            asyncio.get_running_loop().create_task(_delayed_clear())
        except RuntimeError:
            pass


async def get_buffer(chat_id: str) -> list[str]:
    """Return a snapshot of all buffered SSE strings for replay."""
    r = _get_redis()
    if r:
        return await r.lrange(f"remediation:buffer:{chat_id}", 0, -1) or []
    return list(_buffers.get(chat_id, []))


async def is_done(chat_id: str) -> bool:
    """Return True if the remediation stream for this chat has finished."""
    r = _get_redis()
    if r:
        return bool(await r.exists(f"remediation:done:{chat_id}"))
    return _done.get(chat_id, False)


async def clear(chat_id: str) -> None:
    """Remove all state for a chat — call before starting a new remediation."""
    r = _get_redis()
    if r:
        await r.delete(
            f"remediation:buffer:{chat_id}",
            f"remediation:held:{chat_id}",
            f"remediation:done:{chat_id}",
        )
    else:
        _queues.pop(chat_id, None)
        _buffers.pop(chat_id, None)
        _held_buffers.pop(chat_id, None)
        _done.pop(chat_id, None)


async def subscribe_stream(chat_id: str) -> AsyncGenerator[str, None]:
    """Async generator that yields live SSE strings after the replay buffer.

    With Redis: subscribes to the Pub/Sub channel so events are received from
    whichever pod is running the background task.
    Without Redis: reads from a local asyncio.Queue (single-pod only).
    In both cases a heartbeat event is yielded every 25 s on silence.
    """
    r = _get_redis()
    if r:
        async with r.pubsub() as pubsub:
            await pubsub.subscribe(f"remediation:events:{chat_id}")
            while True:
                try:
                    message = await asyncio.wait_for(
                        pubsub.get_message(ignore_subscribe_messages=True, timeout=0.05),
                        timeout=25.0,
                    )
                    if message is None:
                        continue
                    data = message.get("data", "")
                    if data == _SENTINEL:
                        return
                    yield data
                except asyncio.TimeoutError:
                    yield 'data: {"type": "heartbeat"}\n\n'
    else:
        q: asyncio.Queue = asyncio.Queue(maxsize=512)
        _queues[chat_id].append(q)
        try:
            while True:
                try:
                    event = await asyncio.wait_for(q.get(), timeout=25.0)
                    if event is None:  # sentinel — stream finished
                        return
                    yield event
                except asyncio.TimeoutError:
                    yield 'data: {"type": "heartbeat"}\n\n'
        finally:
            bucket = _queues.get(chat_id)
            if bucket and q in bucket:
                bucket.remove(q)
            if not _queues.get(chat_id):
                _queues.pop(chat_id, None)

