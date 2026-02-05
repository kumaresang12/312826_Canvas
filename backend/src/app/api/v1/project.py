"""Project endpoints.

Endpoints:
- GET /v1/project/{project_id}  (header: access_token) -> returns full project details
- POST /v1/project              (header: access_token) -> creates project and returns { project_id }
- GET /v1/project               (header: access_token) -> returns list of projects for tenant
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import NotFoundError
from app.core.security import extract_tenant_and_user
from app.models.project import ProjectCreateResponse, ProjectResponse
from app.services.project_service import (
    create_project,
    get_project,
    list_projects_for_tenant_user,
)

logger = logging.getLogger(__name__)

security = HTTPBearer()

router = APIRouter()


@router.get("/{project_id}", response_model=ProjectResponse)
async def api_get_project(
    project_id: UUID, credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        # Extract and validate access token
        tenant_id, user_id = extract_tenant_and_user(credentials)

        project = get_project(str(project_id), str(user_id))

        # Enforce tenant ownership
        if project.tenant_id != tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Access to project denied"
            )

        return project

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get project: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get project",
        ) from e


@router.post("/", response_model=ProjectCreateResponse)
async def api_create_project(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        # Extract and validate access token
        tenant_id, _user_id = extract_tenant_and_user(credentials)

        project_id = create_project(tenant_id)
        return ProjectCreateResponse(project_id=project_id)

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in create project: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create project",
        ) from e


@router.get("/", response_model=list[ProjectResponse])
async def list_projects(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """
    Return all projects that belong to the tenant identified in the access token.
    Tenant (and user) information is extracted from the JWT access token via `extract_tenant_and_user`.
    """
    try:
        # Extract and validate access token
        tenant_id, _user_id = extract_tenant_and_user(credentials)

        return list_projects_for_tenant_user(tenant_id)

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list projects: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list projects",
        ) from e
