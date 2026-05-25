"""Service layer for project creation (POST /v1/projects/)."""

import logging
import os
import re
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID, uuid4

import requests
from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlmodel import Session, select

from app.api.exceptions import ForbiddenError, NotFoundError, ValidationError
from app.core.security import exchange_token_for_audience
from app.db.engine import engine
from app.db.models import (
    ChatSession,
    ConversationHistory,
    Journey,
    JourneyChatSession,
    JourneyCollaborator,
    Project,
    ProjectContext,
    ProjectTeamMember as ProjectTeamMemberRecord,
    Tenant,
    User,
)
from app.models.project import ProjectChatSessionInfo
from app.models.project_new import (
    CreateProjectRequest,
    ProjectContextEntityResponse,
    ProjectEntityResponse,
    ProjectJourneyInfo,
    UpdateProjectRequest,
)
from app.services.project_service import (
    _normalize_team_members_for_response,
    create_user,
    user_exists,
)


logger = logging.getLogger(__name__)

_EM_PROJECT_ID_PATTERN = re.compile(r"^PR_\d{6}_\d{2}$")


def _ensure_tenant_exists(session: Session, tenant_id: str) -> None:
    """Create tenant if it doesn't exist."""
    statement = select(Tenant).where(Tenant.tenant_id == tenant_id)
    tenant = session.exec(statement).first()
    if not tenant:
        tenant = Tenant(tenant_id=tenant_id, name=tenant_id)
        session.add(tenant)


def _validate_project_dates(
    start_date: Optional[datetime],
    end_date: Optional[datetime],
) -> None:
    """Validate that end_date is after start_date."""
    if start_date and end_date:
        if end_date <= start_date:
            raise ValidationError(
                "project_end_date must be later than project_start_date"
            )


def _build_team_members_jsonb(team_members: list[dict]) -> list[dict]:
    """Build team members list for JSONB storage."""
    if not team_members:
        return []
    
    result = []
    for member in team_members:
        result.append({
            "user_id": member.get("user_id") or member.get("id"),
            "first_name": member.get("first_name"),
            "last_name": member.get("last_name"),
            "role": member.get("role"),
            "role_id": member.get("role_id"),
            "email": member.get("email")
        })
    
    return result


def _extract_owner_user_id(team_members: list[dict]) -> Optional[str]:
    """Return the user_id whose role indicates owner from payload team_members."""
    for member in team_members:
        role = str(member.get("role") or "").strip().lower()
        candidate_user_id = member.get("user_id")
        if candidate_user_id and (role == "owner" or "owner" in role):
            return str(candidate_user_id)

    return None


def _project_has_access(session: Session, project: Project, tenant_id: str, user_id: str) -> bool:
    """Return True when the user can access the project."""
    if project.user_id == user_id or project.created_by == user_id:
        return True

    for member in project.team_members or []:
        if not isinstance(member, dict):
            continue
        member_user_id = member.get("user_id") or member.get("id")
        if member_user_id is not None and str(member_user_id) == user_id:
            return True

    team_member_stmt = select(ProjectTeamMemberRecord).where(
        ProjectTeamMemberRecord.project_id == project.project_id,
        ProjectTeamMemberRecord.user_id == user_id,
        ProjectTeamMemberRecord.tenant_id == tenant_id,
    )
    return session.exec(team_member_stmt).first() is not None


