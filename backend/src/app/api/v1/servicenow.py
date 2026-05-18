"""ServiceNow Wrapper endpoints.

Proxies requests to the ServiceNow Table REST API using configured
``SERVICENOW_INSTANCE_URL`` / ``SERVICENOW_USERNAME`` / ``SERVICENOW_PASSWORD``
credentials so callers do not need direct ServiceNow access.
"""

import logging
from datetime import datetime, timedelta, timezone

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


_INCIDENT_STATE_LABELS = {
    "1": "New",
    "2": "In Progress",
    "3": "On Hold",
    "6": "Resolved",
    "7": "Closed",
    "8": "Canceled",
}

_OPEN_STATE_CODES = {"1", "2", "3"}

_PRIORITY_LABELS = {
    "1": "Priority 1",
    "2": "Priority 2",
    "3": "Priority 3",
    "4": "Priority 4",
    "5": "Priority 5",
}


def _assignee_clause(assignee: str | None) -> str | None:
    if not assignee:
        return None
    if assignee.lower() == "me":
        return "assigned_to=javascript:gs.getUserID()"
    if len(assignee) == 32 and all(c in "0123456789abcdefABCDEF" for c in assignee):
        return f"assigned_to={assignee}"
    return f"assigned_to.user_name={assignee}"


def _stats_count(client: ServiceNowClient, table: str, query: str | None) -> int:
    """Return total record count for a query via the aggregate API."""
    result = client.aggregate(table=table, query=query, count=True)
    if not result:
        return 0
    try:
        return int(result[0].get("stats", {}).get("count", 0))
    except (TypeError, ValueError):
        return 0


def _stats_group(
    client: ServiceNowClient,
    table: str,
    query: str | None,
    group_by: str,
) -> dict[str, int]:
    """Return ``{group_value: count}`` from the aggregate API."""
    result = client.aggregate(table=table, query=query, group_by=group_by, count=True)
    out: dict[str, int] = {}
    for row in result:
        
        gb = row.get("groupby_fields") or []
        value = ""
        for entry in gb:
            if entry.get("field") == group_by:
                value = entry.get("value", "")
                break
        try:
            count = int(row.get("stats", {}).get("count", 0))
        except (TypeError, ValueError):
            count = 0
        out[str(value)] = count
    return out


def _pct_change(current: float, previous: float) -> float | None:
    if previous == 0:
        return None
    return round(((current - previous) / previous) * 100, 2)


def _parse_sn_datetime(value: str) -> datetime | None:
    """Parse a ServiceNow datetime string ('YYYY-MM-DD HH:MM:SS', UTC)."""
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


@router.get(
    "/incidents/summary",
    summary="Incident summary card",
    responses={
        200: {
            "description": "Summary counts for the 'Incidents assigned to you' card.",
            "content": {
                "application/json": {
                    "example": {
                        "total": 19,
                        "by_state": [
                            {"state": "Open", "count": 12},
                            {"state": "Pending", "count": 4},
                            {"state": "On Hold", "count": 3},
                        ],
                        "delta_pct_vs_last_week": 0.6,
                    }
                }
            },
        }
    },
)
async def incidents_summary(
    assignee: str | None = Query(
        None, description="Filter by assignee. Use 'me' or pass a username / sys_id."
    ),
) -> dict:
    """Return total + per-state counts of active incidents and WoW delta."""
    client = _build_servicenow_client()

    base_clauses = ["active=true"]
    assignee_clause = _assignee_clause(assignee)
    if assignee_clause:
        base_clauses.append(assignee_clause)
    base_query = "^".join(base_clauses)

    try:
        per_state = _stats_group(client, "incident", base_query, "state")
        total = sum(per_state.values())

        last_week_clauses = list(base_clauses) + ["sys_created_on<=javascript:gs.daysAgoStart(7)"]
        last_week_total = _stats_count(client, "incident", "^".join(last_week_clauses))

        buckets = [
            {"state": "Open", "count": per_state.get("2", 0) + per_state.get("1", 0)},
            {"state": "Pending", "count": per_state.get("4", 0) + per_state.get("5", 0)},
            {"state": "On Hold", "count": per_state.get("3", 0)},
        ]

        return {
            "total": total,
            "by_state": buckets,
            "by_state_raw": [
                {"code": code, "label": _INCIDENT_STATE_LABELS.get(code, code), "count": count}
                for code, count in sorted(per_state.items())
            ],
            "delta_pct_vs_last_week": _pct_change(total, last_week_total),
        }
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error("ServiceNow API error in incidents_summary: %s", exc)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error in incidents_summary")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while building incident summary.",
        ) from exc


