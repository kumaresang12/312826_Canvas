"""HITL endpoints for accepting user responses and forwarding to Integration Hub.

Supports multiple usecases:
  - "art" (default): requires tool_name for routing — used by ART workflows
  - "ams": tool_name is optional — used by AMS workflows where tool names are prompt-driven
"""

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

USECASE_ART = "art"
USECASE_AMS = "ams"
# Usecases that do not require tool_name for HITL routing
_TOOL_NAME_OPTIONAL_USECASES = {USECASE_AMS}


def _require_tenant_and_user(credentials: HTTPAuthorizationCredentials) -> tuple[str, str]:
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


def _requires_tool_name(usecase: str | None) -> bool:
    """Return True when the given usecase enforces tool_name presence."""
    return (usecase or USECASE_ART).lower() not in _TOOL_NAME_OPTIONAL_USECASES


@router.post("/response", status_code=status.HTTP_200_OK)
async def post_hitl_response(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Accept a user HITL response from the UI and forward it to Integration Hub.

    Accepts either JSON or multipart/form-data with an optional file attachment.
    When a file is present the backend uploads it to MinIO + EM and injects the
    resulting presigned URL into the payload as ``provided_inputs.file_data``.

    JSON shape:
      {"workflow_id": "...", "step_id": "Step: 1", "tool_name": "...",
       "scenario": "missing_input", "decision": "skip", "usecase": "art"}

    For AMS (no tool_name yet):
      {"workflow_id": "...", "step_id": "Step: 1", "usecase": "ams",
       "scenario": "missing_input", "decision": "approve"}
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

    body_to_forward = payload.get("response") if payload.get("response") is not None else payload

    usecase = (
        payload.get("usecase")
        or body_to_forward.get("usecase")
        or USECASE_ART
    )

    workflow_id = payload.get("workflow_id") or payload.get("workflowId") or body_to_forward.get("workflow_id") or body_to_forward.get("workflowId")
    request_id = (
        payload.get("request_id")
        or payload.get("requestId")
        or body_to_forward.get("request_id")
        or body_to_forward.get("requestId")
    )

    pending_meta = None
    pending_event = None
    try:
        if not workflow_id and request_id:
            pending_meta = hitl_service.get_pending_request(request_id)
            if pending_meta and isinstance(pending_meta, dict):
                workflow_id = workflow_id or pending_meta.get("workflow_id")
                pending_event = pending_meta.get("event")
    except Exception:
        logger.debug("Failed to read pending HITL request for enrichment", exc_info=True)

    step_id = body_to_forward.get("step_id") or body_to_forward.get("stepId")
    tool_name = (
        body_to_forward.get("tool_name")
        or body_to_forward.get("toolName")
        or body_to_forward.get("mcp_tool_name")
        or body_to_forward.get("mcpToolName")
    )
    if pending_event and isinstance(pending_event, dict):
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

    if not workflow_id and not request_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing workflow_id or request_id; cannot forward HITL response")

    if workflow_id and _requires_tool_name(usecase) and (not step_id or not tool_name):
        missing = []
        if not step_id:
            missing.append("step_id")
        if not tool_name:
            missing.append("tool_name")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required field(s) in HITL payload: {', '.join(missing)}",
        )
    elif workflow_id and not tool_name:
        logger.info("post_hitl_response: tool_name not provided for usecase=%s (workflow_id=%s); forwarding without it", usecase, workflow_id)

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

    ih_token = None
    try:
        if credentials and credentials.credentials:
            ih_token = await exchange_token_for_access(credentials.credentials, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    try:
        if workflow_id:
            resp = await hitl_service.forward_response_to_execution(workflow_id, body_to_forward, ih_access_token=ih_token)
            return {"status": "ok", "ih_response": resp}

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
        "tool_name": "craft_proposition_file_upload",  // optional for AMS
        "scenario": "file_upload",
        "usecase": "art"  // or "ams"
      }
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    usecase = payload.get("usecase") or USECASE_ART
    workflow_id = payload.get("workflow_id") or payload.get("workflowId")
    request_id = payload.get("request_id") or payload.get("requestId")

    if not workflow_id and not request_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing workflow_id or request_id",
        )

    step_id = payload.get("step_id") or payload.get("stepId")
    tool_name = payload.get("tool_name") or payload.get("toolName")

    if _requires_tool_name(usecase) and (not step_id or not tool_name):
        missing = [f for f, v in [("step_id", step_id), ("tool_name", tool_name)] if not v]
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing required field(s): {', '.join(missing)}",
        )
    elif not tool_name:
        logger.info("post_hitl_file_upload: tool_name not provided for usecase=%s; forwarding without it", usecase)

    ih_token = None
    try:
        if credentials and credentials.credentials:
            ih_token = await exchange_token_for_access(credentials.credentials, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    body_to_forward = {
        "step_id": step_id,
        "scenario": payload.get("scenario", "file_upload"),
        "payload": {
            "file_data": payload.get("file_data"),
            "file_name": payload.get("file_name"),
            "content_type": payload.get("content_type"),
        },
    }
    if tool_name:
        body_to_forward["tool_name"] = tool_name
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

