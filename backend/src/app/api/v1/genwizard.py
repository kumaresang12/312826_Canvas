"""GenWizard webhook endpoints."""

from __future__ import annotations

import json
import logging
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import AliasChoices, BaseModel, Field
from sqlmodel import Session, select

from app.core.security import extract_tenant_and_user
from app.db.engine import engine
from app.db.models import ChatSession, Journey, JourneyChatSession, JourneyDraft
from app.helpers import event_helper
from app.helpers.notification_helper import fire_genwizard_step_output_received
from app.services import remediation_events
from app.services.genwizard_service import GenWizardService, resolve_step_title_from_flow_json
from app.utils.keycloak import validate_access_token

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer(auto_error=True)
REQUIRED_WEBHOOK_AUDIENCE = "canvas-backend-core"


class GenWizardWebhookData(BaseModel):
    id: str | None = None
    output: str = Field(..., description="JSON string containing presigned_url and status")


class GenWizardWebhookRequest(BaseModel):
    message: Any | None = None
    data: GenWizardWebhookData | None = None
    conversation_id: str | None = None
    step_id: str | None = None
    chat_session_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("chat_session_id", "Chat_session_id"),
    )
    journey_id: str | None = None
    step_status: str | None = None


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
    testing: str | None = Header(default=None),
) -> dict[str, Any]:
    """Receive and process incoming GenWizard webhook events.

    NOTE: TEMPORARY TESTING STATE — testing header path
    When the ``testing`` header is present and truthy, only auth is validated
    and a notification is fired with the body-supplied IDs. Full processing
    is skipped.

    Normal flow (testing header absent or false):
    - Resolves conversation_id → chat session → journey draft → flow_json
    - Finds the HITL-awaiting step automatically (no step_id required)
    - Fetches markdown from the presigned_url in payload.data.output
    - Persists markdown as a visualization
    - Updates step status to completed
    - Fires a notification to the session owner

    Args:
        payload: JSON payload sent by GenWizard.
        testing: Optional header. If truthy, activates test-notification-only path.

    Returns:
        Acknowledgement of successful receipt.
    """
    access_token = credentials.credentials

    try:
        token_payload = validate_access_token(access_token)
        raw_aud = token_payload.get("aud")
        raw_azp = str(token_payload.get("azp") or "").strip()

        aud_list: list[str] = []
        if isinstance(raw_aud, str):
            aud_list = [raw_aud]
        elif isinstance(raw_aud, list):
            aud_list = [a for a in raw_aud if isinstance(a, str)]

        if REQUIRED_WEBHOOK_AUDIENCE not in set(aud_list) and raw_azp != REQUIRED_WEBHOOK_AUDIENCE:
            logger.warning(
                "GenWizard webhook token passed baseline auth but missing required audience=%s (aud=%s azp=%s)",
                REQUIRED_WEBHOOK_AUDIENCE,
                raw_aud,
                raw_azp or None,
            )

        tenant_id, _ = extract_tenant_and_user(credentials)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Invalid bearer token for GenWizard webhook: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc

    logger.info(
        "GenWizard webhook received (auth passed):\n%s",
        json.dumps(payload.model_dump(mode="json", exclude_none=True), indent=2),
    )

    testing_mode = str(testing or "").strip().lower()
    testing_enabled = testing_mode in {"1", "true", "yes", "y"}
    partial_mode = testing_mode == "partial"
    if testing_enabled:
        payload_data = payload.model_dump(mode="json", exclude_none=True)
        chat_session_id_text = str(payload_data.get("chat_session_id") or "").strip()
        journey_id_text = str(payload_data.get("journey_id") or "").strip()
        step_id_text = str(payload_data.get("step_id") or "").strip()
        step_status = "completed"

        if not chat_session_id_text or not journey_id_text or not step_id_text:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "testing=true requires body fields: "
                    "chat_session_id, journey_id, step_id"
                ),
            )

        try:
            chat_session_uuid = UUID(chat_session_id_text)
            journey_uuid = UUID(journey_id_text)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="chat_session_id and journey_id must be valid UUIDs",
            ) from exc

        with Session(engine) as db_session:
            journey_chat_link = db_session.exec(
                select(JourneyChatSession).where(
                    JourneyChatSession.chat_id == chat_session_uuid,
                    JourneyChatSession.journey_id == journey_uuid,
                    JourneyChatSession.tenant_id == tenant_id,
                )
            ).first()

            if journey_chat_link is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="No journey mapping found for chat_session_id and journey_id",
                )

            # Notifications must target the owner of the chat session.
            chat_session = db_session.exec(
                select(ChatSession).where(
                    ChatSession.chat_id == chat_session_uuid,
                    ChatSession.tenant_id == tenant_id,
                    ChatSession.is_deleted == False,  # noqa: E712
                )
            ).first()
            recipient_user_id = str(chat_session.user_id).strip() if chat_session and chat_session.user_id else ""
            incident_name = str(chat_session.title).strip() if chat_session and chat_session.title else chat_session_id_text

            draft = db_session.exec(
                select(JourneyDraft)
                .join(Journey, Journey.journey_id == JourneyDraft.journey_id)
                .where(JourneyDraft.journey_id == journey_uuid)
                .where(Journey.tenant_id == tenant_id)
            ).first()
            if draft is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="No journey draft found for chat_session_id and journey_id",
                )

            try:
                step_title = resolve_step_title_from_flow_json(draft.flow_json, step_id_text)
            except LookupError as exc:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=str(exc),
                ) from exc

        if not recipient_user_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Could not resolve recipient user for chat_session_id and journey_id",
            )

        fire_genwizard_step_output_received(
            tenant_id=tenant_id,
            recipient_user_id=recipient_user_id,
            chat_session_id=chat_session_id_text,
            journey_id=journey_id_text,
            step_id=step_id_text,
            step_title=step_title,
            incident_name=incident_name,
            step_status=step_status,
            access_token=access_token,
        )
        event_helper.fire_genwizard_step_output_received(
            tenant_id=tenant_id,
            recipient_user_id=recipient_user_id,
            chat_session_id=chat_session_id_text,
            journey_id=journey_id_text,
            step_id=step_id_text,
            step_status=step_status,
            access_token=access_token,
        )

        return {
            "status": "testing_notification_sent",
            "chat_session_id": chat_session_id_text,
            "journey_id": journey_id_text,
            "step_id": step_id_text,
            "step_status": step_status,
            "recipient_user_id": recipient_user_id,
            "message": "Testing payload accepted and notification queued.",
        }

    # Full webhook processing (normal flow — testing header absent/false/partial)
    try:
        service = GenWizardService()
        result = await service.handle_webhook(
            payload.model_dump(mode="json"),
            access_token=access_token,
            tenant_id=tenant_id,
            include_started_status=partial_mode,
        )
        request_id = str(result.get("request_id") or "").strip()
        chat_session_id = str(result.get("conversation_id") or "").strip()
        markdown_persisted = bool(result.get("markdown_persisted"))
        if markdown_persisted and request_id and chat_session_id:
            await remediation_events.release_hitl_events(
                chat_session_id,
                request_id,
                step_id=str(result.get("ih_step_id") or "").strip() or None,
                step_uuid=str(result.get("step_uuid") or "").strip() or None,
                completion_status=str(result.get("step_status") or "completed").strip() or "completed",
            )
        return result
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
