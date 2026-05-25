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


@router.get(
    "/tickets",
    summary="List ServiceNow Tickets",
    responses={
        200: {"description": "Tickets retrieved successfully."},
        401: {"description": "Unauthorized — invalid ServiceNow credentials."},
        503: {"description": "ServiceNow integration is not configured."},
    },
)
async def list_tickets(
    table: str = Query("incident", description="ServiceNow table (incident, change_request, ...)."),
    query: str | None = Query(None, description="ServiceNow encoded query (sysparm_query)."),
    limit: int = Query(50, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    fields: str | None = Query(None, description="Comma-separated list of fields (sysparm_fields)."),
    display_value: str = Query("false", description="sysparm_display_value: 'true', 'false', or 'all'."),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> list[dict]:
    """Generic ServiceNow table-list passthrough."""
    try:
        extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    client = build_servicenow_client()
    try:
        return client.list_tickets(
            table=table,
            query=query,
            limit=limit,
            offset=offset,
            fields=fields,
            display_value=display_value,
        )
    except Exception as exc:
        raise _map_servicenow_errors(exc, f"list_tickets({table})") from exc


@router.get(
    "/tickets/dashboard/list",
    summary="List incidents shaped for the AMS dashboard",
    responses={
        200: {"description": "Flat, UI-ready ticket rows enriched with chat/journey links."},
        401: {"description": "Unauthorized."},
        503: {"description": "ServiceNow integration is not configured."},
    },
)
async def list_tickets_dashboard(
    query: str | None = Query(None),
    assignee: str | None = Query(None, description="'me', username, or sys_id."),
    active_only: bool = Query(True),
    limit: int = Query(50, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> list[dict]:
    """Dashboard-shaped incident rows, joined with the latest Canvas journey per incident."""
    try:
        tenant_id, _user_id, _ = extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    client = build_servicenow_client()
    try:
        return list_dashboard_tickets(
            client=client,
            tenant_id=tenant_id,
            query=query,
            assignee=assignee,
            active_only=active_only,
            limit=limit,
            offset=offset,
        )
    except Exception as exc:
        raise _map_servicenow_errors(exc, "list_tickets_dashboard") from exc


@router.get(
    "/incidents/summary",
    summary="Incident summary card",
)
async def incidents_summary(
    assignee: str | None = Query(None, description="'me', username, or sys_id."),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    try:
        extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    client = build_servicenow_client()
    try:
        return get_incidents_summary(client, assignee)
    except Exception as exc:
        raise _map_servicenow_errors(exc, "incidents_summary") from exc


@router.get(
    "/incidents/by-priority",
    summary="Tickets-by-priority donut card",
)
async def incidents_by_priority(
    assignee: str | None = Query(None),
    active_only: bool = Query(True),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    try:
        extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    client = build_servicenow_client()
    try:
        return get_incidents_by_priority(client, assignee, active_only)
    except Exception as exc:
        raise _map_servicenow_errors(exc, "incidents_by_priority") from exc


@router.get(
    "/incidents/mttr",
    summary="Mean time to response card",
)
async def incidents_mttr(
    assignee: str | None = Query(None),
    days: int = Query(5, ge=1, le=90),
    metric: str = Query("first_comment", description="'first_comment' or 'resolved'."),
    sample_limit: int = Query(500, ge=1, le=2000),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    try:
        extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    client = build_servicenow_client()
    try:
        return get_incidents_mttr(client, assignee, days, metric, sample_limit)
    except Exception as exc:
        raise _map_servicenow_errors(exc, "incidents_mttr") from exc


@router.get(
    "/tickets/{ticket_id}",
    summary="Get a ServiceNow ticket by sys_id or number",
)
async def get_ticket(
    ticket_id: str = Path(..., description="sys_id (32-char hex) or ticket number (e.g. INC0010001)."),
    table: str = Query("incident"),
    display_value: str = Query("false"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    try:
        extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    client = build_servicenow_client()
    try:
        return get_ticket_detail(client, ticket_id, table, display_value)
    except Exception as exc:
        raise _map_servicenow_errors(exc, f"get_ticket({table}/{ticket_id})") from exc


@router.post(
    "/incidents/{incident_id}/remediate",
    summary="Kick off an ITSM remediation journey for a ServiceNow incident",
    responses={
        200: {"description": "Remediation started; connect to /chats/{chat_id}/remediate/stream for events."},
        404: {"description": "Incident not found in ServiceNow."},
        412: {"description": "User has no ITSM project. Create one before remediating."},
        503: {"description": "ServiceNow integration is not configured."},
    },
)
async def remediate_incident(
    incident_id: str = Path(..., description="ServiceNow incident number, e.g. INC0000051."),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> JSONResponse:
    """Start an ITSM remediation journey for the incident.

    Launches the IH stream as a background task and returns the chat_id
    immediately.  The frontend connects to
    ``GET /chats/{chat_id}/remediate/stream`` to receive live SSE events
    and can reconnect after a page refresh without losing any events.
    """
    try:
        tenant_id, user_id, _ = extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    sn = build_servicenow_client()
    try:
        prepared = prepare_remediation(
            sn_client=sn,
            incident_id=incident_id,
            tenant_id=tenant_id,
            user_id=user_id,
        )
    except Exception as exc:
        raise _map_servicenow_errors(exc, f"remediate_incident({incident_id})") from exc

    # Start the IH stream in the background — survives client disconnect.
    asyncio.create_task(
        run_remediation_background(
            message=prepared["message"],
            access_token=credentials.credentials,
            chat_id=prepared["chat_id"],
            project_id=prepared["project_id"],
            tenant_id=tenant_id,
            user_id=user_id,
            external_ref=prepared["external_ref"],
            chat_title=prepared.get("chat_title"),
            execution_payload=prepared.get("execution_payload"),
        )
    )

    return JSONResponse(
        content={
            "chat_id": str(prepared["chat_id"]),
            "project_id": str(prepared["project_id"]) if prepared["project_id"] else None,
            "incident_id": incident_id,
            "chat_title": prepared.get("chat_title"),
            "template_id": prepared.get("template_id"),
        },
        headers={
            "X-Chat-Id": str(prepared["chat_id"]),
            "Access-Control-Expose-Headers": "X-Chat-Id",
        },
    )


@router.get(
    "/chats/{chat_id}/remediate/stream",
    summary="Subscribe to the live SSE event stream for a remediation",
)
async def remediate_stream(
    chat_id: UUID = Path(..., description="Chat session UUID returned by the remediate POST."),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> StreamingResponse:
    """SSE endpoint for real-time remediation events.

    * **Replay on reconnect** — all events buffered since the stream started
      are replayed immediately so a page refresh never loses history.
    * **Multiple concurrent clients** — any number of browser tabs can
      subscribe to the same ``chat_id`` simultaneously.
    * **Heartbeat** — a ``{\"type\": \"heartbeat\"}`` event is sent every 25 s
      to keep proxies from closing idle connections.
    * **Auto-close** — the generator exits once the background task marks the
      stream as done and all buffered events have been delivered.
    """
    try:
        extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    chat_id_str = str(chat_id)

    async def event_generator():
        # 1. Replay all buffered events so reconnecting clients catch up.
        for event in remediation_events.get_buffer(chat_id_str):
            yield event

        # 2. If the stream already finished, close immediately.
        if remediation_events.is_done(chat_id_str):
            return

        # 2b. DB fallback: in-memory flag is gone (pod restart / buffer expiry)
        #     but the journey may already be complete in the database.  If so,
        #     close without subscribing to a queue that will never receive events.
        if await asyncio.to_thread(_is_journey_done_in_db, chat_id_str):
            return

        # 3. Subscribe and stream live events.
        q = remediation_events.subscribe(chat_id_str)
        try:
            while True:
                try:
                    event = await asyncio.wait_for(q.get(), timeout=25.0)
                    if event is None:  # sentinel — stream finished
                        return
                    yield event
                except asyncio.TimeoutError:
                    yield "data: " + json.dumps({"type": "heartbeat"}) + "\n\n"
        finally:
            remediation_events.unsubscribe(chat_id_str, q)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


