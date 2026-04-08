import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError, NotFoundError
from app.core.security import extract_tenant_and_user
from app.models.worklist import (
    SortOrder,
    WorklistAssigneeResponse,
    WorklistBatchCreateRequest,
    WorklistFiltersResponse,
    WorklistSortField,
    WorklistTaskListQuery,
    WorklistTaskListResponse,
    WorklistTaskResponse,
    WorklistTaskStatus,
    WorklistTaskStatusResponse,
    WorklistTaskType,
    parse_worklist_task_type,
    WorklistTaskStatus,
    WorklistTaskStatusResponse,
    BaseModel,
    ConfigDict,
    Field,
)
from app.services.worklist_service import (
    complete_worklist_task,
    create_worklist_tasks,
    get_worklist_assignees,
    get_worklist_filters,
    list_worklist_tasks,
    reopen_worklist_task,
)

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
        tenant_id, _ = extract_tenant_and_user(credentials)
        return create_worklist_tasks(tenant_id=tenant_id, request=request)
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



@router.patch("/tasks/{task_id}/complete", response_model=WorklistTaskStatusResponse)
async def complete_worklist_task_handler(
    task_id: UUID,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Mark a worklist task as completed for the authenticated assignee."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        return complete_worklist_task(
            tenant_id=tenant_id, user_id=str(user_id), task_id=str(task_id)
        )
    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=e.message
        ) from e
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while completing worklist task: %s",
            e.details,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update worklist task. Please try again.",
        ) from e
    except Exception as e:
        logger.error(
            "Unexpected error while completing worklist task: %s", e, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update worklist task. Please try again.",
        ) from e


@router.patch("/tasks/{task_id}/reopen", response_model=WorklistTaskStatusResponse)
async def reopen_worklist_task_handler(
    task_id: UUID,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Reopen a completed worklist task for the authenticated assignee."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        return reopen_worklist_task(
            tenant_id=tenant_id, user_id=str(user_id), task_id=str(task_id)
        )
    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=e.message
        ) from e
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while reopening worklist task: %s", e.details, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update worklist task. Please try again.",
        ) from e



class TaskStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    task_status: WorklistTaskStatus


@router.patch("/tasks/{task_id}/status", response_model=WorklistTaskStatusResponse)
async def update_worklist_task_status(
    task_id: UUID,
    payload: TaskStatusUpdateRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Update a single worklist task's status to `completed` or `pending`."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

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
    except Exception as e:
        logger.error(
            "Unexpected error while reopening worklist task: %s", e, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update worklist task. Please try again.",
        ) from e
