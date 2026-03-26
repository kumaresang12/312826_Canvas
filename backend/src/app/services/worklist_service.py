"""Business logic for Worklist operations."""

import contextlib
import logging
from datetime import datetime, timezone
from uuid import uuid4

from psycopg.rows import dict_row

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.postgres import get_connection
from app.models.worklist import (
    SortOrder,
    WorklistFiltersResponse,
    WorklistSortField,
    WorklistTaskCreateRequest,
    WorklistTaskListQuery,
    WorklistTaskListResponse,
    WorklistTaskResponse,
    WorklistTaskStatus,
    WorklistTaskStatusResponse,
    WorklistTaskType,
)

logger = logging.getLogger(__name__)

_SORT_BY_SQL: dict[WorklistSortField, str] = {
    WorklistSortField.ASSIGNED_AT: "wt.assigned_at",
    WorklistSortField.PROJECT_NAME: "COALESCE(wt.project_name, p.title, '')",
    WorklistSortField.CLIENT_NAME: "COALESCE(wt.client_name, p.client, '')",
    WorklistSortField.STEP_NAME: "COALESCE(wt.step_name, '')",
    WorklistSortField.TASK_TYPE: "wt.task_type",
}

_VISIBLE_TASK_BASE_WHERE: list[str] = [
    "wt.tenant_id = %s",
    "wt.assignee_user_id = %s",
    "wt.is_deleted = FALSE",
    "wt.is_valid = TRUE",
    "p.deleted_at IS NULL",
    "(wt.journey_id IS NULL OR j.journey_id IS NOT NULL)",
]
_DEFAULT_VISIBLE_STATUSES: tuple[str, str] = ("pending", "in_progress")


def _build_visible_tasks_where(
    tenant_id: str,
    user_id: str,
    status: WorklistTaskStatus | None,
) -> tuple[list[str], list[object]]:
    where_clauses = [*_VISIBLE_TASK_BASE_WHERE]
    params: list[object] = [tenant_id, user_id]

    if status is None:
        where_clauses.append("wt.status = ANY(%s)")
        params.append(list(_DEFAULT_VISIBLE_STATUSES))
    else:
        where_clauses.append("wt.status = %s")
        params.append(status.value)

    return where_clauses, params


