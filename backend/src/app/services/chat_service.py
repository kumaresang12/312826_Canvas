import contextlib
import logging
import uuid
from datetime import UTC, datetime, timedelta

from app.api.exceptions import DatabaseError
from app.db.postgres import get_connection
from app.models.chat import IntegrationHubResponse

logger = logging.getLogger(__name__)


def mock_integration_hub_call(
    _tenant_id: str,
    _user_id: str,
    _context: str,
    _journey_id: str,
    _access_token: str,
) -> IntegrationHubResponse:
    """Mock function to simulate Integration Hub API call.

    This function simulates a POST request to:
    integrationHub/v1/afal/chat/sessions

    Args:
        _tenant_id: Tenant identifier (unused in mock)
        _user_id: User identifier (unused in mock)
        _context: Chat context (unused in mock)
        _journey_id: Journey identifier (unused in mock)
        _access_token: JWT access token for authentication (unused in mock)

    Returns:
        IntegrationHubResponse with generated session_id, status, and expiration

    Note:
        This is a mock implementation. Replace with actual HTTP request
        when Integration Hub endpoint is configured.
    """
    # Generate a mock session_id
    session_id = str(uuid.uuid4())

    # Mock response
    return IntegrationHubResponse(
        session_id=session_id,
        status="active",
        expires_at=datetime.now(UTC) + timedelta(hours=24),
    )


def create_chat_session(
    project_id: str,
    tenant_id: str,
    user_id: str,
    status: str = "Active",
    memory_id: str | None = None,
) -> dict:
    """Create a new chat_session DB row and return the inserted record as dict.

    Inserts:
      chat_id (uuid), project_id (uuid), tenant_id, user_id, status, memory_id, created_at, last_activity_at
    """
    chat_id = str(uuid.uuid4())
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO chat_session (
                    chat_id, project_id, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                ) VALUES (%s, %s, %s, %s, %s, %s, now(), now())
                RETURNING
                    chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                """,
                (chat_id, project_id, tenant_id, user_id, status, memory_id),
            )
            row = cur.fetchone()
        conn.commit()

        if not row:
            raise DatabaseError(message="Failed to insert chat_session")

        return {
            "chat_id": row[0],
            "project_id": row[1],
            "tenant_id": row[2],
            "user_id": row[3],
            "status": row[4],
            "memory_id": row[5],
            "created_at": row[6],
            "last_activity_at": row[7],
        }

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error creating chat_session for project %s: %s",
            project_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create chat_session", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def upsert_chat_session(
    project_id: str,
    tenant_id: str,
    user_id: str,
    status: str,
    memory_id: str | None,
) -> dict:
    """Update or create a chat_session for a project_id/user_id combination.

    If a chat_session exists, update status, memory_id, and last_activity_at.
    Otherwise, create a new chat_session using the same insertion logic.
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT chat_id::text
                FROM chat_session
                WHERE project_id = %s AND user_id = %s
                LIMIT 1
                """,
                (project_id, user_id),
            )
            row = cur.fetchone()

            if row:
                cur.execute(
                    """
                    UPDATE chat_session
                    SET status = %s,
                        memory_id = %s,
                        last_activity_at = now()
                    WHERE project_id = %s AND user_id = %s
                    RETURNING
                        chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                    """,
                    (status, memory_id, project_id, user_id),
                )
                updated = cur.fetchone()
                conn.commit()
                if not updated:
                    raise DatabaseError(message="Failed to update chat_session")

                return {
                    "chat_id": updated[0],
                    "project_id": updated[1],
                    "tenant_id": updated[2],
                    "user_id": updated[3],
                    "status": updated[4],
                    "memory_id": updated[5],
                    "created_at": updated[6],
                    "last_activity_at": updated[7],
                }

        conn.commit()

        return create_chat_session(
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            status=status,
            memory_id=memory_id,
        )

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error upserting chat_session for project %s and user %s: %s",
            project_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to upsert chat_session", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def get_chat_session(project_id: str, user_id: str) -> dict:
    """Retrieve a chat_session by project_id and user_id.

    There must be only one chat_session entity for a given project_id and user_id combination.

    Args:
        project_id: UUID of the project
        user_id: User identifier

    Returns:
        Dictionary with chat_session data

    Raises:
        DatabaseError: If query fails
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                FROM chat_session
                WHERE project_id = %s AND user_id = %s
                LIMIT 1
                """,
                (project_id, user_id),
            )
            row = cur.fetchone()

        if not row:
            raise DatabaseError(
                message=f"No chat session found for project {project_id} and user {user_id}"
            )

        return {
            "chat_id": row[0],
            "project_id": row[1],
            "tenant_id": row[2],
            "user_id": row[3],
            "status": row[4],
            "memory_id": row[5],
            "created_at": row[6],
            "last_activity_at": row[7],
        }

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error retrieving chat_session for project %s and user %s: %s",
            project_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve chat_session", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()
