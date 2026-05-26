"""Mode Switch endpoint.

Single endpoint that handles the user's mode-switch decision and re-issues the
original IH request accordingly.  State is stored in the conversation_history
table (no Redis, no TTL) using:

  type = "mode_switch_pending"          ← marks the pending CTA message
  system_event.mode_switch              ← original_message, user_message_id, model, project_id
  mcp_ui                                ← the button JSON shown to the user
  is_deleted / deleted_at               ← soft-delete after user decides

  POST /chat-sessions/{chat_id}/mode-switch-resume?message_id=...&decision=proceed_ask|stay_agent
"""

import json
import logging
from collections.abc import AsyncGenerator
from uuid import UUID

from fastapi import APIRouter, Query, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi import Security

from app.core.security import extract_tenant_and_user
from app.helpers.conversation_helpers import (
    get_mode_switch_pending_meta,
    soft_delete_mode_switch_pending,
)
from app.services.chat_service import stream_and_log_chat_completion
from app.services.artifact_service import ArtifactService

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/{chat_id}/mode-switch-resume",
    summary="Resume after a mode-switch decision",
)
async def mode_switch_resume(
    chat_id: UUID,
    message_id: str = Query(..., description="message_id of the mode_switch_pending DB record"),
    decision: str = Query(..., description="proceed_ask or stay_agent"),
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> StreamingResponse:
    """Re-issue the original IH request in ask mode (proceed) or agent mode (stay).

    The pending CTA message is soft-deleted so conversation history shows only
    the actual assistant response.
    """
    if decision not in {"proceed_ask", "stay_agent"}:
        return StreamingResponse(
            _stream_error("Invalid decision value."),
            media_type="text/event-stream",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    tenant_id, user_id = extract_tenant_and_user(credentials)

    meta = get_mode_switch_pending_meta(message_id)
    if not meta or not meta.get("original_message"):
        logger.error(
            "mode_switch_resume: pending message not found or expired — chat=%s message_id=%s",
            chat_id, message_id,
        )
        return StreamingResponse(
            _stream_error("This choice has already been resolved or has expired. Please resend your message."),
            media_type="text/event-stream",
        )

    original_message: str = meta["original_message"]
    model: str | None = meta.get("model")
    existing_user_msg_id: str | None = meta.get("user_message_id") or None
    access_token: str = credentials.credentials

    # Soft-delete the CTA message — history shows only the actual response
    soft_delete_mode_switch_pending(message_id)

    chat_documents = ArtifactService.get_documents_for_chat(str(chat_id))

    if decision == "proceed_ask":
        logger.info("Mode switch PROCEED for chat=%s message_id=%s", chat_id, message_id)
        return StreamingResponse(
            stream_and_log_chat_completion(
                message=original_message,
                access_token=access_token,
                chat_id=chat_id,
                project_id=meta.get("project_id"),
                tenant_id=tenant_id,
                user_id=user_id,
                documents=chat_documents or None,
                model=model,
                ask_mode=True,
                user_message_id=existing_user_msg_id,
            ),
            media_type="text/event-stream",
        )

    # stay_agent
    logger.info("Mode switch STAY for chat=%s message_id=%s", chat_id, message_id)
    stay_message = (
        "[MODE_SWITCH_OVERRIDE: The user wants to stay in Journey Builder / Agent mode. "
        "Please respond using the journey builder flow. Do NOT use the ask flow.]\n\n"
        + original_message
    )
    return StreamingResponse(
        stream_and_log_chat_completion(
            message=stay_message,
            access_token=access_token,
            chat_id=chat_id,
            project_id=meta.get("project_id"),
            tenant_id=tenant_id,
            user_id=user_id,
            documents=chat_documents or None,
            model=model,
            ask_mode=False,
            user_message_id=existing_user_msg_id,
        ),
        media_type="text/event-stream",
    )


async def _stream_error(message: str) -> AsyncGenerator[str, None]:
    """Yield a friendly SSE error so the frontend renders it in the chat."""
    yield "data: " + json.dumps({"type": "error", "content": message}) + "\n\n"
    yield "data: " + json.dumps({"type": "stream_end"}) + "\n\n"
    yield "data: [DONE]\n\n"

