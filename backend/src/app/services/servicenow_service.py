"""Service layer for ServiceNow-driven workflows.

Centralizes orchestration so the FastAPI route handlers in
`app.api.v1.servicenow` stay thin: dashboard list/summary/priority/MTTR
queries, ticket lookups, and the ITSM remediation flow all live here.
"""

import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import AsyncGenerator
from uuid import UUID

from app.helpers.servicenow_helpers import (
    CHAT_CREATED_FROM_REMEDIATE,
    DASHBOARD_FIELDS,
    EXTERNAL_REF_SOURCE_SERVICENOW,
    INCIDENT_STATE_LABELS,
    PRIORITY_LABELS,
    assignee_clause,
    flatten_ref,
    is_sys_id,
    parse_sn_datetime,
    pct_change,
    shape_dashboard_row,
    stats_count,
    stats_group,
)
from app.services.chat_service import (
    create_chat_session,
    stream_and_log_chat_completion,
)
from app.services.journey_service import (
    find_latest_journeys_for_incidents,
    get_or_seed_itsm_template,
    render_itsm_execution_payload,
)
from app.services.project_service_new import (
    get_itsm_github_config_for_project,
    get_user_itsm_project,
)
from app.utils.servicenow_client import ServiceNowClient

logger = logging.getLogger(__name__)


def list_dashboard_tickets(
    client: ServiceNowClient,
    tenant_id: str,
    query: str | None,
    assignee: str | None,
    active_only: bool,
    limit: int,
    offset: int,
) -> list[dict]:
    """Return flat dashboard-shaped incident rows enriched with journey links."""
    clauses: list[str] = []
    if active_only:
        clauses.append("active=true")
    a_clause = assignee_clause(assignee)
    if a_clause:
        clauses.append(a_clause)
    if query:
        clauses.append(query)
    encoded_query = "^".join(clauses) if clauses else None

    records = client.list_tickets(
        table="incident",
        query=encoded_query,
        limit=limit,
        offset=offset,
        fields=DASHBOARD_FIELDS,
        display_value="true",
    )
    rows = [shape_dashboard_row(r) for r in records]

    incident_ids = [r["id"] for r in rows if r.get("id")]
    journey_map = find_latest_journeys_for_incidents(tenant_id, incident_ids)
    for row in rows:
        link = journey_map.get(row.get("id"))
        row["journey_id"] = link["journey_id"] if link else None
        row["journey_status"] = link["status"] if link else None
        row["chat_id"] = link["chat_id"] if link else None
    return rows


def get_ticket_detail(
    client: ServiceNowClient,
    ticket_id: str,
    table: str,
    display_value: str,
) -> dict:
    """Look up a ticket by sys_id (32-char hex) or by ticket number."""
    ticket_id = ticket_id.strip()
    if is_sys_id(ticket_id):
        return client.get_ticket(sys_id=ticket_id, table=table, display_value=display_value)
    return client.get_ticket_by_number(number=ticket_id, table=table, display_value=display_value)


# Dashboard cards -------------------------------------------------------------

def get_incidents_summary(client: ServiceNowClient, assignee: str | None) -> dict:
    """Total + per-state counts of active incidents with WoW delta."""
    base_clauses = ["active=true"]
    a_clause = assignee_clause(assignee)
    if a_clause:
        base_clauses.append(a_clause)
    base_query = "^".join(base_clauses)

    per_state = stats_group(client, "incident", base_query, "state")
    total = sum(per_state.values())

    last_week_clauses = list(base_clauses) + [
        "sys_created_on<=javascript:gs.daysAgoStart(7)"
    ]
    last_week_total = stats_count(client, "incident", "^".join(last_week_clauses))

    buckets = [
        {"state": "Open", "count": per_state.get("2", 0) + per_state.get("1", 0)},
        {"state": "Pending", "count": per_state.get("4", 0) + per_state.get("5", 0)},
        {"state": "On Hold", "count": per_state.get("3", 0)},
    ]

    return {
        "total": total,
        "by_state": buckets,
        "by_state_raw": [
            {"code": code, "label": INCIDENT_STATE_LABELS.get(code, code), "count": count}
            for code, count in sorted(per_state.items())
        ],
        "delta_pct_vs_last_week": pct_change(total, last_week_total),
    }


