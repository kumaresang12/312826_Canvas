"""Business logic for Worklist operations."""

import contextlib
import logging
from datetime import datetime, timezone
from uuid import uuid4

from psycopg.rows import dict_row

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.postgres import get_connection
from app.models.worklist import (
    WorklistAssigneeResponse,
    SortOrder,
    TemplateApproverSortField,
    TemplateApproverWorklistQuery,
    TemplateApproverWorklistItemResponse,
    TemplateApproverWorklistResponse,
    WorklistBatchCreateRequest,
    WorklistTaskChatResponse,
    WorklistFiltersResponse,
    WorklistSortField,
    WorklistTaskListQuery,
    WorklistTaskListResponse,
    WorklistTaskResponse,
    WorklistTaskStatus,
    WorklistTaskStatusResponse,
    WorklistTaskType,
)

logger = logging.getLogger(__name__)

_PROJECT_TITLE_SQL = "COALESCE(NULLIF(BTRIM(p.title), ''), '')"
_CLIENT_NAME_SQL = "COALESCE(NULLIF(BTRIM(wt.client_name), ''), NULLIF(BTRIM(p.client), ''), '')"
_STEP_NAME_SQL = "COALESCE(NULLIF(BTRIM(wt.step_name), ''), '')"

_SORT_BY_SQL: dict[WorklistSortField, str] = {
    WorklistSortField.ASSIGNED_AT: "wt.assigned_at",
    WorklistSortField.PROJECT_NAME: _PROJECT_TITLE_SQL,
    WorklistSortField.CLIENT_NAME: _CLIENT_NAME_SQL,
    WorklistSortField.STEP_NAME: _STEP_NAME_SQL,
    WorklistSortField.TASK_TYPE: "wt.task_type",
}

_TEMPLATE_APPROVER_SORT_BY_SQL: dict[TemplateApproverSortField, str] = {
    TemplateApproverSortField.TEMPLATE_NAME: "LOWER(COALESCE(jt.template_name, wt.step_name, ''))",
    TemplateApproverSortField.SOURCE_TYPE: (
        "LOWER(COALESCE(NULLIF(source_j.source_type, ''), j.source_type, ''))"
    ),
    TemplateApproverSortField.TYPE: "LOWER(COALESCE(wt.task_category, 'step'))",
    TemplateApproverSortField.CREATED_BY: "LOWER(COALESCE(jt.creator_name, ''))",
    TemplateApproverSortField.CREATED_ON: "jt.created_at",
    TemplateApproverSortField.STATUS: "LOWER(COALESCE(jt.status, ''))",
}

_VISIBLE_TASK_BASE_WHERE: list[str] = [
    "wt.tenant_id = %s",
    "wt.assignee_user_id = %s",
    "wt.is_deleted = FALSE",
    "wt.is_valid = TRUE",
    # Generic worklist endpoint serves only regular project/journey step tasks.
    "COALESCE(wt.task_category, 'step') = 'step'",
    "p.project_id IS NOT NULL",
    "p.deleted_at IS NULL",
    "wt.journey_id IS NOT NULL",
    "j.journey_id IS NOT NULL",
    "wt.step_id IS NOT NULL",
]


def _soft_delete_invalid_tasks_for_user(
    cur,
    *,
    tenant_id: str,
    user_id: str,
) -> None:
    """Soft-delete stale worklist tasks that no longer have valid references.

    Validity rules enforced here:
    - project exists and is not deleted
    - journey still exists
    - step_id still exists in the latest journey draft
    - assignee is still part of project team (only when project has team members)
    """
    now = datetime.now(timezone.utc)
    cur.execute(
        """
        WITH latest_draft AS (
            SELECT DISTINCT ON (jd.journey_id)
                jd.journey_id,
                jd.flow_json
            FROM journey_draft jd
            ORDER BY jd.journey_id, jd.updated_at DESC NULLS LAST, jd.draft_id DESC
        ),
        stale_tasks AS (
            SELECT wt.task_id
            FROM worklist_task wt
            LEFT JOIN project p
                ON p.project_id = wt.project_id
               AND p.tenant_id = wt.tenant_id
            LEFT JOIN journey j
                ON j.journey_id = wt.journey_id
            LEFT JOIN latest_draft ld
                ON ld.journey_id = wt.journey_id
            WHERE wt.tenant_id = %s
              AND wt.assignee_user_id = %s
              AND wt.is_deleted = FALSE
              AND COALESCE(wt.task_category, 'step') NOT IN ('template_approval', 'template_removal')
              AND (
                  p.project_id IS NULL
                  OR p.deleted_at IS NOT NULL
                  OR wt.journey_id IS NULL
                  OR j.journey_id IS NULL
                  OR wt.step_id IS NULL
                  OR ld.journey_id IS NULL
                  -- Step existence in draft only applies to regular step tasks,
                  -- not template_approval tasks which use a synthetic step_id.
                  OR (
                      COALESCE(wt.task_category, 'step') = 'step'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM jsonb_array_elements(COALESCE(ld.flow_json -> 'steps', '[]'::jsonb)) AS step_obj
                          WHERE COALESCE(step_obj ->> 'id', '') = wt.step_id
                      )
                  )
                  -- Project team membership is only enforced for step tasks;
                  -- approvers may not be project members.
                  OR (
                      COALESCE(wt.task_category, 'step') = 'step'
                      AND EXISTS (
                          SELECT 1
                          FROM project_team_member ptm_any
                          WHERE ptm_any.project_id = wt.project_id
                      )
                      AND NOT EXISTS (
                          SELECT 1
                          FROM project_team_member ptm_assignee
                          WHERE ptm_assignee.project_id = wt.project_id
                            AND ptm_assignee.user_id = wt.assignee_user_id
                      )
                  )
              )
        )
        UPDATE worklist_task wt
        SET is_deleted = TRUE,
            deleted_at = COALESCE(wt.deleted_at, %s::timestamptz),
            updated_at = %s::timestamptz
        FROM stale_tasks st
        WHERE wt.task_id = st.task_id
        """,
        [tenant_id, user_id, now, now],
    )


