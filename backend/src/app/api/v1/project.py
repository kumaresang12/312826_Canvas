"""Project endpoints.

Endpoints:
- GET /v1/projects/{project_id}   (header: access_token) -> returns full project details
- POST /v1/projects/create        (header: access_token) -> creates project and returns { project_id }
- GET /v1/projects/all            (header: access_token) -> returns list of projects for tenant
- GET /v1/projects/               (header: access_token) -> returns list of projects for logged-in user
"""

import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from minio.error import S3Error

from app.api.exceptions import NotFoundError, ValidationError
from app.core.config import settings
from app.core.security import extract_tenant_and_user
from app.models.project import (
    ProjectCreateRequest,
    ProjectCreateResponse,
    ProjectDropdownOptionResponse,
    ProjectResponse,
    ProjectUpdateRequest,
    ProjectUserDropdownResponse,
)
from app.services.keycloak_admin_service import KeycloakAdminError, list_all_keycloak_users
from app.services.project_service import (
    create_project ,
    get_project ,
    list_projects_for_tenant ,
    list_projects_for_user ,
    update_project ,
    delete_project ,
)
from app.utils.file_validation import (
    read_upload_file_bytes,
    resolve_content_type_for_validation,
    validate_file_content,
    validate_file_count,
    validate_file_type_allowed,
)
from app.utils.minio_client import MinioClient

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)

router = APIRouter()

CLIENT_DROPDOWN_VALUES = [
    "Acme Corporation",
    "Globex Corporation",
    "Initech",
    "Umbrella Corporation",
    "Stark Industries",
]

INDUSTRY_DROPDOWN_VALUES = [
    "Banking",
    "Healthcare",
    "Retail",
    "Manufacturing",
    "Technology",
]

TEAM_MEMBERS_DROPDOWN_VALUES = [
    "Product Manager",
    "Business Analyst",
    "Solution Architect",
    "Data Engineer",
    "QA Lead",
]

MODELS_DROPDOWN_VALUES = [
    "gpt-4o",
    "gpt-4.1",
    "claude-3.5-sonnet",
    "gemini-1.5-pro",
    "llama-3.1-70b",
]

AGENT_SELECTION_POLICY_DROPDOWN_VALUES = [
    "Automatic",
    "Manual",
    "Hybrid",
]

ROLE_DROPDOWN_VALUES = [
    "Admin",
    "Manager",
    "Contributor",
    "Reviewer",
    "Viewer",
]




def _normalize_text_or_list(value: list[str] | str | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, list):
        cleaned_items = [item.strip() for item in value if isinstance(item, str) and item.strip()]
        return ", ".join(cleaned_items) if cleaned_items else None
    stripped = value.strip()
    return stripped or None


def _to_dropdown_options(values: list[str]) -> list[ProjectDropdownOptionResponse]:
    return [ProjectDropdownOptionResponse(key=value, value=value) for value in values]


def _get_minio_client() -> MinioClient:
    return MinioClient(
        endpoint=settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
    )


def _build_project_attachment_path(
    tenant_id: str,
    project_id: UUID,
    filename: str,
) -> str:
    normalized_filename = filename.replace("\\", "/").split("/")[-1].strip()
    base_name = Path(normalized_filename).name or "unnamed"
    stem = Path(base_name).stem or "file"
    suffix = Path(base_name).suffix

    safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._-") or "file"
    safe_suffix = re.sub(r"[^A-Za-z0-9.]", "", suffix)
    safe_filename = f"{safe_stem}{safe_suffix}" if safe_suffix else safe_stem

    unique_filename = f"{uuid4()}_{safe_filename}"
    return f"{tenant_id}/{project_id}/attachments/{unique_filename}"


async def _upload_documents_to_minio(
    tenant_id: str,
    project_id: UUID,
    uploaded_files: list[UploadFile] | None,
) -> list[dict]:
    if not uploaded_files:
        return []

    try:
        validate_file_count(len(uploaded_files))
    except ValueError as e:
        raise ValidationError(str(e)) from e

    if not settings.minio_bucket_name:
        raise ValidationError("minio_bucket_name is not configured")

    minio_client = _get_minio_client()
    uploaded_attachments: list[dict] = []

    for uploaded_file in uploaded_files:
        content_type = uploaded_file.content_type or "application/octet-stream"
        file_name = uploaded_file.filename or "unnamed"
        validation_content_type = resolve_content_type_for_validation(
            file_name,
            content_type,
        )

        try:
            validate_file_type_allowed(file_name, content_type)
            file_bytes = await read_upload_file_bytes(uploaded_file)
        except ValueError as e:
            raise ValidationError(str(e)) from e

        validate_file_content(file_bytes, validation_content_type)

        object_path = _build_project_attachment_path(tenant_id, project_id, file_name)

        minio_client.upload_stream(
            bucket_name=settings.minio_bucket_name,
            object_name=object_path,
            data=file_bytes,
            content_type=content_type,
        )

        uploaded_at = datetime.now(timezone.utc)
        uploaded_attachments.append(
            {
                "file_name": file_name,
                "name": file_name,
                "object_path": object_path,
                "bucket": settings.minio_bucket_name,
                "size": len(file_bytes),
                "type": validation_content_type,
                "uploaded_at": uploaded_at.isoformat(),
                "last_modified": int(uploaded_at.timestamp() * 1000),
            }
        )

    return uploaded_attachments