def list_worklist_tasks(
    tenant_id: str,
    user_id: str,
    query: WorklistTaskListQuery,
) -> WorklistTaskListResponse:
    """Return valid worklist tasks for the authenticated user with search/filter/sort/pagination."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            where_clauses, params = _build_visible_tasks_where(
                tenant_id=tenant_id,
                user_id=user_id,
                status=query.status,
            )

            if query.project_id is not None:
                where_clauses.append("wt.project_id = %s")
                params.append(str(query.project_id))

            if query.client:
                where_clauses.append("COALESCE(wt.client_name, p.client, '') ILIKE %s")
                params.append(f"%{query.client.strip()}%")

            if query.task_type is not None:
                where_clauses.append("wt.task_type = %s")
                params.append(query.task_type.value)

            if query.q:
                keyword = f"%{query.q.strip()}%"
                where_clauses.append(
                    """
                    (
                        COALESCE(wt.project_name, p.title, '') ILIKE %s
                        OR COALESCE(wt.client_name, p.client, '') ILIKE %s
                        OR COALESCE(wt.step_name, '') ILIKE %s
                        OR wt.task_type ILIKE %s
                    )
                    """
                )
                params.extend([keyword, keyword, keyword, keyword])

            where_sql = " AND ".join(where_clauses)
            base_from_sql = """
                FROM worklist_task wt
                LEFT JOIN project p
                    ON p.project_id = wt.project_id
                   AND p.tenant_id = wt.tenant_id
                LEFT JOIN journey j
                    ON j.journey_id = wt.journey_id
            """

            count_sql = f"SELECT COUNT(*) AS total {base_from_sql} WHERE {where_sql}"
            cur.execute(count_sql, params)
            count_row = cur.fetchone() or {"total": 0}
            total = int(count_row["total"])

            sort_sql = _SORT_BY_SQL[query.sort_by]
            sort_direction = "ASC" if query.sort_order == SortOrder.ASC else "DESC"

            rows_sql = f"""
                SELECT
                    wt.task_id,
                    wt.project_id,
                    wt.journey_id,
                    wt.step_id::text AS step_id,
                    COALESCE(wt.project_name, p.title, '') AS project_name,
                    COALESCE(wt.client_name, p.client, '') AS client_name,
                    COALESCE(wt.step_name, '') AS step_name,
                    wt.task_type,
                    LOWER(wt.status) AS status,
                    wt.assigned_at,
                    wt.completed_at
                {base_from_sql}
                WHERE {where_sql}
                ORDER BY {sort_sql} {sort_direction}, wt.assigned_at DESC
                LIMIT %s OFFSET %s
            """
            query_params = [*params, query.limit, query.offset]
            cur.execute(rows_sql, query_params)
            rows = cur.fetchall()

            tasks = [WorklistTaskResponse.model_validate(row) for row in rows]
            has_more = query.offset + len(tasks) < total

            return WorklistTaskListResponse(
                tasks=tasks,
                total=total,
                limit=query.limit,
                offset=query.offset,
                has_more=has_more,
            )

    except Exception as e:
        logger.error(
            "Error listing worklist tasks for tenant %s user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to list worklist tasks", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def get_worklist_filters(
    tenant_id: str,
    user_id: str,
) -> WorklistFiltersResponse:
    """Return unique project names, client names, and task types for authenticated user's tasks."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            where_clauses, params = _build_visible_tasks_where(
                tenant_id=tenant_id,
                user_id=user_id,
                status=None,
            )

            where_sql = " AND ".join(where_clauses)
            base_from_sql = """
                FROM worklist_task wt
                LEFT JOIN project p
                    ON p.project_id = wt.project_id
                   AND p.tenant_id = wt.tenant_id
                LEFT JOIN journey j
                    ON j.journey_id = wt.journey_id
            """

            # Get unique project names (sorted alphabetically)
            project_sql = f"""
                SELECT DISTINCT COALESCE(wt.project_name, p.title, '') AS project_name
                {base_from_sql}
                WHERE {where_sql}
                AND COALESCE(wt.project_name, p.title, '') != ''
                ORDER BY project_name ASC
            """
            cur.execute(project_sql, params)
            project_rows = cur.fetchall()
            project_names = [row["project_name"] for row in project_rows]

            # Get unique client names (sorted alphabetically)
            client_sql = f"""
                SELECT DISTINCT COALESCE(wt.client_name, p.client, '') AS client_name
                {base_from_sql}
                WHERE {where_sql}
                AND COALESCE(wt.client_name, p.client, '') != ''
                ORDER BY client_name ASC
            """
            cur.execute(client_sql, params)
            client_rows = cur.fetchall()
            client_names = [row["client_name"] for row in client_rows]

            # Get unique task types in enum declaration order (Review, Approve, Provide Input).
            task_type_sql = f"""
                SELECT DISTINCT wt.task_type
                {base_from_sql}
                WHERE {where_sql}
                ORDER BY CASE wt.task_type
                    WHEN 'Review' THEN 1
                    WHEN 'Approve' THEN 2
                    WHEN 'Provide Input' THEN 3
                    ELSE 999
                END ASC
            """
            cur.execute(task_type_sql, params)
            task_type_rows = cur.fetchall()
            task_types = [WorklistTaskType(row["task_type"]) for row in task_type_rows]

            # Get total count of tasks
            count_sql = f"SELECT COUNT(*) AS total {base_from_sql} WHERE {where_sql}"
            cur.execute(count_sql, params)
            count_row = cur.fetchone() or {"total": 0}
            total = int(count_row["total"])

            return WorklistFiltersResponse(
                project_names=project_names,
                client_names=client_names,
                task_types=task_types,
                total=total,
            )

    except Exception as e:
        logger.error(
            "Error fetching worklist filters for tenant %s user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch worklist filters", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def complete_worklist_task(
    tenant_id: str,
    user_id: str,
    task_id: str,
) -> WorklistTaskStatusResponse:
    """Mark a worklist task as completed for the current assignee."""
    return _update_worklist_task_status(
        tenant_id=tenant_id,
        user_id=user_id,
        task_id=task_id,
        next_status="completed",
        completed_at=datetime.now(timezone.utc),
    )


def reopen_worklist_task(
    tenant_id: str,
    user_id: str,
    task_id: str,
) -> WorklistTaskStatusResponse:
    """Reopen a completed worklist task for the current assignee."""
    return _update_worklist_task_status(
        tenant_id=tenant_id,
        user_id=user_id,
        task_id=task_id,
        next_status="pending",
        completed_at=None,
        required_current_status="completed",
    )


def _update_worklist_task_status(
    tenant_id: str,
    user_id: str,
    task_id: str,
    next_status: str,
    completed_at: datetime | None,
    required_current_status: str | None = None,
) -> WorklistTaskStatusResponse:
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            now = datetime.now(timezone.utc)
            cur.execute(
                """
                UPDATE worklist_task wt
                SET status = %s,
                    completed_at = CASE
                        WHEN %s = 'completed' THEN COALESCE(wt.completed_at, %s)
                        ELSE %s
                    END,
                    updated_at = %s
                WHERE wt.task_id = %s
                  AND wt.tenant_id = %s
                  AND wt.assignee_user_id = %s
                  AND wt.is_deleted = FALSE
                  AND wt.is_valid = TRUE
                  AND (%s IS NULL OR wt.status = %s)
                  AND wt.status != %s
                RETURNING wt.task_id, LOWER(wt.status) AS status, wt.completed_at
                """,
                [
                    next_status,
                    next_status,
                    completed_at,
                    completed_at,
                    now,
                    task_id,
                    tenant_id,
                    user_id,
                    required_current_status,
                    required_current_status,
                    next_status,
                ],
            )
            updated_row = cur.fetchone()
            if updated_row is None:
                # No row updated ??? either already in target status (idempotent) or task not found
                cur.execute(
                    """
                    SELECT task_id, LOWER(status) AS status, completed_at
                    FROM worklist_task
                    WHERE task_id = %s
                      AND tenant_id = %s
                      AND assignee_user_id = %s
                      AND is_deleted = FALSE
                      AND is_valid = TRUE
                      AND status = %s
                    """,
                    [task_id, tenant_id, user_id, next_status],
                )
                existing_row = cur.fetchone()
                if existing_row is None:
                    raise NotFoundError(
                        message="Worklist task not found", resource="worklist_task"
                    )
                updated_row = existing_row

            conn.commit()
            return WorklistTaskStatusResponse.model_validate(updated_row)

    except NotFoundError:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.rollback()
        raise
    except Exception as e:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.rollback()
        logger.error(
            "Error updating worklist task status for tenant %s user %s task %s: %s",
            tenant_id,
            user_id,
            task_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update worklist task", details=str(e)
        ) from e
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def create_worklist_task(
    tenant_id: str,
    request: WorklistTaskCreateRequest,
) -> WorklistTaskResponse:
    """Create a new worklist task for a tenant-scoped assignee."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT p.project_id, p.title AS project_name, p.client AS client_name
                FROM project p
                WHERE p.tenant_id = %s
                  AND p.project_id = %s
                  AND p.deleted_at IS NULL
                """,
                [tenant_id, str(request.project_id)],
            )
            project_row = cur.fetchone()
            if project_row is None:
                raise NotFoundError(message="Project not found", resource="project")

            cur.execute(
                """
                SELECT j.journey_id
                FROM journey j
                WHERE j.journey_id = %s
                  AND j.project_id = %s
                """,
                [str(request.journey_id), str(request.project_id)],
            )
            journey_row = cur.fetchone()
            if journey_row is None:
                raise NotFoundError(message="Journey not found", resource="journey")

            cur.execute(
                'SELECT u.user_id FROM "user" u WHERE u.user_id = %s',
                [request.assignee_user_id],
            )
            assignee_row = cur.fetchone()
            if assignee_row is None:
                raise NotFoundError(message="Assignee not found", resource="user")

            now = datetime.now(timezone.utc)
            task_id = str(uuid4())
            cur.execute(
                """
                INSERT INTO worklist_task (
                    task_id,
                    tenant_id,
                    assignee_user_id,
                    project_id,
                    journey_id,
                    step_id,
                    project_name,
                    client_name,
                    step_name,
                    task_type,
                    status,
                    due_date,
                    assigned_at,
                    is_valid,
                    is_deleted,
                    created_at,
                    updated_at
                )
                VALUES (
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                )
                RETURNING
                    task_id,
                    project_id,
                    journey_id,
                    step_id::text AS step_id,
                    project_name,
                    client_name,
                    step_name,
                    task_type,
                    status,
                    assigned_at,
                    completed_at
                """,
                [
                    task_id,
                    tenant_id,
                    request.assignee_user_id,
                    str(request.project_id),
                    str(request.journey_id),
                    request.step_id,
                    project_row["project_name"],
                    project_row["client_name"],
                    request.step_name,
                    request.task_type.value,
                    "pending",
                    request.due_date,
                    now,
                    True,
                    False,
                    now,
                    now,
                ],
            )
            created_row = cur.fetchone()
            conn.commit()

            if created_row is None:
                raise DatabaseError(message="Failed to create worklist task")

            return WorklistTaskResponse.model_validate(created_row)

    except NotFoundError:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.rollback()
        raise
    except Exception as e:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.rollback()
        logger.error(
            "Error creating worklist task for tenant %s assignee %s: %s",
            tenant_id,
            request.assignee_user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create worklist task", details=str(e)
        ) from e
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()