@router.get(
    "/incidents/by-priority",
    summary="Tickets-by-priority donut card",
    responses={
        200: {
            "description": "Counts and percentages of active incidents grouped by priority.",
            "content": {
                "application/json": {
                    "example": {
                        "total": 19,
                        "items": [
                            {"priority": "Priority 1", "code": "1", "count": 5, "pct": 26.3},
                            {"priority": "Priority 2", "code": "2", "count": 7, "pct": 36.8},
                            {"priority": "Priority 3", "code": "3", "count": 4, "pct": 21.1},
                            {"priority": "Priority 4", "code": "4", "count": 3, "pct": 15.8},
                        ],
                    }
                }
            },
        }
    },
)
async def incidents_by_priority(
    assignee: str | None = Query(None, description="Filter by assignee ('me', username, or sys_id)."),
    active_only: bool = Query(True),
) -> dict:
    """Return active-incident counts grouped by priority."""
    client = _build_servicenow_client()

    clauses: list[str] = []
    if active_only:
        clauses.append("active=true")
    assignee_clause = _assignee_clause(assignee)
    if assignee_clause:
        clauses.append(assignee_clause)
    query = "^".join(clauses) if clauses else None

    try:
        counts = _stats_group(client, "incident", query, "priority")
        total = sum(counts.values()) or 0

        items = []
        for code in sorted(counts.keys()):
            count = counts[code]
            pct = round((count / total) * 100, 1) if total else 0
            items.append({
                "priority": _PRIORITY_LABELS.get(code, f"Priority {code}"),
                "code": code,
                "count": count,
                "pct": pct,
            })

        return {"total": total, "items": items}
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error("ServiceNow API error in incidents_by_priority: %s", exc)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error in incidents_by_priority")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while building priority breakdown.",
        ) from exc


