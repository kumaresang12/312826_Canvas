"""GenWizard webhook endpoints."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Header, HTTPException, Request, status

from app.services.genwizard_service import GenWizardService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post(
    "/webhook",
    status_code=status.HTTP_202_ACCEPTED,
    summary="GenWizard Webhook",
    responses={
        202: {"description": "Webhook accepted successfully."},
        400: {"description": "Invalid webhook payload/signature headers."},
        500: {"description": "Unexpected error processing the webhook."},
    },
)
async def genwizard_webhook(
    payload: dict[str, Any],
    request: Request,
    x_genwiz_signature: str | None = Header(default=None, alias="x-genwiz-signature"),
    x_genwiz_timestamp: str | None = Header(default=None, alias="x-genwiz-timestamp"),
) -> dict[str, Any]:
    """Receive and process incoming GenWizard webhook events.

    Args:
        payload: Arbitrary JSON payload sent by GenWizard.

    Returns:
        Acknowledgement of successful receipt.
    """
    try:
        service = GenWizardService()
        raw_body = await request.body()
        return await service.handle_webhook(
            payload,
            raw_body=raw_body,
            signature=x_genwiz_signature,
            timestamp=x_genwiz_timestamp,
        )
    except ValueError as exc:
        logger.warning("Bad GenWizard webhook request: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected error handling GenWizard webhook")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process GenWizard webhook",
        ) from exc
