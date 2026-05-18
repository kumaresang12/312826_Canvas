"""ServiceNow Wrapper endpoints.

Proxies requests to the ServiceNow Table REST API using configured
``SERVICENOW_INSTANCE_URL`` / ``SERVICENOW_USERNAME`` / ``SERVICENOW_PASSWORD``
credentials so callers do not need direct ServiceNow access.
"""

import logging

import requests
from fastapi import APIRouter, HTTPException, Path, Query, status

from app.core.config import settings
from app.utils.servicenow_client import ServiceNowClient

logger = logging.getLogger(__name__)

router = APIRouter()


def _build_servicenow_client() -> ServiceNowClient:
    """Instantiate a ServiceNowClient using environment-level credentials."""
    instance_url = (settings.servicenow_instance_url or "").strip()
    username = (settings.servicenow_username or "").strip()
    password = settings.servicenow_password or ""

    if not instance_url or not username or not password:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "ServiceNow integration is not configured: SERVICENOW_INSTANCE_URL, "
                "SERVICENOW_USERNAME and SERVICENOW_PASSWORD must all be set."
            ),
        )

    return ServiceNowClient(
        instance_url=instance_url,
        username=username,
        password=password,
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
    table: str = Query(
        "incident",
        description="ServiceNow table to query (e.g. incident, change_request, sc_task).",
    ),
    query: str | None = Query(
        None,
        description="ServiceNow encoded query (sysparm_query). Example: active=true^priority=1",
    ),
    limit: int = Query(50, ge=1, le=1000, description="Maximum records to return."),
    offset: int = Query(0, ge=0, description="Records to skip for pagination."),
    fields: str | None = Query(
        None,
        description="Comma-separated list of fields to return (sysparm_fields).",
    ),
    display_value: str = Query(
        "false",
        description="sysparm_display_value: 'true', 'false', or 'all'.",
    ),
) -> list[dict]:
    """List records from a ServiceNow table (defaults to ``incident``)."""
    client = _build_servicenow_client()
    try:
        return client.list_tickets(
            table=table,
            query=query,
            limit=limit,
            offset=offset,
            fields=fields,
            display_value=display_value,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error("ServiceNow API error listing %s: %s", table, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"ServiceNow API returned an error: {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error listing ServiceNow tickets (%s)", table)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while listing ServiceNow tickets.",
        ) from exc


_INCIDENT_STATE_COMPLETION = {
    "1": 10,    # New
    "2": 50,    # In Progress
    "3": 70,    # On Hold
    "6": 85,    # Resolved
    "7": 100,   # Closed
    "8": 100,   # Canceled
}


def _flatten_ref(value):
    """Normalize a ServiceNow field value to a plain string.

    Handles the three response shapes the Table API can return:
    - plain string  → returned as-is
    - reference link object ``{"value": sys_id, "link": url}`` → ``""`` (no display name available)
    - display=all object ``{"display_value": ..., "value": ...}`` → ``display_value``
    """
    if value is None:
        return ""
    if isinstance(value, dict):
        return value.get("display_value") or value.get("value") or ""
    return str(value)


def _raw_value(value):
    """Return the raw (sys_id/code) side of a field regardless of display mode."""
    if value is None:
        return ""
    if isinstance(value, dict):
        return value.get("value") or value.get("display_value") or ""
    return str(value)


def _shape_dashboard_row(record: dict) -> dict:
    """Convert a raw ServiceNow incident record into a flat dashboard row."""
    state_raw = _raw_value(record.get("state"))
    completion = _INCIDENT_STATE_COMPLETION.get(state_raw, 0)

    application = _flatten_ref(record.get("business_service")) or _flatten_ref(record.get("cmdb_ci"))
    application_category = _flatten_ref(record.get("category"))

    return {
        "id": _flatten_ref(record.get("number")),
        "sys_id": _flatten_ref(record.get("sys_id")),
        "summary": _flatten_ref(record.get("short_description")),
        "status": _flatten_ref(record.get("state")),
        "application": application,
        "application_category": application_category,
        "assigned_to_name": _flatten_ref(record.get("assigned_to")),
        "assigned_to_title": _flatten_ref(record.get("assigned_to.title")),
        "priority": _flatten_ref(record.get("priority")),
        "completion_pct": completion,
        "last_updated": _flatten_ref(record.get("sys_updated_on")),
    }


