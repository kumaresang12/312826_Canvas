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
      {"request_id": "...", "response": {"action": "retry"}}
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    request_id = payload.get("request_id")
    if not request_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing request_id")

    # Validate that the request is pending (best-effort)
    pending = hitl_service.get_pending_request(request_id)
    if not pending:
        # Not fatal: still attempt to forward, but log for investigation
        logger.warning("HITL response received for unknown request_id=%s tenant=%s user=%s", request_id, tenant_id, user_id)

    # Prepare body to forward. Allow callers to send either a top-level `response` key
    body_to_forward = payload.get("response") if payload.get("response") is not None else payload

    # Log the exact payload that will be forwarded for debugging/comparison with test client
    try:
        logger.debug("Forwarding HITL payload to IH for request_id=%s tenant=%s user=%s: %s", request_id, tenant_id, user_id, body_to_forward)
    except Exception:
        logger.exception("Failed to log HITL forwarding payload")

    # Exchange token for IH access token when possible
    ih_token = None
    try:
        if credentials and credentials.credentials:
            ih_token = await exchange_token_for_access(credentials.credentials, audience=settings.ih_audience)
    except Exception:
        logger.exception("Failed to exchange token for IH access; forwarding without Authorization header")

    # Forward to Integration Hub
    try:
        resp = await hitl_service.forward_response_to_ih(request_id, body_to_forward, ih_access_token=ih_token)
        # Cleanup pending map on success
        try:
            hitl_service.remove_pending_request(request_id)
        except Exception:
            logger.exception("Failed to remove pending HITL request %s after successful forward", request_id)
        return {"status": "ok", "ih_response": resp}
    except Exception as e:
        logger.exception("Failed to forward HITL response for request %s: %s", request_id, e)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e)) from e
