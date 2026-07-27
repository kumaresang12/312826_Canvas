"""Project endpoints.

Endpoints:
- GET /v1/projects/{project_id}   (header: access_token) -> returns full project details
- POST /v1/projects/              (header: access_token) -> creates project and returns { project_id, em_project_id, chat_sessions }
- GET /v1/projects/all            (header: access_token) -> returns list of projects for tenant
- GET /v1/projects/archived       (header: access_token) -> returns archived projects for tenant with chat sessions
- GET /v1/projects/archived/{project_id} (header: access_token) -> returns archived project for tenant by project id
- GET /v1/projects/               (header: access_token) -> returns list of projects for logged-in user
"""

import logging
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Response, UploadFile, status, Query
from pydantic import ValidationError as PydanticValidationError
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from minio.error import S3Error
from psycopg.rows import dict_row
from starlette.concurrency import run_in_threadpool

from app.api.exceptions import AppException, ForbiddenError, NotFoundError, ValidationError
from app.core.config import settings
from app.core.domain_errors import ProjectErrors
from app.core.security import extract_tenant_and_user,  extract_tenant_user_and_info, require_any_role
from app.services.opa_policy_engine import (
    evaluate_project_permission as _opa_evaluate_project_permission,
    fallback_permissions_for_role,
    normalize_role,
)
from app.services.project_authorization_service import (
    ProjectAuthorizationService,
    ProjectPermission,
)
from app.db.postgres import get_connection
from app.models.project import (
    ProjectAgentSelectionPolicyDropdownResponse,
    ProjectClientDropdownResponse,
    ProjectCreateRequest as ProjectCreateRequestLegacy,
    ProjectCreateResponse as ProjectCreateResponseLegacy,
    ProjectIndustryDropdownResponse,
    ProjectModelDropdownResponse,
    ProjectListByUserResponse,
    ProjectRoleDropdownResponse,
    ProjectResponse,
    ProjectTeamMember,
    ProjectTeamMemberDropdownResponse,
    ProjectUpdateRequest,
    ProjectUserDropdownResponse,
)
from app.models.project_new import (
    CreateProjectRequest,
    CreateProjectResponse,
    ProjectEntityResponse,
    ProjectPermissionsBlock,
    ProjectTeamMemberInput,
    UpdateProjectRequest,
    UpdateProjectResponse,
)
from app.services.keycloak_admin_service import KeycloakAdminError, list_all_keycloak_users
from app.services.project_service import (
    create_project as create_project_legacy,
    get_project ,
    get_project_creator_id,
    get_project_notification_data,
    list_archived_projects_for_tenant,
    list_projects_for_tenant ,
    list_projects_for_user ,
    list_projects_for_user_categorized,
    update_project ,
    delete_project ,
    restore_project,
)
from app.services.project_service_new import (
    create_project,
    get_project_entity,
    is_duplicate_project_name,
    is_chat_session_in_ask_mode,
    update_project as update_project_new,
)
from app.models.audit import ProjectAuditEntry, ProjectAuditEventsGrouped, ProjectAuditLogResponse, ProjectAuditUser
from app.services.audit_service import emit_audit_event
from app.helpers import event_helper
from app.helpers.notification_helper import (
    fire_project_role_changed,
    fire_project_archived,
    fire_project_details_updated,
    fire_project_restored,
    fire_team_member_added,
    fire_team_member_removed,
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

_PROJECT_GENERAL_MESSAGE_EXCLUSIONS = {
    "the journey has been successfully saved",
    "the step has been successfully updated",
}


CLIENT_DROPDOWN_VALUES = [
    {"client_id": 101, "client_name": "Acme Corporation"},
    {"client_id": 102, "client_name": "Globex Corporation"},
    {"client_id": 103, "client_name": "Initech"},
    {"client_id": 104, "client_name": "Umbrella Corporation"},
    {"client_id": 105, "client_name": "Stark Industries"},
    {"client_id": 106, "client_name": "NHS England"},
    {"client_id": 107, "client_name": "AIG"},
    {"client_id": 108, "client_name": "Walmart"},
    {"client_id": 109, "client_name": "HDFC Bank"},
    {"client_id": 110, "client_name": "Acme Corp"},
]

INDUSTRY_DROPDOWN_VALUES = [
    {"id": 1, "key": "BANKING", "value": "Banking", "description": "Financial institutions providing banking and financial services", "code": "BNK", "is_active": True},
    {"id": 2, "key": "HEALTHCARE", "value": "Healthcare", "description": "Organizations providing medical care, pharmaceuticals, and health services", "code": "HLT", "is_active": True},
    {"id": 3, "key": "RETAIL", "value": "Retail", "description": "Businesses selling consumer goods directly to customers", "code": "RTL", "is_active": True},
    {"id": 4, "key": "MANUFACTURING", "value": "Manufacturing", "description": "Industries involved in the production of goods and equipment", "code": "MFG", "is_active": True},
    {"id": 5, "key": "TECHNOLOGY", "value": "Technology", "description": "Companies developing software, hardware, and digital services", "code": "TECH", "is_active": True},
]

PROJECT_TYPE_DROPDOWN_VALUES = [
    "Research",
    "Pre Opportunity",
    "Opportunity",
    "Delivery",
    "ITSM"
]

TEAM_MEMBERS_DROPDOWN_VALUES = [
    {"id": "tm-001", "first_name": "Aarav", "last_name": "Mehta", "role": "Platform Admin"},
    {"id": "tm-002", "first_name": "Priya", "last_name": "Rao", "role": "Tenant Admin"},
    {"id": "tm-003", "first_name": "Daniel", "last_name": "Kim", "role": "Project Owner"},
    {"id": "tm-004", "first_name": "Neha", "last_name": "Patel", "role": "Sub-Journey Owner"},
    {"id": "tm-005", "first_name": "Marcus", "last_name": "Lee", "role": "Journey Orchestrator"},
    {"id": "tm-006", "first_name": "Sofia", "last_name": "Garcia", "role": "Step Owner"},
    {"id": "tm-007", "first_name": "Liam", "last_name": "Nguyen", "role": "Step Executor"},
    {"id": "tm-008", "first_name": "Anika", "last_name": "Shah", "role": "Reviewer"},
]

MODELS_DROPDOWN_VALUES = [
    {
        "id": 1,
        "key": "GPT_4O",
        "value": "gpt-4o",
        "provider": "OpenAI",
        "description": "Fast multimodal GPT-4 level model",
        "max_tokens": 128000,
        "is_active": True,
    },
    {
        "id": 2,
        "key": "GPT_4_1",
        "value": "gpt-4.1",
        "provider": "OpenAI",
        "description": "Improved GPT-4 model for reasoning and coding",
        "max_tokens": 128000,
        "is_active": True,
    },
    {
        "id": 3,
        "key": "CLAUDE_3_5_SONNET",
        "value": "claude-3.5-sonnet",
        "provider": "Anthropic",
        "description": "High performance Claude model for reasoning",
        "max_tokens": 200000,
        "is_active": True,
    },
    {
        "id": 4,
        "key": "GEMINI_1_5_PRO",
        "value": "gemini-1.5-pro",
        "provider": "Google",
        "description": "Large context window multimodal model",
        "max_tokens": 1000000,
        "is_active": True,
    },
    {
        "id": 5,
        "key": "LLAMA_3_1_70B",
        "value": "llama-3.1-70b",
        "provider": "Meta",
        "description": "Open-source large language model",
        "max_tokens": 128000,
        "is_active": True,
    },
]

AGENT_SELECTION_POLICY_DROPDOWN_VALUES = [
    {"id": 1, "key": "AUTOMATIC", "value": "Automatic", "description": "System automatically selects the best option"},
    {"id": 2, "key": "MANUAL", "value": "Manual", "description": "User manually selects the desired option"},
    {"id": 3, "key": "HYBRID", "value": "Hybrid", "description": "System suggests options but allows the user to override"},
]

PROJECT_ROLE_DROPDOWN_VALUES = [
    {"role_id": 1, "role_name": "owner", "description": "Full control over the project"},
    {"role_id": 2, "role_name": "editor", "description": "Can modify project metadata and content"},
    {"role_id": 3, "role_name": "member", "description": "Read-only access to project details"},
]

_INTERNAL_ALLOWED_PROJECT_ROLES = {"owner", "editor", "member"}


def _extract_member_identifiers(members: object) -> set[str]:
    """Normalize team member lists into comparable identifier sets."""
    if not isinstance(members, list):
        return set()

    identifiers: set[str] = set()
    for member in members:
        if hasattr(member, "model_dump"):
            try:
                member = member.model_dump(by_alias=True)
            except Exception:
                member = None
        if not isinstance(member, dict):
            continue

        raw_id = member.get("user_id") or member.get("id") or member.get("email")
        if raw_id is None:
            first_name = str(member.get("first_name") or "").strip().lower()
            last_name = str(member.get("last_name") or "").strip().lower()
            if first_name or last_name:
                raw_id = f"name:{first_name}:{last_name}"
            else:
                continue

        token = str(raw_id).strip().lower()
        if token:
            identifiers.add(token)

    return identifiers


def _has_team_member_addition(previous_members: object, incoming_members: object) -> bool:
    previous_ids = _extract_member_identifiers(previous_members)
    incoming_ids = _extract_member_identifiers(incoming_members)
    return len(incoming_ids - previous_ids) > 0


def _stringify_audit_value(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, list):
        parts = [str(item).strip() for item in value if str(item).strip()]
        return ", ".join(parts)
    return str(value).strip()


def _sanitize_team_role(role: object) -> str:
    text = _stringify_audit_value(role)
    return text if text else "member"


# Generated by GitHub Copilot
def _normalize_and_validate_team_member_roles(*, tenant_id: str, team_members: list[object]) -> None:
    """Normalize team-member roles and reject unknown roles.

    Roles are sourced from OPA policy definition.
    """
    if not team_members:
        return

    del tenant_id
    allowed_roles = {"owner", "editor", "member"}

    invalid_entries: list[str] = []
    for index, member in enumerate(team_members):
        if isinstance(member, dict):
            current_role = member.get("role")
        else:
            current_role = getattr(member, "role", None)

        normalized = normalize_role(current_role)
        if normalized is None or normalized not in _INTERNAL_ALLOWED_PROJECT_ROLES:
            invalid_entries.append(
                f"[{index}] {str(current_role).strip() or 'missing'}"
            )
            continue

        if isinstance(member, dict):
            member["role"] = normalized
        else:
            setattr(member, "role", normalized)

    if invalid_entries:
        allowed = ", ".join(sorted(allowed_roles))
        invalid = ", ".join(invalid_entries)
        raise ValidationError(
            f"Unsupported team member role(s): {invalid}. Allowed roles: {allowed}."
        )


def _normalize_member(member: object) -> dict | None:
    if hasattr(member, "model_dump"):
        try:
            member = member.model_dump(by_alias=True)
        except Exception:
            member = None
    if not isinstance(member, dict):
        return None

    member_id = member.get("user_id") or member.get("id") or member.get("email")
    first_name = _stringify_audit_value(member.get("first_name") or member.get("firstName"))
    last_name = _stringify_audit_value(member.get("last_name") or member.get("lastName"))
    role = _sanitize_team_role(member.get("role"))

    if member_id is None and (first_name or last_name):
        member_id = f"name:{first_name.lower()}:{last_name.lower()}"
    member_id_text = _stringify_audit_value(member_id)
    if not member_id_text:
        return None

    full_name = " ".join(part for part in [first_name, last_name] if part).strip()
    if not full_name:
        full_name = member_id_text

    return {
        "id": member_id_text.lower(),
        "display_name": full_name,
        "role": role,
    }


def _index_team_members(members: object) -> dict[str, dict]:
    if not isinstance(members, list):
        return {}

    indexed: dict[str, dict] = {}
    for member in members:
        normalized = _normalize_member(member)
        if normalized is None:
            continue
        indexed[normalized["id"]] = normalized
    return indexed


def _project_event_type_for_field(field_name: str) -> str:
    if field_name in {"models", "agent_selection_policy"}:
        return "project.policy.updated"
    return "project.updated"


def _project_field_message(field_name: str, value: object, *, is_creation: bool) -> str:
    value_text = _stringify_audit_value(value)
    verb = "set to" if is_creation else "updated to"
    if field_name == "project_name":
        return f"Project name {verb} {value_text}."
    if field_name == "project_type":
        return f"Project type {verb} {value_text}."
    if field_name in {"project_description", "description"}:
        return f"Project description {verb} {value_text}."
    if field_name == "client":
        return f"Project client {verb} {value_text}."
    if field_name == "industry":
        return f"Project industry type {verb} {value_text}."
    if field_name == "project_start_date":
        return f"Project start date {verb} {value_text}."
    if field_name == "project_end_date":
        return f"Project end date {verb} {value_text}."
    if field_name == "models":
        return f"Model selection {verb} {value_text}."
    if field_name == "agent_selection_policy":
        return f"Agent selection policy {verb} {value_text}."
    if field_name == "status":
        return f"Project status {verb} {value_text}."
    if field_name == "classification":
        return f"Project classification {verb} {value_text}."
    return f"{field_name.replace('_', ' ').capitalize()} {verb} {value_text}."


def _emit_project_field_level_audits(
    *,
    tenant_id: str,
    user_id: str,
    project_id: UUID,
    current_fields: dict[str, object],
    previous_fields: dict[str, object] | None = None,
    provided_fields: set[str] | None = None,
) -> None:
    is_creation = previous_fields is None
    for field_name, new_value in current_fields.items():
        if previous_fields is not None and provided_fields is not None and field_name not in provided_fields:
            continue

        if is_creation and new_value is None:
            continue

        previous_value = previous_fields.get(field_name) if previous_fields else None
        if previous_fields is not None and previous_value == new_value:
            continue

        emit_audit_event(
            event_type=_project_event_type_for_field(field_name),
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={
                "field": field_name,
                "previous_value": previous_value,
                "new_value": new_value,
                "message": _project_field_message(field_name, new_value, is_creation=is_creation),
            },
        )


def _emit_team_member_audits(
    *,
    tenant_id: str,
    user_id: str,
    project_id: UUID,
    previous_members: object,
    current_members: object,
) -> None:
    before = _index_team_members(previous_members)
    after = _index_team_members(current_members)

    added_ids = sorted(set(after.keys()) - set(before.keys()))
    removed_ids = sorted(set(before.keys()) - set(after.keys()))
    common_ids = sorted(set(before.keys()) & set(after.keys()))

    for member_id in added_ids:
        member = after[member_id]
        display_name = member["display_name"]
        role = member["role"]
        emit_audit_event(
            event_type="project.team_member.added",
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={
                "member_id": member_id,
                "member_name": display_name,
                "role": role,
                "message": f"{display_name} added to the project.",
            },
        )
        emit_audit_event(
            event_type="project.team_member.role_assigned",
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={
                "member_id": member_id,
                "member_name": display_name,
                "role": role,
                "message": f"{display_name} assigned the {role} role.",
            },
        )

    for member_id in removed_ids:
        member = before[member_id]
        display_name = member["display_name"]
        emit_audit_event(
            event_type="project.team_member.removed",
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={
                "member_id": member_id,
                "member_name": display_name,
                "message": f"{display_name} removed from the project.",
            },
        )

    for member_id in common_ids:
        old_role = _sanitize_team_role(before[member_id].get("role"))
        new_role = _sanitize_team_role(after[member_id].get("role"))
        if old_role == new_role:
            continue

        display_name = after[member_id].get("display_name") or before[member_id].get("display_name")
        emit_audit_event(
            event_type="project.team_member.role_assigned",
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={
                "member_id": member_id,
                "member_name": display_name,
                "old_role": old_role,
                "new_role": new_role,
                "message": f"{display_name} assigned the {new_role} role.",
            },
        )


def _parse_team_members_form(team_members: str | None) -> list[dict]:
    if team_members is None or not team_members.strip():
        return []

    try:
        parsed = json.loads(team_members)
    except json.JSONDecodeError as e:
        raise ValidationError("team_members must be a valid JSON array") from e

    if not isinstance(parsed, list):
        raise ValidationError("team_members must be a JSON array")

    if not all(isinstance(item, dict) for item in parsed):
        raise ValidationError("team_members must contain objects with id, first_name, last_name, and role")

    return parsed


def _normalize_optional_text_form(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    return normalized if normalized else None


def _parse_optional_datetime_form(field_name: str, value: str | None) -> datetime | None:
    if value is None:
        return None

    normalized = value.strip()
    if not normalized:
        return None

    try:
        return datetime.fromisoformat(normalized.replace("Z", "+00:00"))
    except ValueError as e:
        raise ValidationError(f"{field_name} must be a valid ISO date or datetime") from e


def _humanize_error_detail(detail: object) -> object:
    if isinstance(detail, dict):
        nested_detail = detail.get("detail")
        if isinstance(nested_detail, list) and nested_detail:
            first_error = nested_detail[0]
            if isinstance(first_error, dict):
                msg = first_error.get("msg")
                loc = first_error.get("loc")
                if isinstance(msg, str) and isinstance(loc, list) and loc:
                    field = str(loc[-1]).replace("_", " ").strip().capitalize()
                    return f"{msg}"
                if isinstance(msg, str):
                    return msg

        # Upstream services (e.g. Enterprise Memory) return their error
        # bodies as ``{"detail": "<plain message string>"}``. Surface that
        # message verbatim instead of falling through to the generic
        # "Invalid request payload." fallback below.
        if isinstance(nested_detail, str) and nested_detail.strip():
            return nested_detail.strip()

        message = detail.get("message")
        if isinstance(message, str):
            detail = message
        else:
            return "Invalid request payload."

    if isinstance(detail, list):
        if detail:
            return _humanize_error_detail(detail[0])
        return "Invalid request payload."

    if not isinstance(detail, str):
        return "Invalid request payload."

    normalized = detail.replace("_", " ").strip()
    if not normalized:
        return "Invalid request payload."
    return normalized[0].upper() + normalized[1:]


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
    request: ProjectCreateRequestLegacy,
    uploaded_attachments: list[dict] | None = None,
) -> UUID:
    payload = request
    if not payload.project_name:
        raise ValidationError("project_name is required")

    request_attachments = [attachment.model_dump(by_alias=True) for attachment in payload.attachments]
    attachments = request_attachments + (uploaded_attachments or [])

    resolved_team_members = []
    for member in payload.team_members:
        dumped = member.model_dump(by_alias=True)
        if dumped.get("id") == "current-user":
            dumped["id"] = user_id
        resolved_team_members.append(dumped)

    return create_project_legacy(
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=str(user_id),
        chat_session_id=payload.chat_session_id,
        project_name=payload.project_name,
        client=payload.client,
        industry=payload.industry,
        team_members=resolved_team_members,
        models=payload.models,
        agent_selection_policy=payload.agent_selection_policy,
        description=payload.description,
        attachments=attachments,
        project_start_date=payload.project_start_date,
        project_end_date=payload.project_end_date,
    )


@router.post(
    "/create",
    response_model=ProjectCreateResponseLegacy,
)
async def create(
    chat_session_id: str | None = Form(None),
    project_name: str = Form(...),
    client: str | None = Form(None),
    industry: str | None = Form(None),
    team_members: str | None = Form(None),
    models: str | None = Form(None),
    agent_selection_policy: str | None = Form(None),
    description: str | None = Form(None),
    project_start_date: datetime | None = Form(None),
    project_end_date: datetime | None = Form(None),
    files: list[UploadFile] | None = File(None),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    tenant_id = ""
    user_id = ""
    actor_name = ""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        normalized_chat_session_id: UUID | None = None
        if chat_session_id is not None and chat_session_id.strip():
            try:
                normalized_chat_session_id = UUID(chat_session_id.strip())
            except ValueError as e:
                raise ValidationError("chat_session_id must be a valid UUID") from e

        normalized_files = [f for f in (files or []) if f.filename and f.filename.strip()]
        normalized_team_members = _parse_team_members_form(team_members)
        typed_team_members = [ProjectTeamMember.model_validate(member) for member in normalized_team_members]
        _normalize_and_validate_team_member_roles(tenant_id=tenant_id, team_members=typed_team_members)

        payload = ProjectCreateRequestLegacy(
            chat_session_id=normalized_chat_session_id,
            project_name=project_name,
            client=client,
            industry=(
                [item.strip() for item in industry.split(",") if item.strip()]
                if industry
                else None
            ),
            team_members=typed_team_members,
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
        
        emit_audit_event(
            event_type="project.created",
            resource_type="project",
            resource_id=str(created_project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=created_project_id,
            event_data={
                "message": "Project created.",
            },
        )
        event_helper.fire_project_created(
            tenant_id=tenant_id,
            project_id=str(created_project_id),
            project_name=payload.project_name,
            actor_id=str(user_id),
            actor_name=actor_name,
            owner_user_id=str(user_id),
            access_token=credentials.credentials if credentials else None,
        )
        _emit_project_field_level_audits(
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=created_project_id,
            current_fields={
                "project_name": payload.project_name,
                "client": payload.client,
                "industry": payload.industry,
                "project_description": payload.description,
                "models": payload.models,
                "agent_selection_policy": payload.agent_selection_policy,
                "project_start_date": payload.project_start_date,
                "project_end_date": payload.project_end_date,
            },
        )
        _emit_team_member_audits(
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=created_project_id,
            previous_members=[],
            current_members=payload.team_members,
        )

        # ── Notifications (fire-and-forget) ──────────────────────────────
        if payload.team_members:
            _curr_idx = _index_team_members(payload.team_members)
            for _mid in sorted(_curr_idx.keys()):
                fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(created_project_id),
                    project_name=payload.project_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    project_role=_curr_idx[_mid]["role"],
                    owner_user_id=str(user_id),
                    access_token=credentials.credentials if credentials else None,
                )
                event_helper.fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(created_project_id),
                    project_name=payload.project_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    owner_user_id=str(user_id),
                    access_token=credentials.credentials if credentials else None,
                )
        # ─────────────────────────────────────────────────────────────────
        
        if payload.chat_session_id:
            emit_audit_event(
                event_type="session.linked",
                resource_type="chat_session",
                resource_id=str(payload.chat_session_id),
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=created_project_id,
                event_data={
                    "session_context": "project_linked",
                    "changed_fields": ["project_id"],
                    "message": "Chat session linked to project.",
                },
            )

        return ProjectCreateResponseLegacy(project_id=created_project_id)

    except ValidationError as e:
        raise ValidationError(e.message, code=ProjectErrors.VALIDATION_ERROR) from e
    except S3Error as e:
        code = getattr(e, "code", "Unknown")
        if code in {"SignatureDoesNotMatch", "InvalidAccessKeyId"}:
            raise AppException(
                code=ProjectErrors.EXTERNAL_SERVICE_ERROR,
                message=(
                    "Object storage signature validation failed. "
                    "Check MINIO_ENDPOINT/MINIO_SECURE and MINIO_ACCESS_KEY/MINIO_SECRET_KEY configuration."
                ),
                status_code=502,
            ) from e
        if code in {"AccessDenied"}:
            raise AppException(
                code=ProjectErrors.EXTERNAL_SERVICE_ERROR,
                message="Object storage access denied. Check bucket policy and credentials.",
                status_code=502,
            ) from e
        raise AppException(
            code=ProjectErrors.EXTERNAL_SERVICE_ERROR,
            message=f"Object storage upload failed ({code}).",
            status_code=502,
        ) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in create project: %s", e, exc_info=True)
        if tenant_id and user_id:
            try:
                event_helper.fire_project_failed(
                    tenant_id=tenant_id,
                    project_id="",
                    project_name=project_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    owner_user_id=str(user_id),
                    error_message=str(e),
                    access_token=credentials.credentials if credentials else None,
                )
            except Exception:
                logger.debug("Failed to fire project.failed event for /create endpoint", exc_info=True)
        raise AppException(
            code=ProjectErrors.CREATE_FAILED,
            message="Failed to create project",
            status_code=500,
        ) from e


@router.post(
    "/suggest-name",
    status_code=status.HTTP_200_OK,
    summary="Suggest a short project name (2-3 words) from a message",
)
async def suggest_project_name_handler(
    payload: dict,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Generate a short, 2-3 word project name from a user message.

    Used by the guardrails "Create new project" snap-back flow so the
    derived project doesn't end up named with the entire pivoting message
    (e.g. ``"how to install python in local system - 202605271313"``).

    Request body: ``{"message": "<the pivoting message>"}``
    Response:     ``{"project_name": "Python Installation"}``

    On any LLM error we fall back to a sanitized truncation of the message
    so the caller can still proceed.
    """
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
    except Exception:
        # Auth failures still surface as 401 — same as other endpoints.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid credentials",
        )

    message = ""
    filenames: list[str] = []
    if isinstance(payload, dict):
        raw = payload.get("message")
        if isinstance(raw, str):
            message = raw.strip()
        raw_files = payload.get("filenames")
        if isinstance(raw_files, list):
            filenames = [
                f.strip() for f in raw_files
                if isinstance(f, str) and f.strip()
            ]

    # Append a short ``MMDD-HHMMSS`` timestamp to every suggested name so
    # callers that POST it to /v1/projects (and on to Enterprise Memory)
    # never collide on a previously-used title. EM remembers names
    # independently of the local DB, so identical LLM output across
    # retries would otherwise be rejected as duplicate. The format keeps
    # the title human-readable and sortable, and stays within the project
    # name regex (no ``:`` characters, only digits/hyphens).
    def _append_suffix(name: str) -> str:
        suffix = datetime.now().strftime("%m%d-%H%M%S")
        candidate = f"{name} {suffix}"
        # Keep the total length under the 60-char cap enforced below.
        if len(candidate) > 60:
            trimmed = name[: 60 - len(suffix) - 1].rstrip()
            candidate = f"{trimmed} {suffix}"
        return candidate

    # Only short-circuit to "New chat" when we have neither a message nor
    # any filenames — otherwise filenames alone are enough signal for the
    # LLM to produce a real title.
    if not message and not filenames:
        return {"project_name": _append_suffix("New chat")}

    # Heuristic fallback used both on LLM error and as the last resort
    # when the model returns garbage.
    def _fallback() -> str:
        words = re.findall(r"[A-Za-z][A-Za-z0-9-]+", message)
        stop = {
            "a", "an", "the", "to", "in", "of", "for", "and", "or", "is",
            "are", "be", "by", "on", "at", "how", "what", "why", "where",
            "with", "this", "that", "give", "show", "tell", "do", "can",
            "you", "i", "me", "my", "we", "they", "us", "from", "your",
            "please",
        }
        kept = [w for w in words if w.lower() not in stop][:3]
        if not kept:
            return "New chat"
        return " ".join(w.capitalize() for w in kept)

    # Try a focused LLM call for a clean title; fall back on error.
    try:
        from langchain_openai import ChatOpenAI

        llm = ChatOpenAI(
            model=settings.llm_model_name,
            base_url=settings.llm_proxy_url.rstrip("/"),
            api_key=settings.llm_proxy_api_key,
            temperature=0.0,
            max_tokens=20,
            timeout=10,
        )
        # Include uploaded filenames when available — they often carry
        # the real subject signal (e.g. ``REQUEST FOR PROPOSAL AIG-
        # public.docx``) while the user message itself is generic
        # ("analyse this document"). Capped to 3 names so the prompt stays
        # short.
        filenames_line = ""
        if filenames:
            sample = "; ".join(filenames[:3])
            filenames_line = f'Attached file names: "{sample[:300]}"\n'
        prompt = (
            "Generate a SHORT project name (2 to 3 words, title case) that "
            "captures the subject of this user's intent. Use the attached "
            "file names as your primary signal when they are present, "
            "otherwise infer from the user message. Output ONLY the name "
            "— no quotes, no trailing punctuation, no extra words.\n\n"
            f'User message: "{message[:500]}"\n'
            f"{filenames_line}"
            "\nName:"
        )
        response = await llm.ainvoke(prompt)
        raw = getattr(response, "content", response)
        if isinstance(raw, list):
            raw = "".join(
                p.get("text", "") if isinstance(p, dict) else str(p)
                for p in raw
            )
        raw = str(raw).strip().strip('"').strip("'")
        # Sanitize to satisfy the create_project regex
        # (``^[a-zA-Z0-9._-]([a-zA-Z0-9._ -]*[a-zA-Z0-9._-])?$``).
        cleaned = re.sub(r"[^A-Za-z0-9._\- ]", " ", raw)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        if not cleaned:
            cleaned = _fallback()
        # Guard against the LLM returning an entire sentence — cap at ~4 words.
        words = cleaned.split()
        if len(words) > 4:
            cleaned = " ".join(words[:3])
        if len(cleaned) > 60:
            cleaned = cleaned[:60].rstrip()
        return {"project_name": _append_suffix(cleaned)}
    except Exception:
        logger.warning("suggest-name LLM call failed; returning heuristic fallback", exc_info=True)
        return {"project_name": _append_suffix(_fallback())}


@router.post(
    "",
    response_model=CreateProjectResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_project_handler(
    project_name: str = Form(...),
    project_type: str = Form(...),
    project_description: str | None = Form(None),
    client: str | None = Form(None),
    industry: str | None = Form(None),
    project_start_date: datetime | None = Form(None),
    project_end_date: datetime | None = Form(None),
    team_members: str | None = Form(None),
    models: str | None = Form(None),
    agent_selection_policy: str | None = Form(None),
    x_api_key: str | None = Header(default=None, alias="x-api-key"),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    chat_session_id: str | None = Form(None),
    itsm_config: str | None = Form(None),
):
    """Create a new project with team members.
    
    POST /v1/projects/
    
    Args:
        project_name: Name of the project
        project_type: Type of the project
        project_description: Description of the project
        client: Client name
        industry: Comma-separated industries or JSON array string
        project_start_date: Start date
        project_end_date: End date
        team_members: JSON array string with team member objects
        models: Comma-separated models or JSON array string
        agent_selection_policy: Selection policy for agents
        credentials: Authorization token
    
    """
    tenant_id = ""
    user_id = ""
    actor_name = ""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        
        # Parse industry
        parsed_industry = None
        if industry:
            if industry.strip().startswith("["):
                try:
                    parsed_industry = json.loads(industry)
                except json.JSONDecodeError:
                    raise ValidationError("industry must be valid JSON array or comma-separated string")
            else:
                parsed_industry = [item.strip() for item in industry.split(",") if item.strip()]
        
        # Parse models
        parsed_models = None
        if models:
            if models.strip().startswith("["):
                try:
                    parsed_models = json.loads(models)
                except json.JSONDecodeError:
                    raise ValidationError("models must be valid JSON array or comma-separated string")
            else:
                parsed_models = [item.strip() for item in models.split(",") if item.strip()]
        
        # Parse and validate team members (persisted on Project.team_members JSONB)
        typed_team_members: list[ProjectTeamMemberInput] = []
        if team_members is not None and str(team_members).strip():
            try:
                raw_list = json.loads(team_members)
                if not isinstance(raw_list, list):
                    raise ValidationError("team_members must be a JSON array")
                for idx, item in enumerate(raw_list):
                    if not isinstance(item, dict):
                        raise ValidationError(
                            f"team_members[{idx}] must be an object with id, first_name, last_name, role"
                        )
                    try:
                        typed_team_members.append(ProjectTeamMemberInput.model_validate(item))
                    except PydanticValidationError as e:
                        raise ValidationError(
                            f"team_members[{idx}] is invalid: {e!s}"
                        ) from e
            except json.JSONDecodeError as e:
                raise ValidationError(f"team_members must be valid JSON: {str(e)}") from e
        _normalize_and_validate_team_member_roles(tenant_id=tenant_id, team_members=typed_team_members)
        
        parsed_itsm_config = None
        if itsm_config and str(itsm_config).strip():
            try:
                parsed_itsm_config = json.loads(itsm_config)
                if not isinstance(parsed_itsm_config, dict):
                    raise ValidationError("itsm_config must be a JSON object")
            except json.JSONDecodeError as e:
                raise ValidationError(f"itsm_config must be valid JSON: {e}") from e

        # Build request object
        request = CreateProjectRequest(
            project_name=project_name,
            project_type=project_type,
            project_description=project_description,
            client=client,
            industry=parsed_industry,
            project_start_date=project_start_date,
            project_end_date=project_end_date,
            team_members=typed_team_members if typed_team_members else None,
            models=parsed_models,
            agent_selection_policy=agent_selection_policy,
            chat_session_id=UUID(chat_session_id) if chat_session_id else None,
            itsm_config=parsed_itsm_config,
        )
        
        # Create project
        project_id, em_project_id, chat_sessions = create_project(
            tenant_id=tenant_id,
            user_id=str(user_id),
            request=request,
            access_token=credentials.credentials,
            x_api_key=x_api_key,
        )
        
        emit_audit_event(
            event_type="project.created",
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={
                "message": "Project created.",
            },
        )
        event_helper.fire_project_created(
            tenant_id=tenant_id,
            project_id=str(project_id),
            project_name=request.project_name,
            actor_id=str(user_id),
            actor_name=actor_name,
            owner_user_id=str(user_id),
            access_token=credentials.credentials if credentials else None,
        )
        _emit_project_field_level_audits(
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            current_fields={
                "project_name": request.project_name,
                "project_type": request.project_type,
                "project_description": request.project_description,
                "client": request.client,
                "industry": request.industry,
                "models": request.models,
                "agent_selection_policy": request.agent_selection_policy,
                "project_start_date": request.project_start_date,
                "project_end_date": request.project_end_date,
            },
        )
        _emit_team_member_audits(
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            previous_members=[],
            current_members=request.team_members,
        )

        # ── Notifications (fire-and-forget) ──────────────────────────────
        if request.team_members:
            _curr_idx = _index_team_members(request.team_members)
            for _mid in sorted(_curr_idx.keys()):
                fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(project_id),
                    project_name=request.project_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    project_role=_curr_idx[_mid]["role"],
                    owner_user_id=str(user_id),
                    access_token=credentials.credentials if credentials else None,
                )
                event_helper.fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(project_id),
                    project_name=request.project_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    owner_user_id=str(user_id),
                    access_token=credentials.credentials if credentials else None,
                )
        # ─────────────────────────────────────────────────────────────────
        
        if request.chat_session_id:
            emit_audit_event(
                event_type="session.linked",
                resource_type="chat_session",
                resource_id=str(request.chat_session_id),
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_id,
                event_data={
                    "session_context": "project_linked",
                    "changed_fields": ["project_id"],
                    "message": "Chat session linked to project.",
                },
            )
            if is_chat_session_in_ask_mode(request.chat_session_id, tenant_id):
                emit_audit_event(
                    event_type="project.created.from_ask_mode_session",
                    resource_type="project",
                    resource_id=str(project_id),
                    tenant_id=tenant_id,
                    user_id=str(user_id),
                    project_id=project_id,
                    event_data={
                        "chat_session_id": str(request.chat_session_id),
                        "action_type": "ask_mode_session_conversion",
                        "message": "Project created from ask-mode session.",
                    },
                )

        return CreateProjectResponse(
            project_id=project_id,
            em_project_id=em_project_id,
            chat_sessions=chat_sessions,
        )
    
    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_humanize_error_detail(
                e.details if getattr(e, "details", None) is not None else (e.message if hasattr(e, "message") else str(e))
            ),
        ) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in create project: %s", e, exc_info=True)
        if tenant_id and user_id:
            try:
                event_helper.fire_project_failed(
                    tenant_id=tenant_id,
                    project_id="",
                    project_name=project_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    owner_user_id=str(user_id),
                    error_message=str(e),
                    access_token=credentials.credentials if credentials else None,
                )
            except Exception:
                logger.debug("Failed to fire project.failed event for / endpoint", exc_info=True)
        raise AppException(
            code=ProjectErrors.CREATE_FAILED,
            message="Failed to create project",
            status_code=500,
        ) from e


# @router.put(
#     "/edit/{project_id}",
#     response_model=UpdateProjectResponse,
# )
# async def edit_project_handler(
#     project_id: UUID,
#     project_name: str = Form(...),
#     project_type: str = Form(...),
#     project_description: str | None = Form(None),
#     client: str | None = Form(None),
#     industry: str | None = Form(None),
#     project_start_date: datetime | None = Form(None),
#     project_end_date: datetime | None = Form(None),
#     team_members: str | None = Form(None),
#     models: str | None = Form(None),
#     agent_selection_policy: str | None = Form(None),
#     credentials: HTTPAuthorizationCredentials | None = Depends(security),
# ):
#     """Edit an existing project without context updates.

#     PUT /v1/projects/edit/{project_id}
#     """
#     try:
#         tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

#         parsed_industry = None
#         if industry:
#             if industry.strip().startswith("["):
#                 try:
#                     parsed_industry = json.loads(industry)
#                 except json.JSONDecodeError:
#                     raise ValidationError("industry must be valid JSON array or comma-separated string")
#             else:
#                 parsed_industry = [item.strip() for item in industry.split(",") if item.strip()]

#         parsed_models = None
#         if models:
#             if models.strip().startswith("["):
#                 try:
#                     parsed_models = json.loads(models)
#                 except json.JSONDecodeError:
#                     raise ValidationError("models must be valid JSON array or comma-separated string")
#             else:
#                 parsed_models = [item.strip() for item in models.split(",") if item.strip()]

#         parsed_team_members = None
#         if team_members is not None:
#             if not team_members.strip():
#                 parsed_team_members = []
#             else:
#                 try:
#                     parsed_team_members = json.loads(team_members)
#                     if not isinstance(parsed_team_members, list):
#                         raise ValidationError("team_members must be a JSON array")
#                 except json.JSONDecodeError as e:
#                     raise ValidationError(f"team_members must be valid JSON: {str(e)}")

#         request = UpdateProjectRequest(
#             project_name=project_name,
#             project_type=project_type,
#             project_description=project_description,
#             client=client,
#             industry=parsed_industry,
#             project_start_date=project_start_date,
#             project_end_date=project_end_date,
#             team_members=parsed_team_members,
#             models=parsed_models,
#             agent_selection_policy=agent_selection_policy,
#         )

#         updated_project_id = update_project_new(
#             project_id=project_id,
#             tenant_id=tenant_id,
#             request=request,
#         )
        
#         _serialize = lambda v: (
#             v.isoformat() if hasattr(v, "isoformat") else
#             [i.model_dump(by_alias=True) if hasattr(i, "model_dump") else i for i in v] if isinstance(v, list) else
#             v
#         )
#         _changed_fields = {
#             k: _serialize(v)
#             for k, v in {
#                 "project_name": request.project_name,
#                 "project_type": request.project_type,
#                 "project_description": request.project_description,
#                 "client": request.client,
#                 "industry": request.industry,
#                 "team_members": request.team_members if request.team_members else None,
#                 "models": request.models,
#                 "agent_selection_policy": request.agent_selection_policy,
#                 "project_start_date": request.project_start_date,
#                 "project_end_date": request.project_end_date,
#             }.items()
#             if v is not None
#         }
#         emit_audit_event(
#             event_type="project.updated",
#             resource_type="project",
#             resource_id=str(updated_project_id),
#             tenant_id=tenant_id,
#             user_id=str(user_id),
#             project_id=updated_project_id,
#             event_data={
#                 "fields_audited": _changed_fields,
#                 "message": f"{actor_name} updated Project",
#             },
#         )

#         return UpdateProjectResponse(project_id=updated_project_id)

#     except NotFoundError as e:
#         raise HTTPException(
#             status_code=status.HTTP_404_NOT_FOUND,
#             detail=e.message if hasattr(e, "message") else str(e),
#         ) from e
#     except ValidationError as e:
#         raise HTTPException(
#             status_code=status.HTTP_400_BAD_REQUEST,
#             detail=e.details if getattr(e, "details", None) is not None else (e.message if hasattr(e, "message") else str(e)),
#         ) from e
#     except HTTPException:
#         raise
#     except Exception as e:
#         logger.error("Unexpected error in edit project: %s", e, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
#             detail="Failed to edit project",
#         ) from e

@router.put(
    "/edit/{project_id}",
    response_model=UpdateProjectResponse,
)
async def edit_project_handler(
    project_id: UUID,
    project_name: str | None = Form(None),
    project_type: str | None = Form(None),
    project_description: str | None = Form(None),
    client: str | None = Form(None),
    industry: str | None = Form(None),
    project_start_date: str | None = Form(None),
    project_end_date: str | None = Form(None),
    team_members: str | None = Form(None),
    models: str | None = Form(None),
    agent_selection_policy: str | None = Form(None),
    itsm_config: str | None = Form(None),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Edit an existing project without context updates.

    PUT /v1/projects/edit/{project_id}
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        # OPA-backed RBAC gate: only roles that grant ``project.metadata.edit``
        # (owner / editor) may proceed.  Members get a 403 here before any
        # mutation runs.  Capture the resolved role so we can enforce
        # editor-specific team-member rules below.
        access_context = ProjectAuthorizationService.require_permission(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=str(user_id),
            permission=ProjectPermission.METADATA_EDIT,
        )
        existing_project = get_project_entity(project_id, tenant_id, str(user_id))
        provided_fields: set[str] = set()

        if project_name is not None:
            provided_fields.add("project_name")
        if project_type is not None:
            provided_fields.add("project_type")
        if project_description is not None:
            provided_fields.add("project_description")
        if client is not None:
            provided_fields.add("client")
        if industry is not None:
            provided_fields.add("industry")
        if project_start_date is not None:
            provided_fields.add("project_start_date")
        if project_end_date is not None:
            provided_fields.add("project_end_date")
        if team_members is not None:
            provided_fields.add("team_members")
        if models is not None:
            provided_fields.add("models")
        if agent_selection_policy is not None:
            provided_fields.add("agent_selection_policy")
        if itsm_config is not None:
            provided_fields.add("itsm_config")

        previous_team_members = (
            existing_project.get("team_members")
            if isinstance(existing_project, dict)
            else getattr(existing_project, "team_members", None)
        )

        normalized_project_name = _normalize_optional_text_form(project_name)
        if project_name is not None and normalized_project_name is None:
            raise ValidationError("project_name cannot be empty")

        normalized_project_type = project_type.strip() if project_type is not None else None
        normalized_project_description = (
            project_description.strip() if project_description is not None else None
        )
        normalized_client = client.strip() if client is not None else None
        normalized_agent_selection_policy = (
            agent_selection_policy.strip() if agent_selection_policy is not None else None
        )
        normalized_project_start_date = _parse_optional_datetime_form(
            "project_start_date", project_start_date
        )
        normalized_project_end_date = _parse_optional_datetime_form(
            "project_end_date", project_end_date
        )

        if normalized_project_name is not None and is_duplicate_project_name(
            tenant_id,
            normalized_project_name,
            exclude_project_id=project_id,
        ):
            raise ValidationError("A project with the same name already exists.")

        parsed_industry = None
        if industry is not None:
            if not industry.strip():
                parsed_industry = []
            elif industry.strip().startswith("["):
                try:
                    parsed_industry = json.loads(industry)
                except json.JSONDecodeError:
                    raise ValidationError("industry must be valid JSON array or comma-separated string")
            else:
                parsed_industry = [item.strip() for item in industry.split(",") if item.strip()]

        parsed_models = None
        if models is not None:
            if not models.strip():
                parsed_models = []
            elif models.strip().startswith("["):
                try:
                    parsed_models = json.loads(models)
                except json.JSONDecodeError:
                    raise ValidationError("models must be valid JSON array or comma-separated string")
            else:
                parsed_models = [item.strip() for item in models.split(",") if item.strip()]

        parsed_team_members = None
        if team_members is not None:
            if not team_members.strip():
                parsed_team_members = []
            else:
                try:
                    parsed_team_members = json.loads(team_members)
                    if not isinstance(parsed_team_members, list):
                        raise ValidationError("team_members must be a JSON array")
                except json.JSONDecodeError as e:
                    raise ValidationError(f"team_members must be valid JSON: {str(e)}")

        if parsed_team_members is not None:
            _normalize_and_validate_team_member_roles(tenant_id=tenant_id, team_members=parsed_team_members)
        parsed_itsm_config = None
        if itsm_config is not None and str(itsm_config).strip():
            try:
                parsed_itsm_config = json.loads(itsm_config)
                if not isinstance(parsed_itsm_config, dict):
                    raise ValidationError("itsm_config must be a JSON object")
            except json.JSONDecodeError as e:
                raise ValidationError(f"itsm_config must be valid JSON: {e}") from e

        request = UpdateProjectRequest(
            project_name=normalized_project_name,
            project_type=normalized_project_type,
            project_description=normalized_project_description,
            client=normalized_client,
            industry=parsed_industry,
            project_start_date=normalized_project_start_date,
            project_end_date=normalized_project_end_date,
            team_members=parsed_team_members,
            models=parsed_models,
            agent_selection_policy=normalized_agent_selection_policy,
            itsm_config=parsed_itsm_config,
        )

        # Owner-uniqueness + editor-cannot-assign-owner invariants.  Run after
        # METADATA_EDIT has passed so a non-authorized caller still sees a 403
        # (not a validation message).  Skipped when team_members were not
        # supplied (None) — partial updates that don't touch membership are
        # unaffected.
        if request.team_members is not None:
            ProjectAuthorizationService.validate_team_member_changes(
                tenant_id=tenant_id,
                project_id=project_id,
                caller_role=access_context.role,
                caller_user_id=access_context.user_id,
                incoming_members=request.team_members,
            )

        updated_project_id = update_project_new(
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            request=request,
            provided_fields=provided_fields,
        )
        
        previous_fields = {
            "project_name": existing_project.get("project_name") if isinstance(existing_project, dict) else getattr(existing_project, "project_name", None),
            "project_type": existing_project.get("project_type") if isinstance(existing_project, dict) else getattr(existing_project, "project_type", None),
            "project_description": existing_project.get("description") if isinstance(existing_project, dict) else getattr(existing_project, "description", None),
            "client": existing_project.get("client") if isinstance(existing_project, dict) else getattr(existing_project, "client", None),
            "industry": existing_project.get("industry") if isinstance(existing_project, dict) else getattr(existing_project, "industry", None),
            "models": existing_project.get("models") if isinstance(existing_project, dict) else getattr(existing_project, "models", None),
            "agent_selection_policy": existing_project.get("agent_selection_policy") if isinstance(existing_project, dict) else getattr(existing_project, "agent_selection_policy", None),
            "project_start_date": existing_project.get("project_start_date") if isinstance(existing_project, dict) else getattr(existing_project, "project_start_date", None),
            "project_end_date": existing_project.get("project_end_date") if isinstance(existing_project, dict) else getattr(existing_project, "project_end_date", None),
        }
        _emit_project_field_level_audits(
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=updated_project_id,
            previous_fields=previous_fields,
            provided_fields=provided_fields,
            current_fields={
                "project_name": request.project_name,
                "project_type": request.project_type,
                "project_description": request.project_description,
                "client": request.client,
                "industry": request.industry,
                "models": request.models,
                "agent_selection_policy": request.agent_selection_policy,
                "project_start_date": request.project_start_date,
                "project_end_date": request.project_end_date,
            },
        )
        if request.team_members is not None:
            _emit_team_member_audits(
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=updated_project_id,
                previous_members=previous_team_members,
                current_members=request.team_members,
            )

        # ── Notifications (fire-and-forget) ──────────────────────────────
        _owner_id = (
            existing_project.get("user_id")
            if isinstance(existing_project, dict)
            else getattr(existing_project, "user_id", None)
        ) or str(user_id)
        _proj_name = (
            existing_project.get("project_name")
            if isinstance(existing_project, dict)
            else getattr(existing_project, "project_name", None)
        ) or str(updated_project_id)

        _detail_fields = {
            k: v
            for k, v in {
                "project_name": request.project_name,
                "project_type": request.project_type,
                "project_description": request.project_description,
                "client": request.client,
                "industry": request.industry,
                "project_start_date": request.project_start_date,
                "project_end_date": request.project_end_date,
            }.items()
            if v is not None
        }
        if _detail_fields:
            fire_project_details_updated(
                tenant_id=tenant_id,
                project_id=str(updated_project_id),
                project_name=_proj_name,
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_owner_id,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_project_details_updated(
                tenant_id=tenant_id,
                project_id=str(updated_project_id),
                project_name=_proj_name,
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_owner_id,
                access_token=credentials.credentials if credentials else None,
            )

        if request.team_members is not None:
            _prev_idx = _index_team_members(previous_team_members)
            _curr_idx = _index_team_members(request.team_members)
            for _mid in sorted(set(_curr_idx.keys()) - set(_prev_idx.keys())):
                fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    project_role=_curr_idx[_mid]["role"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
                event_helper.fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
            for _mid in sorted(set(_prev_idx.keys()) - set(_curr_idx.keys())):
                fire_team_member_removed(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    removed_user_id=_mid,
                    removed_user_name=_prev_idx[_mid]["display_name"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
                event_helper.fire_team_member_removed(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    removed_user_id=_mid,
                    removed_user_name=_prev_idx[_mid]["display_name"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
            for _mid in sorted(set(_curr_idx.keys()) & set(_prev_idx.keys())):
                _old_role = _sanitize_team_role(_prev_idx[_mid].get("role"))
                _new_role = _sanitize_team_role(_curr_idx[_mid].get("role"))
                if _old_role == _new_role:
                    continue
                fire_project_role_changed(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    affected_user_id=_mid,
                    old_role=_old_role,
                    new_role=_new_role,
                    access_token=credentials.credentials if credentials else None,
                )
        # ─────────────────────────────────────────────────────────────────

        return UpdateProjectResponse(project_id=updated_project_id)

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "PROJECT_NOT_FOUND"},
        ) from e
    except ForbiddenError as e:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error_code": "ACCESS_TO_PROJECT_DENIED"},
        ) from e
    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_humanize_error_detail(
                e.details if getattr(e, "details", None) is not None else (e.message if hasattr(e, "message") else str(e))
            ),
        ) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in edit project: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.UPDATE_FAILED,
            message="Failed to edit project",
            status_code=500,
        ) from e
    
    
@router.get("/all", response_model=list[ProjectResponse])
async def get_all_projects(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    """Return all projects that belong to the authenticated tenant."""
    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)

        return list_projects_for_tenant(tenant_id)

    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list projects: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list projects",
            status_code=500,
        ) from e


@router.get("/archived", response_model=list[ProjectResponse])
async def get_archived_projects(
    project_id: UUID | None = Query(default=None),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return archived (soft-deleted) projects that belong to the authenticated tenant."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        return list_archived_projects_for_tenant(
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=project_id,
        )

    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list archived projects: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list archived projects",
            status_code=500,
        ) from e


@router.get("/archived/{project_id}", response_model=ProjectResponse)
async def get_archived_project_by_id(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return a specific archived (soft-deleted) project for the authenticated tenant."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        projects = list_archived_projects_for_tenant(
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=project_id,
        )
        if not projects:
            raise NotFoundError(
                f"Archived project with id {project_id} not found",
                code=ProjectErrors.NOT_FOUND,
            )
        return projects[0]

    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in get archived project by id: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.FETCH_FAILED,
            message="Failed to fetch archived project",
            status_code=500,
        ) from e


@router.post("/{project_id}/restore", status_code=status.HTTP_200_OK)
async def restore_project_by_id(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Restore a previously archived project and its related chat sessions."""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        # The project is archived, so resolve_role must look it up with
        # ``require_active=False``.  Only owners (project.archive) may restore.
        role = ProjectAuthorizationService.resolve_role(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=str(user_id),
            require_active=False,
        )
        if role is None:
            raise ForbiddenError("Access to project denied")
        if not _opa_evaluate_project_permission(
            tenant_id=tenant_id,
            user_id=str(user_id),
            user_roles=[role],
            permission_key=ProjectPermission.ARCHIVE.value,
            project_id=str(project_id),
        ).allow:
            raise ForbiddenError("Permission denied")

        # Fetch owner + members while the project is still archived so we can notify after restore.
        _creator_id, _proj_name, _member_ids = get_project_notification_data(project_id, tenant_id)

        restore_project(project_id=project_id, tenant_id=tenant_id)

        emit_audit_event(
            event_type="project.restored",
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={"message": "The project has been restored from archive"},
        )

        # ── Notifications (fire-and-forget) ──────────────────────────────
        if _creator_id:
            fire_project_restored(
                tenant_id=tenant_id,
                project_id=str(project_id),
                project_name=_proj_name or str(project_id),
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_creator_id,
                all_member_user_ids=_member_ids,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_project_restored(
                tenant_id=tenant_id,
                project_id=str(project_id),
                project_name=_proj_name or str(project_id),
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_creator_id,
                all_member_user_ids=_member_ids,
                access_token=credentials.credentials if credentials else None,
            )
        # ─────────────────────────────────────────────────────────────────

        return {"project_id": str(project_id), "restored": True}

    except ForbiddenError as e:
        raise ForbiddenError(e.message, code=ProjectErrors.ACCESS_DENIED) from e
    except NotFoundError as e:
        raise NotFoundError(e.message, code=ProjectErrors.NOT_FOUND) from e
    except ValidationError as e:
        raise ValidationError(
            e.message if hasattr(e, "message") else str(e),
            code=ProjectErrors.VALIDATION_ERROR,
        ) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in restore project: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.RESTORE_FAILED,
            message="Failed to restore project",
            status_code=500,
        ) from e


@router.get("", response_model=ProjectListByUserResponse)
@router.get("/", response_model=ProjectListByUserResponse, include_in_schema=False)
async def get_login_user_projects(credentials: HTTPAuthorizationCredentials | None = Depends(security), project_type: str | None = Query(default=None)):
    """Return projects for the authenticated user split into 'created_by_me' and 'assigned_to_me'."""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        return list_projects_for_user_categorized(tenant_id, str(user_id), project_type=project_type)

    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list my projects: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list user projects",
            status_code=500,
        ) from e

@router.get("/clients", response_model=list[ProjectClientDropdownResponse])
async def get_clients(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return [ProjectClientDropdownResponse(**client) for client in CLIENT_DROPDOWN_VALUES]
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list clients: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list clients",
            status_code=500,
        ) from e


@router.get("/industries", response_model=list[ProjectIndustryDropdownResponse])
async def get_industries(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return [ProjectIndustryDropdownResponse(**industry) for industry in INDUSTRY_DROPDOWN_VALUES]
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list industries: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list industries",
            status_code=500,
        ) from e


@router.get("/type", response_model=list[str])
async def get_project_types(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return PROJECT_TYPE_DROPDOWN_VALUES
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list project types: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list project types",
            status_code=500,
        ) from e




@router.get("/team-members", response_model=list[ProjectTeamMemberDropdownResponse])
async def get_team_members(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return [ProjectTeamMemberDropdownResponse(**member) for member in TEAM_MEMBERS_DROPDOWN_VALUES]
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list team members: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list team members",
            status_code=500,
        ) from e


@router.get("/models", response_model=list[ProjectModelDropdownResponse])
async def get_models(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return [ProjectModelDropdownResponse(**model) for model in MODELS_DROPDOWN_VALUES]
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list models: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list models",
            status_code=500,
        ) from e


@router.get("/agent_selection_policies", response_model=list[ProjectAgentSelectionPolicyDropdownResponse])
async def get_agent_selection_policies(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)

        return [
            ProjectAgentSelectionPolicyDropdownResponse(**policy)
            for policy in AGENT_SELECTION_POLICY_DROPDOWN_VALUES
        ]
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list agent selection policies: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list agent selection policies",
            status_code=500,
        ) from e


@router.get("/roles", response_model=list[ProjectRoleDropdownResponse])
async def get_roles(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        return [ProjectRoleDropdownResponse(**role) for role in PROJECT_ROLE_DROPDOWN_VALUES]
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
        _tenant_id, _user_id = require_any_role(credentials, {"admin", "manager"})

        return await run_in_threadpool(list_all_keycloak_users)
    except KeycloakAdminError as e:
        logger.error("Keycloak admin error in list users: %s", e)
        raise AppException(
            code=ProjectErrors.EXTERNAL_SERVICE_ERROR,
            message=str(e),
            status_code=502,
        ) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in list users: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.LIST_FAILED,
            message="Failed to list users",
            status_code=500,
        ) from e


# @router.get("/{project_id}", response_model=ProjectResponse)
# async def api_get_project(
#     project_id: UUID, credentials: HTTPAuthorizationCredentials | None = Depends(security)
# ):
#     try:
#         tenant_id, user_id = extract_tenant_and_user(credentials)

#         project = get_project(project_id, str(user_id))

#         if project.tenant_id != tenant_id:
#             raise HTTPException(
#                 status_code=status.HTTP_403_FORBIDDEN, detail="Access to project denied"
#             )

#         return project

#     except NotFoundError as e:
#         raise HTTPException(
#             status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)
#         ) from e
#     except HTTPException:
#         raise
#     except Exception as e:
#         logger.error("Unexpected error in get project: %s", e, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
#             detail="Failed to get project",
#         ) from e


@router.get("/{project_id}/audit-events", response_model=ProjectAuditLogResponse)
async def get_project_audit_events(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return the activity log for a project grouped by category.

    Categories: general, context, policies, team-members
    Entries are ordered most-recent first within each category.
    """
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        # Reuse canonical project access checks so only project members can read audit logs.
        get_project_entity(project_id, tenant_id, str(user_id))

        events_sql = """
            SELECT
                id,
                event_type,
                user_id,
                event_data,
                occurred_at
            FROM audit_events
            WHERE tenant_id = %s
              AND project_id = %s::uuid
            ORDER BY occurred_at DESC
        """

        connection = None
        try:
            connection = get_connection()
            with connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(events_sql, (tenant_id, str(project_id)))
                rows = cursor.fetchall()

            # Build username map
            unique_user_ids = sorted(
                {
                    str(row.get("user_id"))
                    for row in rows
                    if row.get("user_id") is not None and str(row.get("user_id")).strip()
                }
            )
            username_map: dict[str, str] = {}
            if unique_user_ids:
                user_sql = """
                    SELECT
                        u.user_id,
                        COALESCE(
                            NULLIF(u.display_name, ''),
                            NULLIF(u.name, ''),
                            NULLIF(u.preferred_username, ''),
                            NULLIF(CONCAT_WS(' ', u.given_name, u.family_name), ''),
                            NULLIF(u.email, ''),
                            u.user_id
                        ) AS username
                    FROM "user" u
                    WHERE u.tenant_id = %s
                      AND u.user_id = ANY(%s)
                """
                with connection.cursor(row_factory=dict_row) as cursor:
                    cursor.execute(user_sql, (tenant_id, unique_user_ids))
                    user_rows = cursor.fetchall()
                username_map = {
                    str(r["user_id"]): str(r["username"])
                    for r in user_rows
                    if r.get("user_id") and r.get("username")
                }

            # Fetch current project team members from Project.team_members JSON.
            active_member_sql = """
                SELECT team_members
                FROM project
                WHERE tenant_id = %s
                  AND project_id = %s::uuid
                  AND deleted_at IS NULL
                LIMIT 1
            """
            with connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute(active_member_sql, (tenant_id, str(project_id)))
                project_row = cursor.fetchone() or {}

            team_members_payload = project_row.get("team_members")
            active_members = team_members_payload if isinstance(team_members_payload, list) else []

            active_user_ids = sorted(
                {
                    str(member.get("user_id") or member.get("id")).strip()
                    for member in active_members
                    if isinstance(member, dict)
                    and str(member.get("user_id") or member.get("id") or "").strip()
                }
            )

            # Ensure username map also covers current team members.
            missing_user_ids = [uid for uid in active_user_ids if uid not in username_map]
            if missing_user_ids:
                user_sql = """
                    SELECT
                        u.user_id,
                        COALESCE(
                            NULLIF(u.display_name, ''),
                            NULLIF(u.name, ''),
                            NULLIF(u.preferred_username, ''),
                            NULLIF(CONCAT_WS(' ', u.given_name, u.family_name), ''),
                            NULLIF(u.email, ''),
                            u.user_id
                        ) AS username
                    FROM "user" u
                    WHERE u.tenant_id = %s
                      AND u.user_id = ANY(%s)
                """
                with connection.cursor(row_factory=dict_row) as cursor:
                    cursor.execute(user_sql, (tenant_id, missing_user_ids))
                    team_user_rows = cursor.fetchall()
                for team_user_row in team_user_rows:
                    uid = team_user_row.get("user_id")
                    uname = team_user_row.get("username")
                    if uid and uname:
                        username_map[str(uid)] = str(uname)
        finally:
            if connection is not None:
                try:
                    connection.close()
                except Exception:
                    logger.exception("Failed to close audit query DB connection")

        grouped = ProjectAuditEventsGrouped()

        for row in rows:
            event_type: str = row.get("event_type") or ""
            event_data: dict = row.get("event_data") or {}
            occurred_at = row.get("occurred_at")
            uid = str(row.get("user_id")) if row.get("user_id") else None

            # Resolve username: prefer actor_name embedded in event_data
            actor_name = event_data.get("actor_name")
            if isinstance(actor_name, str) and actor_name.strip():
                resolved_username = actor_name.strip()
            elif uid:
                resolved_username = username_map.get(uid, uid)
            else:
                resolved_username = "System"

            # Resolve message from event_data
            message = str(event_data.get("message") or event_type)

            # Determine category
            category = _classify_audit_event(event_type, event_data)

            # Hide case-specific journey/step updates from project-level general events.
            if category == "general" and _should_exclude_project_general_message(message):
                continue

            entry = ProjectAuditEntry(
                message=message,
                timestamp=occurred_at,
                username=resolved_username,
            )
            if category == "context":
                grouped.context.append(entry)
            elif category == "policies":
                grouped.policies.append(entry)
            elif category == "team-members":
                grouped.team_members.append(entry)
            elif category == "chat-sessions":
                grouped.chat_sessions.append(entry)
            else:
                grouped.general.append(entry)

        # Build users list from current team members and audit-log actors.
        # Team members are always active, while historical audit-only actors are inactive.
        active_user_ids_set: set[str] = set()
        users_by_name: dict[str, bool] = {}

        for member in active_members:
            if not isinstance(member, dict):
                continue

            member_id_text = str(member.get("user_id") or member.get("id") or "").strip()
            if not member_id_text:
                continue

            active_user_ids_set.add(member_id_text)
            member_username = username_map.get(member_id_text)
            if not member_username:
                first_name = str(member.get("first_name") or member.get("firstName") or "").strip()
                last_name = str(member.get("last_name") or member.get("lastName") or "").strip()
                full_name = " ".join(part for part in [first_name, last_name] if part).strip()
                member_username = full_name or member_id_text

            if member_username:
                users_by_name[member_username] = True

        for row in rows:
            uid = str(row.get("user_id")).strip() if row.get("user_id") is not None else None
            event_data_row: dict = row.get("event_data") or {}
            actor_name = event_data_row.get("actor_name")

            if isinstance(actor_name, str) and actor_name.strip():
                uname = actor_name.strip()
            elif uid:
                uname = username_map.get(uid, uid)
            else:
                continue

            if uname in users_by_name:
                continue

            users_by_name[uname] = bool(uid and uid in active_user_ids_set)

        users = [
            ProjectAuditUser(username=username, active=is_active)
            for username, is_active in users_by_name.items()
        ]

        return ProjectAuditLogResponse(
            project_id=str(project_id),
            audit_events=grouped,
            users=users,
        )

    except ForbiddenError as e:
        raise ForbiddenError(e.message, code=ProjectErrors.ACCESS_DENIED) from e
    except NotFoundError as e:
        raise NotFoundError(e.message, code=ProjectErrors.NOT_FOUND) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error fetching project audit events: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.FETCH_FAILED,
            message="Failed to fetch project audit events",
            status_code=500,
        ) from e


def _classify_audit_event(event_type: str, event_data: dict) -> str:
    """Map an audit event to one of the five display categories."""
    if "context" in event_type:
        return "context"
    if "polic" in event_type:
        return "policies"
    if "team" in event_type or "member" in event_type:
        return "team-members"
    if "chat" in event_type or "session" in event_type:
        return "chat-sessions"
    if event_type in ("project.created", "project.updated", "project.deleted", "project.archived", "project.draft"):
        # If the only audited field is team_members it is a team-member change
        fields_audited = event_data.get("fields_audited")
        if isinstance(fields_audited, dict) and list(fields_audited.keys()) == ["team_members"]:
            return "team-members"
        message = str(event_data.get("message") or "").lower()
        if "team member" in message:
            return "team-members"
    return "general"


def _should_exclude_project_general_message(message: str) -> bool:
    normalized = str(message or "").strip().lower()
    return normalized in _PROJECT_GENERAL_MESSAGE_EXCLUSIONS


@router.get("/{project_id}", response_model=ProjectEntityResponse)
async def api_get_project(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        # Resolve the caller's project role once so we can both decide how
        # to filter the embedded journey/session lists (AC5/AC6/AC7) and
        # build the capability block returned to the UI. A missing role is
        # not fatal here — get_project_entity itself runs the
        # access-denied check via _project_has_access, so we let it raise
        # ForbiddenError consistently rather than duplicating the surface.
        caller_role = ProjectAuthorizationService.resolve_role(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=str(user_id),
            require_active=True,
        )
        # Derive view-all flags from the in-process permission matrix
        # (mirror of the central Rego module). Used here only to decide
        # whether to scope embedded lists to the caller; write actions
        # still hit OPA via require_permission so policy stays the
        # authoritative source for enforcement.
        granted = fallback_permissions_for_role(caller_role)
        sees_all_journeys = ProjectPermission.JOURNEY_VIEW_ALL.value in granted
        sees_all_sessions = ProjectPermission.SESSION_VIEW_ALL.value in granted

        project = get_project_entity(
            project_id,
            tenant_id,
            str(user_id),
            filter_sessions_to_user_id=None if sees_all_sessions else str(user_id),
            filter_journeys_to_user_id=None if sees_all_journeys else str(user_id),
        )

        # Attach the caller's role + capability flags so the UI can gate
        # actions in the same round-trip that fetches the project.  The
        # flags are derived from the in-process matrix (mirror of the
        # central Rego module); write actions still go through OPA for
        # the authoritative decision, so this block is advisory only.
        caps = ProjectAuthorizationService.get_capabilities(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=str(user_id),
        )
        if caps is not None:
            project.permissions = ProjectPermissionsBlock(
                role=caps.role,
                capabilities=caps.capabilities,
            )

        return project
    except ForbiddenError as e:
        raise ForbiddenError(e.message, code=ProjectErrors.ACCESS_DENIED) from e
    except NotFoundError as e:
        raise NotFoundError(e.message, code=ProjectErrors.NOT_FOUND) from e
    except ValidationError as e:
        raise ValidationError(
            e.details if getattr(e, "details", None) is not None else e.message,
            code=ProjectErrors.VALIDATION_ERROR,
        ) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in get project: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.FETCH_FAILED,
            message="Failed to get project",
            status_code=500,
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
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        access_context = ProjectAuthorizationService.require_permission(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=str(user_id),
            permission=ProjectPermission.METADATA_EDIT,
        )
        existing_project = get_project(project_id, str(user_id))
        previous_team_members = getattr(existing_project, "team_members", None)
        if request.team_members is not None:
            _normalize_and_validate_team_member_roles(tenant_id=tenant_id, team_members=request.team_members)

        # Enforce owner uniqueness + editor cannot promote to Owner.  Same
        # invariant as the edit-project handler — keep the two endpoints in
        # lockstep so callers can't bypass the rule by picking a different
        # update route.
        if request.team_members is not None:
            ProjectAuthorizationService.validate_team_member_changes(
                tenant_id=tenant_id,
                project_id=project_id,
                caller_role=access_context.role,
                caller_user_id=access_context.user_id,
                incoming_members=[
                    member.model_dump(by_alias=True) for member in request.team_members
                ],
            )

        updated_project_id = update_project(
            project_id=project_id,
            tenant_id=tenant_id,
            project_name=request.project_name,
            client=request.client,
            industry=request.industry,
            team_members=(
                [member.model_dump(by_alias=True) for member in request.team_members]
                if request.team_members is not None
                else None
            ),
            models=request.models,
            agent_selection_policy=request.agent_selection_policy,
            description=request.description,
            attachments=(
                [attachment.model_dump(by_alias=True) for attachment in request.attachments]
                if request.attachments is not None
                else None
            ),
            classification=request.classification,
            project_start_date=request.project_start_date,
            project_end_date=request.project_end_date,
            status=request.status,
        )

        previous_fields = {
            "project_name": getattr(existing_project, "project_name", None),
            "client": getattr(existing_project, "client", None),
            "industry": getattr(existing_project, "industry", None),
            "models": getattr(existing_project, "models", None),
            "agent_selection_policy": getattr(existing_project, "agent_selection_policy", None),
            "project_description": getattr(existing_project, "description", None),
            "classification": getattr(existing_project, "classification", None),
            "project_start_date": getattr(existing_project, "project_start_date", None),
            "project_end_date": getattr(existing_project, "project_end_date", None),
            "status": getattr(existing_project, "status", None),
        }

        provided_fields = {
            field_name
            for field_name in request.model_fields_set
            if field_name in previous_fields and getattr(request, field_name) is not None
        }

        _emit_project_field_level_audits(
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=updated_project_id,
            previous_fields=previous_fields,
            provided_fields=provided_fields,
            current_fields={
                "project_name": request.project_name,
                "client": request.client,
                "industry": request.industry,
                "models": request.models,
                "agent_selection_policy": request.agent_selection_policy,
                "project_description": request.description,
                "classification": request.classification,
                "project_start_date": request.project_start_date,
                "project_end_date": request.project_end_date,
                "status": request.status,
            },
        )
        if request.team_members is not None:
            _emit_team_member_audits(
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=updated_project_id,
                previous_members=previous_team_members,
                current_members=request.team_members,
            )

        # ── Notifications (fire-and-forget) ──────────────────────────────
        _owner_id = get_project_creator_id(updated_project_id, tenant_id) or str(user_id)
        _proj_name = getattr(existing_project, "project_name", str(updated_project_id))

        _detail_fields = {
            k: v
            for k, v in {
                "project_name": request.project_name,
                "client": request.client,
                "industry": request.industry,
                "description": request.description,
                "classification": request.classification,
                "project_start_date": request.project_start_date,
                "project_end_date": request.project_end_date,
                "status": request.status,
            }.items()
            if v is not None
        }
        if _detail_fields:
            fire_project_details_updated(
                tenant_id=tenant_id,
                project_id=str(updated_project_id),
                project_name=_proj_name,
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_owner_id,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_project_details_updated(
                tenant_id=tenant_id,
                project_id=str(updated_project_id),
                project_name=_proj_name,
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_owner_id,
                access_token=credentials.credentials if credentials else None,
            )

        if request.team_members is not None:
            _prev_idx = _index_team_members(previous_team_members)
            _curr_idx = _index_team_members(request.team_members)
            for _mid in sorted(set(_curr_idx.keys()) - set(_prev_idx.keys())):
                fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    project_role=_curr_idx[_mid]["role"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
                event_helper.fire_team_member_added(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    added_user_id=_mid,
                    added_user_name=_curr_idx[_mid]["display_name"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
            for _mid in sorted(set(_prev_idx.keys()) - set(_curr_idx.keys())):
                fire_team_member_removed(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    removed_user_id=_mid,
                    removed_user_name=_prev_idx[_mid]["display_name"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
                event_helper.fire_team_member_removed(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    removed_user_id=_mid,
                    removed_user_name=_prev_idx[_mid]["display_name"],
                    owner_user_id=_owner_id,
                    access_token=credentials.credentials if credentials else None,
                )
            for _mid in sorted(set(_curr_idx.keys()) & set(_prev_idx.keys())):
                _old_role = _sanitize_team_role(_prev_idx[_mid].get("role"))
                _new_role = _sanitize_team_role(_curr_idx[_mid].get("role"))
                if _old_role == _new_role:
                    continue
                fire_project_role_changed(
                    tenant_id=tenant_id,
                    project_id=str(updated_project_id),
                    project_name=_proj_name,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    affected_user_id=_mid,
                    old_role=_old_role,
                    new_role=_new_role,
                    access_token=credentials.credentials if credentials else None,
                )
        # ─────────────────────────────────────────────────────────────────

        project = get_project(updated_project_id, str(user_id))
        if project.tenant_id != tenant_id:
            raise ForbiddenError("Access to project denied", code=ProjectErrors.ACCESS_DENIED)

        return project

    except ForbiddenError as e:
        raise ForbiddenError(e.message, code=ProjectErrors.ACCESS_DENIED) from e
    except NotFoundError as e:
        raise NotFoundError(e.message, code=ProjectErrors.NOT_FOUND) from e
    except ValidationError as e:
        raise ValidationError(e.message, code=ProjectErrors.VALIDATION_ERROR) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in update project: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.UPDATE_FAILED,
            message="Failed to update project",
            status_code=500,
        ) from e


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project_by_id(
    project_id: UUID,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Archive a project and soft-delete its related chat sessions."""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        ProjectAuthorizationService.require_permission(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=str(user_id),
            permission=ProjectPermission.ARCHIVE,
        )

        # Fetch owner + members BEFORE deletion so we can notify them afterward
        _creator_id, _proj_name, _member_ids = get_project_notification_data(project_id, tenant_id)

        delete_project(project_id=project_id, tenant_id=tenant_id)

        emit_audit_event(
            event_type="project.archived",
            resource_type="project",
            resource_id=str(project_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            event_data={
                "message": "Project archived.",
            },
        )

        # ── Notifications (fire-and-forget) ──────────────────────────────
        if _creator_id:
            fire_project_archived(
                tenant_id=tenant_id,
                project_id=str(project_id),
                project_name=_proj_name or str(project_id),
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_creator_id,
                all_member_user_ids=_member_ids,
                access_token=credentials.credentials if credentials else None,
            )
            event_helper.fire_project_archived(
                tenant_id=tenant_id,
                project_id=str(project_id),
                project_name=_proj_name or str(project_id),
                actor_id=str(user_id),
                actor_name=actor_name,
                owner_user_id=_creator_id,
                all_member_user_ids=_member_ids,
                access_token=credentials.credentials if credentials else None,
            )
        # ─────────────────────────────────────────────────────────────────

        return Response(status_code=status.HTTP_204_NO_CONTENT)

    except ForbiddenError as e:
        raise ForbiddenError(e.message, code=ProjectErrors.ACCESS_DENIED) from e
    except NotFoundError as e:
        raise NotFoundError(e.message, code=ProjectErrors.NOT_FOUND) from e
    except ValidationError as e:
        raise ValidationError(
            e.message if hasattr(e, "message") else str(e),
            code=ProjectErrors.VALIDATION_ERROR,
        ) from e
    except (AppException, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in delete project: %s", e, exc_info=True)
        raise AppException(
            code=ProjectErrors.DELETE_FAILED,
            message="Failed to delete project",
            status_code=500,
        ) from e
