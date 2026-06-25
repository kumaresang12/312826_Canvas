import asyncio
import time
import json
import logging
import uuid
from typing import Dict, Any

import httpx
from fastapi import HTTPException


from sqlmodel import Session, select, desc
from uuid import UUID

from app.db.engine import engine
from app.db.models import JourneyDraft

from app.core.config import settings

logger = logging.getLogger(__name__)

# --- Per-journey signal queues for live execute streams ---
# Keyed by Canvas journey UUID string. Registered by stream_execute_steps and
# written to by send_journey_signal so pause events are injected into the
# still-open IH SSE connection instead of relying on a post-stream DB poll.
_journey_signal_queues: Dict[str, asyncio.Queue] = {}

# Pending resume events for reconnect streams.  Populated by send_journey_signal
# when a resume signal is confirmed by IH; consumed once by
# stream_reconnect_with_lifecycle before it starts forwarding IH events.
_pending_resume_events: Dict[str, Dict[str, Any]] = {}


def register_journey_signal_queue(canvas_journey_id: str) -> asyncio.Queue:
    """Create and register a new asyncio.Queue for an active execute stream.

    Called at the start of stream_execute_steps; the returned queue is passed
    to _SignalAwareLineIterator so injected signals become synthetic IH lines.
    """
    q: asyncio.Queue = asyncio.Queue()
    _journey_signal_queues[canvas_journey_id] = q
    return q


def unregister_journey_signal_queue(canvas_journey_id: str) -> None:
    """Remove the signal queue after the execute stream closes."""
    _journey_signal_queues.pop(canvas_journey_id, None)


def consume_pending_resume_event(canvas_journey_id: str) -> Dict[str, Any] | None:
    """Pop and return a pending resume event for the given journey, or None.

    Called by stream_reconnect_with_lifecycle; clears the entry so it is only
    consumed once even if the reconnect endpoint is called multiple times.
    """
    return _pending_resume_events.pop(canvas_journey_id, None)


def _mask_headers_for_log(headers: Dict[str, Any]) -> Dict[str, Any]:
    try:
        if not isinstance(headers, dict):
            return {}
        masked = dict(headers)
        if "Authorization" in masked:
            masked["Authorization"] = "REDACTED"
        return masked
    except Exception:
        return {"error": "failed to mask headers"}

# Simple in-memory store for pending HITL requests. Keys are request_id -> metadata.
# NOTE: not persistent across restarts — in-flight HITL requests are lost on pod restart.
_PENDING: Dict[str, Dict[str, Any]] = {}
_PENDING_TTL_SECONDS = 3600  # 1 hour


def _evict_stale_pending() -> None:
    """Remove pending entries older than _PENDING_TTL_SECONDS."""
    now = time.time()
    stale = [rid for rid, entry in list(_PENDING.items()) if now - entry.get("ts", now) > _PENDING_TTL_SECONDS]
    for rid in stale:
        _PENDING.pop(rid, None)
    if stale:
        logger.info("Evicted %d stale HITL pending entries", len(stale))


def register_request(request_id: str, meta: Dict[str, Any]) -> None:
    """Register a pending HITL request with TTL metadata."""
    try:
        _evict_stale_pending()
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


async def upload_hitl_file_and_get_presigned_url(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    workflow_id: str,
    access_token: str | None = None,
) -> str | None:
    """Upload a HITL file to MinIO + Enterprise Memory and return a 24h presigned URL."""
    import asyncio
    import io
    from functools import partial

    from app.services.artifact_service import ArtifactService, _get_minio_client  # noqa: PLC0415

    bucket_name = settings.minio_bucket_name
    object_path = f"hitl/{workflow_id}/{filename}"

    minio_client = _get_minio_client()
    file_obj = io.BytesIO(file_bytes)

    loop = asyncio.get_running_loop()
    await loop.run_in_executor(
        None,
        partial(
            minio_client.upload_file_object,
            bucket_name=bucket_name,
            object_name=object_path,
            file_obj=file_obj,
            length=len(file_bytes),
            content_type=content_type,
        ),
    )
    logger.info("HITL file uploaded to MinIO: bucket=%s path=%s", bucket_name, object_path)

    artifact_svc = ArtifactService()
    file_obj.seek(0)
    await artifact_svc._send_to_enterprise_memory(
        access_token=access_token,
        tenant_id=settings.em_tenant_id,
        file_obj=file_obj,
        filename=filename,
        content_type=content_type,
    )

    presigned_url = minio_client.generate_presigned_url(
        bucket_name=bucket_name,
        object_name=object_path,
        expires_in=86400,
    )
    logger.info("HITL presigned URL generated for %s", object_path)
    return presigned_url


