"""HITL endpoints for accepting user responses and forwarding to Integration Hub."""

import logging
from fastapi import APIRouter, Body, Depends, HTTPException, status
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
    payload: dict = Body(...),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Accept a user HITL response from the UI and forward it to Integration Hub.

    Expected payload shape (example):
      {"workflow_id": "...", "response": {"action": "retry"}}
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    # Resolve workflow_id (strictly required for execution-scoped forwarding)
    workflow_id = payload.get("workflow_id") or payload.get("workflowId")
    if not workflow_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing workflow_id; cannot forward HITL response")

    # Prepare body to forward
    body_to_forward = payload.get("response") if payload.get("response") is not None else payload

    # Exchange token for IH access token when possible
    ih_token = None
    try:
        if credentials and credentials.credentials:
            ih_token = await exchange_token_for_access(credentials.credentials, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    # Forward to execution-scoped endpoint
    try:
        resp = await hitl_service.forward_response_to_execution(workflow_id, body_to_forward, ih_access_token=ih_token)
        return {"status": "ok", "ih_response": resp}
    except Exception as e:
        logger.exception("Failed to forward HITL response to execution %s: %s", workflow_id, e)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e)) from e
