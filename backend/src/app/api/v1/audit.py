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
