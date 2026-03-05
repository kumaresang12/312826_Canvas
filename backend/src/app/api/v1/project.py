"""Project endpoints.

Endpoints:
- GET /v1/projects/{project_id}   (header: access_token) -> returns full project details
- POST /v1/projects/create        (header: access_token) -> creates project and returns { project_id }
- GET /v1/projects/all            (header: access_token) -> returns list of projects for tenant
- GET /v1/projects/               (header: access_token) -> returns list of projects for logged-in user
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import NotFoundError, ValidationError
from app.core.security import extract_tenant_and_user
from app.models.project import( ProjectCreateResponse, ProjectResponse,
    ProjectUpdateRequest,ProjectCreateRequest)
from app.services.project_service import (
    create_project ,
    get_project ,
    list_projects_for_tenant ,
    list_projects_for_user ,
    update_project ,
    delete_project ,
)

logger = logging.getLogger(__name__)

security = HTTPBearer()

router = APIRouter()


def _create_project_from_request(
    tenant_id: str,
    user_id: str,
    request: ProjectCreateRequest | None,
) -> UUID:
    payload = request or ProjectCreateRequest()
    if not payload.project_name:
        raise ValidationError("project_name is required")
    return create_project(
        tenant_id=tenant_id,
        user_id=str(user_id),
        project_name=payload.project_name,
        services_in_scope=payload.services_in_scope,
        client=payload.client,
        industry=payload.industry,
        description=payload.description,
        project_start_date=payload.project_start_date,
        project_end_date=payload.project_end_date,
    )


@router.post(
    "/create",
    response_model=ProjectCreateResponse,
)
async def create(
    request: ProjectCreateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        project_id = _create_project_from_request(tenant_id, str(user_id), request)

        return ProjectCreateResponse(project_id=project_id)

    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=e.message,
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in create project: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create project",
        ) from e


@router.get("/all", response_model=list[ProjectResponse])
async def get_all_projects(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Return all projects that belong to the authenticated tenant."""
    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)

        return list_projects_for_tenant(tenant_id)

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list projects: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list projects",
        ) from e


@router.get("/", response_model=list[ProjectResponse])
async def get_login_user_projects(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Return projects associated with the authenticated user in the tenant."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        return list_projects_for_user(tenant_id, str(user_id))

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list my projects: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list user projects",
        ) from e


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project_by_id(
    project_id: UUID, credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        project = get_project(project_id, str(user_id))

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


@router.put(
    "/{project_id}",
    response_model=ProjectResponse,
)
async def update_project_by_id(
    project_id: UUID,
    request: ProjectUpdateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        updated_project_id = update_project(
            project_id=project_id,
            tenant_id=tenant_id,
            project_name=request.project_name,
            services_in_scope=request.services_in_scope,
            client=request.client,
            industry=request.industry,
            description=request.description,
            purpose=request.purpose,
            classification=request.classification,
            project_start_date=request.project_start_date,
            project_end_date=request.project_end_date,
            status=request.status,
        )

        project = get_project(updated_project_id, str(user_id))
        if project.tenant_id != tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Access to project denied"
            )

        return project

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e
    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=e.message,
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in update project: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update project",
        ) from e


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project_by_id(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)

        delete_project(project_id=project_id, tenant_id=tenant_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in delete project: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete project",
        ) from e
