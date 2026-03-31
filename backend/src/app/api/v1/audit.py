"""Audit APIs for querying immutable audit events."""

import logging
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.rows import dict_row

from app.core.security import require_any_role
from app.db.postgres import get_connection
from app.models.audit import AuditEventListResponse, AuditEventResponse

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer(auto_error=False)


def _load_username_map(
    *,
    connection,
    tenant_id: str,
    user_ids: list[str],
) -> dict[str, str]:
    if not user_ids:
        return {}

    sql = """
        SELECT
            u.user_id,
            COALESCE(
                NULLIF(u.display_name, ''),
                NULLIF(u.name, ''),
                NULLIF(u.preferred_username, ''),
                NULLIF(CONCAT_WS(' ', u.given_name, u.family_name), ''),
                NULLIF(u.email, ''),
                u.user_id
            ) AS username
        FROM "user" u
        WHERE u.tenant_id = %s
          AND u.user_id = ANY(%s)
    """

    with connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute(sql, (tenant_id, user_ids))
        rows = cursor.fetchall()

    return {
        str(row.get("user_id")): str(row.get("username"))
        for row in rows
        if row.get("user_id") is not None and row.get("username") is not None
    }


def _extract_actor_name_from_event_data(row: dict) -> str | None:
    event_data = row.get("event_data")
    if isinstance(event_data, dict):
        actor_name = event_data.get("actor_name")
        if isinstance(actor_name, str) and actor_name.strip():
            return actor_name.strip()
    return None


@router.get(
    "/events",
    response_model=AuditEventListResponse,
    status_code=status.HTTP_200_OK,
)
def list_audit_events(
    event_type: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    resource_id: str | None = Query(default=None),
    user_id: str | None = Query(default=None),
    project_id: UUID | None = Query(default=None),
    journey_id: UUID | None = Query(default=None),
    step_id: UUID | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """List audit events with optional filters.

    Access is intentionally limited to privileged roles.
    """
    tenant_id, _ = require_any_role(credentials, {"admin", "manager", "riai-sec"})

    where_parts: list[str] = ["tenant_id = %s"]
    params: list[object] = [tenant_id]

    if event_type:
        where_parts.append("event_type = %s")
        params.append(event_type)
    if resource_type:
        where_parts.append("resource_type = %s")
        params.append(resource_type)
    if resource_id:
        where_parts.append("resource_id = %s")
        params.append(resource_id)
    if user_id:
        where_parts.append("user_id = %s")
        params.append(user_id)
    if project_id:
        where_parts.append("project_id = %s")
        params.append(str(project_id))
    if journey_id:
        where_parts.append("journey_id = %s")
        params.append(str(journey_id))
    if step_id:
        where_parts.append("step_id = %s")
        params.append(str(step_id))
    if start_date:
        where_parts.append("occurred_at >= %s")
        params.append(start_date)
    if end_date:
        where_parts.append("occurred_at <= %s")
        params.append(end_date)

    where_sql = " AND ".join(where_parts)
    count_sql = f"SELECT COUNT(*) AS total FROM audit_events WHERE {where_sql}"
    events_sql = f"""
        SELECT
            id,
            event_type,
            event_version,
            tenant_id,
            user_id,
            resource_type,
            resource_id,
            project_id,
            journey_id,
            step_id,
            event_data,
            occurred_at,
            recorded_at,
            classification,
            trace_id,
            request_id
        FROM audit_events
        WHERE {where_sql}
        ORDER BY occurred_at DESC
        LIMIT %s OFFSET %s
    """

    connection = None
    try:
        connection = get_connection()
        with connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(count_sql, tuple(params))
            count_row = cursor.fetchone() or {"total": 0}
            total = int(count_row.get("total", 0))

            page_params = [*params, limit, offset]
            cursor.execute(events_sql, tuple(page_params))
            rows = cursor.fetchall()

        unique_user_ids = sorted(
            {
                str(row.get("user_id"))
                for row in rows
                if row.get("user_id") is not None and str(row.get("user_id")).strip()
            }
        )
        username_map = _load_username_map(
            connection=connection,
            tenant_id=tenant_id,
            user_ids=unique_user_ids,
        )

        for row in rows:
            actor_name = _extract_actor_name_from_event_data(row)
            if actor_name:
                row["username"] = actor_name
                continue

            uid = row.get("user_id")
            uid_text = str(uid) if uid is not None else None
            row["username"] = username_map.get(uid_text) if uid_text else None
            if row["username"] is None and uid_text:
                row["username"] = uid_text

        events = [AuditEventResponse.model_validate(row) for row in rows]
        return AuditEventListResponse(total=total, limit=limit, offset=offset, events=events)
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to list audit events: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch audit events",
        ) from exc
    finally:
        if connection is not None:
            try:
                connection.close()
            except Exception:
                logger.exception("Failed to close audit query DB connection")


@router.get(
    "/events/{project_id}",
    response_model=AuditEventListResponse,
    status_code=status.HTTP_200_OK,
)
def list_audit_events_by_project_path(
    project_id: UUID,
    event_type: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    resource_id: str | None = Query(default=None),
    user_id: str | None = Query(default=None),
    journey_id: UUID | None = Query(default=None),
    step_id: UUID | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Backward-compatible path-style endpoint used by older clients.

    Supports GET /v1/audit/events/{project_id} and delegates to the canonical
    query-style endpoint implementation.
    """

    return list_audit_events(
        event_type=event_type,
        resource_type=resource_type,
        resource_id=resource_id,
        user_id=user_id,
        project_id=project_id,
        journey_id=journey_id,
        step_id=step_id,
        start_date=start_date,
        end_date=end_date,
        limit=limit,
        offset=offset,
        credentials=credentials,
    )