def _soft_delete_tasks_by_scope(
    *,
    tenant_id: str,
    where_sql: str,
    params: list[object],
) -> int:
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            now = datetime.now(timezone.utc)
            cur.execute(
                f"""
                UPDATE worklist_task wt
                SET is_deleted = TRUE,
                    deleted_at = COALESCE(wt.deleted_at, %s::timestamptz),
                    updated_at = %s::timestamptz
                WHERE wt.tenant_id = %s
                  AND wt.is_deleted = FALSE
                  AND {where_sql}
                """,
                [now, now, tenant_id, *params],
            )
            updated_rows = int(cur.rowcount or 0)
            conn.commit()
            return updated_rows
    except Exception as e:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.rollback()
        logger.error(
            "Error soft-deleting worklist tasks for tenant %s scope [%s]: %s",
            tenant_id,
            where_sql,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to soft-delete worklist tasks", details=str(e)
        ) from e
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def soft_delete_worklist_tasks_by_project_id(
    *,
    tenant_id: str,
    project_id: str,
) -> int:
    return _soft_delete_tasks_by_scope(
        tenant_id=tenant_id,
        where_sql="wt.project_id = %s",
        params=[project_id],
    )


def soft_delete_worklist_tasks_by_journey_id(
    *,
    tenant_id: str,
    journey_id: str,
) -> int:
    return _soft_delete_tasks_by_scope(
        tenant_id=tenant_id,
        where_sql="wt.journey_id = %s",
        params=[journey_id],
    )


def soft_delete_worklist_tasks_by_step_ids(
    *,
    tenant_id: str,
    step_ids: list[str],
) -> int:
    normalized_step_ids = [step_id for step_id in step_ids if step_id]
    if not normalized_step_ids:
        return 0
    return _soft_delete_tasks_by_scope(
        tenant_id=tenant_id,
        where_sql="wt.step_id = ANY(%s)",
        params=[normalized_step_ids],
    )


def soft_delete_worklist_tasks_for_removed_users(
    *,
    tenant_id: str,
    project_id: str,
    removed_user_ids: list[str],
) -> int:
    normalized_user_ids = [user_id for user_id in removed_user_ids if user_id]
    if not normalized_user_ids:
        return 0
    return _soft_delete_tasks_by_scope(
        tenant_id=tenant_id,
        where_sql="wt.project_id = %s AND wt.assignee_user_id = ANY(%s)",
        params=[project_id, normalized_user_ids],
    )


