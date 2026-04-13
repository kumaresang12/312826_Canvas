import time
import json
import logging
import uuid
from typing import Dict, Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

# Simple in-memory store for pending HITL requests. Keys are request_id -> metadata
# This is intentionally simple for first pass; persistence across restarts is out-of-scope.
_PENDING: Dict[str, Dict[str, Any]] = {}


def register_request(request_id: str, meta: Dict[str, Any]) -> None:
    """Register a pending HITL request with TTL metadata."""
    try:
        _PENDING[request_id] = {"meta": meta, "ts": time.time()}
    except Exception:
        logger.exception("Failed to register HITL request %s", request_id)


def get_pending_request(request_id: str) -> Dict[str, Any] | None:
    try:
        entry = _PENDING.get(request_id)
        if not entry:
            return None
        return entry.get("meta")
    except Exception:
        logger.exception("Failed to read pending HITL request %s", request_id)
        return None


def remove_pending_request(request_id: str) -> None:
    try:
        _PENDING.pop(request_id, None)
    except Exception:
        logger.exception("Failed to remove pending HITL request %s", request_id)


async def forward_response_to_ih(request_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
    """Forward the user's HITL response to Integration Hub.

    This function uses the configured `settings.ih_url` as the base and posts
    the body to a heuristic IH HITL response endpoint. The exact path may be
    environment-specific; adjust `IH_HITL_RESPONSE_PATHS` if needed.
    """
    base = settings.ih_url.rstrip("/")

    # Candidate paths (order matters). Environments may expose slightly different endpoints.
    IH_HITL_RESPONSE_PATHS = [
        "/v1/hitl/tool/response",
        "/v1/hitl-tool-response",
        "/v1/hitl/response",
        "/v1/hitl/tool/response",
    ]

    headers = {"Content-Type": "application/json"}
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    async with httpx.AsyncClient(timeout=60.0) as client:
        last_err = None
        for path in IH_HITL_RESPONSE_PATHS:
            url = base + path
            try:
                logger.debug("Attempting HITL forward to IH URL=%s request_id=%s body=%s", url, request_id, body)
                resp = await client.post(url, json=body, headers=headers)
                resp.raise_for_status()
                try:
                    logger.debug("HITL forward succeeded to %s status=%s", url, resp.status_code)
                    return resp.json()
                except Exception:
                    logger.debug("HITL forward succeeded but failed to parse JSON; returning raw text")
                    return {"status": "ok", "raw_response": resp.text}
            except Exception as e:
                last_err = e
                logger.debug("HITL forward to %s failed: %s", url, e, exc_info=True)

        logger.error("Failed to forward HITL response to IH for request %s; last error: %s", request_id, last_err)
        raise last_err
