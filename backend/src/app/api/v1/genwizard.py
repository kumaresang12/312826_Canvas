"""GenWizard webhook endpoints."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from app.services.genwizard_service import GenWizardService
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer(auto_error=True)


class GenWizardWebhookData(BaseModel):
    id: str | None = None
    output: str = Field(..., description="JSON string containing presigned_url and status")


class GenWizardWebhookRequest(BaseModel):
    message: Any | None = None
    data: GenWizardWebhookData
    conversation_id: str
    step_id: str


@router.post(
    "/webhook",
    status_code=status.HTTP_202_ACCEPTED,
    summary="GenWizard Webhook",
    responses={
        202: {"description": "Webhook accepted successfully."},
        401: {"description": "Missing or invalid bearer token."},
        400: {"description": "Invalid webhook payload."},
        404: {"description": "Conversation/journey/step mapping not found."},
        500: {"description": "Unexpected error processing the webhook."},
    },
)
async def genwizard_webhook(
    payload: GenWizardWebhookRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict[str, Any]:
    """Receive and process incoming GenWizard webhook events.

    Args:
        payload: Arbitrary JSON payload sent by GenWizard.

    Returns:
        Acknowledgement of successful receipt.
    """
    access_token = credentials.credentials
    try:
        validate_access_token(access_token)
    except Exception as exc:
        logger.warning("Invalid bearer token for GenWizard webhook: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc

    try:
        service = GenWizardService()
        return await service.handle_webhook(
            payload.model_dump(mode="json"),
            access_token=access_token,
        )
    except ValueError as exc:
        logger.warning("Bad GenWizard webhook request: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except LookupError as exc:
        logger.warning("GenWizard webhook lookup failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected error handling GenWizard webhook")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process GenWizard webhook",
        ) from exc