def get_incidents_by_priority(
    client: ServiceNowClient,
    assignee: str | None,
    active_only: bool,
) -> dict:
    """Counts and percentages of incidents grouped by priority."""
    clauses: list[str] = []
    if active_only:
        clauses.append("active=true")
    a_clause = assignee_clause(assignee)
    if a_clause:
        clauses.append(a_clause)
    query = "^".join(clauses) if clauses else None

    counts = stats_group(client, "incident", query, "priority")
    total = sum(counts.values()) or 0

    items = []
    for code in sorted(counts.keys()):
        count = counts[code]
        pct = round((count / total) * 100, 1) if total else 0
        items.append(
            {
                "priority": PRIORITY_LABELS.get(code, f"Priority {code}"),
                "code": code,
                "count": count,
                "pct": pct,
            }
        )
    return {"total": total, "items": items}


def _collect_first_comments(
    client: ServiceNowClient,
    incident_sys_ids: list[str],
    sample_limit: int,
) -> dict[str, datetime]:
    """Map incident sys_id -> earliest comment timestamp via sys_journal_field."""
    if not incident_sys_ids:
        return {}
    journal_query = (
        f"name=incident^element=comments^element_idIN{','.join(incident_sys_ids)}"
        "^ORDERBYsys_created_on"
    )
    journal_rows = client.list_tickets(
        table="sys_journal_field",
        query=journal_query,
        limit=sample_limit * 5,
        fields="element_id,sys_created_on",
        display_value="false",
    )
    out: dict[str, datetime] = {}
    for row in journal_rows:
        eid = row.get("element_id") or ""
        ts = parse_sn_datetime(row.get("sys_created_on", ""))
        if not eid or not ts:
            continue
        if eid not in out or ts < out[eid]:
            out[eid] = ts
    return out


