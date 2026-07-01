import contextlib
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.rows import dict_row

from app.api.exceptions import DatabaseError, NotFoundError
from app.core.security import extract_tenant_and_user, extract_tenant_user_and_info
from app.db.postgres import get_connection
from app.models.worklist import (
    SortOrder,
    TemplateApproverSortField,
    TemplateApproverWorklistQuery,
    TemplateApproverWorklistResponse,
    WorklistAssigneeResponse,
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
    parse_worklist_task_type,
    BaseModel,
    ConfigDict,
)
from app.services.worklist_service import (
    complete_worklist_task,
    create_worklist_tasks,
    get_worklist_task_notification_context,
    get_worklist_assignees,
    get_worklist_filters,
    list_template_approver_worklist_tasks,
    list_worklist_tasks,
    reopen_worklist_task,
    update_worklist_task_chat_id,
)
from app.helpers import event_helper
from app.helpers.notification_helper import fire_task_assigned, fire_task_unassigned
from app.services.audit_service import emit_audit_event

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)
router = APIRouter()


def _get_all_task_ids_for_step(
    *,
    tenant_id: str,
    step_id: str,
    phase_id: str,
    phase_name: str,
) -> list[str]:
    """Fetch all non-deleted task IDs for a given step and phase."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cursor:
            cursor.execute(
                """
                SELECT wt.task_id::text AS task_id
                FROM worklist_task wt
                WHERE wt.tenant_id = %s
                  AND wt.is_deleted = FALSE
                  AND wt.step_id = %s
                  AND (
                      wt.phase_id = %s
                      OR LOWER(COALESCE(wt.phase_name, '')) = LOWER(%s)
                  )
                """,
                (tenant_id, step_id, phase_id, phase_name),
            )
            rows = cursor.fetchall()
        return [str(row.get("task_id")) for row in rows if row.get("task_id")]
    except Exception as e:
        logger.error("Failed to get task IDs for step: %s", e, exc_info=True)
        return []
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


@router.get("/tasks/template-approvals", response_model=TemplateApproverWorklistResponse)
async def get_template_approver_worklist_tasks(
    q: str | None = Query(default=None, max_length=255),
    source_types: list[str] | None = Query(default=None),
    types: list[str] | None = Query(default=None),
    statuses: list[str] | None = Query(default=None),
    sort_by: TemplateApproverSortField = Query(default=TemplateApproverSortField.CREATED_ON),
    sort_order: SortOrder = Query(default=SortOrder.DESC),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return template approval rows for the authenticated approver.

    Data mapping:
    - template_name, created_by, created_on, status from journey_template
    - source_type from journey
    - type and task_type from worklist_task
    """
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        query = TemplateApproverWorklistQuery(
            q=q,
            source_types=source_types or [],
            types=types or [],
            statuses=statuses or [],
            sort_by=sort_by,
            sort_order=sort_order,
            limit=limit,
            offset=offset,
        )
        return list_template_approver_worklist_tasks(
            tenant_id=tenant_id,
            approver_user_id=str(user_id),
            query=query,
        )
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while listing template approver tasks: %s",
            e.details,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load template approval tasks. Please try again.",
        ) from e

@router.get("/tasks", response_model=WorklistTaskListResponse)
async def get_worklist_tasks(
    q: str | None = Query(default=None, max_length=255),
    project_ids: list[str] | None = Query(default=None, alias="project_titles"),
    clients: list[str] | None = Query(default=None),
    task_types: list[str] | None = Query(default=None),
    status_filter: WorklistTaskStatus | None = Query(default=None, alias="status"),
    sort_by: WorklistSortField = Query(default=WorklistSortField.ASSIGNED_AT),
    sort_order: SortOrder = Query(default=SortOrder.DESC),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return valid worklist tasks for the authenticated user."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        normalized_task_types: list[WorklistTaskType] = []
        if task_types:
            for raw_task_type in task_types:
                for token in raw_task_type.split(","):
                    trimmed = token.strip()
                    if not trimmed:
                        continue
                    try:
                        normalized_task_types.append(parse_worklist_task_type(trimmed))
                    except ValueError as e:
                        raise HTTPException(
                            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                            detail=(
                                "Invalid task_types value. "
                                "Allowed values: Review, Approve, Provide Input"
                            ),
                        ) from e

        query = WorklistTaskListQuery(
            q=q,
            project_ids=project_ids or [],
            clients=clients or [],
            task_types=normalized_task_types,
            status=status_filter,
            sort_by=sort_by,
            sort_order=sort_order,
            limit=limit,
            offset=offset,
        )

        return list_worklist_tasks(
            tenant_id=tenant_id,
            user_id=str(user_id),
            query=query,
        )

    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while listing worklist tasks: %s", e.details, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load tasks. Please try again.",
        ) from e