def create_template_approval_worklist_task(
    *,
    tenant_id: str,
    template_id: str,
    template_name: str,
    approver_id: str,
    journey_id: str,
    project_id: str,
    project_name: str,
    client_name: str | None = None,
    message: str | None = None,
    task_category: str = "template_approval",
) -> WorklistTaskResponse:
    """Create a worklist task assigned to the approver for a public template request.

    Uses task_category='template_approval' so the soft-delete logic does not
    require the synthetic step_id to exist in the journey draft, and so the
    approver does not need to be a project team member.
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            # Validate the approver user exists.
            _validate_assignee(cur, approver_id)

            now = datetime.now(timezone.utc)
            # step_id is a stable synthetic key that uniquely identifies this
            # template approval request in the worklist.
            synthetic_step_id = f"tpl:{template_id}"

            created_row = _insert_worklist_task(
                cur,
                tenant_id=tenant_id,
                assignee_user_id=approver_id,
                project_id=project_id or None,
                journey_id=journey_id,
                step_id=synthetic_step_id,
                chat_id=None,
                phase_id=None,
                phase_name=None,
                project_name=project_name,
                client_name=client_name,
                step_name=template_name,
                task_type=WorklistTaskType.APPROVE,
                task_status=WorklistTaskStatus.PENDING.value,
                due_date=None,
                message=message,
                completed_at=None,
                is_valid=True,
                assigned_at=now,
                task_category=task_category,
                template_id=template_id,
            )
            conn.commit()
            return WorklistTaskResponse.model_validate(_serialize_task_row(created_row))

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
            "Error creating template approval worklist task for template %s: %s",
            template_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create template approval worklist task", details=str(e)
        ) from e
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def close_template_approval_task(
    *,
    tenant_id: str,
    template_id: str,
    approver_id: str,
    task_category: str = "template_approval",
) -> None:
    """Mark the pending template worklist task as completed.

    Uses the approver_id as the assignee since template tasks are
    assigned to the approver.  Silently no-ops if no matching task is found
    (already closed or never created).
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            now = datetime.now(timezone.utc)
            cur.execute(
                """
                UPDATE worklist_task
                SET status = 'completed',
                    completed_at = COALESCE(completed_at, %s::timestamptz),
                    updated_at   = %s::timestamptz
                WHERE tenant_id         = %s
                  AND template_id       = %s
                  AND assignee_user_id  = %s
                  AND task_category     = %s
                  AND is_deleted        = FALSE
                  AND status           != 'completed'
                """,
                [now, now, tenant_id, template_id, approver_id, task_category],
            )
            conn.commit()
    except Exception as e:
        logger.warning(
            "close_template_approval_task: non-fatal error closing task for template %s: %s",
            template_id,
            e,
        )
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.rollback()
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def soft_delete_template_approval_tasks(
    *,
    tenant_id: str,
    template_id: str,
) -> None:
    """Soft-delete ALL pending template-approval tasks for a template.

    Used when the owner cancels a pending review — the approver is not the
    caller, so we cannot use the user-scoped close functions.  Silently
    no-ops if no tasks exist.
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            now = datetime.now(timezone.utc)
            cur.execute(
                """
                UPDATE worklist_task
                SET is_deleted   = TRUE,
                    updated_at   = %s::timestamptz
                WHERE tenant_id    = %s
                  AND template_id  = %s
                  AND task_category IN ('template_approval')
                  AND is_deleted    = FALSE
                """,
                [now, tenant_id, template_id],
            )
            conn.commit()
    except Exception as e:
        logger.warning(
            "soft_delete_template_approval_tasks: non-fatal error for template %s: %s",
            template_id,
            e,
        )
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.rollback()
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def _serialize_task_row(row: dict[str, object]) -> dict[str, object]:
    payload = dict(row)
    assignee_user_id = payload.pop("assignee_user_id", None)
    if assignee_user_id is not None:
        payload["user_id"] = str(assignee_user_id)

    phase_id = payload.pop("phase_id", None)
    phase_name = payload.pop("phase_name", None)
    if phase_id and phase_name:
        payload["phase"] = {
            "phase_id": str(phase_id),
            "phase_name": str(phase_name),
        }

    task_status = str(payload.pop("status", "")).lower()
    payload["task_status"] = task_status

    payload.pop("is_valid", None)

    payload["completed"] = bool(task_status == WorklistTaskStatus.COMPLETED.value)

    # Ensure new discriminator fields are always present (NULL-safe).
    if "task_category" not in payload:
        payload["task_category"] = "step"
    if "template_id" not in payload:
        payload["template_id"] = None

    return payload


def _serialize_assignee_row(row: dict[str, object]) -> dict[str, object]:
    task_status = str(row.get("task_status") or "").lower()
    return {
        "task_id": row["task_id"],
        "user_id": str(row["user_id"]),
        "task_type": str(row.get("task_type") or ""),
        "status": "active" if bool(row.get("is_valid")) else "inactive",
        "due_date": row.get("due_date"),
        "message": row.get("message"),
        "completed": bool(
            task_status == WorklistTaskStatus.COMPLETED.value
            or row.get("completed_at") is not None
        ),
        "completed_at": row.get("completed_at"),
    }


def _fetch_assignee_rows(
    cur,
    *,
    tenant_id: str,
    phase: str,
    step_id: str,
) -> list[dict[str, object]]:
    cur.execute(
        """
        SELECT
            wt.task_id,
            wt.assignee_user_id AS user_id,
            wt.task_type,
            LOWER(wt.status) AS task_status,
            wt.is_valid,
            wt.due_date,
            wt.message,
            wt.completed_at
        FROM worklist_task wt
        WHERE wt.tenant_id = %s
          AND wt.is_deleted = FALSE
          AND wt.step_id = %s
          AND (
              wt.phase_id = %s
              OR LOWER(COALESCE(wt.phase_name, '')) = LOWER(%s)
          )
        ORDER BY wt.assigned_at ASC, wt.task_id ASC
        """,
        [tenant_id, step_id, phase, phase],
    )
    return cur.fetchall()


def _fetch_task_rows_for_step_phase(
    cur,
    *,
    tenant_id: str,
    phase_id: str,
    phase_name: str,
    step_id: str,
) -> list[dict[str, object]]:
    cur.execute(
        """
        SELECT
            wt.task_id,
            wt.assignee_user_id,
            wt.project_id,
            wt.journey_id,
            wt.step_id::text AS step_id,
            wt.chat_id,
            wt.phase_id,
            wt.phase_name,
            wt.project_name,
            wt.client_name,
            wt.step_name,
            wt.due_date,
            wt.message,
            wt.task_type,
            LOWER(wt.status) AS status,
            wt.is_valid,
            wt.assigned_at,
            wt.completed_at
        FROM worklist_task wt
        WHERE wt.tenant_id = %s
          AND wt.is_deleted = FALSE
          AND wt.step_id = %s
          AND (
              wt.phase_id = %s
              OR LOWER(COALESCE(wt.phase_name, '')) = LOWER(%s)
          )
        ORDER BY wt.assigned_at ASC, wt.task_id ASC
        """,
        [tenant_id, step_id, phase_id, phase_name],
    )
    return cur.fetchall()


def get_worklist_task_notification_context(
    *,
    tenant_id: str,
    task_ids: list[str],
) -> dict[str, dict[str, str]]:
    """Return existing task metadata keyed by task_id for notification decisions."""
    normalized_task_ids = [task_id for task_id in task_ids if task_id]
    if not normalized_task_ids:
        return {}

    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    wt.task_id::text AS task_id,
                    wt.assignee_user_id,
                    wt.task_type,
                    wt.journey_id::text AS journey_id,
                    wt.step_id::text AS step_id,
                    wt.chat_id::text AS chat_id,
                    wt.step_name,
                    wt.phase_id::text AS phase_id,
                    wt.phase_name,
                    wt.project_id::text AS project_id,
                    wt.project_name,
                    LOWER(COALESCE(wt.status, 'pending')) AS task_status
                FROM worklist_task wt
                WHERE wt.tenant_id = %s
                  AND wt.is_deleted = FALSE
                  AND wt.task_id::text = ANY(%s)
                """,
                [tenant_id, normalized_task_ids],
            )
            rows = cur.fetchall()

        return {
            str(row["task_id"]): {
                "assignee_user_id": str(row["assignee_user_id"]),
                "task_type": str(row["task_type"]),
                "journey_id": str(row.get("journey_id") or ""),
                "step_id": str(row.get("step_id") or ""),
                "chat_id": str(row.get("chat_id") or ""),
                "step_name": str(row.get("step_name") or ""),
                "phase_id": str(row.get("phase_id") or ""),
                "phase_name": str(row.get("phase_name") or ""),
                "project_id": str(row.get("project_id") or ""),
                "project_name": str(row.get("project_name") or ""),
                "task_status": (
                    WorklistTaskStatus.COMPLETED.value
                    if str(row.get("task_status") or "").strip().lower().replace(" ", "_")
                    == WorklistTaskStatus.COMPLETED.value
                    else WorklistTaskStatus.IN_PROGRESS.value
                    if str(row.get("task_status") or "").strip().lower().replace(" ", "_")
                    == WorklistTaskStatus.IN_PROGRESS.value
                    else WorklistTaskStatus.PENDING.value
                ),
            }
            for row in rows
        }
    except Exception as e:
        logger.error(
            "Error fetching worklist task context for tenant %s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch worklist task context", details=str(e)
        ) from e
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def _validate_project(cur, tenant_id: str, project_id: str) -> dict[str, object]:
    cur.execute(
        """
        SELECT p.project_id, p.title AS project_name, p.client AS client_name
        FROM project p
        WHERE p.tenant_id = %s
          AND p.project_id = %s
          AND p.deleted_at IS NULL
        """,
        [tenant_id, project_id],
    )
    project_row = cur.fetchone()
    if project_row is None:
        raise NotFoundError(message="Project not found", resource="project")
    return project_row