@router.get(
    "/incidents/mttr",
    summary="Mean time to response card (avg hours + daily sparkline + WoW delta)",
    responses={
        200: {
            "description": "Mean time-to-response in hours over a rolling window.",
            "content": {
                "application/json": {
                    "example": {
                        "avg_hours": 3.2,
                        "delta_pct_vs_last_week": 0.6,
                        "series": [
                            {"date": "2026-05-13", "hours": 3.1, "incidents": 5},
                            {"date": "2026-05-14", "hours": 3.4, "incidents": 4},
                            {"date": "2026-05-15", "hours": 2.9, "incidents": 6},
                            {"date": "2026-05-16", "hours": 3.3, "incidents": 3},
                            {"date": "2026-05-17", "hours": 3.5, "incidents": 7},
                        ],
                        "window_days": 5,
                        "metric": "first_comment",
                    }
                }
            },
        }
    },
)
async def incidents_mttr(
    assignee: str | None = Query(None, description="Filter by assignee ('me', username, or sys_id)."),
    days: int = Query(5, ge=1, le=90, description="Rolling window size in days."),
    metric: str = Query(
        "first_comment",
        description=(
            "How 'response' is defined:\n"
            "- first_comment: time from opened_at to the first journal comment\n"
            "- resolved: time from opened_at to resolved_at"
        ),
    ),
    sample_limit: int = Query(
        500,
        ge=1,
        le=2000,
        description="Max incidents to sample within the window (newest first).",
    ),
) -> dict:
    """Compute mean response time and a per-day series for the dashboard card.

    Pulls incidents opened within the window, computes per-incident response
    time (hours) using the chosen ``metric``, and returns the average plus a
    daily series indexed by ``opened_at`` date.
    """
    client = _build_servicenow_client()

    clauses = [f"sys_created_on>=javascript:gs.daysAgoStart({days})"]
    assignee_clause = _assignee_clause(assignee)
    if assignee_clause:
        clauses.append(assignee_clause)
    base_query = "^".join(clauses) + "^ORDERBYDESCsys_created_on"

    fields_needed = "sys_id,opened_at,resolved_at,sys_created_on"
    try:
        incidents = client.list_tickets(
            table="incident",
            query=base_query,
            limit=sample_limit,
            fields=fields_needed,
            display_value="false",
        )

        first_comment_by_inc: dict[str, datetime] = {}
        if metric == "first_comment" and incidents:
            sys_ids = [inc.get("sys_id", "") for inc in incidents if inc.get("sys_id")]
            
            journal_query = (
                f"name=incident^element=comments^element_idIN{','.join(sys_ids)}"
                "^ORDERBYsys_created_on"
            )
            journal_rows = client.list_tickets(
                table="sys_journal_field",
                query=journal_query,
                limit=sample_limit * 5,
                fields="element_id,sys_created_on",
                display_value="false",
            )
            for row in journal_rows:
                eid = row.get("element_id") or ""
                ts = _parse_sn_datetime(row.get("sys_created_on", ""))
                if not eid or not ts:
                    continue
                if eid not in first_comment_by_inc or ts < first_comment_by_inc[eid]:
                    first_comment_by_inc[eid] = ts

        # Bucket per day.
        per_day_hours: dict[str, list[float]] = {}
        all_hours: list[float] = []

        for inc in incidents:
            opened = _parse_sn_datetime(inc.get("opened_at") or inc.get("sys_created_on", ""))
            if not opened:
                continue

            if metric == "resolved":
                end = _parse_sn_datetime(inc.get("resolved_at", ""))
            else:
                end = first_comment_by_inc.get(inc.get("sys_id", ""))

            if not end or end <= opened:
                continue

            hours = (end - opened).total_seconds() / 3600.0
            all_hours.append(hours)
            day_key = opened.date().isoformat()
            per_day_hours.setdefault(day_key, []).append(hours)

        # Build series for the last N days (fill gaps with 0).
        today = datetime.now(timezone.utc).date()
        series = []
        for i in range(days - 1, -1, -1):
            d = (today - timedelta(days=i)).isoformat()
            samples = per_day_hours.get(d, [])
            series.append({
                "date": d,
                "hours": round(sum(samples) / len(samples), 2) if samples else 0.0,
                "incidents": len(samples),
            })

        avg_hours = round(sum(all_hours) / len(all_hours), 2) if all_hours else 0.0

        
        prev_clauses = [
            f"sys_created_on>=javascript:gs.daysAgoStart({days * 2})",
            f"sys_created_on<javascript:gs.daysAgoStart({days})",
        ]
        if assignee_clause:
            prev_clauses.append(assignee_clause)
        prev_query = "^".join(prev_clauses)
        prev_incidents = client.list_tickets(
            table="incident",
            query=prev_query,
            limit=sample_limit,
            fields=fields_needed,
            display_value="false",
        )

        prev_hours: list[float] = []
        if metric == "first_comment" and prev_incidents:
            prev_ids = [inc.get("sys_id", "") for inc in prev_incidents if inc.get("sys_id")]
            jq = (
                f"name=incident^element=comments^element_idIN{','.join(prev_ids)}"
                "^ORDERBYsys_created_on"
            )
            rows = client.list_tickets(
                table="sys_journal_field",
                query=jq,
                limit=sample_limit * 5,
                fields="element_id,sys_created_on",
                display_value="false",
            )
            first_prev: dict[str, datetime] = {}
            for row in rows:
                eid = row.get("element_id") or ""
                ts = _parse_sn_datetime(row.get("sys_created_on", ""))
                if not eid or not ts:
                    continue
                if eid not in first_prev or ts < first_prev[eid]:
                    first_prev[eid] = ts
            for inc in prev_incidents:
                opened = _parse_sn_datetime(inc.get("opened_at") or inc.get("sys_created_on", ""))
                end = first_prev.get(inc.get("sys_id", ""))
                if opened and end and end > opened:
                    prev_hours.append((end - opened).total_seconds() / 3600.0)
        else:
            for inc in prev_incidents:
                opened = _parse_sn_datetime(inc.get("opened_at") or inc.get("sys_created_on", ""))
                end = _parse_sn_datetime(inc.get("resolved_at", ""))
                if opened and end and end > opened:
                    prev_hours.append((end - opened).total_seconds() / 3600.0)

        prev_avg = sum(prev_hours) / len(prev_hours) if prev_hours else 0.0

        return {
            "avg_hours": avg_hours,
            "delta_pct_vs_last_week": _pct_change(avg_hours, prev_avg),
            "series": series,
            "window_days": days,
            "metric": metric,
            "sample_size": len(all_hours),
        }
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error("ServiceNow API error in incidents_mttr: %s", exc)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error in incidents_mttr")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while computing MTTR.",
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
