"""Business logic for Worklist operations."""

import contextlib
import logging

from psycopg.rows import dict_row

from app.api.exceptions import DatabaseError
from app.db.postgres import get_connection
from app.models.worklist import (
    SortOrder,
    WorklistSortField,
    WorklistTaskListQuery,
    WorklistTaskListResponse,
    WorklistTaskResponse,
)

logger = logging.getLogger(__name__)

_SORT_BY_SQL: dict[WorklistSortField, str] = {
    WorklistSortField.ASSIGNED_AT: "wt.assigned_at",
    WorklistSortField.PROJECT_NAME: "COALESCE(wt.project_name, p.title, '')",
    WorklistSortField.CLIENT_NAME: "COALESCE(wt.client_name, p.client, '')",
    WorklistSortField.STEP_NAME: "COALESCE(wt.step_name, '')",
    WorklistSortField.TASK_TYPE: "wt.task_type",
}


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
            where_clauses: list[str] = [
                "wt.tenant_id = %s",
                "wt.assignee_user_id = %s",
                "wt.is_deleted = FALSE",
                "wt.is_valid = TRUE",
                "p.deleted_at IS NULL",
                "(wt.journey_id IS NULL OR j.journey_id IS NOT NULL)",
            ]
            params: list[object] = [tenant_id, user_id]

            if query.status is None:
                where_clauses.append("wt.status IN ('PENDING', 'in_progress')")
            else:
                where_clauses.append("wt.status = %s")
                params.append(query.status.value.upper())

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
        raise DatabaseError(message="Failed to list worklist tasks", details=str(e)) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()
