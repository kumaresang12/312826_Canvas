"""Helpers for ask/agent mode-switch detection.

Used by the chat API endpoint to detect when the user switches between Ask and
Agent mode mid-conversation.  Follows the same guardrails architecture pattern
as ``context_switch_warning`` — detection is pre-IH, confirmation is the
``context_switch_confirmed`` boolean already present on ``ChatStreamRequest``.
"""

import logging
from uuid import UUID

from sqlmodel import Session, desc, select

from app.db.engine import engine
from app.db.models import ConversationHistory

logger = logging.getLogger(__name__)



def flow_name_to_mode(flow_name: str | None) -> str:
    """Map an IH ``journey_source`` ``flow_name`` value to a mode string.

    ``"ask"`` maps to ``"ask"``; all other values (``"journey_builder"``,
    ``"itsm_engineering"``, etc.) map to ``"agent"``.
    """
    fn = (flow_name or "").strip().lower()
    return "ask" if fn == "ask" else "agent"


def get_last_assistant_mode(
    chat_id: UUID,
    tenant_id: str,
) -> str | None:
    """Return the ``mode`` of the most-recent non-deleted assistant *chat_message*.

    The ``mode`` column on assistant rows is set from the IH ``flow_name``
    (via ``flow_name_to_mode``) so it reflects the actual mode IH used —
    rather than the ``ask_mode`` flag supplied by the frontend.

    Returns ``None`` when no prior assistant message exists (first turn).
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(
                    ConversationHistory.chat_id == chat_id,
                    ConversationHistory.tenant_id == tenant_id,
                    ConversationHistory.role == "Assistant",
                    ConversationHistory.type == "chat_message",
                    ConversationHistory.is_deleted == False,  # noqa: E712
                )
                .order_by(desc(ConversationHistory.created_at))
                .limit(1)
            )
            row = session.exec(stmt).first()
            return row.mode if row else None
    except Exception:
        logger.debug(
            "Error fetching last assistant mode for chat=%s", chat_id, exc_info=True
        )
        return None


def is_mode_switch(current_ask_mode: bool, last_mode: str | None) -> bool:
    """Return ``True`` when the current request mode differs from *last_mode*.

    ``None`` / empty *last_mode* is treated as ``"agent"`` (the default mode).
    """
    current = "ask" if current_ask_mode else "agent"
    previous = (last_mode or "").strip().lower() or "agent"
    return current != previous