def _resolve_ih_workflow_id(workflow_id: str) -> str:
    """If ``workflow_id`` is a Canvas journey UUID, return the latest draft's
    ``ih_workflow_id``. Otherwise return ``workflow_id`` unchanged.
    """
    try:
        UUID(str(workflow_id))
    except (ValueError, TypeError):
        return workflow_id
    try:
        with Session(engine) as session:
            stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == UUID(str(workflow_id)))
                .where(JourneyDraft.ih_workflow_id.isnot(None))
                .order_by(desc(JourneyDraft.updated_at))
                .limit(1)
            )
            draft = session.exec(stmt).first()
            if draft and draft.ih_workflow_id:
                return str(draft.ih_workflow_id).strip()
    except Exception:
        logger.exception("Failed to resolve ih_workflow_id for %s", workflow_id)
    return workflow_id


async def _post_to_ih_journey_input(
    workflow_id: str,
    body: Dict[str, Any],
    ih_access_token: str | None = None,
) -> Dict[str, Any]:
    """Low-level helper: POST *body* to IH ``/v1/journeys/{workflow_id}/input``.

    Handles URL resolution, header construction, request execution and basic
    error logging.  Both HITL response forwarding and control signals (pause /
    resume) use this function so the HTTP plumbing lives in one place.
    """
    base = settings.ih_url.rstrip("/")
    ih_workflow_id = _resolve_ih_workflow_id(workflow_id)
    url = f"{base}/v1/journeys/{ih_workflow_id}/input"

    headers: Dict[str, Any] = {"Content-Type": "application/json"}
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"
    try:
        headers["tenant-id"] = settings.ih_tenant_id
    except Exception:
        logger.debug("No ih_tenant_id available in settings for headers")

    print("Headers for IH /input request:", headers)

    async with httpx.AsyncClient(timeout=60.0) as client:
        try:
            logger.info(
                "POST %s headers=%s payload=%s",
                url,
                json.dumps(_mask_headers_for_log(headers), ensure_ascii=False),
                json.dumps(body, ensure_ascii=False),
            )
        except Exception:
            logger.debug("Failed to serialize IH input log fields", exc_info=True)

        resp = await client.post(url, json=body, headers=headers)
        logger.debug("IH /input response status=%s headers=%s", resp.status_code, resp.headers)
        try:
            resp.raise_for_status()
        except httpx.HTTPStatusError as e:
            try:
                logger.error(
                    "IH returned error body: %s",
                    e.response.text if e.response is not None else "<no body>",
                )
            except Exception:
                logger.exception("Failed to read IH error response body")
            raise
        try:
            return resp.json()
        except Exception:
            return {"status": "ok", "raw_response": resp.text}


def _update_journey_status_for_signal(workflow_id: str, signal: str) -> None:
    """Write pause/resume lifecycle status to the ``journey`` table.

    Called immediately after IH acknowledges the signal via ``/input`` so that
    ``stream_execute_steps`` can detect the pause state from the DB once the
    current step finishes — without needing to poll IH.

    ``workflow_id`` must be a Canvas journey UUID.  If it parses as anything
    else (e.g. a native IH workflow ID string) the update is silently skipped.
    """
    if signal not in ("pause", "resume"):
        return

    canvas_uuid: UUID | None = None
    try:
        canvas_uuid = UUID(str(workflow_id))
    except (ValueError, TypeError):
        logger.debug(
            "_update_journey_status_for_signal: workflow_id=%s is not a Canvas UUID; skipping",
            workflow_id,
        )
        return

    from app.db.models import Journey as _Journey  # local import to avoid any circular dep
    from datetime import datetime, timezone as _tz

    new_status = "execution_paused" if signal == "pause" else "execution_started"
    try:
        with Session(engine) as session:
            journey = session.exec(
                select(_Journey).where(_Journey.journey_id == canvas_uuid)
            ).first()
            if not journey:
                logger.info(
                    "_update_journey_status_for_signal: journey %s not found; skipping",
                    canvas_uuid,
                )
                return
            journey.status = new_status
            journey.updated_at = datetime.now(_tz.utc)
            session.add(journey)
            session.commit()
            logger.info(
                "Journey %s status → %s (signal=%s confirmed by IH)",
                canvas_uuid, new_status, signal,
            )
    except Exception:
        logger.exception(
            "_update_journey_status_for_signal: DB update failed workflow=%s signal=%s",
            workflow_id, signal,
        )


