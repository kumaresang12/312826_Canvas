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


def attach_workflow_id_to_pending(workflow_id: str) -> int:
    """Attach the given workflow_id to any pending requests that lack one.

    Returns the number of pending entries updated.
    """
    updated = 0
    try:
        for req_id, entry in list(_PENDING.items()):
            try:
                meta = entry.get("meta") if isinstance(entry, dict) else None
                if not meta:
                    continue
                if not meta.get("workflow_id"):
                    meta["workflow_id"] = workflow_id
                    updated += 1
            except Exception:
                logger.debug("attach_workflow_id_to_pending: failed for %s", req_id, exc_info=True)
    except Exception:
        logger.exception("attach_workflow_id_to_pending: failed to iterate pending requests")
    if updated:
        logger.info("attach_workflow_id_to_pending: attached workflow_id=%s to %d pending requests", workflow_id, updated)
    return updated


async def forward_response_to_ih(request_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
    """Forward the user's HITL response to Integration Hub.

    This function uses the configured `settings.ih_url` as the base and posts
    the body to a heuristic IH HITL response endpoint. The exact path may be
    environment-specific; adjust `IH_HITL_RESPONSE_PATHS` if needed.
    """
    base = settings.ih_url.rstrip("/")

    # Use a single configured path for forwarding. Default to the test-harness
    # path so that environments that expect a single endpoint will work.
    configured_path = getattr(settings, "ih_hitl_response_path", "/v1/hitl-tool-response")

    headers = {"Content-Type": "application/json"}
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    async with httpx.AsyncClient(timeout=60.0) as client:
        last_err = None

        # Retrieve pending request metadata to see if IH supplied a workflow_id
        pending_meta = get_pending_request(request_id)
        workflow_id = None
        pending_event = None
        if pending_meta and isinstance(pending_meta, dict):
            workflow_id = pending_meta.get("workflow_id")
            pending_event = pending_meta.get("event")

        # Determine the single target URL: prefer execution-scoped endpoint when available
        if workflow_id:
            url = f"{base}/v1/execute/{workflow_id}/hitl-tool-response"
        else:
            url = base + configured_path

        async def try_send(target_url: str, payload_to_send: Dict[str, Any]) -> Dict[str, Any]:
            nonlocal last_err
            logger.info("HITL forward: probing IH URL=%s request_id=%s", target_url, request_id)
            logger.info("HITL forward payload for request_id=%s: %s", request_id, payload_to_send)

            # Probe via OPTIONS to determine allowed methods when possible
            allow = None
            try:
                opts = await client.options(target_url, headers=headers)
                allow = opts.headers.get('allow') or opts.headers.get('Allow')
                logger.debug("OPTIONS allow header for %s: %s", target_url, allow)
            except Exception as oe:
                logger.debug("OPTIONS probe failed for %s: %s", target_url, oe)

            methods_to_try = ['POST', 'PUT', 'PATCH']
            if allow:
                allowed = {m.strip().upper() for m in allow.split(',')}
                methods_to_try = [m for m in methods_to_try if m in allowed]
                if not methods_to_try:
                    methods_to_try = ['POST', 'PUT', 'PATCH']

            for method in methods_to_try:
                try:
                    logger.info("HITL forward: trying method=%s url=%s request_id=%s", method, target_url, request_id)
                    if method == 'POST':
                        resp = await client.post(target_url, json=payload_to_send, headers=headers)
                    elif method == 'PUT':
                        resp = await client.put(target_url, json=payload_to_send, headers=headers)
                    else:
                        resp = await client.patch(target_url, json=payload_to_send, headers=headers)

                    logger.debug("HITL forward response status=%s headers=%s", resp.status_code, resp.headers)

                    if resp.status_code == 405:
                        logger.info("Method %s returned 405 for %s", method, target_url)
                        last_err = httpx.HTTPStatusError(f"{method} {target_url} returned 405", request=resp.request, response=resp)
                        continue

                    resp.raise_for_status()
                    try:
                        return resp.json()
                    except Exception:
                        return {"status": "ok", "raw_response": resp.text}
                except Exception as e:
                    last_err = e
                    try:
                        if hasattr(e, 'response') and e.response is not None:
                            logger.debug("HITL forward to %s failed status=%s body=%s", target_url, e.response.status_code, e.response.text)
                    except Exception:
                        logger.debug("HITL forward to %s failed with exception", target_url, exc_info=True)

            # If we reach here, all attempted methods failed
            return None

        # Prepare a sensible payload to send to IH based on pending event metadata
        payload_for_exec = None
        try:
            forwarded = None
            if isinstance(body, dict) and body.get("action") and isinstance(body.get("action"), str):
                action = body.get("action")
                if ":" in action:
                    _, _, rest = action.partition(":")
                    rest = rest.strip()
                    try:
                        parsed = json.loads(rest)
                        forwarded = parsed if isinstance(parsed, dict) else {"value": parsed}
                    except Exception:
                        forwarded = {"action": action}
                else:
                    forwarded = {"action": action}
            else:
                forwarded = body if isinstance(body, dict) else {"value": body}

            if pending_event and isinstance(pending_event, dict):
                merged = dict(pending_event)
                merged.pop("raw", None)
                merged_response = dict(forwarded)
                merged["response"] = merged_response
                payload_for_exec = merged
            else:
                payload_for_exec = forwarded
        except Exception:
            payload_for_exec = body

        # Try the chosen single path only
        result = await try_send(url, payload_for_exec)
        if result is not None:
            return result

        logger.error("Failed to forward HITL response to IH for request %s to url=%s; last error: %s", request_id, url, last_err)
        raise last_err


    async def forward_response_to_execution(workflow_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
        """Forward a HITL response directly to an execution-scoped IH endpoint.

        This is used when the frontend posts a response that includes a resolved
        `workflow_id` but no `request_id` (the test UI pattern).
        """
        base = settings.ih_url.rstrip("/")
        url = f"{base}/v1/execute/{workflow_id}/hitl-tool-response"

        headers = {"Content-Type": "application/json"}
        if ih_access_token:
            headers["Authorization"] = f"Bearer {ih_access_token}"

        async with httpx.AsyncClient(timeout=60.0) as client:
            # Probe via OPTIONS when possible
            try:
                opts = await client.options(url, headers=headers)
                allow = opts.headers.get('allow') or opts.headers.get('Allow')
                logger.debug("OPTIONS allow header for %s: %s", url, allow)
            except Exception:
                allow = None

            methods_to_try = ['POST', 'PUT', 'PATCH']
            if allow:
                allowed = {m.strip().upper() for m in allow.split(',')}
                methods_to_try = [m for m in methods_to_try if m in allowed]
                if not methods_to_try:
                    methods_to_try = ['POST', 'PUT', 'PATCH']

            last_err = None
            for method in methods_to_try:
                try:
                    logger.info("HITL exec-forward: trying method=%s url=%s", method, url)
                    if method == 'POST':
                        resp = await client.post(url, json=body, headers=headers)
                    elif method == 'PUT':
                        resp = await client.put(url, json=body, headers=headers)
                    else:
                        resp = await client.patch(url, json=body, headers=headers)

                    if resp.status_code == 405:
                        last_err = httpx.HTTPStatusError(f"{method} {url} returned 405", request=resp.request, response=resp)
                        logger.info("Method %s returned 405 for %s", method, url)
                        continue

                    resp.raise_for_status()
                    try:
                        return resp.json()
                    except Exception:
                        return {"status": "ok", "raw_response": resp.text}
                except Exception as e:
                    last_err = e
                    try:
                        if hasattr(e, 'response') and e.response is not None:
                            logger.debug("Exec-forward failed status=%s body=%s", e.response.status_code, e.response.text)
                    except Exception:
                        logger.debug("Exec-forward failed", exc_info=True)

            logger.error("Failed to forward HITL response to execution endpoint %s; last error: %s", url, last_err)
            raise last_err
