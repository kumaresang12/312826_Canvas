"""HITL endpoints for accepting user responses and forwarding to Integration Hub.

Supports multiple usecases:
  - "art" (default): requires tool_name for routing — used by ART workflows
  - "ams": tool_name is optional — used by AMS workflows where tool names are prompt-driven
"""

import json
import logging
from uuid import UUID
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.services import hitl_service
from app.helpers.conversation_helpers import log_conversation_message
from app.utils.keycloak import exchange_token_for_access
from app.core.config import settings

_PASSWORD_TYPES = {"password", "secret"}
_PASSWORD_MASK = "***"


def _mask_provided_inputs(provided_inputs: dict, missing_params: list | None) -> dict:
    """Return a copy of ``provided_inputs`` with secret-typed fields masked.

    Secret fields are identified by ``missing_params[*].type`` ∈ {password, secret}.
    Falls back to a name heuristic when ``missing_params`` is unavailable.
    """
    if not isinstance(provided_inputs, dict):
        return {}
    secret_names: set[str] = set()
    if isinstance(missing_params, list):
        for p in missing_params:
            if isinstance(p, dict) and str(p.get("type") or "").lower() in _PASSWORD_TYPES:
                name = p.get("name")
                if name:
                    secret_names.add(str(name))
    masked = {}
    for k, v in provided_inputs.items():
        key_l = str(k).lower()
        if k in secret_names or any(s in key_l for s in ("token", "password", "secret", "api_key", "apikey")):
            masked[k] = _PASSWORD_MASK if v not in (None, "") else v
        else:
            masked[k] = v
    return masked


def _persist_hitl_response(
    pending_meta: dict | None,
    request_id: str | None,
    workflow_id: str | None,
    step_id: str | None,
    tool_name: str | None,
    scenario: str | None,
    provided_inputs: dict,
) -> None:
    """Persist the user's HITL response as a conversation row.

    Stores correlation + masked submitted inputs in the existing ``mcp_ui``
    JSON column under a top-level ``_hitl`` block so the FE can pair it with
    the original ``hitl_request`` row on session hydration. No schema changes.
    """
    if not isinstance(pending_meta, dict):
        return
    chat_id = pending_meta.get("chat_id")
    tenant_id = pending_meta.get("tenant_id")
    user_id = pending_meta.get("user_id")
    project_id = pending_meta.get("project_id")
    if not chat_id or not tenant_id or not user_id:
        logger.info("persist_hitl_response: missing chat/tenant/user in pending meta; skipping persistence")
        return

    event = pending_meta.get("event") if isinstance(pending_meta.get("event"), dict) else {}
    missing_params = event.get("missing_params") if isinstance(event, dict) else None
    masked = _mask_provided_inputs(provided_inputs, missing_params)

    submitted_summary = ", ".join(masked.keys()) if masked else ""
    content_text = f"Submitted: {submitted_summary}" if submitted_summary else "HITL response submitted"

    payload = {
        "_hitl": {
            "request_id": request_id,
            "workflow_id": workflow_id,
            "step_id": step_id,
            "tool_name": tool_name,
            "scenario": scenario,
            "responded": True,
            "submitted_inputs": masked,
        }
    }

    try:
        chat_uuid = chat_id if isinstance(chat_id, UUID) else UUID(str(chat_id))
    except Exception:
        chat_uuid = chat_id  # let DB layer raise if truly invalid

    try:
        log_conversation_message(
            chat_id=chat_uuid,
            project_id=project_id,
            tenant_id=str(tenant_id),
            user_id=str(user_id),
            message=content_text,
            raw_message=json.dumps(payload, ensure_ascii=False),
            role="user",
            message_type="hitl_response",
            mcp_ui=json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        )
    except Exception:
        logger.exception("persist_hitl_response: failed to write conversation row")

    try:
        from app.services.journey_service import record_hitl_response_by_request_id
        record_hitl_response_by_request_id(
            request_id=str(request_id) if request_id else "",
            response_payload={
                "step_id": step_id,
                "tool_name": tool_name,
                "scenario": scenario,
                "submitted_inputs": masked,
            },
        )
    except Exception:
        logger.exception("persist_hitl_response: failed to update journey_step_execution")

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
    background_tasks: BackgroundTasks,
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

    background_tasks.add_task(
        _process_hitl_response,
        payload=payload,
        file_bytes=file_bytes,
        file_name=file_name,
        file_content_type=file_content_type,
        access_token=credentials.credentials,
        tenant_id=tenant_id,
        user_id=user_id,
    )
    return {"status": "ok"}