async def send_journey_signal(
    workflow_id: str,
    signal: str,
    ih_access_token: str | None = None,
) -> Dict[str, Any]:
    """Send a control signal (``'pause'`` / ``'resume'``) to a running journey.

    After IH acknowledges via ``/input``:
    - **pause**: injects a synthetic ``journey_run_paused`` event into the
      active execute stream's signal queue so the still-open IH SSE connection
      can emit the lifecycle event to the frontend without waiting for IH to
      close the stream.  Falls back to a direct DB update when no queue is
      registered (e.g. the stream already closed).
    - **resume**: stores a pending ``journey_run_resumed`` event that
      ``stream_reconnect_with_lifecycle`` will consume and yield as its first
      SSE event before forwarding IH stream events.
    """
    from datetime import datetime, timezone as _tz

    body: Dict[str, Any] = {
        "signal": signal,
        "payload": {"type": "manual"},
    }
    resp = await _post_to_ih_journey_input(workflow_id, body, ih_access_token=ih_access_token)
    # IH acknowledged — always persist the new DB status as a safety net.
    _update_journey_status_for_signal(workflow_id, signal)

    canvas_journey_id_str = str(workflow_id)
    now_ts = datetime.now(_tz.utc).isoformat()

    if signal == "pause":
        synthetic_event: Dict[str, Any] = {
            "type": "event",
            "eventName": "journey_lifecycle",
            "eventStatus": "journey_run_paused",
            "eventMessage": "Journey paused manually",
            "data": {
                "timestamp": now_ts,
                "message": "Journey paused manually",
                "pause_type": "manual",
            },
        }
        q = _journey_signal_queues.get(canvas_journey_id_str)
        if q is not None:
            await q.put(synthetic_event)
            logger.info(
                "send_journey_signal: injected journey_run_paused into active stream for journey=%s",
                canvas_journey_id_str,
            )
        else:
            logger.warning(
                "send_journey_signal: no active stream queue for journey=%s; "
                "pause event not injected (DB status already updated)",
                canvas_journey_id_str,
            )

    elif signal == "resume":
        _pending_resume_events[canvas_journey_id_str] = {
            "type": "event",
            "eventName": "journey_lifecycle",
            "eventStatus": "journey_run_resumed",
            "eventMessage": "Journey resumed",
            "data": {
                "timestamp": now_ts,
                "message": "Journey resumed",
            },
        }
        logger.info(
            "send_journey_signal: stored pending journey_run_resumed for journey=%s",
            canvas_journey_id_str,
        )

    return resp


# Signals that represent direct journey control rather than HITL responses.
CONTROL_SIGNALS: frozenset[str] = frozenset({"pause", "resume"})
# Keep the private alias for backward compatibility within this module.
_CONTROL_SIGNALS = CONTROL_SIGNALS


