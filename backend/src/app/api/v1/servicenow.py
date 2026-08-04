"""ServiceNow Wrapper endpoints.

Thin FastAPI route handlers. All business logic — querying ServiceNow,
shaping responses, computing dashboard stats, and the ITSM remediation
flow — lives in `app.services.servicenow_service`. Pure helpers
(client construction, field shaping, query clauses) live in
`app.helpers.servicenow_helpers`.
"""

import asyncio
import json
import logging

import requests
from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from uuid import UUID
from sqlmodel import Session, select

from app.api.exceptions import NotFoundError
from app.core.security import extract_tenant_user_and_info
from app.db.engine import engine
from app.db.models import Journey, JourneyChatSession
from app.helpers.servicenow_helpers import build_servicenow_client
from app.services import remediation_events
from app.services.servicenow_service import (
    get_incidents_by_priority,
    get_incidents_mttr,
    get_incidents_summary,
    get_ticket_detail,
    list_dashboard_tickets,
    prepare_remediation,
    run_remediation_background,
)

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()

_JOURNEY_TERMINAL_STATUSES = frozenset({"execution_completed", "execution_failed"})


def _is_journey_done_in_db(chat_id_str: str) -> bool:
    """DB-durable check: returns True if the journey linked to this chat_id
    has reached a terminal status.  Used as a fallback when the in-memory
    is_done() flag is absent (e.g. after a pod restart).
    """
    try:
        with Session(engine) as session:
            row = session.exec(
                select(Journey.status)
                .join(
                    JourneyChatSession,
                    JourneyChatSession.journey_id == Journey.journey_id,  # type: ignore[arg-type]
                )
                .where(JourneyChatSession.chat_id == UUID(chat_id_str))
                .limit(1)
            ).first()
            return row in _JOURNEY_TERMINAL_STATUSES
    except Exception:
        logger.debug("DB journey-done check failed for chat %s", chat_id_str, exc_info=True)
        return False


def _map_servicenow_errors(exc: Exception, operation: str) -> HTTPException:
    """Translate ServiceNow client/library exceptions to HTTPException."""
    if isinstance(exc, FileNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))
    if isinstance(exc, NotFoundError):
        return HTTPException(
            status_code=status.HTTP_412_PRECONDITION_FAILED,
            detail=str(exc.message),
        )
    if isinstance(exc, PermissionError):
        return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc))
    if isinstance(exc, requests.HTTPError):
        logger.error("ServiceNow API error in %s: %s", operation, exc)
        return HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"ServiceNow API returned an error: {exc}",
        )
    if isinstance(exc, ValueError):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    logger.exception("Unexpected error in %s", operation)
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=f"An unexpected error occurred during {operation}.",
    )





