"""Business logic for Project operations."""

import contextlib
import logging
from uuid import UUID, uuid4

from psycopg.rows import dict_row
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.exceptions import DatabaseError, NotFoundError, ValidationError
from app.db.models import ChatSession, JourneyChatSession, Project, Tenant, User
from app.db.postgres import get_connection
from app.db.engine import engine
from app.models.project import ProjectResponse
from datetime import datetime, timezone
from typing import Optional


logger = logging.getLogger(__name__)


def _is_duplicate_project_title_error(error: IntegrityError) -> bool:
    message = str(error.orig) if getattr(error, "orig", None) else str(error)
    return "uq_project_title_per_tenant" in message


def get_chat_session_for_project(
    project_id: UUID, user_id: str | None = None
) -> UUID | None:
    """Return the chat_id for the given project_id and user_id or None if not found.

    Both project_id and user_id must match; if user_id is not provided, return None.
    """
    if not user_id:
        # Require user_id to enforce user-scoped lookup
        return None

    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                FROM chat_session
                WHERE project_id = %s AND user_id = %s
                LIMIT 1
                """,
                (str(project_id), user_id),
            )
            row = cur.fetchone()
            if not row:
                return None
            chat_session = ChatSession.model_validate(row).model_dump()
            return chat_session["chat_id"]
    except Exception as e:
        logger.error(
            "Error fetching chat_session for project %s user %s: %s",
            project_id,
            user_id,
            e,
            exc_info=True,
        )
        return None
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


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
                """
                SELECT DISTINCT ON (p.project_id)
                    p.project_id::text AS project_id,
                    p.tenant_id,
                    cs.chat_id::text AS chat_session_id,
                    jcs.journey_id::text AS journey_id,
                    p.title AS "Project_name",
                    p.services_in_scope AS "servicesInScope",
                    p.client,
                    p.industry,
                    p.team_members AS "teamMembers",
                    p.models,
                    p.agent_selection_policy AS "agentSelectionPolicy",
                    p.description,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                LEFT JOIN chat_session cs ON cs.project_id = p.project_id
                LEFT JOIN journey_chat_session jcs ON jcs.chat_id = cs.chat_id
                                WHERE p.tenant_id = %s
                                    AND p.deleted_at IS NULL
                ORDER BY p.project_id, cs.created_at DESC
                """,
                (tenant_id,),
            )
            rows = cur.fetchall()

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                journey_id=row["journey_id"],
                Project_name=row["Project_name"],
                servicesInScope=row["servicesInScope"],
                client=row["client"],
                industry=row["industry"],
                teamMembers=row["teamMembers"] or [],
                models=row["models"],
                agentSelectionPolicy=row["agentSelectionPolicy"],
                description=row["description"],
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                current_version=row["current_version"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                deleted_at=row["deleted_at"],
            )
            project.chat_session_id = row["chat_session_id"]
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
                """
                SELECT DISTINCT ON (p.project_id)
                    p.project_id::text AS project_id,
                    p.tenant_id,
                    cs.chat_id::text AS chat_session_id,
                    jcs.journey_id::text AS journey_id,
                    p.title AS "Project_name",
                    p.services_in_scope AS "servicesInScope",
                    p.client,
                    p.industry,
                    p.team_members AS "teamMembers",
                    p.models,
                    p.agent_selection_policy AS "agentSelectionPolicy",
                    p.description,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                                LEFT JOIN chat_session cs
                                        ON cs.project_id = p.project_id
                                     AND cs.tenant_id = %s
                                     AND cs.user_id = %s
                LEFT JOIN journey_chat_session jcs ON jcs.chat_id = cs.chat_id
                WHERE p.tenant_id = %s
                  AND p.deleted_at IS NULL
                                    AND (
                                        cs.chat_id IS NOT NULL
                                        OR p.team_members ? %s
                                    )
                ORDER BY p.project_id, cs.created_at DESC
                """,
                    (tenant_id, user_id, tenant_id, user_id),
            )
            rows = cur.fetchall()

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                journey_id=row["journey_id"],
                Project_name=row["Project_name"],
                servicesInScope=row["servicesInScope"],
                client=row["client"],
                industry=row["industry"],
                teamMembers=row["teamMembers"] or [],
                models=row["models"],
                agentSelectionPolicy=row["agentSelectionPolicy"],
                description=row["description"],
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                current_version=row["current_version"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                deleted_at=row["deleted_at"],
            )
            project.chat_session_id = row["chat_session_id"]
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
                """
                SELECT
                    project_id::text AS project_id,
                    tenant_id,
                    title AS "Project_name",
                    services_in_scope AS "servicesInScope",
                    client,
                    industry,
                    team_members AS "teamMembers",
                    models,
                    agent_selection_policy AS "agentSelectionPolicy",
                    description,
                    project_start_date,
                    project_end_date,
                    status,
                    current_version,
                    created_at,
                    updated_at,
                    deleted_at
                FROM project
                                WHERE project_id = %s
                                    AND deleted_at IS NULL
                """,
                (str(project_id),),
            )
            row = cur.fetchone()

        if not row:
            raise NotFoundError(
                message=f"Project with id {project_id} not found", resource="project"
            )

        # Lookup related chat_session and journey (user-scoped)
        chat_id = get_chat_session_for_project(project_id, user_id)
        journey_id = None
        if chat_id:
            journey_id = get_journey_for_chat(chat_id)

        return ProjectResponse.model_validate(
            {
                **row,
                "teamMembers": row.get("teamMembers") or [],
                "chat_session_id": chat_id,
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


def create_user(session: Session, user_id: str, email: str | None = None) -> User:
    user = User(
        user_id=user_id,
        email=email or f"{user_id}@local.invalid",
    )
    session.add(user)
    session.flush()
    return user


def chat_session_exists(session: Session, chat_session_id: UUID) -> bool:
    statement = select(ChatSession).where(ChatSession.chat_id == chat_session_id)
    return session.exec(statement).first() is not None




def create_project(
    tenant_id: str,
    user_id: Optional[str],
    project_name: str,
    chat_session_id: Optional[UUID] = None,
    services_in_scope: Optional[str] = None,
    client: Optional[str] = None,
    industry: Optional[str] = None,
    team_members: Optional[list[str]] = None,
    models: Optional[str] = None,
    agent_selection_policy: Optional[str] = None,
    description: Optional[str] = None,
    purpose: Optional[str] = None,
    classification: Optional[str] = None,
    project_start_date: Optional[datetime] = None,
    project_end_date: Optional[datetime] = None,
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

            if chat_session_id and not chat_session_exists(session, chat_session_id):
                logger.warning(
                    "Ignoring unknown chat_session_id %s while creating project for tenant %s",
                    chat_session_id,
                    tenant_id,
                )
                chat_session_id = None

            # Create Project using ORM
            project = Project(
                tenant_id=tenant_id,
                user_id=user_id,
                chat_session_id=chat_session_id,
                project_name=project_name,
                services_in_scope=services_in_scope,
                client=client,
                industry=industry,
                team_members=team_members or [],
                models=models,
                agent_selection_policy=agent_selection_policy,
                description=description,
                purpose=purpose,
                classification=classification,
                project_start_date=project_start_date,
                project_end_date=project_end_date,
                status="Draft",
                current_version=1,
                created_at=datetime.now(),
            )

            session.add(project)
            session.flush()

            if chat_session_id is None and user_id:
                generated_chat_session = ChatSession(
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
    services_in_scope: Optional[str] = None,
    client: Optional[str] = None,
    industry: Optional[str] = None,
    team_members: Optional[list[str]] = None,
    models: Optional[str] = None,
    agent_selection_policy: Optional[str] = None,
    description: Optional[str] = None,
    purpose: Optional[str] = None,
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
                    services_in_scope,
                    client,
                    industry,
                    team_members,
                    models,
                    agent_selection_policy,
                    description,
                    purpose,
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
            if services_in_scope is not None:
                project.services_in_scope = services_in_scope
            if client is not None:
                project.client = client
            if industry is not None:
                project.industry = industry
            if team_members is not None:
                project.team_members = team_members
            if models is not None:
                project.models = models
            if agent_selection_policy is not None:
                project.agent_selection_policy = agent_selection_policy
            if description is not None:
                project.description = description
            if purpose is not None:
                project.purpose = purpose
            if classification is not None:
                project.classification = classification
            if project_start_date is not None:
                project.project_start_date = project_start_date
            if project_end_date is not None:
                project.project_end_date = project_end_date
            if status is not None:
                project.status = status

            project.updated_at = datetime.now()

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

            now = datetime.now()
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