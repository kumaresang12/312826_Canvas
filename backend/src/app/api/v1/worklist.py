import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError, NotFoundError
from app.core.security import extract_tenant_and_user, extract_tenant_user_and_info
from app.models.worklist import (
    SortOrder,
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
    list_worklist_tasks,
    reopen_worklist_task,
    update_worklist_task_chat_id,
)
from app.helpers.notification_helper import fire_task_assigned, fire_task_unassigned

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)
router = APIRouter()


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
    try:
        tenant_id, actor_user_id, actor_name = extract_tenant_user_and_info(credentials)

        existing_task_ids = [
            str(assignee.task_id)
            for assignee in request.assignees
            if assignee.task_id is not None
        ]
        existing_task_context = get_worklist_task_notification_context(
            tenant_id=tenant_id,
            task_ids=existing_task_ids,
        )

        result = create_worklist_tasks(tenant_id=tenant_id, request=request)

        # Fire task_assigned notifications for newly created assignments (task_id was None)
        newly_assigned = [
            assignee
            for assignee in request.assignees
            if assignee.task_id is None
        ]
        if newly_assigned:
            _project_name = (
                request.project_name
                or str(request.project_id)
            )
            for assignee in newly_assigned:
                fire_task_assigned(
                    tenant_id=tenant_id,
                    project_id=str(request.project_id),
                    project_name=_project_name,
                    phase_id=request.phase.phase_id,
                    phase_name=request.phase.phase_name,
                    step_id=request.step_id,
                    step_name=request.step_name,
                    task_type=assignee.task_type.value,
                    assigned_user_id=assignee.user_id,
                    actor_id=str(actor_user_id),
                    actor_name=actor_name,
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

            _project_id = previous_context.get("project_id") or str(request.project_id)
            _project_name = (
                request.project_name
                or previous_context.get("project_name")
                or _project_id
            )
            _step_name = previous_context.get("step_name") or request.step_name

            fire_task_assigned(
                tenant_id=tenant_id,
                project_id=_project_id,
                project_name=_project_name,
                phase_id=previous_context.get("phase_id") or request.phase.phase_id,
                phase_name=previous_context.get("phase_name") or request.phase.phase_name,
                step_id=previous_context.get("step_id") or request.step_id,
                step_name=_step_name,
                task_type=assignee.task_type.value,
                assigned_user_id=assignee.user_id,
                actor_id=str(actor_user_id),
                actor_name=actor_name,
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
                phase_id=ctx.get("phase_id") or request.phase.phase_id,
                phase_name=ctx.get("phase_name") or request.phase.phase_name,
                step_id=ctx.get("step_id") or request.step_id,
                step_name=ctx.get("step_name") or request.step_name,
                task_type=ctx["task_type"],
                unassigned_user_id=ctx["assignee_user_id"],
                actor_id=str(actor_user_id),
                actor_name=actor_name,
            )

        return result
    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=e.message
        ) from e
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while creating worklists: %s", e.details, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create worklists. Please try again.",
        ) from e
    except Exception as e:
        logger.error(
            "Unexpected error while creating worklists: %s", e, exc_info=True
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