@router.get(
    "/tickets/dashboard/list",
    summary="List ServiceNow Tickets",
    responses={
        200: {
            "description": "Flat, UI-ready ticket rows for the AMS incident dashboard.",
            "content": {
                "application/json": {
                    "example": [
                        {
                            "id": "INC0010052",
                            "sys_id": "9c573169c611228700193229fff72400",
                            "summary": "Description of the incident",
                            "status": "In Progress",
                            "application": "SAP Concur",
                            "application_category": "SAP",
                            "assigned_to_name": "Amira Hassan",
                            "assigned_to_title": "L2 Service engineer",
                            "priority": "2 - High",
                            "completion_pct": 50,
                            "last_updated": "2026-05-13 04:33:06",
                        }
                    ]
                }
            },
        },
        401: {"description": "Unauthorized — invalid ServiceNow credentials."},
        503: {"description": "ServiceNow integration is not configured."},
    },
)
async def list_tickets_dashboard(
    query: str | None = Query(
        None,
        description="Optional ServiceNow encoded query to further filter the result set.",
    ),
    assignee: str | None = Query(
        None,
        description=(
            "Filter by assignee. Use 'me' to scope to the calling ServiceNow user, "
            "or pass a username / sys_id."
        ),
    ),
    active_only: bool = Query(
        True,
        description="When true, restricts results to active=true incidents.",
    ),
    limit: int = Query(50, ge=1, le=1000),
    offset: int = Query(0, ge=0),
) -> list[dict]:
    """Return flat dashboard-shaped incident rows (no link objects, no nesting).

    Always queries the ``incident`` table with the field set required by the
    AMS Incident Management dashboard and ``sysparm_display_value=true`` so
    every reference field is already a human-readable string.
    """
    client = _build_servicenow_client()

    clauses: list[str] = []
    if active_only:
        clauses.append("active=true")
    if assignee:
        if assignee.lower() == "me":
            clauses.append("assigned_to=javascript:gs.getUserID()")
        elif len(assignee) == 32 and all(c in "0123456789abcdefABCDEF" for c in assignee):
            clauses.append(f"assigned_to={assignee}")
        else:
            clauses.append(f"assigned_to.user_name={assignee}")
    if query:
        clauses.append(query)
    encoded_query = "^".join(clauses) if clauses else None

    fields = ",".join([
        "sys_id",
        "number",
        "short_description",
        "state",
        "priority",
        "category",
        "business_service",
        "cmdb_ci",
        "assigned_to",
        "assigned_to.title",
        "sys_updated_on",
    ])

    try:
        records = client.list_tickets(
            table="incident",
            query=encoded_query,
            limit=limit,
            offset=offset,
            fields=fields,
            display_value="true",
        )
        return [_shape_dashboard_row(r) for r in records]
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error("ServiceNow API error listing dashboard incidents: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"ServiceNow API returned an error: {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error listing dashboard incidents")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while listing ServiceNow tickets.",
        ) from exc


@router.get(
    "/tickets/{ticket_id}",
    summary="Get ServiceNow Ticket Details",
    responses={
        200: {"description": "Ticket details retrieved successfully."},
        404: {"description": "Ticket not found."},
        401: {"description": "Unauthorized — invalid ServiceNow credentials."},
        503: {"description": "ServiceNow integration is not configured."},
    },
)
async def get_ticket(
    ticket_id: str = Path(
        ...,
        description="ServiceNow sys_id (32-char) or ticket number (e.g. INC0010001).",
    ),
    table: str = Query(
        "incident",
        description="ServiceNow table to query (e.g. incident, change_request, sc_task).",
    ),
    display_value: str = Query(
        "false",
        description="sysparm_display_value: 'true', 'false', or 'all'.",
    ),
) -> dict:
    """Retrieve a single ServiceNow record by ``sys_id`` or by ticket number.

    A 32-character hexadecimal ``ticket_id`` is treated as a ``sys_id``;
    anything else is looked up by the ``number`` field (e.g. ``INC0010001``).
    """
    client = _build_servicenow_client()
    ticket_id = ticket_id.strip()
    is_sys_id = len(ticket_id) == 32 and all(c in "0123456789abcdefABCDEF" for c in ticket_id)

    try:
        if is_sys_id:
            return client.get_ticket(sys_id=ticket_id, table=table, display_value=display_value)
        return client.get_ticket_by_number(number=ticket_id, table=table, display_value=display_value)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error("ServiceNow API error fetching %s/%s: %s", table, ticket_id, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"ServiceNow API returned an error: {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error fetching ServiceNow ticket %s/%s", table, ticket_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while fetching the ServiceNow ticket.",
        ) from exc
