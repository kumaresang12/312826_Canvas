"""Business logic for Project operations."""

import contextlib
import logging
from uuid import UUID, uuid4

from psycopg.rows import dict_row
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.exceptions import DatabaseError, NotFoundError, ValidationError
from app.db.models import ChatSession, JourneyChatSession, Project, ProjectTeamMember as ProjectTeamMemberRecord, Tenant, User
from app.db.postgres import get_connection
from app.db.engine import engine
from app.models.project import ProjectResponse, ProjectTeamMember
from datetime import datetime, timezone
from typing import Optional


logger = logging.getLogger(__name__)

TEAM_MEMBERS_JSON_SQL = """
COALESCE(
    (
        SELECT jsonb_agg(
            jsonb_build_object(
                'id', ptm.user_id,
                'display_name', u.display_name,
                'role', ptm.role
            )
            ORDER BY ptm.created_at ASC
        )
        FROM project_team_member ptm
        LEFT JOIN \"user\" u ON u.user_id = ptm.user_id
        WHERE ptm.project_id = p.project_id
    ),
    '[]'::jsonb
)
"""


def _split_display_name(display_name: str | None) -> tuple[str, str]:
    cleaned = (display_name or "").strip()
    if not cleaned:
        return "", ""

    parts = [part for part in cleaned.split(" ") if part]
    if not parts:
        return "", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], " ".join(parts[1:])

def _normalize_team_members_for_response(team_members: object) -> list[ProjectTeamMember]:
    if not isinstance(team_members, list):
        return []

    normalized: list[ProjectTeamMember] = []
    for index, member in enumerate(team_members, start=1):
        if isinstance(member, dict):
            member_id = str(member.get("id") or member.get("user_id") or f"legacy-{index}")
            first_name = str(member.get("first_name") or member.get("firstName") or "")
            last_name = str(member.get("last_name") or member.get("lastName") or "")
            if not first_name and not last_name:
                first_name, last_name = _split_display_name(
                    str(member.get("display_name") or member.get("displayName") or "")
                )            
            role = str(member.get("role") or "")
            normalized.append(
                ProjectTeamMember(
                    id=member_id,
                    first_name=first_name,
                    last_name=last_name,
                    role=role,
                )
            )
            continue

        if isinstance(member, str):
            parts = [part for part in member.strip().split(" ") if part]
            first_name = parts[0] if parts else member.strip()
            last_name = " ".join(parts[1:]) if len(parts) > 1 else ""
            normalized.append(
                ProjectTeamMember(
                    id=f"legacy-{index}",
                    first_name=first_name,
                    last_name=last_name,
                    role="",
                )
            )

    return normalized

def _build_display_name(first_name: str | None, last_name: str | None) -> str | None:
    parts = [part.strip() for part in (first_name, last_name) if part and part.strip()]
    if not parts:
        return None
    return " ".join(parts)


def _ensure_user_exists(
    session: Session,
    user_id: str,
    first_name: str | None = None,
    last_name: str | None = None,
) -> None:
    user = session.exec(select(User).where(User.user_id == user_id)).first()
    display_name = _build_display_name(first_name, last_name)

    if user is None:
        create_user(session, user_id, display_name=display_name)
        return

    if display_name and not (user.display_name or "").strip():
        user.display_name = display_name
        session.add(user)
        session.flush()


def _persist_project_team_members(
    session: Session,
    project_id: UUID,
    team_members: list[dict],
) -> None:
    for member in team_members:
        user_id = str(member.get("id") or member.get("user_id") or "").strip()
        if not user_id:
            raise ValidationError("Each team member must include an id")

        role = str(member.get("role") or "").strip()
        first_name = str(member.get("first_name") or member.get("firstName") or "").strip() or None
        last_name = str(member.get("last_name") or member.get("lastName") or "").strip() or None

        _ensure_user_exists(
            session,
            user_id=user_id,
            first_name=first_name,
            last_name=last_name,
        )

        session.add(
            ProjectTeamMemberRecord(
                project_id=project_id,
                user_id=user_id,
                role=role,
                created_at=datetime.now(timezone.utc),
            )
        )

    session.flush()