def _validate_journey(cur, journey_id: str, project_id: str) -> None:
    cur.execute(
        """
        SELECT j.journey_id
        FROM journey j
        WHERE j.journey_id = %s
          AND j.project_id = %s
        """,
        [journey_id, project_id],
    )
    journey_row = cur.fetchone()
    if journey_row is None:
        raise NotFoundError(message="Journey not found", resource="journey")


def _validate_assignee(cur, user_id: str) -> None:
    cur.execute(
        'SELECT u.user_id FROM "user" u WHERE u.user_id = %s',
        [user_id],
    )
    assignee_row = cur.fetchone()
    if assignee_row is None:
        raise NotFoundError(message="Assignee not found", resource="user")


def _insert_worklist_task(
    cur,
    *,
    tenant_id: str,
    assignee_user_id: str,
    project_id: str,
    journey_id: str,
    step_id: str,
    chat_id: str | None,
    phase_id: str | None,
    phase_name: str | None,
    project_name: str,
    client_name: str | None,
    step_name: str,
    task_type: WorklistTaskType,
    task_status: str,
    due_date: datetime | None,
    message: str | None,
    completed_at: datetime | None,
    is_valid: bool,
    assigned_at: datetime,
    task_category: str = "step",
    template_id: str | None = None,
) -> dict[str, object]:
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
            chat_id,
            phase_id,
            phase_name,
            project_name,
            client_name,
            step_name,
            message,
            task_type,
            status,
            due_date,
            assigned_at,
            completed_at,
            is_valid,
            is_deleted,
            created_at,
            updated_at,
            task_category,
            template_id
        )
        VALUES (
            %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
        )
        RETURNING
            task_id,
            assignee_user_id,
            project_id,
            journey_id,
            step_id::text AS step_id,
            chat_id,
            phase_id,
            phase_name,
            project_name,
            client_name,
            step_name,
            due_date,
            message,
            task_type,
            LOWER(status) AS status,
            is_valid,
            assigned_at,
            completed_at,
            task_category,
            template_id
        """,
        [
            task_id,
            tenant_id,
            assignee_user_id,
            project_id,
            journey_id,
            step_id,
            chat_id,
            phase_id,
            phase_name,
            project_name,
            client_name,
            step_name,
            message,
            task_type.value,
            task_status,
            due_date,
            assigned_at,
            completed_at,
            is_valid,
            False,
            assigned_at,
            assigned_at,
            task_category,
            template_id,
        ],
    )
    created_row = cur.fetchone()
    if created_row is None:
        raise DatabaseError(message="Failed to create worklist task")
    return created_row


def _build_visible_tasks_where(
    tenant_id: str,
    user_id: str,
    status: WorklistTaskStatus | None,
) -> tuple[list[str], list[object]]:
    where_clauses = [*_VISIBLE_TASK_BASE_WHERE]
    params: list[object] = [tenant_id, user_id]

    if status is not None:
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
            _soft_delete_invalid_tasks_for_user(
                cur,
                tenant_id=tenant_id,
                user_id=user_id,
            )
            conn.commit()
            where_clauses, params = _build_visible_tasks_where(
                tenant_id=tenant_id,
                user_id=user_id,
                status=query.status,
            )

            if query.project_ids:
                where_clauses.append(f"LOWER({_PROJECT_TITLE_SQL}) = ANY(%s)")
                params.append([project_id.lower() for project_id in query.project_ids])

            if query.clients:
                where_clauses.append(f"LOWER({_CLIENT_NAME_SQL}) = ANY(%s)")
                params.append([client.lower() for client in query.clients])

            if query.task_types:
                where_clauses.append("wt.task_type = ANY(%s)")
                params.append([task_type.value for task_type in query.task_types])

            keyword_filter = query.q.strip() if query.q else ""
            if keyword_filter:
                keyword = f"%{keyword_filter}%"
                where_clauses.append(
                    f"""
                    (
                        {_PROJECT_TITLE_SQL} ILIKE %s
                        OR {_CLIENT_NAME_SQL} ILIKE %s
                        OR {_STEP_NAME_SQL} ILIKE %s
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

            total_tasks_where_clauses, total_tasks_params = _build_visible_tasks_where(
                tenant_id=tenant_id,
                user_id=user_id,
                status=None,
            )
            total_tasks_where_sql = " AND ".join(total_tasks_where_clauses)
            total_tasks_sql = (
                f"SELECT COUNT(*) AS total {base_from_sql} WHERE {total_tasks_where_sql}"
            )
            cur.execute(total_tasks_sql, total_tasks_params)
            total_tasks_row = cur.fetchone() or {"total": 0}
            total_tasks = int(total_tasks_row["total"])

            sort_sql = _SORT_BY_SQL[query.sort_by]
            sort_direction = "ASC" if query.sort_order == SortOrder.ASC else "DESC"

            rows_sql = f"""
                SELECT
                    wt.task_id,
                    wt.assignee_user_id,
                    wt.project_id,
                    wt.journey_id,
                    wt.step_id::text AS step_id,
                    wt.chat_id,
                    wt.phase_id,
                    wt.phase_name,
                    {_PROJECT_TITLE_SQL} AS project_name,
                    {_CLIENT_NAME_SQL} AS client_name,
                    {_STEP_NAME_SQL} AS step_name,
                    wt.due_date,
                    wt.message,
                    wt.task_type,
                    LOWER(wt.status) AS status,
                    wt.is_valid,
                    wt.assigned_at,
                    wt.completed_at,
                    COALESCE(wt.task_category, 'step') AS task_category,
                    wt.template_id
                {base_from_sql}
                WHERE {where_sql}
                ORDER BY {sort_sql} {sort_direction}, wt.assigned_at DESC
                LIMIT %s OFFSET %s
            """
            query_params = [*params, query.limit, query.offset]
            cur.execute(rows_sql, query_params)
            rows = cur.fetchall()

            tasks = [
                WorklistTaskResponse.model_validate(_serialize_task_row(row))
                for row in rows
            ]
            total_completed_task = sum(
                1 for task in tasks if task.task_status == WorklistTaskStatus.COMPLETED
            )
            total_pending_task = sum(
                1 for task in tasks if task.task_status == WorklistTaskStatus.PENDING
            )
            has_more = query.offset + len(tasks) < total

            return WorklistTaskListResponse(
                tasks=tasks,
                total=total,
                total_tasks=total_tasks,
                total_completed_task=total_completed_task,
                total_pending_task=total_pending_task,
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


def list_template_approver_worklist_tasks(
    *,
    tenant_id: str,
    approver_user_id: str,
    query: TemplateApproverWorklistQuery,
) -> TemplateApproverWorklistResponse:
    """Return template-approval rows for the logged-in approver.

    Fields are sourced as follows:
    - template_name, created_by, created_on, status from journey_template
    - source_type from journey
    - type and task_type from worklist_task
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            params: list[object] = [tenant_id, approver_user_id]
            where_clauses = [
                "wt.tenant_id = %s",
                "wt.is_deleted = FALSE",
                "wt.is_valid = TRUE",
                "wt.assignee_user_id = %s",
                "jt.template_id IS NOT NULL",
                """
                (
                    wt.template_id IS NOT NULL
                    OR COALESCE(wt.task_category, '') IN ('template_approval', 'disable_approval', 'template_removal')
                )
                """,
            ]

            if query.q:
                keyword = f"%{query.q.strip().lower()}%"
                where_clauses.append(
                    """
                    (
                        LOWER(COALESCE(jt.template_name, '')) LIKE %s
                        OR LOWER(COALESCE(NULLIF(source_j.source_type, ''), j.source_type, '')) LIKE %s
                        OR LOWER(COALESCE(wt.task_category, '')) LIKE %s
                        OR LOWER(COALESCE(jt.creator_name, '')) LIKE %s
                        OR LOWER(COALESCE(jt.status, '')) LIKE %s
                    )
                    """
                )
                params.extend([keyword, keyword, keyword, keyword, keyword])

            normalized_source_types = [
                value.strip().lower() for value in query.source_types if value.strip()
            ]
            if normalized_source_types:
                where_clauses.append(
                    "LOWER(COALESCE(NULLIF(source_j.source_type, ''), j.source_type, '')) = ANY(%s)"
                )
                params.append(normalized_source_types)

            normalized_types = [value.strip().lower() for value in query.types if value.strip()]
            if normalized_types:
                where_clauses.append("LOWER(COALESCE(wt.task_category, 'step')) = ANY(%s)")
                params.append(normalized_types)

            normalized_statuses = [
                value.strip().lower().replace(" ", "_")
                for value in query.statuses
                if value.strip()
            ]
            if normalized_statuses:
                where_clauses.append(
                    "REPLACE(LOWER(COALESCE(jt.status, '')), ' ', '_') = ANY(%s)"
                )
                params.append(normalized_statuses)

            where_sql = " AND ".join(where_clauses)
            sort_sql = _TEMPLATE_APPROVER_SORT_BY_SQL[query.sort_by]
            sort_order = "ASC" if query.sort_order == SortOrder.ASC else "DESC"

            count_sql = f"""
                SELECT COUNT(*) AS total
                FROM (
                    SELECT DISTINCT ON (COALESCE(wt.template_id::text, wt.task_id::text))
                        wt.task_id
                    FROM worklist_task wt
                    LEFT JOIN journey_template jt
                      ON jt.template_id = wt.template_id
                    LEFT JOIN journey j
                      ON j.journey_id = wt.journey_id
                    LEFT JOIN journey source_j
                      ON source_j.journey_id = jt.source_journey_id
                    WHERE {where_sql}
                    ORDER BY COALESCE(wt.template_id::text, wt.task_id::text), wt.assigned_at DESC
                ) AS deduped
            """
            cur.execute(count_sql, params)
            total = int((cur.fetchone() or {"total": 0})["total"])

            rows_sql = f"""
                SELECT
                    wt.task_id,
                    wt.template_id,
                    COALESCE(NULLIF(BTRIM(jt.template_name), ''), NULLIF(BTRIM(wt.step_name), ''), '') AS template_name,
                    COALESCE(NULLIF(source_j.source_type, ''), j.source_type) AS source_type,
                    COALESCE(wt.task_category, 'step') AS type,
                    jt.creator_id AS creator_id,
                    jt.creator_name AS created_by,
                    jt.created_at AS created_on,
                    jt.status,
                    jt.approver_comments,
                    jt.creator_comments,
                    wt.task_type
                FROM (
                    SELECT DISTINCT ON (COALESCE(wt.template_id::text, wt.task_id::text))
                        wt.task_id,
                        wt.template_id,
                        wt.step_name,
                        wt.journey_id,
                        wt.task_category,
                        wt.task_type,
                        wt.assigned_at
                    FROM worklist_task wt
                    LEFT JOIN journey_template jt
                      ON jt.template_id = wt.template_id
                    LEFT JOIN journey j
                      ON j.journey_id = wt.journey_id
                    LEFT JOIN journey source_j
                      ON source_j.journey_id = jt.source_journey_id
                    WHERE {where_sql}
                    ORDER BY COALESCE(wt.template_id::text, wt.task_id::text), wt.assigned_at DESC
                ) AS wt
                LEFT JOIN journey_template jt
                  ON jt.template_id = wt.template_id
                LEFT JOIN journey j
                  ON j.journey_id = wt.journey_id
                LEFT JOIN journey source_j
                  ON source_j.journey_id = jt.source_journey_id
                ORDER BY {sort_sql} {sort_order} NULLS LAST, wt.assigned_at DESC
                LIMIT %s OFFSET %s
            """
            cur.execute(rows_sql, [*params, query.limit, query.offset])
            rows = cur.fetchall()

            tasks = [
                TemplateApproverWorklistItemResponse.model_validate(
                    {
                        "task_id": row.get("task_id"),
                        "template_id": row.get("template_id"),
                        "template_name": row.get("template_name") or "",
                        "source_type": row.get("source_type"),
                        "type": row.get("type"),
                        "creator_id": row.get("creator_id"),
                        "created_by": row.get("created_by"),
                        "created_on": row.get("created_on"),
                        "status": row.get("status"),
                        "approver_comments": row.get("approver_comments"),
                        "creator_comments": row.get("creator_comments"),
                        "task_type": row.get("task_type"),
                    }
                )
                for row in rows
            ]

            return TemplateApproverWorklistResponse(
                tasks=tasks,
                total=total,
                limit=query.limit,
                offset=query.offset,
                has_more=query.offset + len(tasks) < total,
            )
    except Exception as e:
        logger.error(
            "Error listing template approver worklist tasks for tenant %s user %s: %s",
            tenant_id,
            approver_user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to list template approver worklist tasks",
            details=str(e),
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
            _soft_delete_invalid_tasks_for_user(
                cur,
                tenant_id=tenant_id,
                user_id=user_id,
            )
            conn.commit()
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
                SELECT DISTINCT {_PROJECT_TITLE_SQL} AS project_name
                {base_from_sql}
                WHERE {where_sql}
                AND {_PROJECT_TITLE_SQL} != ''
                ORDER BY project_name ASC
            """
            cur.execute(project_sql, params)
            project_rows = cur.fetchall()
            project_names = [row["project_name"] for row in project_rows]

            # Get unique client names (sorted alphabetically)
            client_sql = f"""
                SELECT DISTINCT {_CLIENT_NAME_SQL} AS client_name
                {base_from_sql}
                WHERE {where_sql}
                AND {_CLIENT_NAME_SQL} != ''
                ORDER BY client_name ASC
            """
            cur.execute(client_sql, params)
            client_rows = cur.fetchall()
            client_names = [row["client_name"] for row in client_rows]

            # Get unique task types in enum declaration order (Review, Approve, Provide Input).
            task_type_sql = f"""
                SELECT distinct_task_types.task_type
                FROM (
                    SELECT DISTINCT wt.task_type AS task_type
                    {base_from_sql}
                    WHERE {where_sql}
                ) AS distinct_task_types
                ORDER BY CASE distinct_task_types.task_type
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


def get_worklist_assignees(
    tenant_id: str,
    phase: str,
    step_id: str,
) -> list[WorklistAssigneeResponse]:
    """Return assignees for a worklist step filtered by phase id or phase name."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            rows = _fetch_assignee_rows(
                cur,
                tenant_id=tenant_id,
                phase=phase,
                step_id=step_id,
            )
            return [
                WorklistAssigneeResponse.model_validate(_serialize_assignee_row(row))
                for row in rows
            ]
    except Exception as e:
        logger.error(
            "Error fetching worklist assignees for tenant %s phase %s step %s: %s",
            tenant_id,
            phase,
            step_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch worklist assignees", details=str(e)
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


def update_worklist_task_chat_id(
    tenant_id: str,
    user_id: str,
    task_id: str,
    chat_id: str | None,
) -> WorklistTaskChatResponse:
    """Update chat_id for a worklist task owned by the current assignee."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            now = datetime.now(timezone.utc)
            cur.execute(
                """
                UPDATE worklist_task wt
                SET chat_id = %s,
                    updated_at = %s::timestamptz
                WHERE wt.task_id = %s
                  AND wt.tenant_id = %s
                  AND wt.assignee_user_id = %s
                  AND wt.is_deleted = FALSE
                  AND wt.is_valid = TRUE
                RETURNING wt.task_id, wt.chat_id
                """,
                [chat_id, now, task_id, tenant_id, user_id],
            )
            updated_row = cur.fetchone()
            if updated_row is None:
                raise NotFoundError(
                    message="Worklist task not found", resource="worklist_task"
                )

            conn.commit()
            return WorklistTaskChatResponse.model_validate(updated_row)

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
            "Error updating worklist task chat_id for tenant %s user %s task %s: %s",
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
                SET status = %s::text,
                    completed_at = CASE
                        WHEN %s::text = 'completed' THEN COALESCE(wt.completed_at, %s::timestamptz)
                        ELSE %s::timestamptz
                    END,
                    updated_at = %s::timestamptz
                WHERE wt.task_id = %s
                  AND wt.tenant_id = %s
                  AND wt.assignee_user_id = %s
                  AND wt.is_deleted = FALSE
                  AND wt.is_valid = TRUE
                  AND (%s::text IS NULL OR wt.status = %s::text)
                  AND wt.status != %s::text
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
                # No row updated — either already in target status (idempotent) or task not found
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


def create_worklist_tasks(
    tenant_id: str,
    request: WorklistBatchCreateRequest,
) -> list[WorklistTaskResponse]:
    """Create/update/delete assignee tasks for a step and return the latest task list."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            existing_rows = _fetch_task_rows_for_step_phase(
                cur,
                tenant_id=tenant_id,
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
            )

            existing_by_task_id = {
                str(row["task_id"]): row
                for row in existing_rows
            }
            now = datetime.now(timezone.utc)

            needs_insert = any(assignee.task_id is None for assignee in request.assignees)

            project_row: dict[str, object] | None = None
            if not existing_rows and needs_insert:
                project_row = _validate_project(cur, tenant_id, str(request.project_id))
                _validate_journey(cur, str(request.journey_id), str(request.project_id))

            for assignee in request.assignees:
                _validate_assignee(cur, assignee.user_id)
                task_status = (
                    WorklistTaskStatus.COMPLETED.value
                    if assignee.completed
                    else WorklistTaskStatus.PENDING.value
                )

                if assignee.task_id is not None:
                    existing_row = existing_by_task_id.get(str(assignee.task_id))
                    if existing_row is None:
                        raise NotFoundError(
                            message="Worklist task not found for assignee update",
                            resource="worklist_task",
                        )

                    cur.execute(
                        """
                        UPDATE worklist_task wt
                        SET assignee_user_id = %s,
                            task_type = %s,
                            status = %s,
                            is_valid = %s,
                            due_date = %s,
                            message = %s,
                            completed_at = %s,
                            updated_at = %s
                        WHERE wt.task_id = %s
                          AND wt.tenant_id = %s
                          AND wt.is_deleted = FALSE
                        RETURNING wt.task_id
                        """,
                        [
                            assignee.user_id,
                            assignee.task_type.value,
                            task_status,
                            assignee.status != "inactive",
                            assignee.due_date,
                            assignee.message,
                            assignee.completed_at if assignee.completed else None,
                            now,
                            str(assignee.task_id),
                            tenant_id,
                        ],
                    )
                    updated_row = cur.fetchone()
                    if updated_row is None:
                        raise NotFoundError(
                            message="Worklist task not found for assignee update",
                            resource="worklist_task",
                        )
                    continue

                if existing_rows:
                    seed_row = existing_rows[0]
                    project_id = str(seed_row["project_id"])
                    journey_id = str(seed_row["journey_id"])
                    chat_id = (
                        str(seed_row["chat_id"]) if seed_row.get("chat_id") else None
                    )
                    phase_id = str(seed_row["phase_id"]) if seed_row.get("phase_id") else request.phase.phase_id
                    phase_name = str(seed_row["phase_name"]) if seed_row.get("phase_name") else request.phase.phase_name
                    project_name = str(seed_row["project_name"])
                    client_name = seed_row.get("client_name")
                    step_name = str(seed_row["step_name"])
                else:
                    project_id = str(request.project_id)
                    journey_id = str(request.journey_id)
                    chat_id = str(request.chat_id) if request.chat_id else None
                    phase_id = request.phase.phase_id
                    phase_name = request.phase.phase_name
                    project_name = str(project_row["project_name"])
                    client_name = project_row["client_name"]
                    step_name = request.step_name

                _insert_worklist_task(
                    cur,
                    tenant_id=tenant_id,
                    assignee_user_id=assignee.user_id,
                    project_id=project_id,
                    journey_id=journey_id,
                    step_id=request.step_id,
                    chat_id=chat_id,
                    phase_id=phase_id,
                    phase_name=phase_name,
                    project_name=project_name,
                    client_name=client_name,
                    step_name=step_name,
                    task_type=assignee.task_type,
                    task_status=task_status,
                    due_date=assignee.due_date,
                    message=assignee.message,
                    completed_at=assignee.completed_at if assignee.completed else None,
                    is_valid=assignee.status != "inactive",
                    assigned_at=now,
                )

            incoming_task_ids = {
                str(assignee.task_id)
                for assignee in request.assignees
                if assignee.task_id is not None
            }
            if existing_rows:
                existing_task_ids = set(existing_by_task_id.keys())
                delete_task_ids = existing_task_ids - incoming_task_ids
                for task_id in delete_task_ids:
                    cur.execute(
                        """
                        UPDATE worklist_task wt
                        SET is_deleted = TRUE,
                            deleted_at = %s,
                            updated_at = %s
                        WHERE wt.task_id = %s
                          AND wt.tenant_id = %s
                          AND wt.is_deleted = FALSE
                        """,
                        [now, now, task_id, tenant_id],
                    )

            final_rows = _fetch_task_rows_for_step_phase(
                cur,
                tenant_id=tenant_id,
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
            )

            conn.commit()
            return [
                WorklistTaskResponse.model_validate(_serialize_task_row(row))
                for row in final_rows
            ]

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
            "Error creating worklist tasks for tenant %s project %s: %s",
            tenant_id,
            request.project_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create worklist tasks", details=str(e)
        ) from e
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()
