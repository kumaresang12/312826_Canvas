"""Service layer for ServiceNow-driven workflows.

Centralizes orchestration so the FastAPI route handlers in
`app.api.v1.servicenow` stay thin: dashboard list/summary/priority/MTTR
queries, ticket lookups, and the ITSM remediation flow all live here.
"""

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
from app.helpers.conversation_helpers import log_conversation_message
from app.services.chat_service import (
    create_chat_session,
    stream_and_log_chat_completion,
    update_chat_session_title,
)
from sqlmodel import Session, select
from app.db.engine import engine
from app.db.models import JourneyChatSession
from app.models.journey import JourneyStatus
from app.services.journey_service import (
    create_journey,
    find_latest_journeys_for_incidents,
    get_or_seed_itsm_template,
    render_itsm_execution_payload,
    update_journey_status,
)
from app.services.project_service_new import (
    get_project_context_for_ih,
    get_itsm_github_config_for_project,
    get_user_itsm_project,
)
from app.utils.servicenow_client import ServiceNowClient

logger = logging.getLogger(__name__)

REMEDIATE_CONTEXT_MESSAGE_TYPE = "remediate_context"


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
    project_context: dict | None,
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
        **(project_context or {}),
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
    """Resolve incident -> ITSM project/template/chat, return everything the
    route needs to start the IH stream. Raises FileNotFoundError when the
    incident is missing in ServiceNow.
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
    _chat_title = f"{incident_id} - {incident.get('short_description', '')}"
    try:
        update_chat_session_title(str(chat_id), _chat_title)
    except Exception:
        logger.exception("Failed to set remediate chat title for incident=%s", incident_id)

    github_config = get_itsm_github_config_for_project(project_id)
    full_project_context = get_project_context_for_ih(
        project_id=project_id,
        tenant_id=tenant_id,
    )
    message = build_remediate_message(
        incident_id,
        execution_payload,
        github_config,
        full_project_context,
    )

    external_ref = {
        "source": EXTERNAL_REF_SOURCE_SERVICENOW,
        "incident_id": incident_id,
        "sys_id": sys_id,
    }

    try:
        journey_dict = create_journey(
            chat_id=str(chat_id),
            flow_json={},
            execution_payload={},
            project_id=str(project_id),
            tenant_id=tenant_id,
            external_ref=external_ref,
        )
        logger.info(
            "Pre-created Journey %s for incident=%s chat=%s",
            journey_dict.get("journey_id"), incident_id, chat_id,
        )
    except Exception:
        logger.exception(
            "Failed to pre-create Journey for incident=%s chat=%s",
            incident_id, chat_id,
        )

    return {
        "message": message,
        "chat_id": chat_id,
        "project_id": project_id,
        "external_ref": external_ref,
        "template_id": template.get("template_id"),
        "sys_id": sys_id,
        "chat_title": _chat_title,
        "execution_payload": execution_payload,
    }


async def start_remediation_stream(
    *,
    message: str,
    access_token: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    external_ref: dict,
    chat_title: str | None = None,
    execution_payload: dict | None = None,
) -> AsyncGenerator[str, None]:
    """SSE generator for the Remediate action.

    Runs two IH calls sequentially:
      1. The project-context / planning message.
      2. The execution trigger message.
    """
    incident_id = external_ref.get("incident_id", "")
    messages = [
        message,
        f"Execute journey to resolve incident {incident_id}",
    ]

    _session_meta: dict = {"event": "chat_session_created", "chat_id": str(chat_id)}
    if chat_title:
        _session_meta["chat_title"] = chat_title
    if incident_id:
        _session_meta["incident_id"] = incident_id
    if project_id:
        _session_meta["project_id"] = str(project_id)
    yield "data: " + json.dumps({"type": "system_generated", "metadata": _session_meta}) + "\n\n"

    # Emit the full step list up-front so the frontend can show proper step
    # names immediately, before IH asynchronously populates flow_json.
    if execution_payload:
        _matches = execution_payload.get("matches") or []
        _steps = []
        for _i, _m in enumerate(_matches):
            _raw_step_num = _m.get("stepNumber", f"Step: {_i + 1}")
            # Extract numeric index from "Step: N" format
            _step_index = _i + 1
            if isinstance(_raw_step_num, str):
                _parts = _raw_step_num.split(":")
                try:
                    _step_index = int(_parts[-1].strip())
                except (ValueError, IndexError):
                    pass
            elif isinstance(_raw_step_num, int):
                _step_index = _raw_step_num
            _steps.append({
                "step_index": _step_index,
                "step_uuid": "",
                "step_id": _raw_step_num,
                "step_name": _m.get("step_name", f"Step {_step_index}"),
                "status": "pending",
            })
        if _steps:
            yield (
                "data: "
                + json.dumps({
                    "type": "system_generated",
                    "metadata": {"event": "steps_initialized", "steps": _steps},
                })
                + "\n\n"
            )

    _execution_started = False
    for idx, msg in enumerate(messages):
        _user_msg_type = REMEDIATE_CONTEXT_MESSAGE_TYPE if not _execution_started else "chat_message"
        user_message_id: str | None = None
        try:
            user_message_id = log_conversation_message(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                message=msg,
                raw_message=msg,
                role="User",
                message_type=_user_msg_type,
            )
        except Exception:
            logger.exception(
                "Remediation failed to log user message %d/%d for incident=%s chat=%s",
                idx + 1,
                len(messages),
                incident_id,
                chat_id,
            )

        async for event in stream_and_log_chat_completion(
            message=msg,
            access_token=access_token,
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            external_ref=external_ref,
            user_message_id=user_message_id,
            itsm_mode=True,
        ):
            yield event

        logger.info(
            "Remediation IH stream %d/%d completed for incident=%s chat=%s",
            idx + 1,
            len(messages),
            incident_id,
            chat_id,
        )
        _execution_started = True


def _get_journey_id_for_chat(chat_id: UUID) -> UUID | None:
    """Look up the journey_id linked to a chat session via JourneyChatSession."""
    try:
        with Session(engine) as session:
            row = session.exec(
                select(JourneyChatSession.journey_id)
                .where(JourneyChatSession.chat_id == chat_id)
                .limit(1)
            ).first()
            return row
    except Exception:
        logger.debug("Could not resolve journey_id for chat %s", chat_id, exc_info=True)
        return None


async def run_remediation_background(
    *,
    message: str,
    access_token: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    external_ref: dict,
    chat_title: str | None = None,
    execution_payload: dict | None = None,
) -> None:
    """Run the remediation stream as a detached background task.

    All SSE events are emitted to ``remediation_events`` so that any number of
    SSE clients can subscribe (and reconnect) via the listen endpoint.
    Updates Journey.status in the DB on completion/failure so the DB-durable
    stream-done check works correctly across pod restarts.
    """
    import asyncio
    from app.services import remediation_events

    chat_id_str = str(chat_id)
    remediation_events.clear(chat_id_str)

    # Resolve journey_id once up-front so we can update its status at the end.
    journey_id = await asyncio.to_thread(_get_journey_id_for_chat, chat_id)

    _stream_failed = False
    try:
        async for event in start_remediation_stream(
            message=message,
            access_token=access_token,
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            external_ref=external_ref,
            chat_title=chat_title,
            execution_payload=execution_payload,
        ):
            remediation_events.emit(chat_id_str, event)
    except Exception:
        _stream_failed = True
        logger.exception(
            "Background remediation stream failed for chat=%s", chat_id
        )
    finally:
        remediation_events.mark_done(chat_id_str)

        # Persist the terminal status to the Journey row so that the SSE
        # endpoint can determine completion from the DB after a pod restart.
        if journey_id is not None:
            final_status = (
                JourneyStatus.EXECUTION_FAILED
                if _stream_failed
                else JourneyStatus.EXECUTION_COMPLETED
            )
            try:
                await asyncio.to_thread(
                    update_journey_status,
                    str(journey_id),
                    tenant_id,
                    user_id,
                    final_status,
                )
            except Exception:
                logger.warning(
                    "Could not update Journey status to %s for chat=%s journey=%s",
                    final_status,
                    chat_id,
                    journey_id,
                    exc_info=True,
                )