@router.post("/tasks", response_model=list[WorklistTaskResponse], status_code=status.HTTP_201_CREATED)
async def create_worklists_handler(
    request: WorklistBatchCreateRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Create one worklist entry per assignee and return the created tasks."""
    tenant_id = ""
    actor_user_id = ""
    actor_name = ""
    try:
        tenant_id, actor_user_id, actor_name = extract_tenant_user_and_info(credentials)

        # Fetch ALL existing task IDs for this step (not just those in the request)
        all_existing_task_ids = _get_all_task_ids_for_step(
            tenant_id=tenant_id,
            step_id=request.step_id,
            phase_id=request.phase.phase_id,
            phase_name=request.phase.phase_name,
        )
        
        # Get context for all existing tasks to detect removals
        existing_task_context = get_worklist_task_notification_context(
            tenant_id=tenant_id,
            task_ids=all_existing_task_ids,
        )

        previous_step_name = next(
            (
                str(ctx.get("step_name") or "").strip()
                for ctx in existing_task_context.values()
                if str(ctx.get("step_name") or "").strip()
            ),
            "",
        )
        incoming_step_name = str(request.step_name or "").strip()
        should_emit_overview_update = (
            bool(previous_step_name)
            and bool(incoming_step_name)
            and previous_step_name != incoming_step_name
        )

        result = create_worklist_tasks(tenant_id=tenant_id, request=request)

        if should_emit_overview_update:
            _step_id_overview = request.step_id or ""
            _journey_id_overview = next(
                (
                    str(ctx.get("journey_id") or "").strip()
                    for ctx in existing_task_context.values()
                    if str(ctx.get("journey_id") or "").strip()
                ),
                str(request.journey_id or ""),
            )
            _project_id_overview = next(
                (
                    str(ctx.get("project_id") or "").strip()
                    for ctx in existing_task_context.values()
                    if str(ctx.get("project_id") or "").strip()
                ),
                str(request.project_id or ""),
            )
            emit_audit_event(
                event_type="journey_step.updated",
                resource_type="step",
                resource_id=_step_id_overview,
                tenant_id=tenant_id,
                user_id=str(actor_user_id),
                project_id=_project_id_overview or None,
                journey_id=_journey_id_overview or None,
                step_id=_step_id_overview or None,
                event_data={
                    "section": "overview",
                    "summary": f"Updated step name to \"{incoming_step_name}\"",
                    "message": f"Updated step name to \"{incoming_step_name}\"",
                    "fields_audited": {
                        "step_name": incoming_step_name,
                        "changed_fields": ["title"],
                        "changes": {
                            "title": {
                                "old": previous_step_name,
                                "new": incoming_step_name,
                            }
                        },
                    },
                },
            )

        def _read_task_field(task: object, field: str, default: object = None) -> object:
            if isinstance(task, dict):
                return task.get(field, default)
            return getattr(task, field, default)

        def _normalize_task_status(value: object) -> str:
            if isinstance(value, WorklistTaskStatus):
                return value.value
            normalized = str(value or "").strip().lower().replace(" ", "_")
            if normalized == WorklistTaskStatus.COMPLETED.value:
                return WorklistTaskStatus.COMPLETED.value
            if normalized == WorklistTaskStatus.IN_PROGRESS.value:
                return WorklistTaskStatus.IN_PROGRESS.value
            return WorklistTaskStatus.PENDING.value

        def _extract_phase(task: object) -> tuple[str, str]:
            phase = _read_task_field(task, "phase")
            if isinstance(phase, dict):
                return (
                    str(phase.get("phase_id") or ""),
                    str(phase.get("phase_name") or ""),
                )
            if phase is not None:
                return (
                    str(getattr(phase, "phase_id", "") or ""),
                    str(getattr(phase, "phase_name", "") or ""),
                )
            return "", ""

        request_task_ids = {
            str(assignee.task_id)
            for assignee in request.assignees
            if assignee.task_id is not None
        }
        persisted_by_task_id: dict[str, dict[str, str]] = {}
        persisted_new_assignments: list[dict[str, str]] = []
        for task in result:
            task_id = str(_read_task_field(task, "task_id") or "")
            phase_id, phase_name = _extract_phase(task)
            task_type_value = _read_task_field(task, "task_type")
            task_type = str(getattr(task_type_value, "value", task_type_value) or "")
            task_meta = {
                "task_id": task_id,
                "assignee_user_id": str(_read_task_field(task, "user_id") or ""),
                "task_type": task_type,
                "project_id": str(_read_task_field(task, "project_id") or ""),
                "project_name": str(_read_task_field(task, "project_name") or ""),
                "journey_id": str(_read_task_field(task, "journey_id") or ""),
                "chat_id": str(_read_task_field(task, "chat_id") or ""),
                "step_id": str(_read_task_field(task, "step_id") or ""),
                "step_name": str(_read_task_field(task, "step_name") or ""),
                "phase_id": phase_id,
                "phase_name": phase_name,
                "task_status": _normalize_task_status(_read_task_field(task, "task_status")),
            }
            if task_id:
                persisted_by_task_id[task_id] = task_meta
                if task_id not in request_task_ids:
                    persisted_new_assignments.append(task_meta)

        # Fire task_assigned notifications for newly created assignments (task_id was None)
        newly_assigned = [
            assignee
            for assignee in request.assignees
            if assignee.task_id is None
        ]
        if newly_assigned:
            for assignee in newly_assigned:
                matching_index = next(
                    (
                        idx
                        for idx, item in enumerate(persisted_new_assignments)
                        if item.get("assignee_user_id") == assignee.user_id
                        and item.get("task_type", "").strip().lower()
                        == assignee.task_type.value.strip().lower()
                    ),
                    None,
                )
                persisted_meta = (
                    persisted_new_assignments.pop(matching_index)
                    if matching_index is not None
                    else {}
                )

                project_id = persisted_meta.get("project_id") or str(request.project_id)
                project_name = (
                    persisted_meta.get("project_name")
                    or request.project_name
                    or project_id
                )
                fire_task_assigned(
                    tenant_id=tenant_id,
                    project_id=project_id,
                    project_name=project_name,
                    journey_id=persisted_meta.get("journey_id") or str(request.journey_id),
                    phase_id=persisted_meta.get("phase_id") or request.phase.phase_id,
                    phase_name=persisted_meta.get("phase_name") or request.phase.phase_name,
                    step_id=persisted_meta.get("step_id") or request.step_id,
                    step_name=persisted_meta.get("step_name") or request.step_name,
                    task_id=persisted_meta.get("task_id") or "",
                    chat_id=persisted_meta.get("chat_id") or str(request.chat_id or ""),
                    task_status=persisted_meta.get("task_status") or WorklistTaskStatus.PENDING.value,
                    task_type=assignee.task_type.value,
                    assigned_user_id=assignee.user_id,
                    actor_id=str(actor_user_id),
                    actor_name=actor_name,
                    access_token=credentials.credentials if credentials else None,
                )
                event_helper.fire_task_assigned(
                    tenant_id=tenant_id,
                    project_id=project_id,
                    project_name=project_name,
                    journey_id=persisted_meta.get("journey_id") or str(request.journey_id),
                    phase_id=persisted_meta.get("phase_id") or request.phase.phase_id,
                    phase_name=persisted_meta.get("phase_name") or request.phase.phase_name,
                    step_id=persisted_meta.get("step_id") or request.step_id,
                    step_name=persisted_meta.get("step_name") or request.step_name,
                    task_id=persisted_meta.get("task_id") or "",
                    chat_id=persisted_meta.get("chat_id") or str(request.chat_id or ""),
                    task_status=persisted_meta.get("task_status") or WorklistTaskStatus.PENDING.value,
                    task_type=assignee.task_type.value,
                    assigned_user_id=assignee.user_id,
                    actor_id=str(actor_user_id),
                    actor_name=actor_name,
                    access_token=credentials.credentials if credentials else None,
                )
                _step_id_audit = persisted_meta.get("step_id") or request.step_id or ""
                _step_name_audit = persisted_meta.get("step_name") or request.step_name or _step_id_audit
                _journey_id_audit = persisted_meta.get("journey_id") or str(request.journey_id or "")
                _project_id_audit = persisted_meta.get("project_id") or str(request.project_id or "")
                emit_audit_event(
                    event_type="journey_step.team_member.added",
                    resource_type="step",
                    resource_id=_step_id_audit,
                    tenant_id=tenant_id,
                    user_id=str(actor_user_id),
                    project_id=_project_id_audit or None,
                    journey_id=_journey_id_audit or None,
                    step_id=_step_id_audit or None,
                    event_data={
                        "section": "team_member",
                        "summary": f"Team member assigned to step \"{ _step_name_audit}\"",
                        "message": f"Team member assigned to step \"{ _step_name_audit}\"",
                        "fields_audited": {
                            "step_name": _step_name_audit,
                            "assigned_user_id": assignee.user_id,
                            "task_type": assignee.task_type.value,
                            "task_id": persisted_meta.get("task_id") or "",
                        },
                    },
                )
                event_helper.fire_journey_step_team_member_added(
                    tenant_id=tenant_id,
                    project_id=_project_id_audit,
                    project_name=project_name,
                    journey_id=_journey_id_audit,
                    phase_id=persisted_meta.get("phase_id") or request.phase.phase_id,
                    phase_name=persisted_meta.get("phase_name") or request.phase.phase_name,
                    step_id=_step_id_audit,
                    step_name=_step_name_audit,
                    added_user_id=assignee.user_id,
                    added_user_name=assignee.user_id,
                    actor_id=str(actor_user_id),
                    actor_name=actor_name,
                    access_token=credentials.credentials if credentials else None,
                )

        # Edge case: when task_type changes for an existing task, treat it as a new assignment.
        for assignee in request.assignees:
            if assignee.task_id is None:
                continue

            previous_context = existing_task_context.get(str(assignee.task_id))
            if not previous_context:
                continue

            if previous_context["task_type"] == assignee.task_type.value:
                continue

            persisted_meta = persisted_by_task_id.get(str(assignee.task_id), {})
            _project_id = (
                persisted_meta.get("project_id")
                or previous_context.get("project_id")
                or str(request.project_id)
            )
            _project_name = (
                persisted_meta.get("project_name")
                or request.project_name
                or previous_context.get("project_name")
                or _project_id
            )
            _step_name = (
                persisted_meta.get("step_name")
                or previous_context.get("step_name")
                or request.step_name
            )

            fire_task_assigned(
                tenant_id=tenant_id,
                project_id=_project_id,
                project_name=_project_name,
                journey_id=(
                    persisted_meta.get("journey_id")
                    or previous_context.get("journey_id")
                    or str(request.journey_id)
                ),
                phase_id=(
                    persisted_meta.get("phase_id")
                    or previous_context.get("phase_id")
                    or request.phase.phase_id
                ),
                phase_name=(
                    persisted_meta.get("phase_name")
                    or previous_context.get("phase_name")
                    or request.phase.phase_name
                ),
                step_id=(
                    persisted_meta.get("step_id")
                    or previous_context.get("step_id")
                    or request.step_id
                ),
                step_name=_step_name,
                task_id=persisted_meta.get("task_id") or str(assignee.task_id),
                chat_id=(
                    persisted_meta.get("chat_id")
                    or previous_context.get("chat_id")
                    or str(request.chat_id or "")
                ),
                task_status=(
                    persisted_meta.get("task_status")
                    or previous_context.get("task_status")
                    or WorklistTaskStatus.PENDING.value
                ),
                task_type=assignee.task_type.value,
                assigned_user_id=assignee.user_id,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_task_assigned(
                tenant_id=tenant_id,
                project_id=_project_id,
                project_name=_project_name,
                journey_id=(
                    persisted_meta.get("journey_id")
                    or previous_context.get("journey_id")
                    or str(request.journey_id)
                ),
                phase_id=(
                    persisted_meta.get("phase_id")
                    or previous_context.get("phase_id")
                    or request.phase.phase_id
                ),
                phase_name=(
                    persisted_meta.get("phase_name")
                    or previous_context.get("phase_name")
                    or request.phase.phase_name
                ),
                step_id=(
                    persisted_meta.get("step_id")
                    or previous_context.get("step_id")
                    or request.step_id
                ),
                step_name=_step_name,
                task_id=persisted_meta.get("task_id") or str(assignee.task_id),
                chat_id=(
                    persisted_meta.get("chat_id")
                    or previous_context.get("chat_id")
                    or str(request.chat_id or "")
                ),
                task_status=(
                    persisted_meta.get("task_status")
                    or previous_context.get("task_status")
                    or WorklistTaskStatus.PENDING.value
                ),
                task_type=assignee.task_type.value,
                assigned_user_id=assignee.user_id,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                access_token=credentials.credentials if credentials else None,
            )
            _step_id_role = (
                persisted_meta.get("step_id")
                or previous_context.get("step_id")
                or request.step_id
                or ""
            )
            _journey_id_role = (
                persisted_meta.get("journey_id")
                or previous_context.get("journey_id")
                or str(request.journey_id or "")
            )
            _project_id_role = persisted_meta.get("project_id") or previous_context.get("project_id") or str(request.project_id or "")
            old_role = previous_context["task_type"]
            new_role = assignee.task_type.value
            emit_audit_event(
                event_type="journey_step.team_member.role_changed",
                resource_type="step",
                resource_id=_step_id_role,
                tenant_id=tenant_id,
                user_id=str(actor_user_id),
                project_id=_project_id_role or None,
                journey_id=_journey_id_role or None,
                step_id=_step_id_role or None,
                event_data={
                    "section": "team_member",
                    "summary": f"Team member role changed from \"{old_role}\" to \"{new_role}\" on step \"{_step_name}\"",
                    "message": f"Team member role changed from \"{old_role}\" to \"{new_role}\" on step \"{_step_name}\"",
                    "fields_audited": {
                        "step_name": _step_name,
                        "assigned_user_id": assignee.user_id,
                        "old_role": old_role,
                        "new_role": new_role,
                        "task_id": persisted_meta.get("task_id") or str(assignee.task_id),
                    },
                },
            )

        # Fire task_unassigned notifications for tasks that were soft-deleted.
        # Any task ID that existed before the call but is absent from the request was removed.
        incoming_task_ids = {
            str(assignee.task_id)
            for assignee in request.assignees
            if assignee.task_id is not None
        }
        for removed_task_id, ctx in existing_task_context.items():
            if removed_task_id in incoming_task_ids:
                continue
            fire_task_unassigned(
                tenant_id=tenant_id,
                project_id=ctx.get("project_id") or str(request.project_id),
                project_name=(
                    request.project_name
                    or ctx.get("project_name")
                    or str(request.project_id)
                ),
                journey_id=ctx.get("journey_id") or str(request.journey_id),
                phase_id=ctx.get("phase_id") or request.phase.phase_id,
                phase_name=ctx.get("phase_name") or request.phase.phase_name,
                step_id=ctx.get("step_id") or request.step_id,
                step_name=ctx.get("step_name") or request.step_name,
                task_id=removed_task_id,
                chat_id=ctx.get("chat_id") or str(request.chat_id or ""),
                task_status=ctx.get("task_status") or WorklistTaskStatus.PENDING.value,
                task_type=ctx["task_type"],
                unassigned_user_id=ctx["assignee_user_id"],
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_task_unassigned(
                tenant_id=tenant_id,
                project_id=ctx.get("project_id") or str(request.project_id),
                project_name=(
                    request.project_name
                    or ctx.get("project_name")
                    or str(request.project_id)
                ),
                journey_id=ctx.get("journey_id") or str(request.journey_id),
                phase_id=ctx.get("phase_id") or request.phase.phase_id,
                phase_name=ctx.get("phase_name") or request.phase.phase_name,
                step_id=ctx.get("step_id") or request.step_id,
                step_name=ctx.get("step_name") or request.step_name,
                task_id=removed_task_id,
                chat_id=ctx.get("chat_id") or str(request.chat_id or ""),
                task_status=ctx.get("task_status") or WorklistTaskStatus.PENDING.value,
                task_type=ctx["task_type"],
                unassigned_user_id=ctx["assignee_user_id"],
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                access_token=credentials.credentials if credentials else None,
            )
            _step_id_rm = ctx.get("step_id") or request.step_id or ""
            _step_name_rm = ctx.get("step_name") or request.step_name or _step_id_rm
            _journey_id_rm = ctx.get("journey_id") or str(request.journey_id or "")
            _project_id_rm = ctx.get("project_id") or str(request.project_id or "")
            emit_audit_event(
                event_type="journey_step.team_member.removed",
                resource_type="step",
                resource_id=_step_id_rm,
                tenant_id=tenant_id,
                user_id=str(actor_user_id),
                project_id=_project_id_rm or None,
                journey_id=_journey_id_rm or None,
                step_id=_step_id_rm or None,
                event_data={
                    "section": "team_member",
                    "summary": f"Team member removed from step \"{_step_name_rm}\"",
                    "message": f"Team member removed from step \"{_step_name_rm}\"",
                    "fields_audited": {
                        "step_name": _step_name_rm,
                        "removed_user_id": ctx["assignee_user_id"],
                        "task_type": ctx["task_type"],
                        "task_id": removed_task_id,
                    },
                },
            )
            event_helper.fire_journey_step_team_member_removed(
                tenant_id=tenant_id,
                project_id=_project_id_rm,
                project_name=request.project_name or ctx.get("project_name") or _project_id_rm,
                journey_id=_journey_id_rm,
                phase_id=ctx.get("phase_id") or request.phase.phase_id,
                phase_name=ctx.get("phase_name") or request.phase.phase_name,
                step_id=_step_id_rm,
                step_name=_step_name_rm,
                removed_user_id=ctx["assignee_user_id"],
                removed_user_name=ctx["assignee_user_id"],
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                access_token=credentials.credentials if credentials else None,
            )

        return result
    except NotFoundError as e:
        for failed_assignee in request.assignees:
            event_helper.fire_task_assign_failed(
                tenant_id=tenant_id,
                project_id=str(request.project_id),
                project_name=request.project_name or str(request.project_id),
                journey_id=str(request.journey_id),
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
                step_name=request.step_name,
                task_id=str(failed_assignee.task_id or ""),
                task_type=failed_assignee.task_type.value,
                target_user_id=failed_assignee.user_id,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                error_message=e.message,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_journey_step_creation_failed(
                tenant_id=tenant_id,
                project_id=str(request.project_id),
                project_name=request.project_name or str(request.project_id),
                journey_id=str(request.journey_id),
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
                step_name=request.step_name,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                error_message=e.message,
                access_token=credentials.credentials if credentials else None,
            )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=e.message
        ) from e
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while creating worklists: %s", e.details, exc_info=True
        )
        for failed_assignee in request.assignees:
            event_helper.fire_task_assign_failed(
                tenant_id=tenant_id,
                project_id=str(request.project_id),
                project_name=request.project_name or str(request.project_id),
                journey_id=str(request.journey_id),
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
                step_name=request.step_name,
                task_id=str(failed_assignee.task_id or ""),
                task_type=failed_assignee.task_type.value,
                target_user_id=failed_assignee.user_id,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                error_message=e.message,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_journey_step_creation_failed(
                tenant_id=tenant_id,
                project_id=str(request.project_id),
                project_name=request.project_name or str(request.project_id),
                journey_id=str(request.journey_id),
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
                step_name=request.step_name,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                error_message=e.message,
                access_token=credentials.credentials if credentials else None,
            )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create worklists. Please try again.",
        ) from e
    except Exception as e:
        logger.error(
            "Unexpected error while creating worklists: %s", e, exc_info=True
        )
        for failed_assignee in request.assignees:
            event_helper.fire_task_assign_failed(
                tenant_id=tenant_id,
                project_id=str(request.project_id),
                project_name=request.project_name or str(request.project_id),
                journey_id=str(request.journey_id),
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
                step_name=request.step_name,
                task_id=str(failed_assignee.task_id or ""),
                task_type=failed_assignee.task_type.value,
                target_user_id=failed_assignee.user_id,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                error_message=str(e),
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_journey_step_creation_failed(
                tenant_id=tenant_id,
                project_id=str(request.project_id),
                project_name=request.project_name or str(request.project_id),
                journey_id=str(request.journey_id),
                phase_id=request.phase.phase_id,
                phase_name=request.phase.phase_name,
                step_id=request.step_id,
                step_name=request.step_name,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
                error_message=str(e),
                access_token=credentials.credentials if credentials else None,
            )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create worklists. Please try again.",
        ) from e


@router.get("/assignee", response_model=list[WorklistAssigneeResponse])
async def get_worklist_assignees_handler(
    phase: str = Query(..., min_length=1, max_length=255),
    step_id: str = Query(..., min_length=1, max_length=255),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return assignee rows for a specific phase and step_id."""
    try:
        tenant_id, _ = extract_tenant_and_user(credentials)
        return get_worklist_assignees(
            tenant_id=tenant_id,
            phase=phase.strip(),
            step_id=step_id.strip(),
        )
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while fetching worklist assignees: %s",
            e.details,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load worklist assignees. Please try again.",
        ) from e
    except Exception as e:
        logger.error(
            "Unexpected error while fetching worklist assignees: %s",
            e,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load worklist assignees. Please try again.",
        ) from e


