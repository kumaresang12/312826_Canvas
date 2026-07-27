import asyncio
import functools
import time
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Dict, Any

import httpx
from fastapi import HTTPException


from sqlmodel import Session, select, desc
from uuid import UUID

from app.db.engine import engine
from app.db.models import Journey, JourneyDraft, Visualization

from app.core.config import settings

logger = logging.getLogger(__name__)


def _mask_headers_for_log(headers: Dict[str, Any]) -> Dict[str, Any]:
    """Return the header *key* names only — no values are ever logged.

    Logging credential values (even redacted via copy-and-overwrite) is not
    safe because CodeQL's taint analysis does not recognise that pattern as a
    sanitiser.  Logging only the key names retains enough diagnostic value
    while guaranteeing no credential leakage.
    """
    try:
        if not isinstance(headers, dict):
            return {}
        return {k: "***REDACTED***" for k in headers}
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


def _update_canvas_journey_status(workflow_id: str, new_status: str) -> bool:
    """Synchronously update the Canvas Journey.status column.

    Intended to be called from a thread-pool executor so the asyncio event
    loop is not blocked.  Returns True on success, False on any failure.
    """
    try:
        journey_uuid = UUID(str(workflow_id))
    except (ValueError, TypeError):
        return False
    try:
        with Session(engine) as session:
            journey = session.exec(
                select(Journey).where(Journey.journey_id == journey_uuid)
            ).first()
            if not journey:
                return False
            journey.status = new_status
            journey.updated_at = datetime.now(timezone.utc)
            session.add(journey)
            session.commit()
            return True
    except Exception:
        logger.exception(
            "_update_canvas_journey_status: failed to set status=%s for workflow=%s",
            new_status,
            workflow_id,
        )
        return False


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


def _iter_flow_steps(flow_json: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not isinstance(flow_json, dict):
        return []

    steps = [step for step in list(flow_json.get("steps") or []) if isinstance(step, dict)]
    if steps:
        return steps

    nested: list[dict[str, Any]] = []
    for phase in list(flow_json.get("phases") or []):
        if not isinstance(phase, dict):
            continue
        for subphase in list(phase.get("subPhases") or []):
            if not isinstance(subphase, dict):
                continue
            for step in list(subphase.get("steps") or []):
                if isinstance(step, dict):
                    nested.append(step)
    return nested


def _extract_markdown_from_visualization(viz: Visualization | None) -> str | None:
    if viz is None:
        return None

    data = viz.data if isinstance(viz.data, dict) else {}
    raw = viz.raw_output if isinstance(viz.raw_output, dict) else {}

    candidates = [
        data.get("visualization_output"),
        data.get("content"),
        raw.get("output"),
        raw.get("visualization_output"),
        raw.get("md_content"),
    ]
    for candidate in candidates:
        if isinstance(candidate, str) and candidate.strip():
            return candidate
    return None


def _resolve_step_markdown_output(workflow_id: str, step_id: str) -> str | None:
    """Resolve latest markdown visualization output using workflow and IH step id."""
    step_key = str(step_id or "").strip()
    if not step_key:
        return None

    with Session(engine) as session:
        draft = None
        try:
            workflow_uuid = UUID(str(workflow_id))
            draft = session.exec(
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == workflow_uuid)
                .order_by(desc(JourneyDraft.updated_at))
                .limit(1)
            ).first()
        except Exception:
            draft = None

        if draft is None:
            draft = session.exec(
                select(JourneyDraft)
                .where(JourneyDraft.ih_workflow_id == str(workflow_id))
                .order_by(desc(JourneyDraft.updated_at))
                .limit(1)
            ).first()
        if draft is None:
            return None

        flow = draft.flow_json if isinstance(draft.flow_json, dict) else {}
        step_uuid = None
        for step in _iter_flow_steps(flow):
            candidates = {
                str(step.get("step_id") or "").strip(),
                str(step.get("id") or "").strip(),
            }
            if step_key not in candidates:
                continue
            step_uuid_text = str(step.get("id") or "").strip()
            if not step_uuid_text:
                continue
            try:
                step_uuid = UUID(step_uuid_text)
            except Exception:
                step_uuid = None
            break

        if step_uuid is None:
            try:
                step_uuid = UUID(step_key)
            except Exception:
                step_uuid = None
        if step_uuid is None:
            return None

        viz = session.exec(
            select(Visualization)
            .where(Visualization.step_id == step_uuid)
            .where(Visualization.visualization_type == "markdown")
            .order_by(desc(Visualization.created_at), desc(Visualization.version))
            .limit(1)
        ).first()
        return _extract_markdown_from_visualization(viz)