def get_incidents_mttr(
    client: ServiceNowClient,
    assignee: str | None,
    days: int,
    metric: str,
    sample_limit: int,
) -> dict:
    """Compute mean response time and a per-day series for the dashboard card."""
    clauses = [f"sys_created_on>=javascript:gs.daysAgoStart({days})"]
    a_clause = assignee_clause(assignee)
    if a_clause:
        clauses.append(a_clause)
    base_query = "^".join(clauses) + "^ORDERBYDESCsys_created_on"

    fields_needed = "sys_id,opened_at,resolved_at,sys_created_on"
    incidents = client.list_tickets(
        table="incident",
        query=base_query,
        limit=sample_limit,
        fields=fields_needed,
        display_value="false",
    )

    first_comment_by_inc: dict[str, datetime] = {}
    if metric == "first_comment":
        first_comment_by_inc = _collect_first_comments(
            client,
            [inc.get("sys_id", "") for inc in incidents if inc.get("sys_id")],
            sample_limit,
        )

    per_day_hours: dict[str, list[float]] = {}
    all_hours: list[float] = []

    for inc in incidents:
        opened = parse_sn_datetime(inc.get("opened_at") or inc.get("sys_created_on", ""))
        if not opened:
            continue

        if metric == "resolved":
            end = parse_sn_datetime(inc.get("resolved_at", ""))
        else:
            end = first_comment_by_inc.get(inc.get("sys_id", ""))

        if not end or end <= opened:
            continue

        hours = (end - opened).total_seconds() / 3600.0
        all_hours.append(hours)
        day_key = opened.date().isoformat()
        per_day_hours.setdefault(day_key, []).append(hours)

    today = datetime.now(timezone.utc).date()
    series = []
    for i in range(days - 1, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        samples = per_day_hours.get(d, [])
        series.append(
            {
                "date": d,
                "hours": round(sum(samples) / len(samples), 2) if samples else 0.0,
                "incidents": len(samples),
            }
        )

    avg_hours = round(sum(all_hours) / len(all_hours), 2) if all_hours else 0.0

    prev_clauses = [
        f"sys_created_on>=javascript:gs.daysAgoStart({days * 2})",
        f"sys_created_on<javascript:gs.daysAgoStart({days})",
    ]
    if a_clause:
        prev_clauses.append(a_clause)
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
        first_prev = _collect_first_comments(
            client,
            [inc.get("sys_id", "") for inc in prev_incidents if inc.get("sys_id")],
            sample_limit,
        )
        for inc in prev_incidents:
            opened = parse_sn_datetime(inc.get("opened_at") or inc.get("sys_created_on", ""))
            end = first_prev.get(inc.get("sys_id", ""))
            if opened and end and end > opened:
                prev_hours.append((end - opened).total_seconds() / 3600.0)
    else:
        for inc in prev_incidents:
            opened = parse_sn_datetime(inc.get("opened_at") or inc.get("sys_created_on", ""))
            end = parse_sn_datetime(inc.get("resolved_at", ""))
            if opened and end and end > opened:
                prev_hours.append((end - opened).total_seconds() / 3600.0)

    prev_avg = sum(prev_hours) / len(prev_hours) if prev_hours else 0.0

    return {
        "avg_hours": avg_hours,
        "delta_pct_vs_last_week": pct_change(avg_hours, prev_avg),
        "series": series,
        "window_days": days,
        "metric": metric,
        "sample_size": len(all_hours),
    }


# Remediation -----------------------------------------------------------------

def build_remediate_message(
    incident_id: str,
    execution_payload: dict,
    github_config: dict | None,
) -> str:
    """Assemble the IH-bound user message in the canonical Canvas format:

        <!-- PROJECT_CONTEXT -->
        <github details json>
        <!-- PROJECT_CONTEXT_END --><!-- USER_PROMPT_START -->
        Resolve Incident <id> here is the journey <template-payload-json>
    """
    project_context_obj = {
        "type": "itsm",
        "github_url": (github_config or {}).get("github_url", ""),
        "github_branch": (github_config or {}).get("github_branch", ""),
        "github_token": (github_config or {}).get("github_token", ""),
    }
    template_json = json.dumps(execution_payload, ensure_ascii=False)

    return (
        "<!-- PROJECT_CONTEXT -->\n"
        f"{json.dumps(project_context_obj, ensure_ascii=False)}\n"
        "<!-- PROJECT_CONTEXT_END --><!-- USER_PROMPT_START -->\n"
        f"Resolve Incident {incident_id} here is the journey {template_json}"
    )


def prepare_remediation(
    sn_client: ServiceNowClient,
    incident_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Resolve everything needed to start an ITSM remediation, without streaming.

    Returns a dict with `message`, `chat_id`, `project_id`, `external_ref`,
    `template_id`, `sys_id` — the route handler hands these to
    `stream_and_log_chat_completion` and returns its SSE generator to the client.

    Raises:
        FileNotFoundError: incident not found in ServiceNow.
        requests.HTTPError: other ServiceNow API failures.
    """
    incident = sn_client.get_ticket_by_number(
        number=incident_id, table="incident", display_value="true"
    )
    sys_id = flatten_ref(incident.get("sys_id"))

    project_id = get_user_itsm_project(tenant_id=tenant_id, user_id=user_id)

    template = get_or_seed_itsm_template()
    execution_payload = render_itsm_execution_payload(
        template.get("execution_payload") or {}, incident_id
    )

    chat_session = create_chat_session(
        tenant_id=tenant_id,
        user_id=user_id,
        project_id=project_id,
        created_from=CHAT_CREATED_FROM_REMEDIATE,
    )
    chat_id = chat_session["chat_id"]

    github_config = get_itsm_github_config_for_project(project_id)
    message = build_remediate_message(incident_id, execution_payload, github_config)

    external_ref = {
        "source": EXTERNAL_REF_SOURCE_SERVICENOW,
        "incident_id": incident_id,
        "sys_id": sys_id,
    }

    return {
        "message": message,
        "chat_id": chat_id,
        "project_id": project_id,
        "external_ref": external_ref,
        "template_id": template.get("template_id"),
        "sys_id": sys_id,
    }


# Decoupled IH consumer + SSE fan-out --------------------------------------

# Module-level reference set so `asyncio.create_task` results are not
# garbage-collected mid-run when the request handler returns.
_REMEDIATION_TASKS: set[asyncio.Task] = set()


EXECUTE_PLAN_MESSAGE = "execute the plan"


def resolve_chat_for_execute(tenant_id: str, incident_id: str) -> tuple[UUID, UUID | None]:
    """Find the chat_id + project_id for the latest journey of an incident.

    Used by the Execute endpoint to send the follow-up "execute the plan"
    message into the same chat session that Remediate created.

    Raises NotFoundError when no journey exists for the incident.
    """
    from app.api.exceptions import NotFoundError

    journey_map = find_latest_journeys_for_incidents(tenant_id, [incident_id])
    link = journey_map.get(incident_id)
    if not link or not link.get("chat_id"):
        raise NotFoundError(
            message=(
                f"No remediation journey found for incident {incident_id}. "
                "Click Remediate first."
            ),
            resource="journey",
        )

    chat_uuid = UUID(link["chat_id"])

    # Look up project_id from the chat session (cheap; we already have it cached
    # in the dashboard payload but the FE shouldn't have to round-trip it).
    from sqlmodel import Session, select
    from app.db.engine import engine
    from app.db.models import ChatSession

    with Session(engine) as session:
        cs = session.exec(
            select(ChatSession).where(ChatSession.chat_id == chat_uuid)
        ).first()
        project_uuid = cs.project_id if cs else None

    return chat_uuid, project_uuid


async def _drain_ih_into_queue(
    *,
    message: str,
    access_token: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    external_ref: dict | None,
    queue: asyncio.Queue,
    log_tag: str = "remediation",
    log_incident_id: str | None = None,
) -> None:
    """Consume a single IH stream to completion, forwarding events into ``queue``.

    Runs independently of any HTTP response. Posts a final ``None`` sentinel
    so SSE consumers know to close. If the SSE consumer disconnects, this
    task keeps running so journey persistence completes.
    """
    incident_id = log_incident_id or (external_ref or {}).get("incident_id")
    try:
        async for event in stream_and_log_chat_completion(
            message=message,
            access_token=access_token,
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            external_ref=external_ref,
        ):
            await queue.put(event)
        logger.info(
            "%s IH stream completed for incident=%s chat=%s",
            log_tag,
            incident_id,
            chat_id,
        )
    except Exception:
        logger.exception(
            "%s IH stream failed for incident=%s chat=%s",
            log_tag,
            incident_id,
            chat_id,
        )
    finally:
        await queue.put(None)


def _spawn_decoupled_stream(
    *,
    message: str,
    access_token: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    external_ref: dict | None,
    log_tag: str,
    log_incident_id: str | None = None,
) -> AsyncGenerator[str, None]:
    """Shared machinery: run an IH stream in a detached task, fan to SSE.

    The IH consumer task is kept alive via ``_REMEDIATION_TASKS`` so a client
    disconnect does not interrupt journey persistence. The returned generator
    yields events as they arrive in the queue and terminates on the sentinel.
    Cancelling the generator (client disconnect) does NOT cancel the IH task.
    """
    queue: asyncio.Queue = asyncio.Queue()
    task = asyncio.create_task(
        _drain_ih_into_queue(
            message=message,
            access_token=access_token,
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            external_ref=external_ref,
            queue=queue,
            log_tag=log_tag,
            log_incident_id=log_incident_id,
        )
    )
    _REMEDIATION_TASKS.add(task)
    task.add_done_callback(_REMEDIATION_TASKS.discard)

    incident_id = log_incident_id or (external_ref or {}).get("incident_id")

    async def sse_generator() -> AsyncGenerator[str, None]:
        try:
            while True:
                event = await queue.get()
                if event is None:
                    return
                yield event
        except asyncio.CancelledError:
            logger.info(
                "%s SSE consumer disconnected; IH task continues for incident=%s",
                log_tag,
                incident_id,
            )
            raise

    return sse_generator()


def start_remediation_stream(
    *,
    message: str,
    access_token: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    external_ref: dict,
) -> AsyncGenerator[str, None]:
    """SSE generator for the initial Remediate (plan) action."""
    return _spawn_decoupled_stream(
        message=message,
        access_token=access_token,
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        external_ref=external_ref,
        log_tag="Remediation",
    )


def start_execute_stream(
    *,
    access_token: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    incident_id: str,
) -> AsyncGenerator[str, None]:
    """SSE generator for the Execute action — sends 'execute the plan'.

    No ``external_ref`` is passed: the Journey row already exists (created by
    the preceding Remediate stream). The pipeline updates the existing draft
    via the journey_chat_session link. ``incident_id`` is logged only.
    """
    return _spawn_decoupled_stream(
        message=EXECUTE_PLAN_MESSAGE,
        access_token=access_token,
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        external_ref=None,
        log_tag="Execute",
        log_incident_id=incident_id,
    )