async def _process_hitl_response(
    *,
    payload: dict,
    file_bytes: bytes | None,
    file_name: str | None,
    file_content_type: str | None,
    access_token: str,
    tenant_id: str,
    user_id: str,
) -> None:
    """Background task: enrich, validate, forward, and persist the HITL response."""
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
        if request_id:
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
        logger.warning("_process_hitl_response: missing workflow_id and request_id; aborting")
        return

    # Pause/resume signals do not carry step_id or tool_name — skip the
    # ART validation requirement for these signals.
    _PAUSE_RESUME_SIGNALS = {"pause", "resume"}
    _signal = str(body_to_forward.get("signal") or "").strip().lower()
    _is_signal_request = _signal in _PAUSE_RESUME_SIGNALS

    if workflow_id and _requires_tool_name(usecase) and (not step_id or not tool_name) and not _is_signal_request:
        missing = []
        if not step_id:
            missing.append("step_id")
        if not tool_name:
            missing.append("tool_name")
        logger.warning("_process_hitl_response: missing required field(s): %s; aborting", ", ".join(missing))
        return
    elif workflow_id and not tool_name:
        logger.info("_process_hitl_response: tool_name not provided for usecase=%s (workflow_id=%s); forwarding without it", usecase, workflow_id)

    if file_bytes and file_name:
        try:
            presigned_url = await hitl_service.upload_hitl_file_and_get_presigned_url(
                file_bytes=file_bytes,
                filename=file_name,
                content_type=file_content_type or "application/octet-stream",
                workflow_id=workflow_id or request_id or "hitl",
                access_token=access_token,
            )
            if presigned_url:
                body_to_forward["provided_inputs"] = {"file_data": presigned_url}
                logger.info("HITL file uploaded; presigned URL injected into payload")
        except Exception as exc:
            logger.exception("HITL file upload failed: %s", exc)
            return

    ih_token = None
    try:
        ih_token = await exchange_token_for_access(access_token, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    try:
        if workflow_id:
            resp = await hitl_service.forward_response_to_execution(workflow_id, body_to_forward, ih_access_token=ih_token)
        else:
            resp = await hitl_service.forward_response_to_ih(request_id, body_to_forward, ih_access_token=ih_token)
        logger.debug("_process_hitl_response: IH response: %s", resp)
    except Exception as e:
        logger.exception("Failed to forward HITL response (workflow=%s request=%s): %s", workflow_id, request_id, e)
        return

    # Persist the user's HITL submission to conversation history (passwords masked).
    submitted_inputs: dict = {}
    if isinstance(body_to_forward.get("provided_inputs"), dict):
        submitted_inputs = dict(body_to_forward["provided_inputs"])
    else:
        for k, v in body_to_forward.items():
            if k in {"workflow_id", "workflowId", "request_id", "requestId", "step_id", "stepId",
                     "tool_name", "toolName", "mcp_tool_name", "mcpToolName", "scenario",
                     "usecase", "response", "signal", "decision", "comment", "user_message",
                     "file_content", "fileContent", "file_name", "fileName",
                     "content_type", "contentType"}:
                continue
            submitted_inputs[k] = v

    _persist_hitl_response(
        pending_meta=pending_meta,
        request_id=request_id,
        workflow_id=workflow_id,
        step_id=step_id,
        tool_name=tool_name,
        scenario=body_to_forward.get("scenario") or "missing_input",
        provided_inputs=submitted_inputs,
    )


