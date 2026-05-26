"""Mode Switch endpoints.

Two endpoints that work together to let the user decide what happens
when IH transitions from any agent flow to the "ask" flow mid-stream:

  POST /chat-sessions/{chat_id}/mode-switch-decision
      Store the user's decision (proceed_ask | stay_agent).

  POST /chat-sessions/{chat_id}/mode-switch-resume
      Re-issue the original request to IH in ask mode (proceed) or agent mode (stay).
"""

import logging
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi import Security
from pydantic import BaseModel

from app.core.security import extract_tenant_and_user
from app.services.mode_switch_service import get_mode_switch_service
from app.services.chat_service import stream_and_log_chat_completion
from app.services.chat_service import log_conversation_message
from app.services.artifact_service import ArtifactService

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


class ModeSwitchDecisionRequest(BaseModel):
    stream_id: str
    decision: str  # "proceed_ask" | "stay_agent"


# ---------------------------------------------------------------------------
# Decision endpoint
# ---------------------------------------------------------------------------


@router.post(
    "/{chat_id}/mode-switch-decision",
    summary="Store user's mode-switch decision",
)
async def mode_switch_decision(
    chat_id: UUID,
    body: ModeSwitchDecisionRequest,
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> dict:
    """Accept the user's choice: proceed with Ask Mode or stay in Agent Mode."""
    if body.decision not in {"proceed_ask", "stay_agent"}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="decision must be 'proceed_ask' or 'stay_agent'",
        )

    svc = get_mode_switch_service()
    await svc.store_decision(str(chat_id), body.stream_id, body.decision)
    logger.info(
        "Mode switch decision stored: chat=%s stream_id=%s decision=%s",
        chat_id,
        body.stream_id,
        body.decision,
    )
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Resume endpoint
# ---------------------------------------------------------------------------


@router.post(
    "/{chat_id}/mode-switch-resume",
    summary="Resume the held stream after a mode-switch decision",
)
async def mode_switch_resume(
    chat_id: UUID,
    stream_id: str = Query(..., description="stream_id returned with the modeSwitchConfirmation MCP UI event"),
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> StreamingResponse:
    """Stream the held response or a fresh agent request depending on decision."""
    tenant_id, user_id = extract_tenant_and_user(credentials)

    svc = get_mode_switch_service()
    decision = await svc.get_decision(str(chat_id), stream_id)

    # Default to proceed if the decision key is missing (e.g. TTL expired before a decision came in)
    if not decision:
        logger.warning(
            "mode_switch_resume: no decision found for chat=%s stream_id=%s — defaulting to proceed_ask",
            chat_id,
            stream_id,
        )
        decision = "proceed_ask"

    if decision == "proceed_ask":
        meta = await svc.get_meta(str(chat_id), stream_id)
        original_message_ask: str = meta.get("original_message") or ""
        model_ask: str | None = meta.get("model")
        access_token_ask: str = credentials.credentials

        if not original_message_ask:
            logger.error(
                "mode_switch_resume: proceed_ask requested but no original_message in meta for chat=%s stream_id=%s",
                chat_id,
                stream_id,
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot proceed in ask mode: original message not found (may have expired).",
            )

        chat_documents_ask = ArtifactService.get_documents_for_chat(str(chat_id))

        user_message_id_ask = log_conversation_message(
            chat_id=chat_id,
            project_id=meta.get("project_id"),
            tenant_id=tenant_id,
            user_id=user_id,
            message=original_message_ask,
            raw_message=original_message_ask,
            role="User",
            message_type="chat_message",
            ask_mode=True,
        )

        await svc.cleanup(str(chat_id), stream_id)

        return StreamingResponse(
            stream_and_log_chat_completion(
                message=original_message_ask,
                access_token=access_token_ask,
                chat_id=chat_id,
                project_id=meta.get("project_id"),
                tenant_id=tenant_id,
                user_id=user_id,
                documents=chat_documents_ask or None,
                model=model_ask,
                ask_mode=True,
                user_message_id=user_message_id_ask,
            ),
            media_type="text/event-stream",
        )

    # stay_agent: issue a fresh IH call with the original message
    meta = await svc.get_meta(str(chat_id), stream_id)
    original_message: str = meta.get("original_message") or ""
    model: str | None = meta.get("model")
    access_token: str = credentials.credentials

    if not original_message:
        logger.error(
            "mode_switch_resume: stay_agent requested but no original_message in meta for chat=%s stream_id=%s",
            chat_id,
            stream_id,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot retry in agent mode: original message not found (may have expired).",
        )

    # Log the user message replay so conversation history is correct
    chat_documents = ArtifactService.get_documents_for_chat(str(chat_id))

    stay_message = (
        "[MODE_SWITCH_OVERRIDE: The user wants to stay in Journey Builder / Agent mode. "
        "Please respond using the journey builder flow. Do NOT use the ask flow.]\n\n"
        + original_message
    )

    user_message_id = log_conversation_message(
        chat_id=chat_id,
        project_id=meta.get("project_id"),
        tenant_id=tenant_id,
        user_id=user_id,
        message=original_message,
        raw_message=original_message,
        role="User",
        message_type="chat_message",
        ask_mode=False,
    )

    await svc.cleanup(str(chat_id), stream_id)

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
            user_message_id=user_message_id,
        ),
        media_type="text/event-stream",
    )