def _create_project_from_request(
    project_id: UUID,
    tenant_id: str,
    user_id: str,
    request: ProjectCreateRequest,
    uploaded_attachments: list[dict] | None = None,
) -> UUID:
    payload = request
    if not payload.project_name:
        raise ValidationError("project_name is required")

    request_attachments = [attachment.model_dump(by_alias=True) for attachment in payload.attachments]
    attachments = request_attachments + (uploaded_attachments or [])

    return create_project(
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=str(user_id),
        chat_session_id=payload.chat_session_id,
        project_name=payload.project_name,
        services_in_scope=payload.services_in_scope,
        client=payload.client,
        industry=payload.industry,
        team_members=payload.team_members,
        models=payload.models,
        agent_selection_policy=payload.agent_selection_policy,
        description=payload.description,
        attachments=attachments,
        project_start_date=payload.project_start_date,
        project_end_date=payload.project_end_date,
    )


@router.post(
    "/create",
    response_model=ProjectCreateResponse,
)
async def create(
    chat_session_id: str | None = Form(None),
    project_name: str = Form(...),
    services_in_scope: str | None = Form(None),
    client: str | None = Form(None),
    industry: str | None = Form(None),
    team_members: list[str] = Form(default_factory=list),
    models: str | None = Form(None),
    agent_selection_policy: str | None = Form(None),
    description: str | None = Form(None),
    project_start_date: datetime | None = Form(None),
    project_end_date: datetime | None = Form(None),
    files: list[UploadFile] = File(default_factory=list),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        normalized_chat_session_id: UUID | None = None
        if chat_session_id is not None and chat_session_id.strip():
            try:
                normalized_chat_session_id = UUID(chat_session_id.strip())
            except ValueError as e:
                raise ValidationError("chat_session_id must be a valid UUID") from e

        normalized_files = [f for f in files if f.filename and f.filename.strip()]

        payload = ProjectCreateRequest(
            chat_session_id=normalized_chat_session_id,
            project_name=project_name,
            services_in_scope=(
                [item.strip() for item in services_in_scope.split(",") if item.strip()]
                if services_in_scope
                else None
            ),
            client=client,
            industry=(
                [item.strip() for item in industry.split(",") if item.strip()]
                if industry
                else None
            ),
            team_members=team_members,
            models=(
                [item.strip() for item in models.split(",") if item.strip()]
                if models
                else None
            ),
            agent_selection_policy=agent_selection_policy,
            description=description,
            attachments=[],
            project_start_date=project_start_date,
            project_end_date=project_end_date,
        )

        project_id = uuid4()
        uploaded_attachments = await _upload_documents_to_minio(
            tenant_id=tenant_id,
            project_id=project_id,
            uploaded_files=normalized_files,
        )

        created_project_id = _create_project_from_request(
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=str(user_id),
            request=payload,
            uploaded_attachments=uploaded_attachments,
        )

        return ProjectCreateResponse(project_id=created_project_id)

    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=e.message,
        ) from e
    except S3Error as e:
        code = getattr(e, "code", "Unknown")
        if code in {"SignatureDoesNotMatch", "InvalidAccessKeyId"}:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=(
                    "Object storage signature validation failed. "
                    "Check MINIO_ENDPOINT/MINIO_SECURE and MINIO_ACCESS_KEY/MINIO_SECRET_KEY configuration."
                ),
            ) from e
        if code in {"AccessDenied"}:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Object storage access denied. Check bucket policy and credentials.",
            ) from e
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Object storage upload failed ({code}).",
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
async def get_all_projects(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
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
async def get_login_user_projects(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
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

@router.get("/clients", response_model=list[ProjectDropdownOptionResponse])
async def get_clients(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return _to_dropdown_options(CLIENT_DROPDOWN_VALUES)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list clients: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list clients",
        ) from e


@router.get("/industries", response_model=list[ProjectDropdownOptionResponse])
async def get_industries(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return _to_dropdown_options(INDUSTRY_DROPDOWN_VALUES)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list industries: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list industries",
        ) from e


@router.get("/team-members", response_model=list[ProjectDropdownOptionResponse])
async def get_team_members(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return _to_dropdown_options(TEAM_MEMBERS_DROPDOWN_VALUES)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list team members: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list team members",
        ) from e


@router.get("/models", response_model=list[ProjectDropdownOptionResponse])
async def get_models(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return _to_dropdown_options(MODELS_DROPDOWN_VALUES)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list models: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list models",
        ) from e


@router.get("/agent_selection_policies", response_model=list[ProjectDropdownOptionResponse])
async def get_agent_selection_policies(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return _to_dropdown_options(AGENT_SELECTION_POLICY_DROPDOWN_VALUES)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list agent selection policies: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list agent selection policies",
        ) from e


@router.get("/roles", response_model=list[ProjectDropdownOptionResponse])
async def get_roles(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return _to_dropdown_options(ROLE_DROPDOWN_VALUES)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list roles: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list roles",
        ) from e


@router.get("/keycloak_users", response_model=list[ProjectUserDropdownResponse])
async def get_keycloak_users(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return list_all_keycloak_users()
    except KeycloakAdminError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list users: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list users",
        ) from e


@router.get("/{project_id}", response_model=ProjectResponse)
async def api_get_project(
    project_id: UUID, credentials: HTTPAuthorizationCredentials | None = Depends(security)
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
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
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
            team_members=request.team_members,
            models=request.models,
            agent_selection_policy=request.agent_selection_policy,
            description=request.description,
            attachments=(
                [attachment.model_dump(by_alias=True) for attachment in request.attachments]
                if request.attachments is not None
                else None
            ),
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
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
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
