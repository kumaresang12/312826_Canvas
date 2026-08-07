"""IH (Integration Hub) webhook endpoints."""

from __future__ import annotations

import logging

# Imports below are only used by the commented-out webhook endpoint.
# import json
# from typing import Any
# from fastapi import Depends, HTTPException, status
# from fastapi.security import HTTPAuthorizationCredentials
# from app.core.security import extract_tenant_and_user
# from app.services.ih_webhook_service import IHWebhookService
# from app.utils.keycloak import validate_access_token

from fastapi import APIRouter
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer(auto_error=True)
REQUIRED_WEBHOOK_AUDIENCE = "canvas-backend-core"


class IHWebhookData(BaseModel):
    id: str | None = None
    output: str = Field(..., description="JSON string or raw content")


class IHStepOutputWebhookRequest(BaseModel):
    workflow_id: str = Field(..., description="IH workflow ID (e.g. WF_540581_89)")
    step_id: str = Field(..., description="IH step identifier")
    output: str | None = Field(default=None, description="Raw output content (HTML/markdown/JSON)")
    data: IHWebhookData | None = Field(default=None, description="Alternative output container with presigned_url")
    step_status: str | None = Field(default="completed", description="Step completion status")


# @router.post(
#     "/step-output",
#     status_code=status.HTTP_202_ACCEPTED,
#     summary="IH Step Output Webhook",
#     responses={
#         202: {"description": "Webhook accepted and processed."},
#         401: {"description": "Missing or invalid bearer token."},
#         400: {"description": "Invalid webhook payload."},
#         404: {"description": "Workflow/journey/step mapping not found."},
#         500: {"description": "Unexpected error processing the webhook."},
#     },
# )
# async def ih_step_output_webhook(
#     payload: IHStepOutputWebhookRequest,
#     credentials: HTTPAuthorizationCredentials = Depends(security),
# ) -> dict[str, Any]:
#     """Receive step output from IH when the agent completes asynchronously.
#
#     IH calls this endpoint directly (no SSE stream) when an agent takes too long
#     to publish output during the streaming session. Uses the same visualization
#     parsing logic as the streaming path.
#
#     Args:
#         payload: JSON payload with workflow_id, step_id, and output content.
#
#     Returns:
#         Acknowledgement with resolved IDs and processing status.
#     """
#     access_token = credentials.credentials
#
#     try:
#         token_payload = validate_access_token(access_token)
#         raw_aud = token_payload.get("aud")
#         raw_azp = str(token_payload.get("azp") or "").strip()
#
#         aud_list: list[str] = []
#         if isinstance(raw_aud, str):
#             aud_list = [raw_aud]
#         elif isinstance(raw_aud, list):
#             aud_list = [a for a in raw_aud if isinstance(a, str)]
#
#         if REQUIRED_WEBHOOK_AUDIENCE not in set(aud_list) and raw_azp != REQUIRED_WEBHOOK_AUDIENCE:
#             logger.warning(
#                 "IH webhook token missing required audience=%s (aud=%s azp=%s)",
#                 REQUIRED_WEBHOOK_AUDIENCE,
#                 raw_aud,
#                 raw_azp or None,
#             )
#
#         tenant_id, _ = extract_tenant_and_user(credentials)
#     except HTTPException:
#         raise
#     except Exception as exc:
#         logger.warning("Invalid bearer token for IH webhook: %s", exc)
#         raise HTTPException(
#             status_code=status.HTTP_401_UNAUTHORIZED,
#             detail="Invalid or expired token",
#         ) from exc
#
#     logger.info(
#         "IH step-output webhook received | workflow_id=%s step_id=%s",
#         payload.workflow_id,
#         payload.step_id,
#     )
#
#     try:
#         service = IHWebhookService()
#         result = await service.handle_step_output(
#             payload.model_dump(mode="json"),
#             access_token=access_token,
#             tenant_id=tenant_id,
#         )
#         return result
#     except ValueError as exc:
#         logger.warning("Bad IH webhook request: %s", exc)
#         raise HTTPException(
#             status_code=status.HTTP_400_BAD_REQUEST,
#             detail=str(exc),
#         ) from exc
#     except LookupError as exc:
#         logger.warning("IH webhook lookup failed: %s", exc)
#         raise HTTPException(
#             status_code=status.HTTP_404_NOT_FOUND,
#             detail=str(exc),
#         ) from exc
#     except Exception as exc:
#         logger.exception("Unexpected error handling IH step-output webhook")
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
#             detail="Failed to process webhook",
#         ) from exc
