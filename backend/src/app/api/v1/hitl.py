"""HITL endpoints for accepting user responses and forwarding to Integration Hub."""

import json
import logging
from fastapi import APIRouter, Body, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.services import hitl_service
from app.utils.keycloak import exchange_token_for_access
from app.core.config import settings

logger = logging.getLogger(__name__)
router = APIRouter()
security = HTTPBearer()


def _require_tenant_and_user(credentials: HTTPAuthorizationCredentials) -> tuple[str, str]:
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


@router.post("/response", status_code=status.HTTP_200_OK)
async def post_hitl_response(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Accept a user HITL response from the UI and forward it to Integration Hub.

    Accepts either JSON (existing callers) or multipart/form-data with an optional
    file attachment.  When a file is present the backend uploads it to MinIO + EM
    and injects the resulting presigned URL into the payload as
    ``provided_inputs.file_data`` before forwarding to Integration Hub.

    JSON shape (example):
      {"workflow_id": "...", "step_id": "Step: 1", "tool_name": "...", "scenario": "missing_input", "decision": "skip"}

    Multipart shape:
      payload=<JSON string of above fields>  +  file=<optional binary>
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    file_bytes: bytes | None = None
    file_name: str | None = None
    file_content_type: str | None = None

    ct = request.headers.get("content-type", "")
    if "multipart/form-data" in ct:
        form = await request.form()
        payload_raw = form.get("payload", "{}")
        try:
            payload = json.loads(payload_raw) if isinstance(payload_raw, str) else {}
        except Exception:
            payload = {}
        upload = form.get("file")
        if upload and hasattr(upload, "read"):
            file_bytes = await upload.read()
            file_name = getattr(upload, "filename", None) or "upload"
            file_content_type = getattr(upload, "content_type", None) or "application/octet-stream"
    else:
        try:
            payload = await request.json()
        except Exception:
            payload = {}

    # Prepare body to forward (support wrapper {"response": {...}} for existing UI)
    body_to_forward = payload.get("response") if payload.get("response") is not None else payload

    # Allow correlation either by workflow_id (execution-scoped) or request_id
    workflow_id = payload.get("workflow_id") or payload.get("workflowId") or body_to_forward.get("workflow_id") or body_to_forward.get("workflowId")
    request_id = (
        payload.get("request_id")
        or payload.get("requestId")
        or body_to_forward.get("request_id")
        or body_to_forward.get("requestId")
    )

    # Try to enrich from pending request metadata when request_id provided
    pending_meta = None
    pending_event = None
    try:
        if not workflow_id and request_id:
            pending_meta = hitl_service.get_pending_request(request_id)
            if pending_meta and isinstance(pending_meta, dict):
                # pending_meta is the stored meta dict; may contain workflow_id and event
                workflow_id = workflow_id or pending_meta.get("workflow_id")
                pending_event = pending_meta.get("event")
    except Exception:
        logger.debug("Failed to read pending HITL request for enrichment", exc_info=True)

    # Validate required routing fields: prefer values in body, then fall back
    # to pending event metadata (when using request_id correlation).
    step_id = body_to_forward.get("step_id") or body_to_forward.get("stepId")
    tool_name = (
        body_to_forward.get("tool_name")
        or body_to_forward.get("toolName")
        or body_to_forward.get("mcp_tool_name")
        or body_to_forward.get("mcpToolName")
    )
    # If missing, attempt to pull from pending_event
    if pending_event and isinstance(pending_event, dict):
        # step may be provided as a top-level key or nested under 'step'
        step_id = (
            step_id
            or pending_event.get("step_id")
            or pending_event.get("stepId")
            or (pending_event.get("data") or {}).get("step_id")
            or (pending_event.get("step") or {}).get("step_id")
            or (pending_event.get("step") or {}).get("stepId")
        )
        tool_name = (
            tool_name
            or pending_event.get("tool_name")
            or pending_event.get("toolName")
            or (pending_event.get("data") or {}).get("tool_name")
            or (pending_event.get("step") or {}).get("tool_name")
            or (pending_event.get("step") or {}).get("toolName")
        )

    # If we don't have workflow_id yet and we can't enrich it, we'll still allow
    # forwarding via the request_id-based forwarder which merges the original
    # event metadata. But if neither workflow_id nor request_id is present,
    # we cannot route the response.
    if not workflow_id and not request_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing workflow_id or request_id; cannot forward HITL response")

    # If we have no step_id/tool_name after enrichment, require them only when
    # forwarding directly to execution (workflow_id path). When using request_id
    # correlation, the pending_event may supply the fields at IH side.
    if workflow_id and (not step_id or not tool_name):
        missing = []
        if not step_id:
            missing.append("step_id")
        if not tool_name:
            missing.append("tool_name")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required field(s) in HITL payload: {', '.join(missing)}",
        )

    # --- File upload: MinIO + EM → presigned URL → inject as provided_inputs ---
    if file_bytes and file_name:
        try:
            presigned_url = await hitl_service.upload_hitl_file_and_get_presigned_url(
                file_bytes=file_bytes,
                filename=file_name,
                content_type=file_content_type or "application/octet-stream",
                workflow_id=workflow_id or request_id or "hitl",
                access_token=credentials.credentials,
            )
            if presigned_url:
                body_to_forward["provided_inputs"] = {"file_data": presigned_url}
                logger.info("HITL file uploaded; presigned URL injected into payload")
        except Exception as exc:
            logger.exception("HITL file upload failed: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to upload file for HITL response.",
            ) from exc

    # Exchange token for IH access token when possible
    ih_token = None
    try:
        if credentials and credentials.credentials:
            ih_token = await exchange_token_for_access(credentials.credentials, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    # Forward: prefer execution-scoped endpoint when we have a workflow_id.
    try:
        if workflow_id:
            resp = await hitl_service.forward_response_to_execution(workflow_id, body_to_forward, ih_access_token=ih_token)
            return {"status": "ok", "ih_response": resp}

        # Fallback: forward using request_id-based forwarder which merges pending
        # event metadata with the user's response. This covers the case where
        # the UI only returned request_id and not the workflow_id.
        resp = await hitl_service.forward_response_to_ih(request_id, body_to_forward, ih_access_token=ih_token)
        return {"status": "ok", "ih_response": resp}
    except Exception as e:
        logger.exception("Failed to forward HITL response (workflow=%s request=%s): %s", workflow_id, request_id, e)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e)) from e



