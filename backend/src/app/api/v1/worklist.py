import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError, NotFoundError
from app.core.security import extract_tenant_and_user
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
from app.services.worklist_service import (
    complete_worklist_task,
    create_worklist_task,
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
    project_id: UUID | None = Query(default=None),
    client: str | None = Query(default=None, max_length=255),
    task_type: WorklistTaskType | None = Query(default=None),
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

        query = WorklistTaskListQuery(
            q=q,
            project_id=project_id,
            client=client,
            task_type=task_type,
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
    except Exception as e:
        logger.error(
            "Unexpected error while listing worklist tasks: %s", e, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load tasks. Please try again.",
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


@router.post(
    "/tasks", response_model=WorklistTaskResponse, status_code=status.HTTP_201_CREATED
)
async def create_worklist_task_handler(
    request: WorklistTaskCreateRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Create a new worklist task for an assignee within the authenticated tenant."""
    try:
        tenant_id, _ = extract_tenant_and_user(credentials)
        return create_worklist_task(tenant_id=tenant_id, request=request)
    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=e.message
        ) from e
    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error(
            "Database error while creating worklist task: %s", e.details, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create worklist task. Please try again.",
        ) from e
    except Exception as e:
        logger.error(
            "Unexpected error while creating worklist task: %s", e, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create worklist task. Please try again.",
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
    except Exception as e:
        logger.error(
            "Unexpected error while reopening worklist task: %s", e, exc_info=True
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update worklist task. Please try again.",
        ) from e
