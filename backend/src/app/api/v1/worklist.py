import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError
from app.core.security import extract_tenant_and_user
from app.models.worklist import (
    SortOrder,
    WorklistSortField,
    WorklistTaskListQuery,
    WorklistTaskListResponse,
    WorklistTaskStatus,
    WorklistTaskType,
)
from app.services.worklist_service import list_worklist_tasks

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
        logger.error("Database error while listing worklist tasks: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load tasks. Please try again.",
        ) from e
    except Exception as e:
        logger.error("Unexpected error while listing worklist tasks: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load tasks. Please try again.",
        ) from e