@router.post("/upload", status_code=status.HTTP_200_OK)
async def post_hitl_file_upload(
    payload: dict = Body(...),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Accept a base64-encoded file upload as a HITL response and forward to Integration Hub.

    Expected payload:
      {
        "file_data": "<base64 string>",
        "file_name": "report.xlsx",
        "content_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "workflow_id": "j-xxxx",
        "step_id": "Step: 1",
        "tool_name": "craft_proposition_file_upload",
        "scenario": "file_upload"
      }
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    workflow_id = payload.get("workflow_id") or payload.get("workflowId")
    request_id = payload.get("request_id") or payload.get("requestId")

    if not workflow_id and not request_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing workflow_id or request_id",
        )

    step_id = payload.get("step_id") or payload.get("stepId")
    tool_name = payload.get("tool_name") or payload.get("toolName")
    if not step_id or not tool_name:
        missing = [f for f, v in [("step_id", step_id), ("tool_name", tool_name)] if not v]
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required field(s): {', '.join(missing)}",
        )

    ih_token = None
    try:
        if credentials and credentials.credentials:
            ih_token = await exchange_token_for_access(credentials.credentials, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    body_to_forward = {
        "step_id": step_id,
        "tool_name": tool_name,
        "scenario": payload.get("scenario", "file_upload"),
        "payload": {
            "file_data": payload.get("file_data"),
            "file_name": payload.get("file_name"),
            "content_type": payload.get("content_type"),
        },
    }
    if request_id:
        body_to_forward["request_id"] = request_id

    try:
        if workflow_id:
            resp = await hitl_service.forward_response_to_execution(workflow_id, body_to_forward, ih_access_token=ih_token)
        else:
            resp = await hitl_service.forward_response_to_ih(request_id, body_to_forward, ih_access_token=ih_token)
        return {"status": "ok", "ih_response": resp}
    except Exception as e:
        logger.exception("Failed to forward HITL file upload (workflow=%s): %s", workflow_id, e)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e)) from e


@router.post("/execute/{workflow_id}/hitl-tool-response", status_code=status.HTTP_200_OK)
async def post_hitl_exec_response(
    workflow_id: str,
    payload: dict = Body(...),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Accept execution-scoped HITL responses from the UI and forward to Integration Hub.

    This route mirrors the test UI behavior which POSTs directly to
    `/v1/execute/{resolvedId}/hitl-tool-response` with the tool response object
    as the request body. `resolvedId` is the execution `workflow_id`.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    # The test UI posts the response object directly; forward it unchanged.
    body_to_forward = payload if isinstance(payload, dict) else {"value": payload}

    # Validate minimal required fields so IH can route the response to the
    # correct step/tool. Accept common camelCase variants too.
    step_id = body_to_forward.get("step_id") or body_to_forward.get("stepId")
    tool_name = (
        body_to_forward.get("tool_name")
        or body_to_forward.get("toolName")
        or body_to_forward.get("mcp_tool_name")
        or body_to_forward.get("mcpToolName")
    )
    missing = []
    if not step_id:
        missing.append("step_id")
    if not tool_name:
        missing.append("tool_name")
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required field(s) in HITL payload: {', '.join(missing)}",
        )

    ih_token = None
    try:
        if credentials and credentials.credentials:
            ih_token = await exchange_token_for_access(credentials.credentials, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    try:
        resp = await hitl_service.forward_response_to_execution(workflow_id, body_to_forward, ih_access_token=ih_token)
        return {"status": "ok", "ih_response": resp}
    except Exception as e:
        logger.exception("Failed to forward execution-scoped HITL response for %s: %s", workflow_id, e)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e)) from e
