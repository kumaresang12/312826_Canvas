"""ServiceNow Wrapper endpoints.

Thin FastAPI route handlers. All business logic — querying ServiceNow,
shaping responses, computing dashboard stats, and the ITSM remediation
flow — lives in `app.services.servicenow_service`. Pure helpers
(client construction, field shaping, query clauses) live in
`app.helpers.servicenow_helpers`.
"""

import logging

import requests
from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import NotFoundError
from app.core.security import extract_tenant_user_and_info
from app.helpers.servicenow_helpers import build_servicenow_client
from app.services.servicenow_service import (
    get_incidents_by_priority,
    get_incidents_mttr,
    get_incidents_summary,
    get_ticket_detail,
    list_dashboard_tickets,
    prepare_remediation,
    resolve_chat_for_execute,
    start_execute_stream,
    start_remediation_stream,
)

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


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
) -> list[dict]:
    """Generic ServiceNow table-list passthrough."""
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
) -> dict:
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
) -> dict:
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
) -> dict:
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
) -> dict:
    client = build_servicenow_client()
    try:
        return get_ticket_detail(client, ticket_id, table, display_value)
    except Exception as exc:
        raise _map_servicenow_errors(exc, f"get_ticket({table}/{ticket_id})") from exc


@router.post(
    "/incidents/{incident_id}/remediate",
    summary="Kick off an ITSM remediation journey for a ServiceNow incident",
    responses={
        200: {"description": "SSE stream of IH events for this remediation."},
        404: {"description": "Incident not found in ServiceNow."},
        412: {"description": "User has no ITSM project. Create one before remediating."},
        503: {"description": "ServiceNow integration is not configured."},
    },
)
async def remediate_incident(
    incident_id: str = Path(..., description="ServiceNow incident number, e.g. INC0000051."),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> StreamingResponse:
    """Create a chat session in the user's existing ITSM project and stream
    the ITSM remediation journey events from Integration Hub back to the caller.

    The user must have a project with `project_type='itsm'` (which is where the
    GitHub config ProjectContext lives). If absent, returns 412 with a message
    instructing the user to create one — Canvas does not auto-create ITSM
    projects on Remediate.

    Response is `text/event-stream`. The FE keeps the connection open so it
    sees journey status transitions in real time and can flip the dashboard
    button from Remediate → status pill → Execute (when status='APPROVED').

    The IH consumer runs in an independent asyncio task — if the SSE
    consumer disconnects (tab closed, network blip), the IH stream
    continues to completion in the background so the Journey row is still
    persisted. The dashboard list endpoint picks it up on next refetch.

    Response header `X-Chat-Id` exposes the newly created chat session id
    so the FE can update its row state before the first SSE event arrives.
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

    stream = start_remediation_stream(
        message=prepared["message"],
        access_token=credentials.credentials,
        chat_id=prepared["chat_id"],
        project_id=prepared["project_id"],
        tenant_id=tenant_id,
        user_id=user_id,
        external_ref=prepared["external_ref"],
    )

    return StreamingResponse(
        stream,
        media_type="text/event-stream",
        headers={
            "X-Chat-Id": str(prepared["chat_id"]),
            "Access-Control-Expose-Headers": "X-Chat-Id",
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/incidents/{incident_id}/execute",
    summary="Send 'execute the plan' to the existing remediation chat session",
    responses={
        200: {"description": "SSE stream of IH events for the execution run."},
        404: {"description": "No remediation journey exists for this incident."},
    },
)
async def execute_remediation(
    incident_id: str = Path(..., description="ServiceNow incident number, e.g. INC0000051."),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> StreamingResponse:
    """Send the follow-up `execute the plan` message into the Remediate chat
    session and stream IH events back.

    Behaves like Remediate: the IH consumer runs in a detached task so the
    execution continues even if the FE disconnects (e.g. user navigates to
    the Ask AI tab to watch the output rendered there).

    Response header `X-Chat-Id` echoes the chat session so the FE can route.
    """
    try:
        tenant_id, user_id, _ = extract_tenant_user_and_info(credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    try:
        chat_id, project_id = resolve_chat_for_execute(tenant_id, incident_id)
    except Exception as exc:
        raise _map_servicenow_errors(exc, f"execute_remediation({incident_id})") from exc

    stream = start_execute_stream(
        access_token=credentials.credentials,
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        incident_id=incident_id,
    )

    return StreamingResponse(
        stream,
        media_type="text/event-stream",
        headers={
            "X-Chat-Id": str(chat_id),
            "Access-Control-Expose-Headers": "X-Chat-Id",
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
