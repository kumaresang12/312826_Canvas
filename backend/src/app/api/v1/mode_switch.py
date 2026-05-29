"""Mode switch resume endpoint.

POST /chat-sessions/{chat_id}/mode-switch-resume?message_id=...&decision=proceed_ask|stay_agent

Re-issues the original message in the chosen mode (ask or agent).
State is stored in conversation_history as type="mode_switch_pending" with
system_event.mode_switch holding the original message and context.
"""

import json
import logging
from collections.abc import AsyncGenerator
from uuid import UUID

from fastapi import APIRouter, Query, Security, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.helpers.conversation_helpers import (
    get_mode_switch_pending_meta,
    soft_delete_mode_switch_pending,
)
from app.services.artifact_service import ArtifactService
from app.services.chat_service import stream_and_log_chat_completion

logger = logging.getLogger(__name__)
router = APIRouter()
security = HTTPBearer()


@router.post("/{chat_id}/mode-switch-resume", summary="Resume after a mode-switch decision")
async def mode_switch_resume(
    chat_id: UUID,
    message_id: str = Query(...),
    decision: str = Query(..., description="proceed_ask or stay_agent"),
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> StreamingResponse:
    if decision not in {"proceed_ask", "stay_agent"}:
        return StreamingResponse(
            _stream_error("Invalid decision value."),
            media_type="text/event-stream",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    tenant_id, user_id = extract_tenant_and_user(credentials)

    meta = get_mode_switch_pending_meta(message_id)
    if not meta or not meta.get("original_message"):
        logger.error("mode_switch_resume: pending not found — chat=%s message_id=%s", chat_id, message_id)
        return StreamingResponse(
            _stream_error("This choice has already been resolved or has expired. Please resend your message."),
            media_type="text/event-stream",
        )

    original_message: str = meta["original_message"]
    _project_id = UUID(meta["project_id"]) if meta.get("project_id") else None
    access_token: str = credentials.credentials
    soft_delete_mode_switch_pending(message_id)
    chat_documents = ArtifactService.get_documents_for_chat(str(chat_id))

    logger.info("Mode switch %s for chat=%s message_id=%s", decision, chat_id, message_id)

    # switch_direction tells us which way the mode switch was proposed:
    #   "agent_to_ask"  (default) — user was in agent mode, IH wants ask
    #   "ask_to_agent"             — user was in ask mode, IH wants agent
    switch_direction = meta.get("switch_direction", "agent_to_ask")

    if switch_direction == "ask_to_agent":
        # "proceed_ask" here means the user agrees to switch TO agent mode.
        # "stay_agent"  here means the user wants to stay in ask mode.
        is_ask = decision != "proceed_ask"  # proceed → agent (False), stay → ask (True)
    else:
        # Original agent_to_ask semantics:
        # "proceed_ask" → switch to ask (True), "stay_agent" → remain agent (False)
        is_ask = decision == "proceed_ask"

    stream_message = original_message
    if not is_ask:
        stream_message = (
            "[MODE_SWITCH_OVERRIDE: The user wants to stay in Journey Builder / Agent mode. "
            "Please respond using the journey builder flow. Do NOT use the ask flow.]\n\n"
            + original_message
        )

    return StreamingResponse(
        stream_and_log_chat_completion(
            message=stream_message,
            access_token=access_token,
            chat_id=chat_id,
            project_id=_project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            documents=chat_documents or None,
            model=meta.get("model"),
            ask_mode=is_ask,
            user_message_id=meta.get("user_message_id") or None,
        ),
        media_type="text/event-stream",
    )


async def _stream_error(message: str) -> AsyncGenerator[str, None]:
    yield "data: " + json.dumps({"type": "error", "content": message}) + "\n\n"
    yield "data: " + json.dumps({"type": "stream_end"}) + "\n\n"
    yield "data: [DONE]\n\n"

