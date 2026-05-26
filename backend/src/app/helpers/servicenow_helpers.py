"""Pure helpers for ServiceNow integrations.

No FastAPI / HTTP-layer code here — these are reusable utilities for the
servicenow service layer: client construction, response shaping, query
clause building, and stats helpers used by the dashboard endpoints.
"""

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException, status

from app.core.config import settings
from app.utils.servicenow_client import ServiceNowClient


INCIDENT_STATE_COMPLETION: dict[str, int] = {
    "1": 10,    # New
    "2": 50,    # In Progress
    "3": 70,    # On Hold
    "6": 85,    # Resolved
    "7": 100,   # Closed
    "8": 100,   # Canceled
}

INCIDENT_STATE_LABELS: dict[str, str] = {
    "1": "New",
    "2": "In Progress",
    "3": "On Hold",
    "6": "Resolved",
    "7": "Closed",
    "8": "Canceled",
}

OPEN_STATE_CODES: set[str] = {"1", "2", "3"}

# Tag used in Journey.external_ref.source and chat_session.created_from
# to identify rows originating from a ServiceNow remediation.
EXTERNAL_REF_SOURCE_SERVICENOW = "servicenow"
CHAT_CREATED_FROM_REMEDIATE = "servicenow_remediate"

PRIORITY_LABELS: dict[str, str] = {
    "1": "Priority 1",
    "2": "Priority 2",
    "3": "Priority 3",
    "4": "Priority 4",
    "5": "Priority 5",
}

DASHBOARD_FIELDS: str = ",".join(
    [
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
    ]
)


def build_servicenow_client() -> ServiceNowClient:
    """Instantiate a ServiceNowClient from environment-level credentials.

    Raises 503 when credentials aren't configured — same behavior as the
    previous inline implementation, so route handlers don't need to know.
    """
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


def flatten_ref(value: Any) -> str:
    """Normalize a ServiceNow field value to a plain string.

    Handles the three response shapes the Table API can return:
    - plain string  -> returned as-is
    - reference link object {"value": sys_id, "link": url} -> "" (no display name)
    - display=all object {"display_value": ..., "value": ...} -> display_value
    """
    if value is None:
        return ""
    if isinstance(value, dict):
        return value.get("display_value") or value.get("value") or ""
    return str(value)


def raw_value(value: Any) -> str:
    """Return the raw (sys_id/code) side of a field regardless of display mode."""
    if value is None:
        return ""
    if isinstance(value, dict):
        return value.get("value") or value.get("display_value") or ""
    return str(value)


def shape_dashboard_row(record: dict) -> dict:
    """Convert a raw ServiceNow incident record into a flat dashboard row."""
    state_raw = raw_value(record.get("state"))
    completion = INCIDENT_STATE_COMPLETION.get(state_raw, 0)

    application = flatten_ref(record.get("business_service")) or flatten_ref(
        record.get("cmdb_ci")
    )
    application_category = flatten_ref(record.get("category"))

    return {
        "id": flatten_ref(record.get("number")),
        "sys_id": flatten_ref(record.get("sys_id")),
        "summary": flatten_ref(record.get("short_description")),
        "status": flatten_ref(record.get("state")),
        "application": application,
        "application_category": application_category,
        "assigned_to_name": flatten_ref(record.get("assigned_to")),
        "assigned_to_title": flatten_ref(record.get("assigned_to.title")),
        "priority": flatten_ref(record.get("priority")),
        "completion_pct": completion,
        "last_updated": flatten_ref(record.get("sys_updated_on")),
    }


def assignee_clause(assignee: str | None) -> str | None:
    """Translate an assignee filter into a ServiceNow encoded-query clause."""
    if not assignee:
        return None
    if assignee.lower() == "me":
        return "assigned_to=javascript:gs.getUserID()"
    if len(assignee) == 32 and all(c in "0123456789abcdefABCDEF" for c in assignee):
        return f"assigned_to={assignee}"
    return f"assigned_to.user_name={assignee}"


def stats_count(client: ServiceNowClient, table: str, query: str | None) -> int:
    """Return total record count for a query via the aggregate API."""
    result = client.aggregate(table=table, query=query, count=True)
    if not result:
        return 0
    try:
        return int(result[0].get("stats", {}).get("count", 0))
    except (TypeError, ValueError):
        return 0


def stats_group(
    client: ServiceNowClient,
    table: str,
    query: str | None,
    group_by: str,
) -> dict[str, int]:
    """Return {group_value: count} from the aggregate API."""
    result = client.aggregate(
        table=table, query=query, group_by=group_by, count=True
    )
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


def pct_change(current: float, previous: float) -> float | None:
    if previous == 0:
        return None
    return round(((current - previous) / previous) * 100, 2)


def parse_sn_datetime(value: str) -> datetime | None:
    """Parse a ServiceNow datetime string ('YYYY-MM-DD HH:MM:SS', UTC)."""
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d %H:%M:%S").replace(
            tzinfo=timezone.utc
        )
    except ValueError:
        return None


def is_sys_id(ticket_id: str) -> bool:
    """Return True if ``ticket_id`` looks like a 32-char hex sys_id."""
    return len(ticket_id) == 32 and all(c in "0123456789abcdefABCDEF" for c in ticket_id)