async def forward_response_to_execution(workflow_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
    """Forward a HITL response — or a journey control signal — to the IH
    ``/input`` endpoint.

    **Control signals** (``pause`` / ``resume``): when the body contains only
    a ``signal`` field with no HITL context (no ``step_id`` / ``tool_name``),
    the enrichment pipeline is bypassed entirely and the call is delegated
    straight to :func:`send_journey_signal`.  This makes
    ``forward_response_to_execution`` the single public entry-point for
    everything that targets IH ``/input``, including journey pause/resume.

    **HITL responses**: builds the enriched ``resume`` payload expected by IH
    (merging pending HITL event metadata, extracting step / tool identifiers,
    etc.) then delegates the actual HTTP call to
    :func:`_post_to_ih_journey_input`.
    """
    try:
        # --- Control-signal short-circuit (pause / resume) -------------------
        _body_signal = str(body.get("signal") or "").strip().lower() if isinstance(body, dict) else ""
        _has_hitl_context = bool(
            (body.get("step_id") or body.get("stepId") or
             body.get("tool_name") or body.get("toolName") or
             body.get("mcp_tool_name") or body.get("mcpToolName"))
            if isinstance(body, dict) else False
        )
        if _body_signal in _CONTROL_SIGNALS and not _has_hitl_context:
            logger.info(
                "forward_response_to_execution: control signal=%s for workflow=%s — delegating to send_journey_signal",
                _body_signal, workflow_id,
            )
            return await send_journey_signal(workflow_id, _body_signal, ih_access_token=ih_access_token)
        # ---------------------------------------------------------------------

        step_id = None
        tool_name = None
        if isinstance(body, dict):
            step_id = body.get("step_id") or body.get("stepId")
            tool_name = (
                body.get("tool_name")
                or body.get("toolName")
                or body.get("mcp_tool_name")
                or body.get("mcpToolName")
            )

        enriched_body = dict(body) if isinstance(body, dict) else {"value": body}
        _has_explicit_provided_inputs = isinstance(enriched_body.get("provided_inputs"), dict)

        if (not step_id or not tool_name) and _PENDING:
            for req_id, entry in list(_PENDING.items()):
                try:
                    meta = entry.get("meta") if isinstance(entry, dict) else None
                    if not meta:
                        continue
                    if meta.get("workflow_id") and str(meta.get("workflow_id")) == str(workflow_id):
                        pending_event = meta.get("event")
                        if isinstance(pending_event, dict):
                            merged = dict(pending_event)
                            merged.pop("raw", None)
                            merged_response = dict(enriched_body)
                            promoted_keys = {"payload", "value", "workbenchUId", "workbenchUid", "workbench_uid"}
                            if isinstance(merged_response, dict) and any(k in merged_response for k in promoted_keys):
                                try:
                                    merged.update(merged_response)
                                except Exception:
                                    merged["response"] = merged_response
                            else:
                                merged["response"] = merged_response

                            try:
                                step = pending_event.get("step") or {}
                                step_id = (step.get("step_id") if isinstance(step, dict) else None) or pending_event.get("step_id") or pending_event.get("stepId")
                                tool_name = pending_event.get("tool_name") or pending_event.get("toolName") or (step.get("tool_name") if isinstance(step, dict) else None)
                                if step_id and "step_id" not in merged:
                                    merged["step_id"] = step_id
                                if tool_name and "tool_name" not in merged:
                                    merged["tool_name"] = tool_name
                            except Exception:
                                logger.debug("Failed to promote step/tool metadata into enriched_body", exc_info=True)

                            enriched_body = merged
                            logger.info("Enriched execution-forward payload from pending request %s for workflow=%s", req_id, workflow_id)
                            break
                except Exception:
                    logger.debug("Error while scanning pending entries for enrichment", exc_info=True)

        ih_body: Dict[str, Any] = {}

        def _get_step_and_tool(src: Dict[str, Any]) -> tuple[str | None, str | None]:
            s = None
            t = None
            if not isinstance(src, dict):
                return None, None
            s = src.get("step_id") or src.get("stepId")
            step_block = src.get("step")
            if not s and isinstance(step_block, dict):
                s = step_block.get("step_id") or step_block.get("stepId")
            t = src.get("tool_name") or src.get("toolName") or src.get("tool")
            if not t and isinstance(step_block, dict):
                t = step_block.get("tool_name") or step_block.get("toolName")
            return s, t

        step_id_val, tool_name_val = _get_step_and_tool(enriched_body)
        if step_id_val:
            ih_body["step_id"] = step_id_val
        if tool_name_val:
            ih_body["tool_name"] = tool_name_val

        scenario = None
        if isinstance(enriched_body, dict):
            scenario = enriched_body.get("scenario") or enriched_body.get("scenarios")
        ih_body["scenario"] = scenario or "missing_input"

        provided_inputs: Dict[str, Any] = {}
        selected_value = None

        payload_candidate = None
        if isinstance(enriched_body, dict):
            if "payload" in enriched_body:
                payload_candidate = enriched_body.get("payload")
            elif "response" in enriched_body and isinstance(enriched_body.get("response"), dict):
                if "payload" in enriched_body["response"]:
                    payload_candidate = enriched_body["response"].get("payload")
                elif "value" in enriched_body["response"]:
                    payload_candidate = enriched_body["response"].get("value")
            elif "value" in enriched_body:
                payload_candidate = enriched_body.get("value")

        parsed = None
        if isinstance(payload_candidate, str):
            try:
                parsed = json.loads(payload_candidate)
            except Exception:
                selected_value = payload_candidate
        elif isinstance(payload_candidate, dict):
            parsed = payload_candidate

        if isinstance(parsed, dict):
            provided_inputs.update(parsed)
            for k in ("workbenchUId", "workbenchUid", "workbench_uid", "id", "value"):
                if k in parsed and not selected_value:
                    selected_value = parsed.get(k)
                    break

        if not provided_inputs and isinstance(enriched_body, dict):
            for k in ("provided_inputs", "inputs", "form", "data"):
                cand = enriched_body.get(k)
                if isinstance(cand, dict):
                    provided_inputs.update(cand)
                    break

        if not provided_inputs and isinstance(enriched_body, dict):
            for k, v in enriched_body.items():
                if k in {"step_id", "stepId", "tool_name", "toolName", "scenario", "response", "request_id", "workflow_id", "usecase"}:
                    continue
                if isinstance(v, (str, int, float, bool, dict, list)):
                    provided_inputs.setdefault(k, v)

        user_message = None
        decision = None
        comment = None
        file_content = None
        file_name = None
        content_type = None
        if isinstance(enriched_body, dict):
            user_message = enriched_body.get("user_message") or enriched_body.get("message") or (enriched_body.get("response") or {}).get("user_message")
            decision = enriched_body.get("decision") or (enriched_body.get("response") or {}).get("decision")
            comment = enriched_body.get("comment") or (enriched_body.get("response") or {}).get("comment")
            file_content = enriched_body.get("file_content") or enriched_body.get("fileContent") or (enriched_body.get("response") or {}).get("file_content")
            file_name = enriched_body.get("file_name") or enriched_body.get("fileName") or (enriched_body.get("response") or {}).get("file_name")
            content_type = enriched_body.get("content_type") or enriched_body.get("contentType") or (enriched_body.get("response") or {}).get("content_type")

        ih_body["provided_inputs"] = provided_inputs
        if selected_value is not None:
            ih_body["selected_value"] = selected_value
        if user_message:
            ih_body["user_message"] = user_message
        if decision:
            ih_body["decision"] = decision
        if comment:
            ih_body["comment"] = comment
        if file_content:
            ih_body["file_content"] = file_content
        if file_name:
            ih_body["file_name"] = file_name
        if content_type:
            ih_body["content_type"] = content_type

        if isinstance(ih_body, dict):
            if "step_id" in ih_body and "stepId" not in ih_body:
                ih_body["stepId"] = ih_body["step_id"]
            if "tool_name" in ih_body and "toolName" not in ih_body:
                ih_body["toolName"] = ih_body["tool_name"]

        _control_keys = {"step_id", "stepId", "tool_name", "toolName", "scenario", "scenarios",
                         "request_id", "workflow_id", "response", "signal", "comment", "usecase"}
        journey_payload: Dict[str, Any] = {}
        if step_id_val:
            journey_payload["step_id"] = step_id_val
        if tool_name_val:
            journey_payload["tool_name"] = tool_name_val
        if ih_body.get("scenario"):
            journey_payload["scenario"] = ih_body["scenario"]
        if provided_inputs:
            if _has_explicit_provided_inputs:
                journey_payload["provided_inputs"] = provided_inputs
            else:
                journey_payload.update(provided_inputs)
        if selected_value is not None and "selected_value" not in journey_payload:
            journey_payload["selected_value"] = selected_value
        for _k, _v in ih_body.items():
            if _k not in _control_keys and _k not in journey_payload:
                journey_payload[_k] = _v

        ih_journey_body: Dict[str, Any] = {
            "signal": "resume",
            "step_id": step_id_val or "",
            "payload": journey_payload or None,
        }
        if comment := (enriched_body.get("comment") if isinstance(enriched_body, dict) else None):
            ih_journey_body["comment"] = comment

        try:
            logger.info(
                "HITL exec-forward: workflow=%s payload=%s",
                workflow_id,
                json.dumps(ih_journey_body, ensure_ascii=False),
            )
        except Exception:
            logger.debug("Failed to serialize exec-forward log fields", exc_info=True)

        return await _post_to_ih_journey_input(workflow_id, ih_journey_body, ih_access_token=ih_access_token)

    except Exception as e:
        logger.exception("Failed to forward HITL response to execution for workflow=%s: %s", workflow_id, e)
        raise


async def forward_response_to_ih(request_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
    """Forward a HITL response using request_id correlation, merging stored pending event metadata."""
    pending_meta = get_pending_request(request_id)
    if not pending_meta:
        logger.warning("forward_response_to_ih: no pending meta found for request_id=%s", request_id)

    workflow_id = None
    if isinstance(pending_meta, dict):
        workflow_id = pending_meta.get("workflow_id")

    if not workflow_id:
        raise HTTPException(status_code=400, detail=f"Cannot resolve workflow_id for request_id={request_id}")

    return await forward_response_to_execution(workflow_id, body, ih_access_token=ih_access_token)
