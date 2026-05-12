"""Shared async HTTP client with connection pooling.

A single persistent httpx.AsyncClient is reused across all outbound calls
(Integration Hub, Keycloak token exchange, etc.) to avoid the overhead of
opening a new TCP connection on every request.

Usage:
    from app.utils.http_client import get_http_client

    client = get_http_client()
    response = await client.get(url, headers=headers)

Lifecycle:
    Call `init_http_client()` at app startup and `close_http_client()` at shutdown.
    Both are called from app/main.py lifespan.
"""

from __future__ import annotations

import logging

import httpx

logger = logging.getLogger(__name__)

_http_client: httpx.AsyncClient | None = None

# Connection pool limits — enough headroom for 4 replicas under moderate load.
_POOL_LIMITS = httpx.Limits(
    max_connections=100,
    max_keepalive_connections=20,
    keepalive_expiry=30,
)

_DEFAULT_TIMEOUT = httpx.Timeout(
    connect=5.0,   # TCP connect
    read=30.0,     # response read (streaming calls may override)
    write=10.0,
    pool=5.0,      # wait for a free connection from pool
)


def init_http_client() -> None:
    global _http_client
    _http_client = httpx.AsyncClient(
        limits=_POOL_LIMITS,
        timeout=_DEFAULT_TIMEOUT,
        http2=False,  # keep HTTP/1.1 unless IH explicitly supports h2
    )
    logger.info("Shared HTTP client initialised (pool max=%d)", _POOL_LIMITS.max_connections)


async def close_http_client() -> None:
    global _http_client
    if _http_client is not None:
        await _http_client.aclose()
        _http_client = None
        logger.info("Shared HTTP client closed")


def get_http_client() -> httpx.AsyncClient:
    """Return the shared client.  Falls back to a fresh client when called
    outside of the FastAPI lifespan (e.g. tests) so callers never get None."""
    if _http_client is None:
        logger.warning(
            "Shared HTTP client not initialised — creating a one-off client. "
            "Call init_http_client() during app startup."
        )
        return httpx.AsyncClient(timeout=_DEFAULT_TIMEOUT)
    return _http_client
