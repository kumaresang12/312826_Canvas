"""Business logic for Project operations."""

import contextlib
import logging
from uuid import UUID, uuid4

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.postgres import get_connection
from app.models.project import ProjectResponse

logger = logging.getLogger(__name__)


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
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT chat_id
                FROM chat_session
                WHERE project_id = %s AND user_id = %s
                LIMIT 1
                """,
                (str(project_id), user_id),
            )
            row = cur.fetchone()
            if not row:
                return None
            return UUID(row[0])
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
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT journey_id
                FROM journey_chat_session
                WHERE chat_id = %s
                LIMIT 1
                """,
                (str(chat_id),),
            )
            row = cur.fetchone()
            if not row:
                return None
            return UUID(row[0])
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
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT DISTINCT ON (p.project_id)
                    p.project_id::text AS project_id,
                    p.tenant_id,
                    cs.chat_id,
                    jcs.journey_id,
                    p.title,
                    p.classification,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                LEFT JOIN chat_session cs ON cs.project_id = p.project_id
                LEFT JOIN journey_chat_session jcs ON jcs.chat_id = cs.chat_id
                WHERE p.tenant_id = %s
                ORDER BY p.project_id, cs.created_at DESC
                """,
                (tenant_id,),
            )
            rows = cur.fetchall()

        for row in rows:
            project = ProjectResponse(
                project_id=row[0],
                tenant_id=row[1],
                chat_session_id=row[2],
                journey_id=row[3],
                title=row[4],
                classification=row[5],
                current_version=row[6],
                created_at=row[7],
                updated_at=row[8],
                deleted_at=row[9],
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


def get_project(project_id: UUID, user_id: str) -> ProjectResponse:
    """Retrieve a project by project_id and include related chat/journey ids.

    If user_id is provided, the chat_session lookup will only return a chat_id when
    it matches both project_id and user_id.
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    project_id::text AS project_id,
                    tenant_id,
                    title,
                    classification,
                    current_version,
                    created_at,
                    updated_at,
                    deleted_at
                FROM project
                WHERE project_id = %s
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

        # Map to ProjectResponse
        return ProjectResponse(
            project_id=UUID(row[0]),
            tenant_id=row[1],
            chat_session_id=chat_id,
            journey_id=journey_id,
            title=row[2],
            classification=row[3],
            current_version=row[4],
            created_at=row[5],
            updated_at=row[6],
            deleted_at=row[7],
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


def create_project(tenant_id: str) -> UUID:
    """Create a new project for the given tenant and return project_id."""
    project_id = uuid4()
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            # Ensure tenant exists
            cur.execute(
                "SELECT 1 FROM tenant WHERE tenant_id = %s LIMIT 1",
                (tenant_id,)
            )
            if not cur.fetchone():
                cur.execute(
                    "INSERT INTO tenant (tenant_id, name, region) VALUES (%s, %s, %s)",
                    (tenant_id, tenant_id, None)
                )
            cur.execute(
                """
                INSERT INTO project (project_id, tenant_id, title, classification, current_version, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, now(), now())
                """,
                (
                    project_id,
                    tenant_id,
                    None,  # title
                    None,  # classification
                    1,  # current_version
                ),
            )
        conn.commit()
        return project_id

    except Exception as e:  # pragma: no cover - DB dependent
        logger.error(
            "Error creating project for tenant %s: %s", tenant_id, e, exc_info=True
        )
        raise DatabaseError(message="Failed to create project", details=str(e)) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()
 