async def forward_response_to_execution(workflow_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
    """Forward a HITL response to the IH journey input endpoint."""
    base = settings.ih_url.rstrip("/")
    ih_workflow_id = _resolve_ih_workflow_id(workflow_id)
    url = f"{base}/v1/journeys/{ih_workflow_id}/input"

    headers = {"Content-Type": "application/json"}
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"
    try:
        headers["tenant-id"] = settings.ih_tenant_id
    except Exception:
        logger.debug("No ih_tenant_id available in settings for headers")

    async with httpx.AsyncClient(timeout=60.0) as client:
        try:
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
                    if k in {"step_id", "stepId", "tool_name", "toolName", "scenario", "response", "request_id", "workflow_id", "usecase", "md_content"}:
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

            approval_value = provided_inputs.get("approval") if isinstance(provided_inputs, dict) else None
            is_affirmative_approval = str(approval_value or "").strip().lower() == "yes"

            if is_affirmative_approval and step_id_val:
                markdown_output = _resolve_step_markdown_output(str(workflow_id), str(step_id_val))
                if not markdown_output:
                    raise HTTPException(
                        status_code=404,
                        detail=f"Could not resolve markdown visualization for step_id={step_id_val}",
                    )
                journey_payload = {
                    "scenario": "async_agent_polling",
                    "output": markdown_output,
                }
            else:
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

            # Honour the caller's signal (pause / resume). Default to "resume"
            # for normal HITL responses that carry no explicit signal field.
            _raw_signal = ""
            if isinstance(enriched_body, dict):
                _raw_signal = str(enriched_body.get("signal") or "").strip().lower()
            _signal_to_forward = _raw_signal if _raw_signal else "resume"

            # Only use the lean pause/resume path when the caller EXPLICITLY sent a
            # signal field ("pause" or "resume").  A normal HITL form submission
            # carries no signal field so _raw_signal is ""; it must go through the
            # normal path that includes step_id, tool_name, and provided_inputs.
            if _raw_signal in ("pause", "resume"):
                ih_journey_body: Dict[str, Any] = {
                    "signal": _raw_signal,
                    "payload": {"type": "manual"},
                }
            else:
                ih_journey_body = {
                    "signal": _signal_to_forward,
                    "step_id": step_id_val or "",
                    "payload": journey_payload or None,
                }
            if comment := (enriched_body.get("comment") if isinstance(enriched_body, dict) else None):
                ih_journey_body["comment"] = comment
            try:
                logger.info(
                    "HITL exec-forward: POST %s header_names=%s payload=%s",
                    url,
                    sorted(headers.keys()),
                    json.dumps(ih_journey_body, ensure_ascii=False),
                )
            except Exception:
                logger.debug("Failed to serialize exec-forward log fields", exc_info=True)

            resp = await client.post(url, json=ih_journey_body, headers=headers)
            logger.debug("Exec-forward response status=%s", resp.status_code)
            try:
                resp.raise_for_status()
            except httpx.HTTPStatusError as e:
                try:
                    logger.error("IH returned error body: %s", e.response.text if e.response is not None else "<no body>")
                except Exception:
                    logger.exception("Failed to read IH error response body")
                raise

            # Persist journey status after IH acknowledges the signal.
            # Use run_in_executor so the sync DB call does not block the
            # asyncio event loop while the execute stream is still live.
            # Guard on _raw_signal so normal HITL responses (no explicit
            # signal field) never alter the journey status here.
            _loop = asyncio.get_running_loop()
            if _raw_signal == "pause":
                await _loop.run_in_executor(
                    None,
                    functools.partial(_update_canvas_journey_status, workflow_id, "execution_paused"),
                )
            elif _raw_signal == "resume":
                await _loop.run_in_executor(
                    None,
                    functools.partial(_update_canvas_journey_status, workflow_id, "execution_started"),
                )

            try:
                return resp.json()
            except Exception:
                return {"status": "ok", "raw_response": resp.text}
        except Exception as e:
            logger.exception("Failed to forward HITL response to execution endpoint %s: %s", url, e)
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
