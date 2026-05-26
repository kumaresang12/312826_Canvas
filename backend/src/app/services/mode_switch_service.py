"""Mode Switch Service

Detects when IH transitions from any non-ask flow to the "ask" flow mid-stream
and holds the buffered events pending a user decision.

Redis (when configured) makes state cross-pod safe; falls back to in-process
asyncio structures for single-pod / dev deployments.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

logger = logging.getLogger(__name__)

_BUFFER_TTL = 300  # 5 minutes
_DECISION_TTL = 300

# ---------------------------------------------------------------------------
# In-memory fallback (single-pod / dev only)
# ---------------------------------------------------------------------------
_mem_buffers: dict[str, list[str]] = {}
_mem_meta: dict[str, dict] = {}
_mem_decisions: dict[str, str] = {}


def _mem_key(chat_id: str, stream_id: str) -> str:
    return f"{chat_id}:{stream_id}"


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------


class ModeSwitchService:
    """Manages mode-switch state (buffer + decision) across pods via Redis.

    Falls back to in-process structures when Redis is not available.
    """

    def __init__(self, redis_url: str | None = None) -> None:
        self._redis_url = redis_url or ""
        self._redis: Any | None = None
        self._redis_unavailable = False

    async def _get_redis(self) -> Any | None:
        if self._redis_unavailable:
            return None
        if self._redis is not None:
            return self._redis
        if not self._redis_url:
            return None
        try:
            from redis.asyncio import Redis  # type: ignore[import]

            self._redis = Redis.from_url(
                self._redis_url,
                decode_responses=True,
                socket_connect_timeout=2,
            )
            # Quick connectivity check
            await self._redis.ping()
            return self._redis
        except Exception as exc:
            logger.warning(
                "ModeSwitchService: Redis unavailable (%s), using in-memory fallback",
                exc,
            )
            self._redis = None
            self._redis_unavailable = True
            return None

    # ------------------------------------------------------------------
    # Buffer
    # ------------------------------------------------------------------

    async def store_buffer(
        self,
        chat_id: str,
        stream_id: str,
        events: list[str],
        meta: dict | None = None,
    ) -> None:
        """Persist buffered SSE lines and optional request metadata."""
        redis = await self._get_redis()
        if redis:
            buf_key = f"mode_switch:buffer:{chat_id}:{stream_id}"
            meta_key = f"mode_switch:meta:{chat_id}:{stream_id}"
            if events:
                await redis.rpush(buf_key, *events)
                await redis.expire(buf_key, _BUFFER_TTL)
            if meta:
                await redis.set(meta_key, json.dumps(meta), ex=_BUFFER_TTL)
        else:
            k = _mem_key(chat_id, stream_id)
            _mem_buffers[k] = list(events)
            if meta:
                _mem_meta[k] = meta

    async def get_and_clear_buffer(self, chat_id: str, stream_id: str) -> list[str]:
        """Retrieve and delete buffered SSE lines."""
        redis = await self._get_redis()
        if redis:
            buf_key = f"mode_switch:buffer:{chat_id}:{stream_id}"
            events: list[str] = await redis.lrange(buf_key, 0, -1)
            await redis.delete(buf_key)
            return events or []
        else:
            k = _mem_key(chat_id, stream_id)
            return _mem_buffers.pop(k, [])

    async def get_meta(self, chat_id: str, stream_id: str) -> dict:
        """Return stored request metadata (original_message, tenant_id, etc.)."""
        redis = await self._get_redis()
        if redis:
            meta_key = f"mode_switch:meta:{chat_id}:{stream_id}"
            raw = await redis.get(meta_key)
            if raw:
                try:
                    return json.loads(raw)
                except Exception:
                    pass
            return {}
        else:
            return _mem_meta.get(_mem_key(chat_id, stream_id), {})

    # ------------------------------------------------------------------
    # Decision
    # ------------------------------------------------------------------

    async def store_decision(
        self, chat_id: str, stream_id: str, decision: str
    ) -> None:
        """Persist the user's decision (called by the decision endpoint)."""
        redis = await self._get_redis()
        if redis:
            key = f"mode_switch:decision:{chat_id}:{stream_id}"
            await redis.set(key, decision, ex=_DECISION_TTL)
        else:
            _mem_decisions[_mem_key(chat_id, stream_id)] = decision

    async def get_decision(self, chat_id: str, stream_id: str) -> str | None:
        """Read the stored decision without deleting it."""
        redis = await self._get_redis()
        if redis:
            key = f"mode_switch:decision:{chat_id}:{stream_id}"
            return await redis.get(key)
        else:
            return _mem_decisions.get(_mem_key(chat_id, stream_id))

    # ------------------------------------------------------------------
    # Cleanup
    # ------------------------------------------------------------------

    async def cleanup(self, chat_id: str, stream_id: str) -> None:
        """Delete all Redis keys for this mode-switch interaction."""
        redis = await self._get_redis()
        if redis:
            await redis.delete(
                f"mode_switch:buffer:{chat_id}:{stream_id}",
                f"mode_switch:meta:{chat_id}:{stream_id}",
                f"mode_switch:decision:{chat_id}:{stream_id}",
            )
        else:
            k = _mem_key(chat_id, stream_id)
            _mem_buffers.pop(k, None)
            _mem_meta.pop(k, None)
            _mem_decisions.pop(k, None)


# ---------------------------------------------------------------------------
# Singleton
# ---------------------------------------------------------------------------

_instance: ModeSwitchService | None = None


def get_mode_switch_service() -> ModeSwitchService:
    global _instance
    if _instance is None:
        from app.core.config import settings  # noqa: PLC0415

        _instance = ModeSwitchService(redis_url=getattr(settings, "redis_url", "") or "")
    return _instance
