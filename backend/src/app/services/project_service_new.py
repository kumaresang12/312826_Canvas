"""Service layer for project creation (POST /v1/projects/)."""

import base64
import hashlib
import logging
import os
import re
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID, uuid4

import requests
from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlmodel import Session, select

from app.api.exceptions import AppException, ExternalServiceError, ForbiddenError, NotFoundError, ValidationError
from app.core.domain_errors import EMErrors, ProjectErrors
from app.core.security import exchange_token_for_audience
from app.db.engine import engine
from app.db.models import (
    ChatSession,
    ConversationHistory,
    Favorite,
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

PROJECT_ACCESS_TOUCH_DEBOUNCE_SECONDS = 60

_EM_PROJECT_ID_PATTERN = re.compile(r"^PR_\d{6}_\d{2}$")
_ENCRYPTED_SECRET_PREFIX = "enc:v1:"
_PAT_CIPHER_UNINITIALIZED = object()
_pat_cipher: Fernet | None | object = _PAT_CIPHER_UNINITIALIZED


def _get_pat_cipher() -> Fernet | None:
    """Return PAT encryption cipher from env, or None if not configured.
    
    Tries PROJECT_TOKEN_ENCRYPTION_KEY first; if not available, derives a key from
    KEYCLOAK_CLIENT_SECRET. Both must be valid Fernet keys or derivable to one.
    """
    global _pat_cipher
    if _pat_cipher is not _PAT_CIPHER_UNINITIALIZED:
        return _pat_cipher  # type: ignore[return-value]

    key = (os.getenv("PROJECT_TOKEN_ENCRYPTION_KEY", "") or "").strip()
    
    if not key:
        keycloak_secret = (os.getenv("KEYCLOAK_CLIENT_SECRET", "") or "").strip()
        if keycloak_secret:
            digest = hashlib.sha256(keycloak_secret.encode("utf-8")).digest()
            key = base64.urlsafe_b64encode(digest).decode("utf-8")
    
    if not key:
        _pat_cipher = None
        return None

    try:
        _pat_cipher = Fernet(key.encode("utf-8"))
    except Exception as exc:
        logger.error(
            "Invalid encryption key; PAT encryption/decryption disabled: %s",
            exc,
        )
        _pat_cipher = None

    return _pat_cipher  # type: ignore[return-value]


def _encrypt_pat_token(token: str) -> str:
    """Encrypt PAT token before persistence."""
    raw = (token or "").strip()
    if not raw:
        return ""
    if raw.startswith(_ENCRYPTED_SECRET_PREFIX):
        return raw

    cipher = _get_pat_cipher()
    if cipher is None:
        raise ValidationError(
            "PAT token encryption key is not configured on the server"
        )

    encrypted = cipher.encrypt(raw.encode("utf-8")).decode("utf-8")
    return f"{_ENCRYPTED_SECRET_PREFIX}{encrypted}"


def _decrypt_pat_token(token: str) -> str:
    """Decrypt PAT token at runtime for internal service use only."""
    raw = (token or "").strip()
    if not raw:
        return ""
    if not raw.startswith(_ENCRYPTED_SECRET_PREFIX):
        # Backward compatibility for legacy plaintext rows.
        return raw

    cipher = _get_pat_cipher()
    if cipher is None:
        logger.error("PAT token is encrypted but PROJECT_TOKEN_ENCRYPTION_KEY is missing")
        return ""

    encrypted_payload = raw[len(_ENCRYPTED_SECRET_PREFIX) :]
    try:
        return cipher.decrypt(encrypted_payload.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        logger.error("Failed to decrypt PAT token: invalid token payload")
        return ""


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
            "user_id": member.get("user_id"),
            "first_name": member.get("first_name"),
            "last_name": member.get("last_name"),
            "role": member.get("role"),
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

    team_members = project.team_members
    if isinstance(team_members, list):
        for member in team_members:
            if not isinstance(member, dict):
                continue
            member_user_id = member.get("user_id") or member.get("id")
            if member_user_id is not None and str(member_user_id) == user_id:
                return True

        # When team_members JSON is present, treat it as the source of truth.
        # This prevents stale rows in the legacy project_team_member table from
        # granting access after a user is removed from the project team.
        return False

    team_member_stmt = select(ProjectTeamMemberRecord).where(
        ProjectTeamMemberRecord.project_id == project.project_id,
        ProjectTeamMemberRecord.user_id == user_id,
        ProjectTeamMemberRecord.tenant_id == tenant_id,
    )
    return session.exec(team_member_stmt).first() is not None


def list_project_chat_sessions_for_project(
    session: Session,
    project_id: UUID,
    tenant_id: str,
    user_id: str | None = None,
) -> list[ProjectChatSessionInfo]:
    """List chat sessions for a project, optionally scoped to one owner, with title from `chat_session` and last activity from `conversation_history`.

    `last_accessed` is the latest `created_at` among rows for that chat (and tenant), scoped to this
    `project_id` when set on history rows, or any row with NULL `project_id` (legacy messages).
    """
    stmt_cs = select(ChatSession).where(
        ChatSession.project_id == project_id,
        ChatSession.tenant_id == tenant_id,
        ChatSession.is_deleted == False,  # noqa: E712
    )
    if user_id is not None:
        stmt_cs = stmt_cs.where(ChatSession.user_id == user_id)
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
    
    # Get favorite chat session IDs for the user (if user_id is provided)
    favorite_chat_ids: set[UUID] = set()
    if user_id is not None:
        favorite_stmt = select(Favorite.chat_session_id).where(
            Favorite.tenant_id == tenant_id,
            Favorite.user_id == user_id,
            Favorite.entity_type == "chat_session",
            Favorite.chat_session_id.isnot(None),
        )
        favorite_results = session.exec(favorite_stmt).all()
        favorite_chat_ids = set(favorite_results)
    
    # Sort: favorites first, then unfavorites, within each group by last_accessed
    items.sort(
        key=lambda i: (
            not (i.chat_id in favorite_chat_ids),  # False (0) for favorites, True (1) for non-favorites
            -(i.last_accessed.timestamp() if i.last_accessed else float('-inf')),  # Then by descending last_accessed
        )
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


def _sanitize_external_config_for_response(external_config: object) -> dict | None:
    """Return external_config safe for API responses (never expose secrets)."""
    if not isinstance(external_config, dict):
        return None

    safe_external_config = dict(external_config)
    itsm_config = safe_external_config.get("itsm")
    if isinstance(itsm_config, dict):
        safe_itsm_config = dict(itsm_config)
        raw_token = (
            safe_itsm_config.get("github_token")
            or safe_itsm_config.get("token")
            or safe_itsm_config.get("pat_token")
            or ""
        )
        has_github_token = bool(str(raw_token).strip())
        safe_itsm_config.pop("github_token", None)
        safe_itsm_config.pop("token", None)
        safe_itsm_config.pop("pat_token", None)
        safe_itsm_config["has_github_token"] = has_github_token
        safe_external_config["itsm"] = safe_itsm_config

    return safe_external_config


def _raise_em_error(response: requests.Response) -> None:
    """Map an EM error response to a specific AppException.

    Only promotes errors where the HTTP status from EM carries clear
    user-facing meaning.  Everything else falls through to the generic
    EXTERNAL_EM_ERROR raised by the caller.
    """
    if response.status_code == 409:
        raise AppException(
            code=EMErrors.PROJECT_ALREADY_EXISTS,
            message="EM: A project with this name already exists in the knowledge base",
            status_code=409,
        )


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
        raise AppException(
            code=EMErrors.TOKEN_EXCHANGE_FAILED,
            message="EM: Token exchange failed",
            status_code=503,
        )
    except Exception as e:
        logger.error("Failed to exchange token for EM audience: %s", e, exc_info=True)
        raise AppException(
            code=EMErrors.TOKEN_EXCHANGE_FAILED,
            message="EM: Token exchange failed",
            status_code=503,
        )
    
    # Get EM configuration from environment
    em_api_url = os.getenv("EM_API_URL", "").rstrip("/")
    em_tenant_id = os.getenv("EM_TENANT_ID", "").strip()
    em_api_key = os.getenv("EM_API_KEY", "").strip()
    
    if not em_api_url:
        logger.error("EM_API_URL not configured in environment variables")
        raise AppException(
            code=EMErrors.SERVICE_NOT_CONFIGURED,
            message="EM: Service is not configured",
            status_code=503,
        )
    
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

    # Log outbound EM request details — headers are intentionally omitted to
    # avoid any risk of credential values appearing in log output.
    logger.info(
        "EM init request | endpoint=%s | payload=%s",
        init_endpoint,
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
        if hasattr(e, "response") and e.response is not None:
            _raise_em_error(e.response)  # promotes known EM status codes to specific errors
        if isinstance(error_detail, dict):
            raw_message = str(
                error_detail.get("detail", "Enterprise Memory project initialization failed")
            )
            # EM appends internal scoping ("for tenant '…', context '…', language '…'")
            # to its duplicate-project message. Surface only the user-facing portion;
            # the full detail is preserved in ``details`` for logs/debugging.
            marker = " already exists"
            marker_idx = raw_message.find(marker)
            user_message = (
                raw_message[: marker_idx + len(marker)] + "."
                if marker_idx != -1
                else raw_message
            )
            raise ValidationError(user_message, details=error_detail)

        raise AppException(
            code=EMErrors.INIT_FAILED,
            message="EM: Project initialization failed",
            status_code=503,
        )

    try:
        em_response = response.json()
    except ValueError as e:
        logger.error("Failed to parse EM API response: %s", e)
        raise AppException(
            code=EMErrors.INVALID_RESPONSE,
            message="EM: Invalid response from service",
            status_code=503,
        ) from e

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

        is_itsm = (request.project_type or "").strip().lower() == "itsm"
        if is_itsm:
            em_project_id = f"ITSM:{tenant_id}:{user_id}"
        else:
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

            if is_itsm and request.itsm_config is not None:
                project.external_config = {
                    **(project.external_config or {}),
                    "itsm": {
                        "github_url": request.itsm_config.github_url,
                        "github_branch": request.itsm_config.github_branch,
                        "github_token": _encrypt_pat_token(
                            request.itsm_config.github_token
                        ),
                    },
                }
                session.add(project)

            session.commit()
            chat_sessions = list_project_chat_sessions_for_project(session, project_id, tenant_id)
            return project_id, em_project_id, chat_sessions

    except AppException:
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
                project.team_members = _build_team_members_jsonb( 
                    [member.model_dump() for member in request.team_members]
                )

            if "itsm_config" in provided and request.itsm_config is not None:
                existing_itsm_config = {}
                if isinstance(project.external_config, dict):
                    maybe_itsm = project.external_config.get("itsm")
                    if isinstance(maybe_itsm, dict):
                        existing_itsm_config = maybe_itsm

                incoming_token = (request.itsm_config.github_token or "").strip()
                preserved_token = (
                    _encrypt_pat_token(incoming_token)
                    if incoming_token
                    else str(
                        existing_itsm_config.get("github_token")
                        or existing_itsm_config.get("token")
                        or existing_itsm_config.get("pat_token")
                        or ""
                    )
                )

                project.external_config = {
                    **(project.external_config or {}),
                    "itsm": {
                        "github_url": request.itsm_config.github_url,
                        "github_branch": request.itsm_config.github_branch,
                        "github_token": preserved_token,
                    },
                }

            if "itsm_config" in provided and request.itsm_config is not None:
                existing_itsm_config = {}
                if isinstance(project.external_config, dict):
                    maybe_itsm = project.external_config.get("itsm")
                    if isinstance(maybe_itsm, dict):
                        existing_itsm_config = maybe_itsm

                incoming_token = (request.itsm_config.github_token or "").strip()
                preserved_token = (
                    _encrypt_pat_token(incoming_token)
                    if incoming_token
                    else str(
                        existing_itsm_config.get("github_token")
                        or existing_itsm_config.get("token")
                        or existing_itsm_config.get("pat_token")
                        or ""
                    )
                )

                project.external_config = {
                    **(project.external_config or {}),
                    "itsm": {
                        "github_url": request.itsm_config.github_url,
                        "github_branch": request.itsm_config.github_branch,
                        "github_token": preserved_token,
                    },
                }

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

            now = datetime.now(timezone.utc)
            last_updated = project.updated_at
            if last_updated is not None and last_updated.tzinfo is None:
                last_updated = last_updated.replace(tzinfo=timezone.utc)
            should_touch_recency = (
                last_updated is None
                or (now - last_updated).total_seconds() >= PROJECT_ACCESS_TOUCH_DEBOUNCE_SECONDS
            )

            payload = project.model_dump()
            if project.chat_session_id is not None:
                linked_chat = session.get(ChatSession, project.chat_session_id)
                if linked_chat is None or linked_chat.is_deleted:
                    payload["chat_session_id"] = None
            norm_team = _normalize_team_members_for_response(payload.get("team_members"))
            payload["team_members"] = [m.model_dump() for m in norm_team]
            payload["external_config"] = _sanitize_external_config_for_response(
                payload.get("external_config")
            )
            payload["context"] = _build_project_context_entities(session, project)
            payload["chat_sessions"] = list_project_chat_sessions_for_project(
                session,
                project.project_id,
                tenant_id,
                filter_sessions_to_user_id,
            )
            payload["journeys"] = list_project_journeys_for_project(
                session,
                project.project_id,
                visible_to_user_id=filter_journeys_to_user_id,
            )

            if should_touch_recency:
                try:
                    project.updated_at = now
                    session.add(project)
                    session.commit()
                except Exception as update_error:
                    session.rollback()
                    logger.warning(
                        "Failed to update access recency for project %s: %s",
                        project_id,
                        update_error,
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
            documents: list[dict] = []
            context_rows = session.exec(
                select(ProjectContext).where(ProjectContext.project_id == project_id)
            ).all()
            
            chat_history_contexts: list[dict] = []
            for ctx in context_rows:
                # A chat-history context has status="active" and attachments[0] contains chat_id.
                attachments = ctx.attachments or []
                first_attachment = attachments[0] if isinstance(attachments, list) and attachments else {}
                is_chat_history = (
                    isinstance(first_attachment, dict)
                    and bool(first_attachment.get("chat_id"))
                )
                if ctx.ingestion_id:
                    documents.append(
                        {
                            "ingestion_id": ctx.ingestion_id,
                            "presigned_urls": list(ctx.presigned_urls or []),
                        }
                    )
                if is_chat_history:
                    chat_history_contexts.append(
                        {
                            "context_id": str(ctx.context_id),
                            "title": ctx.context_title or "Chat History Context",
                            "content": ctx.context_description or "",
                            "ingestion_id": ctx.ingestion_id or "",
                            "chat_id": str(first_attachment.get("chat_id") or ""),
                        }
                    )

            # Build response with project context
            return {
                "project_id": project.em_project_id or "",
                "project_name": project.project_name or "",
                "project_description": project.description or "",
                "client": project.client or "",
                "industry": project.industry or [],
                "documents": documents,
                "chat_history_contexts": chat_history_contexts,
            }

    except Exception as e:
        logger.error("Error fetching project context for IH %s: %s", project_id, e, exc_info=True)
        return {}


def is_chat_session_in_ask_mode(chat_session_id: UUID, tenant_id: str) -> bool:
    """Return True when the chat session has ask-mode conversation entries."""
    try:
        with Session(engine) as session:
            statement = (
                select(ConversationHistory.message_id)
                .where(
                    ConversationHistory.chat_id == chat_session_id,
                    ConversationHistory.tenant_id == tenant_id,
                    ConversationHistory.is_deleted.is_(False),
                    func.lower(func.coalesce(ConversationHistory.mode, "")) == "ask",
                )
                .limit(1)
            )
            return session.exec(statement).first() is not None
    except Exception:
        logger.exception(
            "Failed to evaluate ask mode for chat_session_id=%s tenant_id=%s",
            chat_session_id,
            tenant_id,
        )
        return False


ITSM_PROJECT_NAME = "ITSM Remediation"


def get_itsm_github_config_for_project(project_id: UUID) -> dict | None:
    """Return {github_url, github_branch, github_token} from
    Project.external_config['itsm'], or None when absent.
    """
    try:
        with Session(engine) as session:
            project = session.get(Project, project_id)
            if project is None:
                return None

            ext = project.external_config or {}
            itsm = ext.get("itsm") if isinstance(ext, dict) else None
            if not isinstance(itsm, dict):
                return None

            return {
                "github_url": itsm.get("github_url") or itsm.get("repo_url") or "",
                "github_branch": itsm.get("github_branch") or itsm.get("branch") or "",
                "github_token": _decrypt_pat_token(
                    str(itsm.get("github_token") or itsm.get("token") or "")
                ),
            }
    except Exception as e:
        logger.error("get_itsm_github_config_for_project failed for project %s: %s", project_id, e, exc_info=True)
        return None


def get_user_itsm_project(
    tenant_id: str,
    user_id: str,
) -> UUID:
    """Return the latest non-deleted ITSM project accessible to the user.

    Checks ownership, the team_members JSONB array (primary store), and the
    ProjectTeamMember relational table so any project member can trigger
    remediation.
    """
    with Session(engine) as session:
        # Fetch all non-deleted ITSM projects for the tenant, then filter
        # by access in Python — mirrors _project_has_access and handles the
        # team_members JSONB store that is the primary membership mechanism.
        all_stmt = (
            select(Project)
            .where(Project.tenant_id == tenant_id)
            .where(func.lower(Project.project_type) == "itsm")
            .where(Project.deleted_at.is_(None))
        )
        projects = session.exec(all_stmt).all()

        accessible = [
            p for p in projects
            if _project_has_access(session, p, tenant_id, user_id)
        ]
        if accessible:
            accessible.sort(key=lambda p: p.created_at or datetime.min, reverse=True)
            return accessible[0].project_id

    raise NotFoundError(
        message=(
            "No ITSM project found for this user. "
            "Please create a project with type 'itsm' before running remediation."
        ),
        resource="itsm_project",
    )
