"""Helpers to poll Enterprise Memory ingestion status (sync + async).

Provides:
- wait_for_ingestion_ready_async(...)
- wait_for_ingestion_ready_sync(...)

These functions centralize polling behavior so callers can reuse the same logic
for artifact and project-context workflows.
"""
from __future__ import annotations

import time
import asyncio
import logging
from typing import Any, Dict

import httpx
import requests

from app.utils.otel_helper import current_otel_trace_hex

logger = logging.getLogger(__name__)


def _is_ready(response_data: Dict[str, Any]) -> bool:
    """Return True when the EM response indicates ingestion is finished.

    Criteria:
    - `ingestion_status` or `status` not equal to PENDING
    - OR all `documents[].status` are not PENDING/PROCESSING
    """
    if not isinstance(response_data, dict):
        return False
    status = (response_data.get("ingestion_status") or response_data.get("status") or "").upper()
    if status and status != "PENDING":
        return True
    documents = response_data.get("documents") or []
    if documents and isinstance(documents, list):
        all_done = all(
            (d.get("status") or "").upper() not in ("PENDING", "PROCESSING")
            for d in documents
            if isinstance(d, dict)
        )
        if all_done:
            return True
    return False


async def wait_for_ingestion_ready_async(
    ingestion_id: str,
    em_api_url: str,
    em_tenant_id: str,
    em_access_token: str | None = None,
    timeout: int = 60,
    start_delay: float = 0,
    initial_interval: float = 1.0,
    max_interval: float = 8.0,
    fixed_attempts: int = 0,
    fixed_interval: float = 5.0,
    trace_id: str | None = None,
) -> Dict[str, Any] | None:
    """Asynchronously poll EM ingestion status until ready or timeout.

    If `fixed_attempts` > 0, performs that many attempts with `fixed_interval`
    between them (after `start_delay`). Otherwise performs fixed-interval
    polling until `timeout` elapses.
    """
    url = f"{em_api_url.rstrip('/')}/v1/ingestions/{ingestion_id}"

    headers: dict[str, str] = {
        "classification-context": "sop",
        "language": "en",
        "tenant-id": em_tenant_id,
        "x-productcaller": "canvas-backend",
    }
    if em_access_token:
        headers["authorization"] = f"Bearer {em_access_token}"
    # OTel-only policy: ignore any caller-supplied trace_id and use the
    # live OpenTelemetry trace_id as the outgoing correlation header.
    otel_trace_id = current_otel_trace_hex()
    if otel_trace_id:
        headers["trace_id"] = otel_trace_id
    logger.info(
        "OTEL-TRACE site=em_poller ingestion_id=%s | outgoing_trace_id=%s",
        ingestion_id,
        otel_trace_id or "<none>",
    )

    if start_delay and start_delay > 0:
        logger.info("Waiting %ds before first EM poll for ingestion %s", start_delay, ingestion_id)
        await asyncio.sleep(start_delay)

    start = asyncio.get_event_loop().time()

    # fixed attempts path
    if fixed_attempts and fixed_attempts > 0:
        async with httpx.AsyncClient(timeout=10.0) as client:
            for attempt in range(fixed_attempts):
                try:
                    resp = await client.get(url, headers=headers)
                    if resp.status_code == 404:
                        logger.info(
                            "EM ingestion status returned 404 for %s (may not be available yet); waiting 3s before retrying",
                            ingestion_id,
                        )
                        await asyncio.sleep(3)
                        continue
                    resp.raise_for_status()
                    data = resp.json()
                    logger.info("EM ingestion poll response for %s (attempt %d/%d): %s", ingestion_id, attempt + 1, fixed_attempts, data)
                    if _is_ready(data):
                        return data
                except httpx.HTTPStatusError as exc:
                    logger.debug("Polling EM ingestion returned HTTP error: %s", exc)
                except Exception as exc:
                    logger.debug("Error polling EM ingestion: %s", exc)

                if attempt < fixed_attempts - 1:
                    await asyncio.sleep(fixed_interval)
        logger.debug("Exhausted %d polling attempts for ingestion %s", fixed_attempts, ingestion_id)
        return None

    # fallback: fixed-interval polling until timeout
    async with httpx.AsyncClient(timeout=10.0) as client:
        while True:
            try:
                resp = await client.get(url, headers=headers)
                if resp.status_code == 404:
                    logger.info(
                        "EM ingestion status returned 404 for %s (may not be available yet); waiting 3s before retrying",
                        ingestion_id,
                    )
                    await asyncio.sleep(3)
                    continue
                resp.raise_for_status()
                data = resp.json()
                logger.info("EM ingestion poll response for %s: %s", ingestion_id, data)
                if _is_ready(data):
                    return data
            except httpx.HTTPStatusError as exc:
                logger.debug("Polling EM ingestion returned HTTP error: %s", exc)
            except Exception as exc:
                logger.debug("Error polling EM ingestion: %s", exc)

            now = asyncio.get_event_loop().time()
            if timeout > 0 and (now - start) > timeout:
                logger.debug("Timeout waiting for ingestion %s after %ds", ingestion_id, timeout)
                return None

            await asyncio.sleep(fixed_interval)


def wait_for_ingestion_ready_sync(
    ingestion_id: str,
    em_api_url: str,
    em_tenant_id: str,
    em_access_token: str | None = None,
    start_delay: float = 5,
    attempts: int = 6,
    interval: float = 5,
    timeout: int | None = None,
    trace_id: str | None = None,
) -> Dict[str, Any] | None:
    """Synchronously poll EM ingestion status until non-PENDING or attempts exhausted."""
    url = f"{em_api_url.rstrip('/')}/v1/ingestions/{ingestion_id}"

    headers = {
        "Authorization": f"Bearer {em_access_token}" if em_access_token else "",
        "Classification-Context": "sop",
        "Language": "en",
        "Tenant-ID": em_tenant_id,
    }
    # OTel-only policy: ignore any caller-supplied trace_id and use the
    # live OpenTelemetry trace_id as the outgoing correlation header.
    otel_trace_id = current_otel_trace_hex()
    if otel_trace_id:
        headers["trace_id"] = otel_trace_id
    logger.info(
        "OTEL-TRACE site=em_poller ingestion_id=%s | outgoing_trace_id=%s",
        ingestion_id,
        otel_trace_id or "<none>",
    )

    if start_delay and start_delay > 0:
        logger.info("Waiting %ds before first EM poll for ingestion %s", start_delay, ingestion_id)
        time.sleep(start_delay)

    start_time = time.time()
    for attempt in range(attempts):
        try:
            resp = requests.get(url, headers=headers, timeout=10)
            if resp.status_code == 404:
                logger.info("EM ingestion status returned 404 for %s (may not be ready); waiting 3s before retrying", ingestion_id)
                time.sleep(3)
                continue
            resp.raise_for_status()
            data = resp.json()
            logger.info("EM ingestion poll response for %s (attempt %d/%d): %s", ingestion_id, attempt + 1, attempts, data)
            if _is_ready(data):
                return data
        except requests.exceptions.RequestException as e:
            logger.debug("Error polling EM ingestion status: %s", e)

        if attempt < attempts - 1:
            time.sleep(interval)

        if timeout and (time.time() - start_time) > timeout:
            logger.debug("Timeout waiting for ingestion %s after %ds", ingestion_id, timeout)
            return None

    logger.debug("Exhausted %d polling attempts for ingestion %s", attempts, ingestion_id)
    return None
