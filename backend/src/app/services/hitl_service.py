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


async def upload_hitl_file_and_get_presigned_url(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    workflow_id: str,
    access_token: str | None = None,
) -> str | None:
    """Upload a HITL file to MinIO + Enterprise Memory and return a 24h presigned URL.

    Mirrors the artifact upload pipeline so the file is stored in MinIO and
    ingested by Enterprise Memory before the presigned URL is returned to the caller.
    Non-fatal: EM failures are logged but do not abort the upload.
    """
    import asyncio
    import io
    from functools import partial

    # Local import avoids circular dependency (artifact_service → chat_service → hitl_service)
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

    # Send to Enterprise Memory (non-fatal)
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


async def forward_response_to_ih(request_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
    """Forward the user's HITL response to Integration Hub.

    This function uses the configured `settings.ih_url` as the base and posts
    the body to a heuristic IH HITL response endpoint. The exact path may be
    environment-specific; adjust `IH_HITL_RESPONSE_PATHS` if needed.
    """
    base = settings.ih_url.rstrip("/")

    # This service only supports forwarding to the execution-scoped endpoint
    # `/v1/execute/{workflow_id}/hitl-tool-response`. Do not attempt to POST to
    # a generic request-scoped endpoint.

    headers = {"Content-Type": "application/json"}
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"
    # Include tenant id header expected by Integration Hub
    try:
        headers["tenant-id"] = settings.ih_tenant_id
    except Exception:
        logger.debug("No ih_tenant_id available in settings for headers")

    async with httpx.AsyncClient(timeout=60.0) as client:
        last_err = None

        # Retrieve pending request metadata to see if IH supplied a workflow_id
        pending_meta = get_pending_request(request_id)
        workflow_id = None
        pending_event = None
        if pending_meta and isinstance(pending_meta, dict):
            workflow_id = pending_meta.get("workflow_id")
            pending_event = pending_meta.get("event")

        # Helper: attempt to find a workflow id in common body fields
        def _find_workflow_id_in_body(b: Dict[str, Any]) -> str | None:
            if not isinstance(b, dict):
                return None
            candidates = ("workflow_id", "workflowId", "workflowId", "workbenchUId", "workflowId")
            for k in candidates:
                if k in b and b.get(k):
                    return b.get(k)
            # also try nested 'response' object
            resp = b.get("response")
            if isinstance(resp, dict):
                for k in candidates:
                    if k in resp and resp.get(k):
                        return resp.get(k)
            return None

        # Determine workflow_id: prefer pending metadata, else detect in body
        if not workflow_id:
            detected = _find_workflow_id_in_body(body)
            if detected:
                workflow_id = detected
                logger.info("Detected workflow_id from payload: %s", workflow_id)

        # If still missing, attempt to resolve from DB using pending event's journey/draft identifiers
        if not workflow_id and pending_event and isinstance(pending_event, dict):
            try:
                # Try draft_id first
                draft_id = pending_event.get("draft_id") or pending_event.get("draftId")
                if draft_id:
                    try:
                        with Session(engine) as session:
                            stmt = select(JourneyDraft).where(JourneyDraft.draft_id == UUID(str(draft_id)))
                            draft = session.exec(stmt).first()
                            if draft and getattr(draft, "workflow_id", None):
                                workflow_id = str(draft.workflow_id)
                                logger.info("Resolved workflow_id from draft_id: %s", workflow_id)
                    except Exception:
                        logger.debug("DB lookup by draft_id failed", exc_info=True)

                # Try journey_id next
                if not workflow_id:
                    journey_id = pending_event.get("journey_id") or pending_event.get("journeyId")
                    if journey_id:
                        try:
                            with Session(engine) as session:
                                stmt = (
                                    select(JourneyDraft)
                                    .where(JourneyDraft.journey_id == UUID(str(journey_id)))
                                    .order_by(desc(JourneyDraft.updated_at))
                                )
                                latest = session.exec(stmt).first()
                                if latest and getattr(latest, "workflow_id", None):
                                    workflow_id = str(latest.workflow_id)
                                    logger.info("Resolved workflow_id from journey draft: %s", workflow_id)
                        except Exception:
                            logger.debug("DB lookup by journey_id failed", exc_info=True)
            except Exception:
                logger.debug("Failed to resolve workflow_id from pending_event via DB", exc_info=True)

        if not workflow_id:
            logger.error("No workflow_id available for HITL request %s — cannot forward to execution endpoint", request_id)
            raise HTTPException(status_code=422, detail="Missing workflow_id — cannot forward HITL response to execution-scoped endpoint")

        # Build execution-scoped URL now that workflow_id is known
        url = f"{base}/v1/execute/{workflow_id}/hitl-tool-response"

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
                # Promote common MCP UI field names to top-level so IH tools
                # receive expected arg names (e.g., 'payload'). If the
                # transformed response contains a key that looks like a tool
                # argument, merge it to the top-level; otherwise nest under
                # 'response' to preserve original semantics.
                promoted_keys = {"payload", "value", "workbenchUId", "workbenchUid", "workbench_uid"}
                if isinstance(merged_response, dict) and any(k in merged_response for k in promoted_keys):
                    try:
                        merged.update(merged_response)
                    except Exception:
                        merged["response"] = merged_response
                else:
                    merged["response"] = merged_response

                # Ensure step_id/tool_name are provided at top-level as fallbacks
                try:
                    step = pending_event.get("step") or {}
                    step_id = (step.get("step_id") if isinstance(step, dict) else None) or pending_event.get("step_id") or pending_event.get("stepId")
                    tool_name = pending_event.get("tool_name") or pending_event.get("toolName") or (step.get("tool_name") if isinstance(step, dict) else None)
                    if step_id and "step_id" not in merged:
                        merged["step_id"] = step_id
                    if tool_name and "tool_name" not in merged:
                        merged["tool_name"] = tool_name
                except Exception:
                    logger.debug("Failed to promote step/tool metadata into payload", exc_info=True)

                payload_for_exec = merged
            else:
                payload_for_exec = forwarded
        except Exception:
            payload_for_exec = body

        # POST directly to the execution-scoped endpoint
        try:
            # Log URL, masked headers, and payload for diagnostics (mask Authorization)
            try:
                logger.info(
                    "HITL forward: POST %s request_id=%s headers=%s payload=%s",
                    url,
                    request_id,
                    json.dumps(_mask_headers_for_log(headers), ensure_ascii=False),
                    json.dumps(payload_for_exec, ensure_ascii=False),
                )
            except Exception:
                logger.debug("Failed to serialize HITL forward log fields", exc_info=True)

            resp = await client.post(url, json=payload_for_exec, headers=headers)
            logger.debug("HITL forward response status=%s headers=%s", resp.status_code, resp.headers)
            resp.raise_for_status()
            try:
                return resp.json()
            except Exception:
                return {"status": "ok", "raw_response": resp.text}
        except Exception as e:
            logger.exception("Failed to forward HITL response to IH for request %s to url=%s: %s", request_id, url, e)
            raise


async def forward_response_to_execution(workflow_id: str, body: Dict[str, Any], ih_access_token: str | None = None) -> Dict[str, Any]:
    """Forward a HITL response to the IH journey input endpoint.

    This is used when the frontend posts a response that includes a resolved
    `workflow_id` but no `request_id` (the test UI pattern).
    """
    base = settings.ih_url.rstrip("/")

    url = f"{base}/v1/journeys/{workflow_id}/input"

    headers = {"Content-Type": "application/json"}
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"
    # Include tenant id header expected by Integration Hub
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
            # Track whether the caller explicitly set provided_inputs (e.g. file upload path).
            # When true we nest the dict; otherwise we spread keys flat (legacy behaviour).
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
                                # Merge fields from pending_event into the payload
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

            # Build IH payload in the required shape
            ih_body: Dict[str, Any] = {}

            # step_id and tool_name (support snake_case and camelCase and nested step)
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

            # scenario: prefer provided, else default to missing_input
            scenario = None
            if isinstance(enriched_body, dict):
                scenario = enriched_body.get("scenario") or enriched_body.get("scenarios")
            ih_body["scenario"] = scenario or "missing_input"

            # provided_inputs / selected_value extraction logic
            provided_inputs: Dict[str, Any] = {}
            selected_value = None

            # If 'payload' exists and is a JSON string, try to parse it
            payload_candidate = None
            if isinstance(enriched_body, dict):
                if "payload" in enriched_body:
                    payload_candidate = enriched_body.get("payload")
                elif "response" in enriched_body and isinstance(enriched_body.get("response"), dict):
                    # response may carry the payload
                    if "payload" in enriched_body["response"]:
                        payload_candidate = enriched_body["response"].get("payload")
                    elif "value" in enriched_body["response"]:
                        payload_candidate = enriched_body["response"].get("value")
                elif "value" in enriched_body:
                    payload_candidate = enriched_body.get("value")

            # parse stringified JSON payloads
            parsed = None
            if isinstance(payload_candidate, str):
                try:
                    parsed = json.loads(payload_candidate)
                except Exception:
                    # not JSON, treat as primitive selected value
                    selected_value = payload_candidate
            elif isinstance(payload_candidate, dict):
                parsed = payload_candidate

            if isinstance(parsed, dict):
                provided_inputs.update(parsed)
                # detect common single-selection key
                for k in ("workbenchUId", "workbenchUid", "workbench_uid", "id", "value"):
                    if k in parsed and not selected_value:
                        selected_value = parsed.get(k)
                        break

            # fallback: if enriched_body contains keys that look like provided inputs
            if not provided_inputs and isinstance(enriched_body, dict):
                for k in ("provided_inputs", "inputs", "form", "data"):
                    cand = enriched_body.get(k)
                    if isinstance(cand, dict):
                        provided_inputs.update(cand)
                        break

            # also accept flat mappings in enriched_body
            if not provided_inputs and isinstance(enriched_body, dict):
                # avoid copying top-level control keys
                for k, v in enriched_body.items():
                    if k in {"step_id", "stepId", "tool_name", "toolName", "scenario", "response", "request_id", "workflow_id"}:
                        continue
                    if isinstance(v, (str, int, float, bool, dict, list)):
                        provided_inputs.setdefault(k, v)

            # user message / decision / comment / file fields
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

            # Ensure common camelCase variants for IH compatibility
            if isinstance(ih_body, dict):
                if "step_id" in ih_body and "stepId" not in ih_body:
                    ih_body["stepId"] = ih_body["step_id"]
                if "tool_name" in ih_body and "toolName" not in ih_body:
                    ih_body["toolName"] = ih_body["tool_name"]

            _control_keys = {"step_id", "stepId", "tool_name", "toolName", "scenario", "scenarios",
                             "request_id", "workflow_id", "response", "signal", "comment"}
            journey_payload: Dict[str, Any] = {}
            if step_id_val:
                journey_payload["step_id"] = step_id_val
            if tool_name_val:
                journey_payload["tool_name"] = tool_name_val
            if ih_body.get("scenario"):
                journey_payload["scenario"] = ih_body["scenario"]
            # Nest provided_inputs when caller set it explicitly (file upload path);
            # otherwise spread keys flat to preserve legacy skip/approve behaviour.
            if provided_inputs:
                if _has_explicit_provided_inputs:
                    journey_payload["provided_inputs"] = provided_inputs
                else:
                    journey_payload.update(provided_inputs)
            if selected_value is not None and "selected_value" not in journey_payload:
                journey_payload["selected_value"] = selected_value
            # Include any remaining non-control keys from ih_body
            for _k, _v in ih_body.items():
                if _k not in _control_keys and _k not in journey_payload:
                    journey_payload[_k] = _v

            ih_journey_body: Dict[str, Any] = {
                "signal": "resume",
                "step_id": step_id_val or "",
                "payload": journey_payload or None,
            }
            # Carry comment through if present
            if comment := (enriched_body.get("comment") if isinstance(enriched_body, dict) else None):
                ih_journey_body["comment"] = comment

            # Log URL, masked headers, and payload for diagnostics (mask Authorization)
            try:
                logger.info(
                    "HITL exec-forward: POST %s headers=%s payload=%s",
                    url,
                    json.dumps(_mask_headers_for_log(headers), ensure_ascii=False),
                    json.dumps(ih_journey_body, ensure_ascii=False),
                )
            except Exception:
                logger.debug("Failed to serialize exec-forward log fields", exc_info=True)

            resp = await client.post(url, json=ih_journey_body, headers=headers)
            logger.debug("Exec-forward response status=%s headers=%s", resp.status_code, resp.headers)
            try:
                resp.raise_for_status()
            except httpx.HTTPStatusError as e:
                # Log response body for IH validation error diagnostics
                try:
                    logger.error("IH returned error body: %s", e.response.text if e.response is not None else "<no body>")
                except Exception:
                    logger.exception("Failed to read IH error response body")
                raise
            try:
                return resp.json()
            except Exception:
                return {"status": "ok", "raw_response": resp.text}
        except Exception as e:
            logger.exception("Failed to forward HITL response to execution endpoint %s: %s", url, e)
            raise