def _ensure_rbac_assignment_for_team_member(
    session: Session,
    *,
    tenant_id: str,
    project_id: UUID,
    user_id: str,
    role_id: UUID,
) -> None:
    """Create or reactivate an RBAC assignment for a team member on a project.
    
    This ensures that when a team member is added to a project with a role_id,
    the corresponding RBAC assignment is created/updated.
    """
    from app.db.models import RbacRole, RbacRoleAssignment
    from app.models.rbac import RoleAssignmentCreateRequest
    
    # Verify role exists and is active
    role = session.exec(
        select(RbacRole).where(
            RbacRole.role_id == role_id,
            RbacRole.tenant_id == tenant_id,
            RbacRole.is_active == True,  # noqa: E712
        )
    ).first()
    if not role:
        raise ValidationError(f"Role {role_id} not found or is inactive")
    
    # Create or reactivate assignment at project scope
    existing = session.exec(
        select(RbacRoleAssignment).where(
            RbacRoleAssignment.tenant_id == tenant_id,
            RbacRoleAssignment.user_id == user_id,
            RbacRoleAssignment.role_id == role_id,
            RbacRoleAssignment.scope_type == "project",
            RbacRoleAssignment.scope_id == str(project_id),
        )
    ).first()
    
    if existing:
        if not existing.is_active:
            existing.is_active = True
            existing.updated_at = datetime.now(timezone.utc)
            session.add(existing)
    else:
        assignment = RbacRoleAssignment(
            tenant_id=tenant_id,
            role_id=role_id,
            user_id=user_id,
            scope_type="project",
            scope_id=str(project_id),
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        session.add(assignment)


def _evaluate_team_member_capabilities(
    session: Session,
    *,
    tenant_id: str,
    project_id: UUID,
    user_id: str,
) -> dict[str, bool]:
    """Evaluate all project capabilities for a team member.
    
    Returns a dict with capability keys (view_metadata, edit_metadata, etc.)
    and their boolean values indicating whether the user has that permission.
    """
    from app.services.rbac_service import RbacService
    from app.services.project_authorization_service import ProjectPermission
    
    capabilities = {
        "view_metadata": False,
        "edit_metadata": False,
        "manage_members": False,
        "archive_project": False,
        "delete_project": False,
    }
    
    permission_map = {
        "view_metadata": ProjectPermission.READ,
        "edit_metadata": ProjectPermission.METADATA_EDIT,
        "manage_members": ProjectPermission.MEMBER_MANAGE,
        "archive_project": ProjectPermission.PROJECT_ARCHIVE,
        "delete_project": ProjectPermission.PROJECT_DELETE,
    }
    
    for capability_key, permission in permission_map.items():
        has_permission, _, _ = RbacService.evaluate_permission(
            session,
            tenant_id=tenant_id,
            user_id=user_id,
            permission_key=permission.value,
            scope_type="project",
            scope_id=str(project_id),
        )
        capabilities[capability_key] = has_permission
    
    return capabilities


def _enrich_team_members_with_capabilities(
    session: Session,
    *,
    tenant_id: str,
    project_id: UUID,
    team_members: list[dict],
) -> list[dict]:
    """Enrich team members with role_id and capabilities.
    
    For each team member, evaluates their permissions and returns
    the full team member object with capabilities nested.
    """
    enriched = []
    
    for member in team_members:
        user_id = member.get("user_id") or member.get("id")
        if not user_id:
            continue
        
        capabilities = _evaluate_team_member_capabilities(
            session,
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=str(user_id),
        )
        
        enriched.append({
            "id": user_id,
            "first_name": member.get("first_name"),
            "last_name": member.get("last_name"),
            "role": member.get("role"),
            "role_id": member.get("role_id"),
            "email": member.get("email"),
            "capabilities": capabilities,
        })
    
    return enriched


def _sync_rbac_assignments(
    session: Session,
    *,
    tenant_id: str,
    project_id: UUID,
    incoming_team_members: list[dict],
) -> None:
    """Sync RBAC assignments to match team member list.
    
    Deactivates assignments for users not in the incoming list.
    """
    from app.db.models import RbacRoleAssignment
    
    # Collect user IDs in incoming team_members
    incoming_user_ids = set()
    for member in incoming_team_members:
        user_id = member.get("user_id") or member.get("id")
        if user_id:
            incoming_user_ids.add(str(user_id))
    
    # Find all active assignments for this project
    existing_assignments = session.exec(
        select(RbacRoleAssignment).where(
            RbacRoleAssignment.tenant_id == tenant_id,
            RbacRoleAssignment.scope_type == "project",
            RbacRoleAssignment.scope_id == str(project_id),
            RbacRoleAssignment.is_active == True,  # noqa: E712
        )
    ).all()
    
    # Deactivate assignments for users no longer in team
    for assignment in existing_assignments:
        if assignment.user_id not in incoming_user_ids:
            assignment.is_active = False
            assignment.updated_at = datetime.now(timezone.utc)
            session.add(assignment)


_CAPABILITY_PERMISSION_MAP = {
    "view_metadata": "project.metadata.view",
    "edit_metadata": "project.metadata.edit",
    "manage_members": "project.member.manage",
    "archive_project": "project.archive",
    "delete_project": "project.delete",
}


def batch_evaluate_capabilities_for_projects(
    tenant_id: str,
    project_ids: list[UUID],
) -> dict[str, dict[str, dict[str, bool]]]:
    """Evaluate capabilities for all team members across multiple projects in 3 DB queries.

    Returns a nested dict: ``{project_id_str: {user_id: {capability_key: bool}}}``.
    Projects/users not in the result have no active RBAC assignment.
    """
    from app.db.models import RbacPermission, RbacRole, RbacRoleAssignment, RbacRolePermission

    if not project_ids:
        return {}

    project_id_strs = [str(pid) for pid in project_ids]

    with Session(engine) as session:
        # Query 1: all active project-scope assignments for the given projects
        assignments_rows = session.exec(
            select(RbacRoleAssignment, RbacRole)
            .join(RbacRole, RbacRole.role_id == RbacRoleAssignment.role_id)
            .where(
                RbacRoleAssignment.tenant_id == tenant_id,
                RbacRoleAssignment.scope_type == "project",
                RbacRoleAssignment.scope_id.in_(project_id_strs),
                RbacRoleAssignment.is_active == True,  # noqa: E712
                RbacRole.is_active == True,  # noqa: E712
            )
        ).all()

        if not assignments_rows:
            return {}

        role_ids = {role.role_id for _, role in assignments_rows}

        # Query 2: permission keys for those roles
        rp_rows = session.exec(
            select(RbacRolePermission.role_id, RbacPermission.permission_key)
            .join(RbacPermission, RbacPermission.permission_id == RbacRolePermission.permission_id)
            .where(
                RbacRolePermission.tenant_id == tenant_id,
                RbacRolePermission.role_id.in_(role_ids),
                RbacPermission.is_active == True,  # noqa: E712
            )
        ).all()

    # Build role_id -> set of permission keys
    role_to_perms: dict[UUID, set[str]] = {}
    for role_id, perm_key in rp_rows:
        role_to_perms.setdefault(role_id, set()).add(perm_key)

    # Build {project_id_str: {user_id: {capability: bool}}}
    result: dict[str, dict[str, dict[str, bool]]] = {}
    for assignment, role in assignments_rows:
        perms = role_to_perms.get(role.role_id, set())
        capabilities = {cap: perm_key in perms for cap, perm_key in _CAPABILITY_PERMISSION_MAP.items()}
        result.setdefault(assignment.scope_id, {})[assignment.user_id] = capabilities

    return result


def list_project_chat_sessions_for_project(
    session: Session,
    project_id: UUID,
    tenant_id: str,
    filter_to_user_id: str | None = None,
) -> list[ProjectChatSessionInfo]:
    """List chat sessions for a project, optionally scoped to one owner, with title from `chat_session` and last activity from `conversation_history`.

    `last_accessed` is the latest `created_at` among rows for that chat (and tenant), scoped to this
    `project_id` when set on history rows, or any row with NULL `project_id` (legacy messages).

    When `filter_to_user_id` is provided only sessions owned by that user are returned (AC6/AC7 —
    Editor/Member role visibility is restricted to their own sessions and their linked journeys).
    Project Owners pass None to receive all sessions for full governance visibility (AC5).
    """
    # Generated by GitHub Copilot
    stmt_cs = select(ChatSession).where(
        ChatSession.project_id == project_id,
        ChatSession.tenant_id == tenant_id,
        ChatSession.is_deleted == False,  # noqa: E712
    )
    if filter_to_user_id is not None:
        stmt_cs = stmt_cs.where(ChatSession.user_id == filter_to_user_id)
    sessions = list(session.exec(stmt_cs).all())
    items: list[ProjectChatSessionInfo] = []
    for cs in sessions:
        max_stmt = (
            select(func.max(ConversationHistory.created_at))
            .where(
                ConversationHistory.chat_id == cs.chat_id,
                ConversationHistory.tenant_id == tenant_id,
            )
            .where(
                or_(
                    ConversationHistory.project_id == project_id,
                    ConversationHistory.project_id.is_(None),
                )
            )
        )
        last_accessed = session.exec(max_stmt).first()
        # Fallback to chat session's last_activity_at if no conversation history exists
        if last_accessed is None:
            last_accessed = cs.last_activity_at
        raw_title = (cs.title or "").strip()
        items.append(
            ProjectChatSessionInfo(
                chat_id=cs.chat_id,
                title=raw_title if raw_title else None,
                last_accessed=last_accessed,
            )
        )
    items.sort(
        key=lambda i: i.last_accessed or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )
    return items


def list_project_journeys_for_project(
    session: Session,
    project_id: UUID,
    *,
    visible_to_user_id: str | None = None,
) -> list[ProjectJourneyInfo]:
    """List journeys for a project.

    When `visible_to_user_id` is None, every journey on the project is returned
    (AC5 — Project Owner governance view).

    When `visible_to_user_id` is a user id, only journeys the user is explicitly
    assigned to via `journey_collaborator` are returned (AC6 — Editor/Member
    visibility is restricted to their assigned journeys).
    """
    stmt = select(Journey).where(Journey.project_id == project_id)
    if visible_to_user_id is not None:
        assigned_journey_ids = session.exec(
            select(JourneyCollaborator.journey_id).where(
                JourneyCollaborator.project_id == project_id,
                JourneyCollaborator.user_id == visible_to_user_id,
            )
        ).all()
        ids = {jid for jid in assigned_journey_ids if jid is not None}
        if not ids:
            return []
        stmt = stmt.where(Journey.journey_id.in_(ids))

    journeys = list(session.exec(stmt).all())
    journeys.sort(
        key=lambda j: (j.updated_at or j.created_at or datetime.min.replace(tzinfo=timezone.utc)),
        reverse=True,
    )
    return [
        ProjectJourneyInfo(
            journey_id=j.journey_id,
            status=j.status,
            summary=j.summary,
            created_at=j.created_at,
            updated_at=j.updated_at,
        )
        for j in journeys
    ]


def _build_project_context_entities(session: Session, project: Project) -> list[ProjectContextEntityResponse]:
    """Return project contexts as full entities, preserving project.context order when possible."""
    context_rows = session.exec(
        select(ProjectContext).where(ProjectContext.project_id == project.project_id)
    ).all()

    if not context_rows:
        return []

    row_by_id = {str(row.context_id): row for row in context_rows}
    ordered: list[ProjectContext] = []
    seen_ids: set[str] = set()

    if isinstance(project.context, list):
        for context_id in project.context:
            key = str(context_id)
            row = row_by_id.get(key)
            if row is None or key in seen_ids:
                continue
            ordered.append(row)
            seen_ids.add(key)

    for row in context_rows:
        key = str(row.context_id)
        if key in seen_ids:
            continue
        ordered.append(row)
        seen_ids.add(key)

    return [ProjectContextEntityResponse.model_validate(row) for row in ordered]


def _extract_em_project_id(em_response: dict) -> str:
    """Validate and extract the EM project id from the init response."""
    em_project_id = em_response.get("project_id")
    if not isinstance(em_project_id, str) or not _EM_PROJECT_ID_PATTERN.fullmatch(em_project_id):
        raise ValidationError(
            "Enterprise Memory initialize API returned an invalid project_id"
        )

    return em_project_id


def _initialize_em_project(
    access_token: str,
    project_name: str,
    project_description: Optional[str],
    x_api_key: str | None = None,
) -> dict:
    """Initialize project in Enterprise Memory system.
    
    Args:
        access_token: Original access token (will be exchanged for EM audience)
        project_name: Name of the project
        project_description: Optional project description
    
    Returns:
        Response from EM init API containing em_project_id and other details
    
    Raises:
        ValidationError: If EM API call fails
    """
    try:
        # Exchange token for EM audience
        em_token = exchange_token_for_audience(
            access_token,
            "EM",
            x_api_key=x_api_key,
        )
    except HTTPException as e:
        logger.error("Failed to exchange token for EM audience: %s", e.detail)
        detail = e.detail if isinstance(e.detail, (dict, list, str)) else str(e.detail)
        raise ValidationError("Failed to create project")
    except Exception as e:
        logger.error("Failed to exchange token for EM audience: %s", e, exc_info=True)
        raise ValidationError("Failed to create project")
    
    # Get EM configuration from environment
    em_api_url = os.getenv("EM_API_URL", "").rstrip("/")
    em_tenant_id = os.getenv("EM_TENANT_ID", "").strip()
    em_api_key = os.getenv("EM_API_KEY", "").strip()
    
    if not em_api_url:
        logger.error("EM_API_URL not configured in environment variables")
        raise ValidationError("Enterprise Memory API is not configured")
    
    # Construct EM init endpoint
    init_endpoint = f"{em_api_url}/v1/projects/init"
    
    # Prepare request headers
    headers = {
        "Authorization": f"Bearer {em_token}",
        "Content-Type": "application/json",
        "Classification-Context": "sop",
        "Language": "en",
        "Tenant-ID": em_tenant_id,
    }
    # EM expects its service API key; fall back to caller-provided key only if env is missing.
    effective_api_key = em_api_key or (x_api_key or "").strip()
    if effective_api_key:
        headers["x-api-key"] = effective_api_key
    
    payload = {
        "project_name": project_name,
        "description": project_description or "",
    }

    # Log outbound EM request details with Authorization token redacted.
    redacted_headers = dict(headers)
    if "Authorization" in redacted_headers:
        redacted_headers["Authorization"] = "Bearer ***REDACTED***"
    logger.info(
        "EM init request | endpoint=%s | headers=%s | payload=%s",
        init_endpoint,
        redacted_headers,
        payload,
    )

    try:
        response = requests.post(
            init_endpoint,
            json=payload,
            headers=headers,
            timeout=30,
        )
        response.raise_for_status()
    except requests.exceptions.RequestException as e:
        error_detail = str(e)
        if hasattr(e, "response") and e.response is not None:
            try:
                error_detail = e.response.json()
            except Exception:
                error_detail = e.response.text

        logger.error("EM project initialization failed: %s", error_detail)
        if isinstance(error_detail, dict):
            raise ValidationError(
                str(error_detail.get("detail", "Enterprise Memory project initialization failed")),
                details=error_detail,
            )

        raise ValidationError(str(error_detail))

    try:
        em_response = response.json()
    except ValueError as e:
        logger.error("Failed to parse EM API response: %s", e)
        raise ValidationError("Invalid response from Enterprise Memory API") from e

    logger.info("Successfully initialized EM project %s", em_response.get("project_id"))
    return em_response



def create_project(
    tenant_id: str,
    user_id: str,
    request: CreateProjectRequest,
    access_token: str,
    x_api_key: str | None = None,
) -> tuple[UUID, str, list[ProjectChatSessionInfo]]:
    """Create a new project and initialize it in Enterprise Memory.

    Args:
        tenant_id: Tenant ID from token
        user_id: User ID from token
        request: CreateProjectRequest payload
        access_token: Bearer token for authentication (used for EM token exchange)

    Returns:
        Tuple of (project_id, em_project_id, chat_sessions)
    
    Raises:
        ValidationError: For invalid data or EM API failures
    """
    try:
        normalized_project_name = (request.project_name or "").strip()
        if not normalized_project_name:
            raise ValidationError("project_name is required")
        if is_duplicate_project_name(tenant_id, normalized_project_name):
            raise ValidationError("A project with the same name already exists.")

        # Initialize the project in EM before persisting local project data.
        em_response = _initialize_em_project(
            access_token=access_token,
            project_name=normalized_project_name,
            project_description=request.project_description,
            x_api_key=x_api_key,
        )
        em_project_id = _extract_em_project_id(em_response)
        
        with Session(engine) as session:
            # Validate dates
            _validate_project_dates(request.project_start_date, request.project_end_date)
            
            # Ensure tenant exists
            _ensure_tenant_exists(session, tenant_id)
            
            session.flush()
            
            # Build team_members JSONB
            team_members_jsonb = _build_team_members_jsonb(
                [m.model_dump() for m in (request.team_members or [])]
            )
            created_by_user_id = _extract_owner_user_id(team_members_jsonb)

            # Ensure FK targets exist before inserting project row.
            if user_id and not user_exists(session, tenant_id, user_id):
                create_user(session, tenant_id, user_id)
            if created_by_user_id and not user_exists(session, tenant_id, created_by_user_id):
                create_user(session, tenant_id, created_by_user_id)
            
            # Create project
            project_id = uuid4()
            project = Project(
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                created_by=created_by_user_id,
                project_name=normalized_project_name,
                project_type=request.project_type,
                description=request.project_description,
                client=request.client,
                industry=request.industry or [],
                context=None,
                models=request.models or [],
                agent_selection_policy=request.agent_selection_policy,
                team_members=team_members_jsonb,
                project_start_date=request.project_start_date,
                project_end_date=request.project_end_date,
                em_project_id=em_project_id,
                status="Draft",
                created_at=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
            
            session.add(project)

            if request.chat_session_id is not None:
                chat_session = session.get(ChatSession, request.chat_session_id)
                if chat_session:
                    if chat_session.tenant_id != tenant_id:
                        raise ValidationError(
                            "chat_session_id already exists for a different tenant"
                        )
                    if chat_session.user_id != user_id:
                        raise ValidationError(
                            "chat_session_id does not belong to the authenticated user"
                        )

                    chat_session.project_id = project_id
                    session.add(chat_session)
                else:
                    chat_session = ChatSession(
                        chat_id=request.chat_session_id,
                        tenant_id=tenant_id,
                        user_id=user_id,
                        project_id=project_id,
                        title="",
                        status="Active",
                        type="standard-chat",
                        created_at=datetime.now(timezone.utc),
                        last_activity_at=datetime.now(timezone.utc),
                    )
                    session.add(chat_session)

                project.chat_session_id = request.chat_session_id

                journey_link_stmt = (
                    select(JourneyChatSession)
                    .where(JourneyChatSession.chat_id == request.chat_session_id)
                    .where(JourneyChatSession.tenant_id == tenant_id)
                )
                journey_link = session.exec(journey_link_stmt).first()
                if journey_link:
                    journey = session.get(Journey, journey_link.journey_id)
                    if journey:
                        journey.project_id = project_id
                        session.add(journey)

            # Process team members: create RBAC assignments
            for member in (request.team_members or []):
                user_id_member = member.user_id
                role_id_member = UUID(member.role_id) if member.role_id else None
                if user_id_member and role_id_member:
                    _ensure_rbac_assignment_for_team_member(
                        session,
                        tenant_id=tenant_id,
                        project_id=project_id,
                        user_id=user_id_member,
                        role_id=role_id_member,
                    )

            session.commit()
            chat_sessions = list_project_chat_sessions_for_project(session, project_id, tenant_id)
            return project_id, em_project_id, chat_sessions

    except ValidationError:
        raise
    except Exception as e:
        logger.error("Error creating project: %s", e, exc_info=True)
        raise ValidationError("Unable to create project due to an internal error")


def update_project(
    project_id: UUID,
    tenant_id: str,
    user_id: str,
    request: UpdateProjectRequest,
    provided_fields: set[str] | None = None,
) -> UUID:
    """Update project metadata for PUT /v1/projects/edit/{project_id}."""
    try:
        with Session(engine) as session:
            statement = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
                Project.deleted_at == None,
            )
            project = session.exec(statement).first()
            if not project:
                raise NotFoundError("Project not found")
            
            if not _project_has_access(session, project, tenant_id, user_id):
                raise ForbiddenError("Access to project denied")

            provided = provided_fields or set()

            resolved_start_date = (
                request.project_start_date
                if "project_start_date" in provided
                else project.project_start_date
            )
            resolved_end_date = (
                request.project_end_date
                if "project_end_date" in provided
                else project.project_end_date
            )
            _validate_project_dates(resolved_start_date, resolved_end_date)

            if "project_name" in provided:
                normalized_project_name = (request.project_name or "").strip()
                if not normalized_project_name:
                    raise ValidationError("project_name cannot be empty")
                if is_duplicate_project_name(
                    tenant_id,
                    normalized_project_name,
                    exclude_project_id=project_id,
                ):
                    raise ValidationError("A project with the same name already exists.")
                project.project_name = normalized_project_name
            if "project_type" in provided:
                project.project_type = request.project_type
            if "project_description" in provided:
                project.description = request.project_description
            if "client" in provided:
                project.client = request.client
            if "industry" in provided:
                project.industry = request.industry
            if "project_start_date" in provided:
                project.project_start_date = request.project_start_date
            if "project_end_date" in provided:
                project.project_end_date = request.project_end_date
            if "models" in provided:
                project.models = request.models
            if "agent_selection_policy" in provided:
                project.agent_selection_policy = request.agent_selection_policy

            if "team_members" in provided:
                # Build and sync team members
                team_members_input = request.team_members or []
                team_members_jsonb = _build_team_members_jsonb(
                    [member.model_dump() for member in team_members_input]
                )
                project.team_members = team_members_jsonb
                
                # Sync RBAC assignments: deactivate for removed members, create/reactivate for added
                _sync_rbac_assignments(
                    session,
                    tenant_id=tenant_id,
                    project_id=project_id,
                    incoming_team_members=team_members_jsonb,
                )
                
                # Create or reactivate assignments for team members
                for member in team_members_input:
                    user_id_member = member.user_id
                    role_id_member = UUID(member.role_id) if member.role_id else None
                    if user_id_member and role_id_member:
                        _ensure_rbac_assignment_for_team_member(
                            session,
                            tenant_id=tenant_id,
                            project_id=project_id,
                            user_id=user_id_member,
                            role_id=role_id_member,
                        )

            project.updated_at = datetime.now(timezone.utc)

            session.add(project)
            chat_session_id = getattr(request, "chat_session_id", None)
            if chat_session_id is not None:
                project.chat_session_id = chat_session_id

                chat_session = session.get(ChatSession, chat_session_id)
                if chat_session:
                    chat_session.project_id = project_id
                    session.add(chat_session)

                    journey_link_stmt = select(JourneyChatSession).where(
                        JourneyChatSession.chat_id == chat_session_id
                    )
                    journey_link = session.exec(journey_link_stmt).first()
                    if journey_link:
                        journey = session.get(Journey, journey_link.journey_id)
                        if journey:
                            journey.project_id = project_id
                            session.add(journey)

            session.commit()
            return project.project_id

    except (ForbiddenError, NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error("Error updating project: %s", e, exc_info=True)
        raise ValidationError("Unable to update project due to an internal error")


def get_project_entity(
    project_id: UUID,
    tenant_id: str,
    user_id: str,
    filter_sessions_to_user_id: str | None = None,
    filter_journeys_to_user_id: str | None = None,
) -> ProjectEntityResponse:
    """Return the complete project entity for an authorized user.

    `filter_sessions_to_user_id` — when provided (non-owner role), only chat sessions owned by
    that user are included in the response, enforcing AC7 (session privacy). Pass None for
    Project Owners to receive all sessions (AC5 governance view).

    `filter_journeys_to_user_id` — when provided (non-owner role), only journeys the user is
    explicitly assigned to via `journey_collaborator` are included (AC6). Pass None for
    Project Owners to receive every journey on the project (AC5).
    """
    try:
        with Session(engine) as session:
            statement = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
                Project.deleted_at == None,
            )
            project = session.exec(statement).first()
            if not project:
                raise NotFoundError("Project not found", resource="project")

            if not _project_has_access(session, project, tenant_id, user_id):
                raise ForbiddenError("Access to project denied")

            payload = project.model_dump()
            if project.chat_session_id is not None:
                linked_chat = session.get(ChatSession, project.chat_session_id)
                if linked_chat is None or linked_chat.is_deleted:
                    payload["chat_session_id"] = None

            # Enrich team members with capabilities
            team_members_raw = payload.get("team_members") or []
            enriched_team_members = _enrich_team_members_with_capabilities(
                session,
                tenant_id=tenant_id,
                project_id=project_id,
                team_members=team_members_raw,
            )
            payload["team_members"] = enriched_team_members

            payload["context"] = _build_project_context_entities(session, project)
            payload["chat_sessions"] = list_project_chat_sessions_for_project(
                session, project.project_id, tenant_id,
                filter_to_user_id=filter_sessions_to_user_id,
            )
            payload["journeys"] = list_project_journeys_for_project(
                session,
                project.project_id,
                visible_to_user_id=filter_journeys_to_user_id,
            )
            return ProjectEntityResponse.model_validate(payload)

    except (ForbiddenError, NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error("Error fetching project entity %s: %s", project_id, e, exc_info=True)
        raise ValidationError("Unable to fetch project details due to an internal error")

def is_duplicate_project_name(
    tenant_id: str,
    project_name: str,
    exclude_project_id: UUID | None = None,
) -> bool:
    """Check if another project with the same name exists for the tenant."""
    with Session(engine) as session:
        stmt = select(Project).where(
            Project.tenant_id == tenant_id,
            func.lower(Project.project_name) == project_name.lower(),
            Project.deleted_at == None,
        )

        if exclude_project_id is not None:
            stmt = stmt.where(Project.project_id != exclude_project_id)

        existing = session.exec(stmt).first()
        return existing is not None


def get_project_context_for_ih(
    project_id: UUID,
    tenant_id: str,
) -> dict:
    """Fetch project context for Integration Hub first message.
    
    Returns project metadata including name, description, client, industry,
    and document ingestion IDs for context injection on first user prompt.
    """
    try:
        with Session(engine) as session:
            statement = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
                Project.deleted_at == None,
            )
            project = session.exec(statement).first()
            if not project:
                logger.warning("Project %s not found for tenant %s", project_id, tenant_id)
                return {}

            # Build documents list from project contexts
            documents = []
            context_rows = session.exec(
                select(ProjectContext).where(ProjectContext.project_id == project_id)
            ).all()
            
            for ctx in context_rows:
                if ctx.ingestion_id:
                    documents.append({"ingestion_id": ctx.ingestion_id})

            # Build response with project context
            return {
                "project_id": project.em_project_id or "",
                "project_name": project.project_name or "",
                "project_description": project.description or "",
                "client": project.client or "",
                "industry": project.industry or [],
                "documents": documents,
            }

    except Exception as e:
        logger.error("Error fetching project context for IH %s: %s", project_id, e, exc_info=True)
        return {}