@router.get("/filters", response_model=WorklistFiltersResponse)
async def get_worklist_filters_endpoint(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return unique project names, client names, and task types for the authenticated user's tasks."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        return get_worklist_filters(
            tenant_id=tenant_id,
            user_id=str(user_id),
        )

    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while fetching worklist filters: %s",
            e.details,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load filters. Please try again.",
        ) from e
    except Exception as e:
        logger.error(
            "Unexpected error while fetching worklist filters: %s", e, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load filters. Please try again.",
        ) from e



class TaskUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    task_status: WorklistTaskStatus | None = None
    chat_id: UUID | None = None


@router.patch(
    "/tasks/{task_id}",
    response_model=WorklistTaskStatusResponse | WorklistTaskChatResponse,
)
async def update_worklist_task(
    task_id: UUID,
    payload: TaskUpdateRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Update a single worklist task's status or chat_id for the authenticated assignee."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        has_task_status = payload.task_status is not None
        has_chat_id = payload.chat_id is not None

        if has_task_status == has_chat_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Payload must include exactly one of: 'task_status' or 'chat_id'",
            )

        if has_chat_id:
            return update_worklist_task_chat_id(
                tenant_id=tenant_id,
                user_id=str(user_id),
                task_id=str(task_id),
                chat_id=str(payload.chat_id),
            )

        if payload.task_status == WorklistTaskStatus.COMPLETED:
            return complete_worklist_task(
                tenant_id=tenant_id, user_id=str(user_id), task_id=str(task_id)
            )

        if payload.task_status == WorklistTaskStatus.PENDING:
            return reopen_worklist_task(
                tenant_id=tenant_id, user_id=str(user_id), task_id=str(task_id)
            )

        # For other statuses, return 422
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported task_status. Allowed: 'completed', 'pending'",
        )

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=e.message
        ) from e
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while updating worklist task status: %s", e.details, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update worklist task. Please try again.",
        ) from e
    except Exception as e:
        logger.error(
            "Unexpected error while updating worklist task status: %s", e, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update worklist task. Please try again.",
        ) from e