def _replace_project_team_members(
    session: Session,
    project_id: UUID,
    team_members: list[dict],
) -> None:
    existing_members = session.exec(
        select(ProjectTeamMemberRecord).where(ProjectTeamMemberRecord.project_id == project_id)
    ).all()
    for existing_member in existing_members:
        session.delete(existing_member)

    session.flush()
    _persist_project_team_members(session, project_id, team_members)


def _is_duplicate_project_title_error(error: IntegrityError) -> bool:
    message = str(error.orig) if getattr(error, "orig", None) else str(error)
    return "uq_project_title_per_tenant" in message


def get_chat_sessions_for_project(
    project_id: UUID, user_id: str | None = None
) -> list[UUID]:
    """Return chat_ids for the given project_id ordered by newest first.

    If user_id is provided, chat sessions are scoped to that user.
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            if user_id:
                cur.execute(
                    """
                    SELECT
                        chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                    FROM chat_session
                    WHERE project_id = %s AND user_id = %s
                    ORDER BY created_at DESC
                    """,
                    (str(project_id), user_id),
                )
            else:
                cur.execute(
                    """
                    SELECT
                        chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                    FROM chat_session
                    WHERE project_id = %s
                    ORDER BY created_at DESC
                    """,
                    (str(project_id),),
                )

            rows = cur.fetchall()
            return [
                ChatSession.model_validate(row).chat_id
                for row in rows
            ]
    except Exception as e:
        logger.error(
            "Error fetching chat_sessions for project %s user %s: %s",
            project_id,
            user_id,
            e,
            exc_info=True,
        )
        return []
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def get_chat_session_for_project(
    project_id: UUID, user_id: str | None = None
) -> UUID | None:
    """Return the chat_id for the given project_id and user_id or None if not found.

    Both project_id and user_id must match; if user_id is not provided, return None.
    """
    chat_ids = get_chat_sessions_for_project(project_id, user_id)
    if not chat_ids:
        return None
    return chat_ids[0]


def get_journey_for_chat(chat_id: UUID) -> UUID | None:
    """Return the journey_id for the given chat_id or None if not found."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    id::text, journey_id::text, project_id::text, user_id, chat_id::text, status, created_at, last_activity_at
                FROM journey_chat_session
                WHERE chat_id = %s
                LIMIT 1
                """,
                (str(chat_id),),
            )
            row = cur.fetchone()
            if not row:
                return None
            journey_session = JourneyChatSession.model_validate(row).model_dump()
            return journey_session["journey_id"]
    except Exception as e:
        logger.error(
            "Error fetching journey for chat %s: %s", chat_id, e, exc_info=True
        )
        return None
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def list_projects_for_tenant(tenant_id: str) -> list[ProjectResponse]:
    """Return all projects for a tenant.

    This returns the latest chat_session (by created_at) and associated journey_id per project when available,
    and maps each row to a ProjectResponse. Projects are filtered only by tenant_id.
    """
    results: list[ProjectResponse] = []
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                f"""
                SELECT
                    p.project_id::text AS project_id,
                    p.tenant_id,
                    lcs.chat_id::text AS chat_session_id,
                    csa.chat_session_ids,
                    ljcs.journey_id::text AS journey_id,
                    p.title AS project_name,
                    p.client,
                    p.industry,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    p.models,
                    p.agent_selection_policy AS agent_selection_policy,
                    p.description,
                    p.attachments,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                LEFT JOIN LATERAL (
                    SELECT cs.chat_id, cs.created_at
                    FROM chat_session cs
                    WHERE cs.project_id = p.project_id
                      AND cs.tenant_id = p.tenant_id
                    ORDER BY cs.created_at DESC
                    LIMIT 1
                ) lcs ON TRUE
                LEFT JOIN LATERAL (
                    SELECT ARRAY_AGG(cs.chat_id::text ORDER BY cs.created_at DESC) AS chat_session_ids
                    FROM chat_session cs
                    WHERE cs.project_id = p.project_id
                      AND cs.tenant_id = p.tenant_id
                ) csa ON TRUE
                LEFT JOIN LATERAL (
                    SELECT jcs.journey_id
                    FROM journey_chat_session jcs
                    WHERE jcs.chat_id = lcs.chat_id
                    ORDER BY jcs.created_at DESC
                    LIMIT 1
                ) ljcs ON TRUE
                WHERE p.tenant_id = %s
                  AND p.deleted_at IS NULL
                ORDER BY p.created_at DESC
                """,
                (tenant_id,),
            )
            rows = cur.fetchall()

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                chat_session_id=row["chat_session_id"],
                chat_session_ids=row.get("chat_session_ids") or [],
                journey_id=row["journey_id"],
                project_name=row["project_name"],
                client=row["client"],
                industry=row["industry"],
                team_members=_normalize_team_members_for_response(row["team_members"]),
                models=row["models"],
                agent_selection_policy=row["agent_selection_policy"],
                description=row["description"],
                attachments=row["attachments"] or [],
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                current_version=row["current_version"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                deleted_at=row["deleted_at"],
            )
            results.append(project)

        return results

    except Exception as e:  # pragma: no cover - DB dependent
        logger.error(
            "Error listing projects for tenant %s: %s", tenant_id, e, exc_info=True
        )
        raise DatabaseError(message="Failed to list projects", details=str(e)) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def list_projects_for_user(tenant_id: str, user_id: str) -> list[ProjectResponse]:
    """Return projects associated with a specific user within a tenant."""
    results: list[ProjectResponse] = []
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                f"""
                SELECT
                    p.project_id::text AS project_id,
                    p.tenant_id,
                    lcs.chat_id::text AS chat_session_id,
                    csa.chat_session_ids,
                    ljcs.journey_id::text AS journey_id,
                    p.title AS project_name,
                    p.client,
                    p.industry,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    p.models,
                    p.agent_selection_policy AS agent_selection_policy,
                    p.description,
                    p.attachments,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                LEFT JOIN LATERAL (
                    SELECT cs.chat_id, cs.created_at
                    FROM chat_session cs
                    WHERE cs.project_id = p.project_id
                      AND cs.tenant_id = %s
                      AND cs.user_id = %s
                    ORDER BY cs.created_at DESC
                    LIMIT 1
                ) lcs ON TRUE
                LEFT JOIN LATERAL (
                    SELECT ARRAY_AGG(cs.chat_id::text ORDER BY cs.created_at DESC) AS chat_session_ids
                    FROM chat_session cs
                    WHERE cs.project_id = p.project_id
                      AND cs.tenant_id = %s
                      AND cs.user_id = %s
                ) csa ON TRUE
                LEFT JOIN LATERAL (
                    SELECT jcs.journey_id
                    FROM journey_chat_session jcs
                    WHERE jcs.chat_id = lcs.chat_id
                    ORDER BY jcs.created_at DESC
                    LIMIT 1
                ) ljcs ON TRUE
                WHERE p.tenant_id = %s
                  AND p.deleted_at IS NULL
                  AND (
                      lcs.chat_id IS NOT NULL
                      OR p.user_id = %s
                      OR EXISTS (
                          SELECT 1
                          FROM project_team_member ptm
                          WHERE ptm.project_id = p.project_id
                            AND ptm.user_id = %s
                      )
                  )
                ORDER BY p.created_at DESC
                """,
                    (tenant_id, user_id, tenant_id, user_id, tenant_id, user_id, user_id, user_id),
                    (tenant_id, user_id, tenant_id, user_id, tenant_id, user_id, user_id, user_id),
            )
            rows = cur.fetchall()

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                chat_session_id=row["chat_session_id"],
                chat_session_ids=row.get("chat_session_ids") or [],
                journey_id=row["journey_id"],
                project_name=row["project_name"],
                client=row["client"],
                industry=row["industry"],
                team_members=_normalize_team_members_for_response(row["team_members"]),
                models=row["models"],
                agent_selection_policy=row["agent_selection_policy"],
                description=row["description"],
                attachments=row["attachments"] or [],
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                current_version=row["current_version"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                deleted_at=row["deleted_at"],
            )
            results.append(project)

        return results

    except Exception as e:
        logger.error(
            "Error listing projects for tenant %s and user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to list user projects", details=str(e)) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()

def list_projects_for_user_categorized(
    tenant_id: str,
    user_id: str,
) -> dict:
    """Return projects for a user split into 'created_by_me' and 'assigned_to_me' lists."""
    from app.models.project import ProjectListByUserResponse

    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                f"""
                SELECT
                    p.project_id::text AS project_id,
                    p.tenant_id,
                    lcs.chat_id::text AS chat_session_id,
                    csa.chat_session_ids,
                    ljcs.journey_id::text AS journey_id,
                    p.title AS project_name,
                    p.client,
                    p.industry,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    p.models,
                    p.agent_selection_policy AS agent_selection_policy,
                    p.description,
                    p.attachments,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at,
                    (p.user_id = %s) AS is_created_by_me,
                    EXISTS (
                        SELECT 1
                        FROM project_team_member ptm
                        WHERE ptm.project_id = p.project_id
                          AND ptm.user_id = %s
                    ) AS is_assigned_to_me
                FROM project p
                LEFT JOIN LATERAL (
                    SELECT cs.chat_id, cs.created_at
                    FROM chat_session cs
                    WHERE cs.project_id = p.project_id
                      AND cs.tenant_id = %s
                      AND cs.user_id = %s
                    ORDER BY cs.created_at DESC
                    LIMIT 1
                ) lcs ON TRUE
                LEFT JOIN LATERAL (
                    SELECT ARRAY_AGG(cs.chat_id::text ORDER BY cs.created_at DESC) AS chat_session_ids
                    FROM chat_session cs
                    WHERE cs.project_id = p.project_id
                      AND cs.tenant_id = %s
                      AND cs.user_id = %s
                ) csa ON TRUE
                LEFT JOIN LATERAL (
                    SELECT jcs.journey_id
                    FROM journey_chat_session jcs
                    WHERE jcs.chat_id = lcs.chat_id
                    ORDER BY jcs.created_at DESC
                    LIMIT 1
                ) ljcs ON TRUE
                WHERE p.tenant_id = %s
                  AND p.deleted_at IS NULL
                  AND (
                      p.user_id = %s
                      OR EXISTS (
                          SELECT 1
                          FROM project_team_member ptm
                          WHERE ptm.project_id = p.project_id
                            AND ptm.user_id = %s
                      )
                  )
                ORDER BY p.created_at DESC
                """,
                (user_id, user_id, tenant_id, user_id, tenant_id, user_id, tenant_id, user_id, user_id),
            )
            rows = cur.fetchall()

        created_by_me: list[ProjectResponse] = []
        assigned_to_me: list[ProjectResponse] = []

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                chat_session_id=row["chat_session_id"],
                chat_session_ids=row.get("chat_session_ids") or [],
                journey_id=row["journey_id"],
                project_name=row["project_name"],
                client=row["client"],
                industry=row["industry"],
                team_members=_normalize_team_members_for_response(row["team_members"]),
                models=row["models"],
                agent_selection_policy=row["agent_selection_policy"],
                description=row["description"],
                attachments=row["attachments"] or [],
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                current_version=row["current_version"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                deleted_at=row["deleted_at"],
            )
            is_created_by_me = bool(row["is_created_by_me"])
            is_assigned_to_me = bool(row["is_assigned_to_me"])

            if is_created_by_me:
                created_by_me.append(project)
            elif is_assigned_to_me:
                assigned_to_me.append(project)

        return ProjectListByUserResponse(
            created_by_me=created_by_me,
            assigned_to_me=assigned_to_me,
        )

    except Exception as e:
        logger.error(
            "Error listing categorized projects for tenant %s and user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to list user projects", details=str(e)) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()

def get_project(project_id: UUID, user_id: str) -> ProjectResponse:
    """Retrieve a project by project_id and include related chat/journey ids.

    If user_id is provided, the chat_session lookup will only return a chat_id when
    it matches both project_id and user_id.
    """

    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                f"""
                SELECT
                    project_id::text AS project_id,
                    tenant_id,
                    title AS project_name,
                    client,
                    industry,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    models,
                    agent_selection_policy AS agent_selection_policy,
                    description,
                    attachments,
                    project_start_date,
                    project_end_date,
                    status,
                    current_version,
                    created_at,
                    updated_at,
                    deleted_at
                                FROM project p
                                WHERE p.project_id = %s
                                    AND p.deleted_at IS NULL
                """,
                (str(project_id),),
            )
            row = cur.fetchone()

        if not row:
            raise NotFoundError(
                message=f"Project with id {project_id} not found", resource="project"
            )

        # Lookup related chat_sessions and journey (user-scoped)
        chat_session_ids = get_chat_sessions_for_project(project_id, user_id)
        chat_id = chat_session_ids[0] if chat_session_ids else None
        journey_id = None
        if chat_id:
            journey_id = get_journey_for_chat(chat_id)

        return ProjectResponse.model_validate(
            {
                **row,
                "team_members": _normalize_team_members_for_response(row.get("team_members")),
                "attachments": row.get("attachments") or [],
                "chat_session_id": chat_id,
                "chat_session_ids": chat_session_ids,
                "journey_id": journey_id,
            }
        )

    except NotFoundError:
        raise

    except Exception as e:  # pragma: no cover - DB dependent
        logger.error("Error fetching project %s: %s", project_id, e, exc_info=True)
        raise DatabaseError(message="Failed to fetch project", details=str(e)) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def create_tenant(
    session: Session,
    tenant_id: str,
    name: Optional[str] = None,
    region: Optional[str] = None,
) -> Tenant:
    """
    Create a new tenant.
    """
    try:
        tenant = Tenant(
            tenant_id=tenant_id,
            name=name or tenant_id,
            region=region,
        )

        session.add(tenant)
        session.flush()  # Persist without committing

        logger.info(
            "Created tenant: tenant_id=%s, name=%s, region=%s",
            tenant_id,
            tenant.name,
            region,
        )

        return tenant

    except Exception as e:
        logger.error(
            "Error creating tenant %s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create tenant",
            details=str(e),
        ) from e
    
def tenant_exists(session: Session, tenant_id: str) -> bool:
    statement = select(Tenant).where(Tenant.tenant_id == tenant_id)
    return session.exec(statement).first() is not None


def user_exists(session: Session, user_id: str) -> bool:
    statement = select(User).where(User.user_id == user_id)
    return session.exec(statement).first() is not None


def create_user(
    session: Session,
    user_id: str,
    email: str | None = None,
    display_name: str | None = None,
) -> User:
    user = User(
        user_id=user_id,
        email=email or f"{user_id}@local.invalid",
        display_name=display_name,
    )
    session.add(user)
    session.flush()
    return user


def chat_session_exists(
    session: Session,
    chat_session_id: UUID,
    tenant_id: str,
    user_id: Optional[str] = None,
) -> bool:
    statement = select(ChatSession).where(
        ChatSession.chat_id == chat_session_id,
        ChatSession.tenant_id == tenant_id,
    )
    if user_id is not None:
        statement = statement.where(ChatSession.user_id == user_id)
    return session.exec(statement).first() is not None


def chat_session_id_exists(session: Session, chat_session_id: UUID) -> bool:
    statement = select(ChatSession).where(ChatSession.chat_id == chat_session_id)
    return session.exec(statement).first() is not None




def create_project(
    tenant_id: str,
    user_id: Optional[str],
    project_name: str,
    chat_session_id: Optional[UUID] = None,
    client: Optional[str] = None,
    industry: Optional[list[str]] = None,
    team_members: Optional[list[dict]] = None,
    models: Optional[list[str]] = None,
    agent_selection_policy: Optional[str] = None,
    description: Optional[str] = None,
    attachments: Optional[list[dict]] = None,
    classification: Optional[str] = None,
    project_start_date: Optional[datetime] = None,
    project_end_date: Optional[datetime] = None,
    project_id: Optional[UUID] = None,
    ) -> UUID:
    try:
        with Session(engine) as session:

            # Validate dates
            if project_start_date and project_end_date:
                if project_end_date <= project_start_date:
                    raise ValidationError(
                        "project_end_date must be later than project_start_date"
                    )

            if not tenant_exists(session, tenant_id):
                create_tenant(session, tenant_id, name=tenant_id)

            if user_id and not user_exists(session, user_id):
                create_user(session, user_id)

            should_create_chat_session = False
            existing_chat_session = False
            if chat_session_id:
                exists_for_tenant = chat_session_exists(
                    session,
                    chat_session_id,
                    tenant_id,
                )
                if exists_for_tenant:
                    if user_id and not chat_session_exists(
                        session,
                        chat_session_id,
                        tenant_id,
                        user_id,
                    ):
                        raise ValidationError(
                            "chat_session_id does not belong to the authenticated user"
                        )
                    existing_chat_session = True
                else:
                    if chat_session_id_exists(session, chat_session_id):
                        raise ValidationError(
                            "chat_session_id already exists for a different tenant"
                        )
                    logger.info(
                        "Creating new chat_session with provided chat_session_id %s for tenant %s",
                        chat_session_id,
                        tenant_id,
                    )
                    should_create_chat_session = True

            # Create Project using ORM
            project = Project(
                project_id=project_id or uuid4(),
                tenant_id=tenant_id,
                user_id=user_id,
                chat_session_id=chat_session_id if existing_chat_session else None,
                project_name=project_name,
                client=client,
                industry=industry or [],
                models=models or [],
                agent_selection_policy=agent_selection_policy,
                description=description,
                attachments=attachments or [],
                classification=classification,
                project_start_date=project_start_date,
                project_end_date=project_end_date,
                status="Draft",
                current_version=1,
                created_at=datetime.now(timezone.utc),
            )

            session.add(project)
            session.flush()

            _persist_project_team_members(
                session,
                project_id=project.project_id,
                team_members=team_members or [],
            )

            # If an existing chat_session was passed in, ensure the chat_session record
            # points back to the newly created project. Without this link, project
            # queries that look up chat sessions by project_id won't find the relation
            # and the project may not appear in user-scoped lists.
            if chat_session_id and existing_chat_session:
                try:
                    statement = select(ChatSession).where(ChatSession.chat_id == chat_session_id)
                    existing_cs = session.exec(statement).first()
                    if existing_cs:
                        # Only set if not already linked to a project
                        if getattr(existing_cs, "project_id", None) is None:
                            existing_cs.project_id = project.project_id
                            session.add(existing_cs)
                            logger.info(
                                "Linked existing chat_session %s to project %s",
                                chat_session_id,
                                project.project_id,
                            )
                        elif str(existing_cs.project_id) != str(project.project_id):
                            logger.warning(
                                "chat_session %s already linked to different project %s",
                                chat_session_id,
                                existing_cs.project_id,
                            )
                except Exception:
                    logger.exception(
                        "Failed to link existing chat_session %s to project %s",
                        chat_session_id,
                        project.project_id,
                    )

            if user_id and (chat_session_id is None or should_create_chat_session):
                generated_chat_session = ChatSession(
                    chat_id=chat_session_id or uuid4(),
                    tenant_id=tenant_id,
                    user_id=user_id,
                    project_id=project.project_id,
                    title="",
                    status="Active",
                    created_at=datetime.now(timezone.utc),
                    last_activity_at=datetime.now(timezone.utc),
                )
                session.add(generated_chat_session)
                session.flush()
                project.chat_session_id = generated_chat_session.chat_id

            session.commit()
            session.refresh(project)

            return project.project_id

    except ValidationError:
        raise
    except IntegrityError as e:
        if _is_duplicate_project_title_error(e):
            raise ValidationError(
                "A project with this title already exists for this tenant"
            ) from e
        raise
    except Exception as e:
        logger.error(
            "Error creating project for tenant %s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create project",
            details=str(e),
        ) from e

def update_project(
    project_id: UUID,
    tenant_id: str,
    project_name: Optional[str] = None,
    client: Optional[str] = None,
    industry: Optional[list[str]] = None,
    team_members: Optional[list[dict]] = None,
    models: Optional[list[str]] = None,
    agent_selection_policy: Optional[str] = None,
    description: Optional[str] = None,
    attachments: Optional[list[dict]] = None,
    classification: Optional[str] = None,
    project_start_date: Optional[datetime] = None,
    project_end_date: Optional[datetime] = None,
    status: Optional[str] = None,
) -> UUID:
    try:
        with Session(engine) as session:
            statement = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
                Project.deleted_at == None,
            )
            project = session.exec(statement).first()

            if not project:
                raise NotFoundError(
                    message=f"Project with id {project_id} not found", resource="project"
                )

            if all(
                value is None
                for value in [
                    project_name,
                    client,
                    industry,
                    team_members,
                    models,
                    agent_selection_policy,
                    description,
                    attachments,
                    classification,
                    project_start_date,
                    project_end_date,
                    status,
                ]
            ):
                raise ValidationError("At least one field must be provided for update")

            effective_start_date = (
                project_start_date
                if project_start_date is not None
                else project.project_start_date
            )
            effective_end_date = (
                project_end_date if project_end_date is not None else project.project_end_date
            )
            if effective_start_date and effective_end_date:
                if effective_end_date <= effective_start_date:
                    raise ValidationError(
                        "project_end_date must be later than project_start_date"
                    )

            if project_name is not None:
                project.project_name = project_name
            if client is not None:
                project.client = client
            if industry is not None:
                project.industry = industry
            if models is not None:
                project.models = models
            if agent_selection_policy is not None:
                project.agent_selection_policy = agent_selection_policy
            if description is not None:
                project.description = description
            if attachments is not None:
                project.attachments = attachments
            if classification is not None:
                project.classification = classification
            if project_start_date is not None:
                project.project_start_date = project_start_date
            if project_end_date is not None:
                project.project_end_date = project_end_date
            if status is not None:
                project.status = status
            if team_members is not None:
                _replace_project_team_members(
                    session,
                    project_id=project.project_id,
                    team_members=team_members,
                )                

            project.updated_at = datetime.now(timezone.utc)

            session.add(project)
            session.commit()
            session.refresh(project)

            return project.project_id

    except (NotFoundError, ValidationError):
        raise
    except IntegrityError as e:
        if _is_duplicate_project_title_error(e):
            raise ValidationError(
                "A project with this title already exists for this tenant"
            ) from e
        raise
    except Exception as e:
        logger.error(
            "Error updating project %s for tenant %s: %s",
            project_id,
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update project",
            details=str(e),
        ) from e

def delete_project(project_id: UUID, tenant_id: str) -> None:
    try:
        with Session(engine) as session:
            statement = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
                Project.deleted_at == None,
            )
            project = session.exec(statement).first()

            if not project:
                raise NotFoundError(
                    message=f"Project with id {project_id} not found", resource="project"
                )

            now = datetime.now(timezone.utc)
            project.deleted_at = now
            project.updated_at = now

            session.add(project)
            session.commit()

    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error deleting project %s for tenant %s: %s",
            project_id,
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to delete project",
            details=str(e),
        ) from e