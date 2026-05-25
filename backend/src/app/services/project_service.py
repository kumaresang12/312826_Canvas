"""Business logic for Project operations."""

import contextlib
import logging
from uuid import UUID, uuid4

from psycopg.rows import dict_row
from sqlalchemy import delete, update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.exceptions import DatabaseError, NotFoundError, ValidationError
from app.db.models import ChatSession, Favorite, JourneyChatSession, Project, ProjectTeamMember as ProjectTeamMemberRecord, Tenant, User
from app.db.postgres import get_connection
from app.db.engine import engine
from app.models.project import ProjectChatSessionInfo, ProjectResponse, ProjectTeamMember
from app.models.project_context import ProjectContextResponse
from app.services.worklist_service import (
    soft_delete_worklist_tasks_by_project_id,
    soft_delete_worklist_tasks_for_removed_users,
)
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
            LEFT JOIN "user" u ON u.tenant_id = p.tenant_id AND u.user_id = ptm.user_id
        WHERE ptm.project_id = p.project_id
    ),
    NULLIF(p.team_members, '[]'::jsonb),
    '[]'::jsonb
)
"""

# LATERAL subquery for chat sessions with last_accessed (from conversation_history).
# Use %s placeholders for tenant_id and optionally user_id.
# For tenant-only (all sessions linked to the project): CHAT_SESSIONS_LATERAL_SQL % (tenant_id,)
# For user-scoped (only that user's sessions on the project): CHAT_SESSIONS_LATERAL_SQL_USER % (tenant_id, user_id)
CHAT_SESSIONS_LATERAL_SQL = """
LEFT JOIN LATERAL (
    SELECT COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'chat_id', x.chat_id::text,
                    'title', COALESCE(x.title, ''),
                    'last_accessed', x.last_accessed
                ) ORDER BY x.last_accessed DESC NULLS LAST, x.chat_id
            )
            FROM (
                SELECT
                    cs.chat_id,
                    cs.title,
                    (SELECT MAX(ch.created_at) FROM conversation_history ch WHERE ch.chat_id = cs.chat_id) AS last_accessed
                FROM chat_session cs
                WHERE cs.project_id = p.project_id
                  AND cs.tenant_id = %s
                  AND cs.is_deleted = FALSE
            ) x
        ),
        '[]'::jsonb
    ) AS chat_sessions
) chat_sessions_lateral ON TRUE
"""

CHAT_SESSIONS_LATERAL_SQL_USER = """
LEFT JOIN LATERAL (
    SELECT COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'chat_id', x.chat_id::text,
                    'title', COALESCE(x.title, ''),
                    'last_accessed', x.last_accessed
                ) ORDER BY x.last_accessed DESC NULLS LAST, x.chat_id
            )
            FROM (
                SELECT
                    cs.chat_id,
                    cs.title,
                    (SELECT MAX(ch.created_at) FROM conversation_history ch WHERE ch.chat_id = cs.chat_id) AS last_accessed
                FROM chat_session cs
                WHERE cs.project_id = p.project_id
                  AND cs.tenant_id = %s
                  AND cs.user_id = %s
                  AND cs.is_deleted = FALSE
            ) x
        ),
        '[]'::jsonb
    ) AS chat_sessions
) chat_sessions_lateral ON TRUE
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

def _parse_chat_sessions(chat_sessions_raw: object) -> list[ProjectChatSessionInfo]:
    """Parse chat_sessions from JSON/DB into list[ProjectChatSessionInfo]."""
    if not chat_sessions_raw:
        return []
    if not isinstance(chat_sessions_raw, list):
        return []
    result: list[ProjectChatSessionInfo] = []
    for item in chat_sessions_raw:
        if isinstance(item, dict) and item.get("chat_id"):
            try:
                result.append(ProjectChatSessionInfo.model_validate(item))
            except Exception:
                continue
    return result


def _normalize_project_context_ids(context_raw: object) -> list[str]:
    if not isinstance(context_raw, list):
        return []

    normalized: list[str] = []
    for item in context_raw:
        if isinstance(item, dict):
            context_id = item.get("context_id")
        else:
            context_id = item

        context_id_str = str(context_id or "").strip()
        if context_id_str:
            normalized.append(context_id_str)

    return normalized


def _fetch_project_contexts(conn, context_raw: object, project_id: UUID | str) -> list[ProjectContextResponse]:
    context_ids = _normalize_project_context_ids(context_raw)
    if not context_ids:
        return []

    try:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    pc.context_id::text AS context_id,
                    pc.project_id::text AS project_id,
                    pc.context_title,
                    pc.context_description,
                    pc.status,
                    pc.attachments,
                    pc.created_at,
                    pc.updated_at
                FROM project_context pc
                WHERE pc.project_id::text = %s
                  AND pc.context_id::text = ANY(%s::text[])
                ORDER BY array_position(%s::text[], pc.context_id::text)
                """,
                (str(project_id), context_ids, context_ids),
            )
            rows = cur.fetchall()
    except Exception as e:
        logger.error("Error fetching project contexts: %s", e, exc_info=True)
        return []

    result: list[ProjectContextResponse] = []
    for row in rows:
        try:
            result.append(ProjectContextResponse.model_validate(row))
        except Exception:
            continue
    return result


def _fetch_all_project_contexts(
    conn, rows: list[dict]
) -> dict[str, list[ProjectContextResponse]]:
    """Fetch contexts for all project rows in a single query.

    Returns a dict mapping project_id -> list[ProjectContextResponse] ordered
    by each project's context JSON field.
    """
    project_context_ids: dict[str, list[str]] = {}
    for row in rows:
        pid = row["project_id"]
        cids = _normalize_project_context_ids(row.get("context"))
        if cids:
            project_context_ids[pid] = cids

    if not project_context_ids:
        return {}

    all_project_ids = list(project_context_ids.keys())
    all_context_ids = list({cid for cids in project_context_ids.values() for cid in cids})

    try:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    pc.context_id::text AS context_id,
                    pc.project_id::text AS project_id,
                    pc.context_title,
                    pc.context_description,
                    pc.status,
                    pc.attachments,
                    pc.created_at,
                    pc.updated_at
                FROM project_context pc
                WHERE pc.project_id::text = ANY(%s::text[])
                  AND pc.context_id::text = ANY(%s::text[])
                """,
                (all_project_ids, all_context_ids),
            )
            db_rows = cur.fetchall()
    except Exception as e:
        logger.error("Error bulk-fetching project contexts: %s", e, exc_info=True)
        return {}

    contexts_by_project: dict[str, dict[str, ProjectContextResponse]] = {}
    for db_row in db_rows:
        pid = db_row["project_id"]
        try:
            ctx = ProjectContextResponse.model_validate(db_row)
        except Exception:
            continue
        contexts_by_project.setdefault(pid, {})[db_row["context_id"]] = ctx

    return {
        pid: [ctx_map[cid] for cid in cids if cid in ctx_map]
        for pid, cids in project_context_ids.items()
        if (ctx_map := contexts_by_project.get(pid, {}))
    }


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
            email = str(member.get("email") or "").strip()
            normalized.append(
                ProjectTeamMember(
                    id=member_id,
                    first_name=first_name,
                    last_name=last_name,
                    role=role,
                    email=email,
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
                    email="",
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
    tenant_id: str,
    user_id: str,
    first_name: str | None = None,
    last_name: str | None = None,
) -> None:
    user = session.exec(
        select(User).where(User.user_id == user_id, User.tenant_id == tenant_id)
    ).first()
    display_name = _build_display_name(first_name, last_name)

    if user is None:
        create_user(session, tenant_id, user_id, display_name=display_name)
        return

    if display_name and not (user.display_name or "").strip():
        user.display_name = display_name
        session.add(user)
        session.flush()


def _persist_project_team_members(
    session: Session,
    tenant_id: str,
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
        email = str(member.get("email") or "").strip() or None

        _ensure_user_exists(
            session,
            tenant_id=tenant_id,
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
    tenant_id: str,
    project_id: UUID,
    team_members: list[dict],
) -> None:
    existing_members = session.exec(
        select(ProjectTeamMemberRecord).where(ProjectTeamMemberRecord.project_id == project_id)
    ).all()
    for existing_member in existing_members:
        session.delete(existing_member)

    session.flush()
    _persist_project_team_members(session, tenant_id, project_id, team_members)


def _sync_project_rbac_assignments_from_team_members(
    session: Session,
    *,
    tenant_id: str,
    project_id: UUID,
    team_members: list[dict] | None,
) -> None:
    """Synchronize project-scoped RBAC assignments to match incoming team members."""
    incoming_members = team_members if isinstance(team_members, list) else []

    # Local imports avoid introducing module-level circular imports.
    from app.services.project_service_new import _sync_rbac_assignments

    _sync_rbac_assignments(
        session,
        tenant_id=tenant_id,
        project_id=project_id,
        incoming_team_members=incoming_members,
    )
    _reactivate_project_rbac_assignments_from_team_members(
        session,
        tenant_id=tenant_id,
        project_id=project_id,
        team_members=incoming_members,
    )


def _set_project_rbac_assignments_active_state(
    session: Session,
    *,
    tenant_id: str,
    project_id: UUID,
    is_active: bool,
) -> None:
    """Toggle all project-scoped RBAC assignments for a project to the requested state."""
    from app.db.models import RbacRoleAssignment

    current_state_to_match = not is_active
    assignments = session.exec(
        select(RbacRoleAssignment).where(
            RbacRoleAssignment.tenant_id == tenant_id,
            RbacRoleAssignment.scope_type == "project",
            RbacRoleAssignment.scope_id == str(project_id),
            RbacRoleAssignment.is_active == current_state_to_match,
        )
    ).all()

    if not assignments:
        return

    now = datetime.now(timezone.utc)
    for assignment in assignments:
        assignment.is_active = is_active
        assignment.updated_at = now
        session.add(assignment)


def _reactivate_project_rbac_assignments_from_team_members(
    session: Session,
    *,
    tenant_id: str,
    project_id: UUID,
    team_members: list[dict] | None,
) -> None:
    """Reactivate/create RBAC assignments from project.team_members role mappings."""
    if not isinstance(team_members, list) or not team_members:
        return

    # Local import avoids module-level import cycle with project_service_new.
    from app.services.project_service_new import _ensure_rbac_assignment_for_team_member

    for member in team_members:
        user_id = str(member.get("user_id") or member.get("id") or "").strip()
        raw_role_id = member.get("role_id")
        if not user_id or not raw_role_id:
            continue

        try:
            role_id = raw_role_id if isinstance(raw_role_id, UUID) else UUID(str(raw_role_id))
        except (TypeError, ValueError):
            continue

        _ensure_rbac_assignment_for_team_member(
            session,
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=user_id,
            role_id=role_id,
        )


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
                    WHERE project_id = %s AND user_id = %s AND is_deleted = FALSE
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
                    WHERE project_id = %s AND is_deleted = FALSE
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


def get_chat_sessions_detail_for_project(
    project_id: UUID, user_id: str | None = None
) -> list[ProjectChatSessionInfo]:
    """Return chat session details (chat_id, title, last_accessed) for a project."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            if user_id:
                cur.execute(
                    """
                    SELECT
                        cs.chat_id::text AS chat_id,
                        cs.title,
                        (SELECT MAX(ch.created_at) FROM conversation_history ch WHERE ch.chat_id = cs.chat_id) AS last_accessed
                    FROM chat_session cs
                    WHERE cs.project_id = %s AND cs.user_id = %s AND cs.is_deleted = FALSE
                    ORDER BY (SELECT MAX(ch.created_at) FROM conversation_history ch WHERE ch.chat_id = cs.chat_id) DESC NULLS LAST
                    """,
                    (str(project_id), user_id),
                )
            else:
                cur.execute(
                    """
                    SELECT
                        cs.chat_id::text AS chat_id,
                        cs.title,
                        (SELECT MAX(ch.created_at) FROM conversation_history ch WHERE ch.chat_id = cs.chat_id) AS last_accessed
                    FROM chat_session cs
                    WHERE cs.project_id = %s AND cs.is_deleted = FALSE
                    ORDER BY (SELECT MAX(ch.created_at) FROM conversation_history ch WHERE ch.chat_id = cs.chat_id) DESC NULLS LAST
                    """,
                    (str(project_id),),
                )
            rows = cur.fetchall()
            return [
                ProjectChatSessionInfo(
                    chat_id=row["chat_id"],
                    title=row["title"],
                    last_accessed=row["last_accessed"],
                )
                for row in rows
            ]
    except Exception as e:
        logger.error(
            "Error fetching chat session details for project %s: %s",
            project_id,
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


def get_journey_for_chat(chat_id: UUID, tenant_id: str | None = None) -> UUID | None:
    """Return the journey_id for the given chat_id or None if not found."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            if tenant_id:
                cur.execute(
                    """
                    SELECT
                        id::text, journey_id::text, project_id::text, user_id, chat_id::text, status, created_at, last_activity_at
                    FROM journey_chat_session
                    WHERE chat_id = %s AND tenant_id = %s
                    LIMIT 1
                    """,
                    (str(chat_id), tenant_id),
                )
            else:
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
                    chat_sessions_lateral.chat_sessions AS chat_sessions,
                    ljcs.journey_id::text AS journey_id,
                    p.title AS project_name,
                    p.client,
                    p.industry,
                    p.context,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    p.models,
                    p.agent_selection_policy AS agent_selection_policy,
                    p.description,
                    p.attachments,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.project_type,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                {CHAT_SESSIONS_LATERAL_SQL}
                LEFT JOIN LATERAL (
                    SELECT jcs.journey_id
                    FROM journey_chat_session jcs
                    WHERE jcs.chat_id = (chat_sessions_lateral.chat_sessions->0->>'chat_id')::uuid
                    ORDER BY jcs.created_at DESC
                    LIMIT 1
                ) ljcs ON TRUE
                WHERE p.tenant_id = %s
                  AND p.deleted_at IS NULL
                ORDER BY p.created_at DESC
                """,
                (tenant_id, tenant_id),
            )
            rows = cur.fetchall()

        contexts_by_project = _fetch_all_project_contexts(conn, rows)

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                chat_sessions=_parse_chat_sessions(row.get("chat_sessions")),
                journey_id=row["journey_id"],
                project_name=row["project_name"],
                client=row["client"],
                industry=row["industry"],
                team_members=_normalize_team_members_for_response(row["team_members"]),
                models=row["models"],
                agent_selection_policy=row["agent_selection_policy"],
                description=row["description"],
                attachments=row["attachments"] or [],
                context=contexts_by_project.get(row["project_id"], []),
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                project_type=row["project_type"],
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


def list_archived_projects_for_tenant(
    tenant_id: str,
    project_id: UUID | None = None,
) -> list[ProjectResponse]:
    """Return archived (soft-deleted) projects for a tenant with related chat sessions."""
    results: list[ProjectResponse] = []
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            query = f"""
                SELECT
                    p.project_id::text AS project_id,
                    p.tenant_id,
                    chat_sessions_lateral.chat_sessions AS chat_sessions,
                    ljcs.journey_id::text AS journey_id,
                    p.title AS project_name,
                    p.client,
                    p.industry,
                    p.context,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    p.models,
                    p.agent_selection_policy AS agent_selection_policy,
                    p.description,
                    p.attachments,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.project_type,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                {CHAT_SESSIONS_LATERAL_SQL}
                LEFT JOIN LATERAL (
                    SELECT jcs.journey_id
                    FROM journey_chat_session jcs
                    WHERE jcs.chat_id = (chat_sessions_lateral.chat_sessions->0->>'chat_id')::uuid
                    ORDER BY jcs.created_at DESC
                    LIMIT 1
                ) ljcs ON TRUE
                                WHERE p.tenant_id = %s
                                    AND (p.deleted_at IS NOT NULL OR COALESCE(p.is_deleted, FALSE) = TRUE)
            """

            params: list[object] = [tenant_id, tenant_id]
            if project_id is not None:
                                query += " AND p.project_id::text = %s"
                                params.append(str(project_id))

            query += " ORDER BY p.deleted_at DESC, p.created_at DESC"

            cur.execute(
                query,
                tuple(params),
            )
            rows = cur.fetchall()

        contexts_by_project = _fetch_all_project_contexts(conn, rows)

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                chat_sessions=_parse_chat_sessions(row.get("chat_sessions")),
                journey_id=row["journey_id"],
                project_name=row["project_name"],
                client=row["client"],
                industry=row["industry"],
                team_members=_normalize_team_members_for_response(row["team_members"]),
                models=row["models"],
                agent_selection_policy=row["agent_selection_policy"],
                description=row["description"],
                attachments=row["attachments"] or [],
                context=contexts_by_project.get(row["project_id"], []),
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                project_type=row["project_type"],
                current_version=row["current_version"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                deleted_at=row["deleted_at"],
            )
            results.append(project)

        return results

    except Exception as e:
        logger.error(
            "Error listing archived projects for tenant %s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to list archived projects", details=str(e)) from e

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
                    chat_sessions_lateral.chat_sessions AS chat_sessions,
                    ljcs.journey_id::text AS journey_id,
                    p.title AS project_name,
                    p.client,
                    p.industry,
                    p.context,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    p.models,
                    p.agent_selection_policy AS agent_selection_policy,
                    p.description,
                    p.attachments,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.project_type,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at
                FROM project p
                {CHAT_SESSIONS_LATERAL_SQL}
                LEFT JOIN LATERAL (
                    SELECT jcs.journey_id
                    FROM journey_chat_session jcs
                    WHERE jcs.chat_id = (chat_sessions_lateral.chat_sessions->0->>'chat_id')::uuid
                    ORDER BY jcs.created_at DESC
                    LIMIT 1
                ) ljcs ON TRUE
                WHERE p.tenant_id = %s
                  AND p.deleted_at IS NULL
                  AND (
                      jsonb_array_length(COALESCE(chat_sessions_lateral.chat_sessions, '[]'::jsonb)) > 0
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
                (tenant_id, tenant_id, user_id, user_id),
            )
            rows = cur.fetchall()

        contexts_by_project = _fetch_all_project_contexts(conn, rows)

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                chat_sessions=_parse_chat_sessions(row.get("chat_sessions")),
                journey_id=row["journey_id"],
                project_name=row["project_name"],
                client=row["client"],
                industry=row["industry"],
                team_members=_normalize_team_members_for_response(row["team_members"]),
                models=row["models"],
                agent_selection_policy=row["agent_selection_policy"],
                description=row["description"],
                attachments=row["attachments"] or [],
                context=contexts_by_project.get(row["project_id"], []),
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                project_type=row["project_type"],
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
    project_type: str | None = None,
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
                    chat_sessions_lateral.chat_sessions AS chat_sessions,
                    ljcs.journey_id::text AS journey_id,
                    p.title AS project_name,
                    p.client,
                    p.industry,
                    p.context,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    p.models,
                    p.agent_selection_policy AS agent_selection_policy,
                    p.description,
                    p.attachments,
                    p.project_start_date,
                    p.project_end_date,
                    p.status,
                    p.project_type,
                    p.current_version,
                    p.created_at,
                    p.updated_at,
                    p.deleted_at,
                    (p.user_id = %s) AS is_created_by_me,
                    (
                        EXISTS (
                            SELECT 1
                            FROM project_team_member ptm
                            WHERE ptm.project_id = p.project_id
                              AND ptm.user_id = %s
                        )
                        OR EXISTS (
                            SELECT 1
                            FROM jsonb_array_elements(
                                CASE jsonb_typeof(p.team_members)
                                    WHEN 'array' THEN p.team_members
                                    ELSE '[]'::jsonb
                                END
                            ) tm
                            WHERE COALESCE(tm->>'id', tm->>'user_id') = %s
                        )
                    ) AS is_assigned_to_me
                FROM project p
                {CHAT_SESSIONS_LATERAL_SQL}
                LEFT JOIN LATERAL (
                    SELECT jcs.journey_id
                    FROM journey_chat_session jcs
                    WHERE jcs.chat_id = (chat_sessions_lateral.chat_sessions->0->>'chat_id')::uuid
                    ORDER BY jcs.created_at DESC
                    LIMIT 1
                ) ljcs ON TRUE
                WHERE p.tenant_id = %s
                  AND p.deleted_at IS NULL
                  AND (%s::text IS NULL OR LOWER(p.project_type) = LOWER(%s::text))
                  AND (
                      p.user_id = %s
                      OR EXISTS (
                          SELECT 1
                          FROM project_team_member ptm
                          WHERE ptm.project_id = p.project_id
                            AND ptm.user_id = %s
                      )
                      OR EXISTS (
                          SELECT 1
                          FROM jsonb_array_elements(
                              CASE jsonb_typeof(p.team_members)
                                  WHEN 'array' THEN p.team_members
                                  ELSE '[]'::jsonb
                              END
                          ) tm
                          WHERE COALESCE(tm->>'id', tm->>'user_id') = %s
                      )
                  )
                ORDER BY p.created_at DESC
                """,
                (
                    user_id,      # 1  is_created_by_me
                    user_id,      # 2  is_assigned_to_me — project_team_member table
                    user_id,      # 3  is_assigned_to_me — team_members JSONB
                    tenant_id,    # 4  CHAT_SESSIONS_LATERAL_SQL: cs.tenant_id = %s
                    tenant_id,    # 5  WHERE p.tenant_id
                    project_type, # 6  WHERE project_type IS NULL check
                    project_type, # 7  WHERE project_type LOWER comparison
                    user_id,      # 8  WHERE p.user_id
                    user_id,      # 9  WHERE project_team_member table
                    user_id,      # 10 WHERE team_members JSONB
                ),
            )
            rows = cur.fetchall()

        contexts_by_project = _fetch_all_project_contexts(conn, rows)

        created_by_me: list[ProjectResponse] = []
        assigned_to_me: list[ProjectResponse] = []

        for row in rows:
            project = ProjectResponse(
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                chat_sessions=_parse_chat_sessions(row.get("chat_sessions")),
                journey_id=row["journey_id"],
                project_name=row["project_name"],
                client=row["client"],
                industry=row["industry"],
                team_members=_normalize_team_members_for_response(row["team_members"]),
                models=row["models"],
                agent_selection_policy=row["agent_selection_policy"],
                description=row["description"],
                attachments=row["attachments"] or [],
                context=contexts_by_project.get(row["project_id"], []),
                project_start_date=row["project_start_date"],
                project_end_date=row["project_end_date"],
                status=row["status"],
                project_type=row["project_type"],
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
                    context,
                    {TEAM_MEMBERS_JSON_SQL} AS team_members,
                    models,
                    agent_selection_policy AS agent_selection_policy,
                    description,
                    attachments,
                    project_start_date,
                    project_end_date,
                    status,
                    project_type,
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
        chat_sessions = get_chat_sessions_detail_for_project(project_id, user_id)
        journey_id = None
        if chat_sessions:
            journey_id = get_journey_for_chat(chat_sessions[0].chat_id)

        return ProjectResponse.model_validate(
            {
                **row,
                "team_members": _normalize_team_members_for_response(row.get("team_members")),
                "attachments": row.get("attachments") or [],
                "context": _fetch_project_contexts(conn, row.get("context"), project_id),
                "project_type": row.get("project_type"),
                "chat_sessions": chat_sessions,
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


def user_exists(session: Session, tenant_id: str, user_id: str) -> bool:
    statement = select(User).where(User.user_id == user_id, User.tenant_id == tenant_id)
    return session.exec(statement).first() is not None


def create_user(
    session: Session,
    tenant_id: str,
    user_id: str,
    email: str | None = None,
    display_name: str | None = None,
) -> User:
    user = User(
        tenant_id=tenant_id,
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


def project_exists_for_tenant(session: Session, project_id: UUID, tenant_id: str) -> bool:
    # Only select the primary key to avoid depending on optional/non-migrated columns
    statement = select(Project.project_id).where(
        Project.project_id == project_id,
        Project.tenant_id == tenant_id,
        Project.deleted_at == None,
    )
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

            if user_id and not user_exists(session, tenant_id, user_id):
                create_user(session, tenant_id, user_id)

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
                tenant_id=tenant_id,
                project_id=project.project_id,
                team_members=team_members or [],
            )

            _sync_project_rbac_assignments_from_team_members(
                session,
                tenant_id=tenant_id,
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
                    type="standard-chat",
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
        removed_team_member_ids: list[str] = []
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
                existing_team_members = session.exec(
                    select(ProjectTeamMemberRecord.user_id).where(
                        ProjectTeamMemberRecord.project_id == project.project_id
                    )
                ).all()
                existing_team_member_ids = {
                    str(member_id).strip()
                    for member_id in existing_team_members
                    if str(member_id).strip()
                }
                incoming_team_member_ids = {
                    str(member.get("id") or member.get("user_id") or "").strip()
                    for member in team_members
                    if str(member.get("id") or member.get("user_id") or "").strip()
                }
                removed_team_member_ids = sorted(
                    existing_team_member_ids - incoming_team_member_ids
                )

                _replace_project_team_members(
                    session,
                    tenant_id=tenant_id,
                    project_id=project.project_id,
                    team_members=team_members,
                )

                _sync_project_rbac_assignments_from_team_members(
                    session,
                    tenant_id=tenant_id,
                    project_id=project.project_id,
                    team_members=team_members,
                )

            project.updated_at = datetime.now(timezone.utc)

            session.add(project)
            session.commit()
            session.refresh(project)

            if removed_team_member_ids:
                soft_delete_worklist_tasks_for_removed_users(
                    tenant_id=tenant_id,
                    project_id=str(project.project_id),
                    removed_user_ids=removed_team_member_ids,
                )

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
    """Soft-delete a project by setting deleted_at for DELETE /v1/projects/{project_id}."""
    try:
        with Session(engine) as session:
            statement = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
                Project.deleted_at == None,
                Project.is_deleted == False,
            )
            project = session.exec(statement).first()

            if not project:
                raise NotFoundError(
                    message=f"Project with id {project_id} not found", resource="project"
                )

            # Remove favourites tied directly to this project.
            session.exec(
                delete(Favorite).where(
                    Favorite.tenant_id == tenant_id,
                    Favorite.entity_type == "project",
                    Favorite.project_id == project_id,
                )
            )

            now = datetime.now(timezone.utc)

            project.is_deleted = True
            project.deleted_at = now
            project.updated_at = now

            # Archive should remove effective project access by deactivating project-scope assignments.
            _set_project_rbac_assignments_active_state(
                session,
                tenant_id=tenant_id,
                project_id=project_id,
                is_active=False,
            )

            session.exec(
                update(ChatSession)
                .where(
                    ChatSession.project_id == project_id,
                    ChatSession.tenant_id == tenant_id,
                    ChatSession.is_deleted == False,
                )
                .values(
                    is_deleted=True,
                    deleted_at=now,
                )
            )

            session.add(project)
            session.commit()

            soft_delete_worklist_tasks_by_project_id(
                tenant_id=tenant_id,
                project_id=str(project_id),
            )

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


def restore_project(project_id: UUID, tenant_id: str) -> None:
    """Restore a soft-deleted project by clearing project tombstone fields."""
    try:
        with Session(engine) as session:
            statement = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
                Project.deleted_at != None,
            )
            project = session.exec(statement).first()

            if not project:
                raise NotFoundError(
                    message=f"Project with id {project_id} not found or not archived",
                    resource="project",
                )

            # Restore the project tombstone
            project.is_deleted = False
            project.deleted_at = None
            project.updated_at = datetime.now(timezone.utc)

            # Restore role assignments only for current team members with explicit role_id values.
            _reactivate_project_rbac_assignments_from_team_members(
                session,
                tenant_id=tenant_id,
                project_id=project_id,
                team_members=project.team_members,
            )

            session.exec(
                update(ChatSession)
                .where(
                    ChatSession.project_id == project_id,
                    ChatSession.tenant_id == tenant_id,
                    ChatSession.is_deleted == True,
                )
                .values(
                    is_deleted=False,
                    deleted_at=None,
                )
            )

            session.add(project)
            session.commit()

    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error restoring project %s for tenant %s: %s",
            project_id,
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to restore project",
            details=str(e),
        ) from e


def get_project_creator_id(project_id: UUID, tenant_id: str) -> str | None:
    """Return the user_id of the project creator, or None if not found."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                "SELECT user_id FROM project WHERE project_id = %s AND tenant_id = %s LIMIT 1",
                (str(project_id), tenant_id),
            )
            row = cur.fetchone()
        return str(row["user_id"]) if row and row.get("user_id") else None
    except Exception as e:
        logger.error("Error fetching creator for project %s: %s", project_id, e)
        return None
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def get_project_notification_data(
    project_id: UUID, tenant_id: str
) -> tuple[str | None, str, list[str]]:
    """Return ``(creator_user_id, project_name, member_user_ids)`` for notification use.

    Fetches project creator, title, and all ``project_team_member`` user IDs in
    a single query.  Returns ``(None, "", [])`` when the project is not found.
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    p.user_id         AS creator_user_id,
                    p.title           AS project_name,
                    COALESCE(
                        (
                            SELECT array_agg(ptm.user_id::text)
                            FROM project_team_member ptm
                            WHERE ptm.project_id = p.project_id
                        ),
                        ARRAY[]::text[]
                    ) AS member_user_ids
                FROM project p
                WHERE p.project_id = %s AND p.tenant_id = %s
                LIMIT 1
                """,
                (str(project_id), tenant_id),
            )
            row = cur.fetchone()
        if not row:
            return None, "", []
        creator = str(row["creator_user_id"]) if row.get("creator_user_id") else None
        name = str(row.get("project_name") or "")
        members = [str(uid) for uid in (row.get("member_user_ids") or []) if uid]
        return creator, name, members
    except Exception as e:
        logger.error(
            "Error fetching notification data for project %s: %s", project_id, e
        )
        return None, "", []
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()

