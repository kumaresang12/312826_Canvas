"""Business logic for Favorites operations."""

import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from sqlmodel import Session, col, select

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.engine import engine
from app.db.models import ChatSession, Favorite, Project
from app.models.favorite import FavoriteResponse
from app.services.project_service import (
    chat_session_exists,
    create_tenant,
    create_user,
    project_exists_for_tenant,
    tenant_exists,
    user_exists,
)

logger = logging.getLogger(__name__)


# Hard-coded metadata for agent and tool entity types
_AGENT_METADATA: dict[str, str] = {
    "title": "AI ReAct Agent",
    "description": "Autonomous reasoning and acting agent for complex task workflows",
    "agent_name": "AI ReAct Agent",
    "tool_name": "",
    "rating": "",
    "price": "",
}
_TOOL_METADATA: dict[str, str] = {
    "title": "Web Search Tool",
    "description": "Real-time web search and information retrieval tool",
    "agent_name": "",
    "tool_name": "Web Search Tool",
    "rating": "",
    "price": "",
}


def _get_entity_metadata(
    session: Session,
    entity_type: str,
    project_id: Optional[UUID],
    chat_session_id: Optional[UUID],
    agent_id: Optional[UUID],
    tool_id: Optional[UUID],
    tenant_id: str,
    user_id: str,
) -> dict[str, Optional[str]]:
    """Extract metadata for an entity based on its type."""
    if entity_type == "agent":
        return _AGENT_METADATA.copy()
    elif entity_type == "tool":
        return _TOOL_METADATA.copy()
    elif entity_type == "project" and project_id:
        stmt = select(Project).where(
            Project.tenant_id == tenant_id,
            Project.project_id == project_id,
        )
        project = session.exec(stmt).first()
        if project:
            return {
                "title": project.project_name,
                "description": project.description,
                "client_name": project.client,
                "project_name": project.project_name,
                "agent_name": "",
                "tool_name": "",
                "rating": "",
                "price": "",
            }
    elif entity_type == "chat_session" and chat_session_id:
        stmt = select(ChatSession).where(
            ChatSession.tenant_id == tenant_id,
            ChatSession.user_id == user_id,
            ChatSession.chat_id == chat_session_id,
        )
        chat_session = session.exec(stmt).first()
        if chat_session:
            # Get project metadata if available
            project_name = None
            description = None
            client_name = None
            if chat_session.project_id:
                project_stmt = select(Project).where(
                    Project.tenant_id == tenant_id,
                    Project.project_id == chat_session.project_id,
                )
                project = session.exec(project_stmt).first()
                if project:
                    project_name = project.project_name
                    description = project.description
                    client_name = project.client
            
            return {
                "title": chat_session.title,
                "description": description,
                "client_name": client_name,
                "project_name": project_name,
                "agent_name": "",
                "tool_name": "",
                "rating": "",
                "price": "",
            }
    
    return {
        "title": None,
        "description": None,
        "client_name": None,
        "project_name": None,
        "agent_name": "",
        "tool_name": "",
        "rating": "",
        "price": "",
    }


def _get_chat_session_project_id(
    session: Session,
    tenant_id: str,
    user_id: str,
    chat_session_id: UUID,
) -> UUID | None:
    statement = select(ChatSession.project_id).where(
        ChatSession.chat_id == chat_session_id,
        ChatSession.tenant_id == tenant_id,
        ChatSession.user_id == user_id,
    )
    return session.exec(statement).first()


def _get_entity_timestamps(
    session: Session,
    entity_type: str,
    project_id: Optional[UUID],
    chat_session_id: Optional[UUID],
    tenant_id: str,
    user_id: str,
) -> tuple[Optional[datetime], Optional[datetime]]:
    """Extract created_at and updated_at timestamps from entity tables.
    
    Returns: (entity_created_at, entity_updated_at)
    """
    if entity_type == "project" and project_id:
        stmt = select(Project.created_at, Project.updated_at).where(
            Project.tenant_id == tenant_id,
            Project.project_id == project_id,
        )
        result = session.exec(stmt).first()
        if result:
            created_at, updated_at = result
            return created_at, updated_at
    
    elif entity_type == "chat_session" and chat_session_id:
        stmt = select(ChatSession.created_at, ChatSession.last_activity_at).where(
            ChatSession.tenant_id == tenant_id,
            ChatSession.user_id == user_id,
            ChatSession.chat_id == chat_session_id,
        )
        result = session.exec(stmt).first()
        if result:
            created_at, last_activity_at = result
            return created_at, last_activity_at
    
    # For agents and tools, return None (timestamps not available)
    return None, None


def set_favorite(
    tenant_id: str,
    user_id: str,
    entity_type: str,
    flag: bool,
    project_id: Optional[UUID] = None,
    chat_session_id: Optional[UUID] = None,
    agent_id: Optional[UUID] = None,
    tool_id: Optional[UUID] = None,
) -> FavoriteResponse:
    """Add (flag=True) or remove (flag=False) a favourite.

    Validates that the referenced entity exists for the given tenant.
    Returns a FavoriteResponse reflecting the current state.
    """
    try:
        with Session(engine) as session:
            response_project_id: UUID | None = None

            if entity_type == "project":
                if project_id is None:
                    raise ValueError(
                        "project_id is required when entity_type is 'project'"
                    )
                if chat_session_id is not None:
                    raise ValueError(
                        "chat_session_id must not be provided when entity_type is 'project'"
                    )
                if not project_exists_for_tenant(session, project_id, tenant_id):
                    raise NotFoundError(
                        message=f"Project with id {project_id} not found",
                        resource="project",
                    )
                response_project_id = project_id
            elif entity_type == "chat_session":
                # Backwards-compat: legacy clients sometimes supplied the session UUID
                # in `project_id`. Accept that when `chat_session_id` is omitted by
                # mapping it into `chat_session_id` and clearing `project_id` so
                # DB constraints remain satisfied.
                if chat_session_id is None and project_id is not None:
                    chat_session_id = project_id
                    project_id = None

                if chat_session_id is None:
                    raise ValueError(
                        "chat_session_id is required when entity_type is 'chat_session'"
                    )
                if not chat_session_exists(
                    session,
                    chat_session_id,
                    tenant_id,
                    user_id=user_id,
                ):
                    raise NotFoundError(
                        message=f"ChatSession with id {chat_session_id} not found",
                        resource="chat_session",
                    )
                response_project_id = _get_chat_session_project_id(
                    session=session,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    chat_session_id=chat_session_id,
                )
            elif entity_type == "agent":
                if agent_id is None:
                    raise ValueError(
                        "agent_id is required when entity_type is 'agent'"
                    )
                if any(v is not None for v in [project_id, chat_session_id, tool_id]):
                    raise ValueError(
                        "Only agent_id must be provided when entity_type is 'agent'"
                    )
            elif entity_type == "tool":
                if tool_id is None:
                    raise ValueError(
                        "tool_id is required when entity_type is 'tool'"
                    )
                if any(v is not None for v in [project_id, chat_session_id, agent_id]):
                    raise ValueError(
                        "Only tool_id must be provided when entity_type is 'tool'"
                    )
            else:
                raise ValueError(f"Unknown entity_type: {entity_type}")

            stmt = select(Favorite).where(
                Favorite.tenant_id == tenant_id,
                Favorite.user_id == user_id,
                Favorite.entity_type == entity_type,
            )
            if entity_type == "project":
                stmt = stmt.where(Favorite.project_id == project_id)
            elif entity_type == "chat_session":
                stmt = stmt.where(Favorite.chat_session_id == chat_session_id)
            elif entity_type == "agent":
                stmt = stmt.where(Favorite.agent_id == agent_id)
            else:  # tool
                stmt = stmt.where(Favorite.tool_id == tool_id)

            existing = session.exec(stmt).first()

            if flag:
                if existing is None:
                    if not tenant_exists(session, tenant_id):
                        create_tenant(session, tenant_id, name=tenant_id)
                    if not user_exists(session, tenant_id, user_id):
                        create_user(session, tenant_id, user_id)

                    now_utc = datetime.now(timezone.utc)
                    
                    # Get proper timestamps from entity tables
                    entity_created_at, entity_updated_at = _get_entity_timestamps(
                        session=session,
                        entity_type=entity_type,
                        project_id=project_id,
                        chat_session_id=chat_session_id,
                        tenant_id=tenant_id,
                        user_id=user_id,
                    )
                    
                    existing = Favorite(
                        tenant_id=tenant_id,
                        user_id=user_id,
                        entity_type=entity_type,
                        project_id=project_id if entity_type == "project" else None,
                        chat_session_id=(
                            chat_session_id if entity_type == "chat_session" else None
                        ),
                        agent_id=agent_id if entity_type == "agent" else None,
                        tool_id=tool_id if entity_type == "tool" else None,
                        favorite_created_at=now_utc,
                        entity_created_at=entity_created_at,
                        entity_updated_at=entity_updated_at,
                    )
                    session.add(existing)
                    session.commit()
                    session.refresh(existing)

                # Enrich response with metadata
                metadata = _get_entity_metadata(session, entity_type, project_id, chat_session_id, agent_id, tool_id, tenant_id, user_id)
                
                return FavoriteResponse(
                    id=existing.id,
                    entity_type=existing.entity_type,
                    project_id=response_project_id,
                    chat_session_id=existing.chat_session_id,
                    agent_id=existing.agent_id,
                    tool_id=existing.tool_id,
                    user_id=existing.user_id,
                    is_favorite=True,
                    favorite_created_at=existing.favorite_created_at,
                    entity_created_at=existing.entity_created_at,
                    entity_updated_at=existing.entity_updated_at,
                    title=metadata.get("title"),
                    description=metadata.get("description"),
                    client_name=metadata.get("client_name"),
                    project_name=metadata.get("project_name"),
                    agent_name=metadata.get("agent_name", ""),
                    tool_name=metadata.get("tool_name", ""),
                    rating=metadata.get("rating", ""),
                    price=metadata.get("price", ""),
                )

            if existing is not None:
                session.delete(existing)
                session.commit()

            return FavoriteResponse(
                id=None,
                entity_type=entity_type,
                project_id=response_project_id,
                chat_session_id=(chat_session_id if entity_type == "chat_session" else None),
                agent_id=(agent_id if entity_type == "agent" else None),
                tool_id=(tool_id if entity_type == "tool" else None),
                user_id=user_id,
                is_favorite=False,
                favorite_created_at=None,
                entity_created_at=None,
                entity_updated_at=None,
                title=None,
                description=None,
                client_name=None,
                project_name=None,
                agent_name="",
                tool_name="",
                rating="",
                price="",
            )

    except (NotFoundError, ValueError):
        raise
    except Exception as e:
        logger.error(
            "Error setting favourite for %s/%s user %s: %s",
            entity_type,
            project_id or chat_session_id or agent_id or tool_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update favourite",
            details=str(e),
        ) from e


def set_project_favorite(
    tenant_id: str,
    user_id: str,
    project_id: UUID,
    flag: bool,
) -> FavoriteResponse:
    return set_favorite(
        tenant_id=tenant_id,
        user_id=user_id,
        entity_type="project",
        flag=flag,
        project_id=project_id,
    )


def list_favorites(
    tenant_id: str,
    user_id: str,
    entity_type: Optional[str] = None,
) -> list[FavoriteResponse]:
    """Return favourite records for a user, optionally filtered by entity_type."""
    try:
        with Session(engine) as session:
            stmt = select(Favorite).where(
                Favorite.tenant_id == tenant_id,
                Favorite.user_id == user_id,
            )
            if entity_type:
                stmt = stmt.where(Favorite.entity_type == entity_type)
            stmt = stmt.order_by(col(Favorite.favorite_created_at).desc())
            rows = session.exec(stmt).all()

            chat_session_ids = [
                row.chat_session_id
                for row in rows
                if row.entity_type == "chat_session" and row.chat_session_id is not None
            ]
            # Defensive: legacy rows may have the session UUID stored in project_id
            for row in rows:
                if (
                    row.entity_type == "chat_session"
                    and row.chat_session_id is None
                    and row.project_id is not None
                ):
                    chat_session_ids.append(row.project_id)

            chat_to_project: dict[UUID, UUID | None] = {}
            chat_metadata: dict[UUID, tuple[UUID | None, str | None, datetime | None, datetime | None]] = {}
            if chat_session_ids:
                chat_stmt = select(ChatSession).where(
                    ChatSession.tenant_id == tenant_id,
                    ChatSession.user_id == user_id,
                    col(ChatSession.chat_id).in_(chat_session_ids),
                    ChatSession.is_deleted.is_(False),
                )
                chat_rows = session.exec(chat_stmt).all()
                chat_to_project = {
                    chat_row.chat_id: chat_row.project_id
                    for chat_row in chat_rows
                }
                chat_metadata = {
                    chat_row.chat_id: (chat_row.project_id, chat_row.title, chat_row.last_activity_at, chat_row.created_at)
                    for chat_row in chat_rows
                }

            project_ids: set[UUID] = {row.project_id for row in rows if row.project_id is not None}
            project_ids.update(pid for pid in chat_to_project.values() if pid is not None)

            project_metadata: dict[UUID, tuple[str | None, str | None, str | None, datetime | None, datetime | None]] = {}
            if project_ids:
                project_stmt = select(Project).where(
                    Project.tenant_id == tenant_id,
                    col(Project.project_id).in_(project_ids),
                    Project.is_deleted.is_(False),
                )
                project_rows = session.exec(project_stmt).all()
                project_metadata = {
                    project_row.project_id: (project_row.project_name, project_row.description, project_row.client, project_row.created_at, project_row.updated_at)
                    for project_row in project_rows
                } or {}

            responses: list[FavoriteResponse] = []
            for row in rows:
                # Skip favorites whose referenced entity has been soft-deleted
                if row.entity_type == "project" and row.project_id is not None and row.project_id not in project_metadata:
                    continue
                if row.entity_type == "chat_session":
                    _eff_id = row.chat_session_id if row.chat_session_id is not None else row.project_id
                    if _eff_id is not None and _eff_id not in chat_metadata:
                        continue

                effective_chat_session_id = (
                    row.chat_session_id
                    if row.entity_type == "chat_session" and row.chat_session_id is not None
                    else row.project_id
                    if row.entity_type == "chat_session" and row.project_id is not None
                    else row.chat_session_id
                )

                resolved_project_id = (
                    row.project_id
                    if row.entity_type == "project"
                    else (
                        chat_to_project.get(effective_chat_session_id)
                        if effective_chat_session_id is not None
                        else None
                    )
                    if row.entity_type == "chat_session"
                    else None
                )

                project_info = (
                    project_metadata.get(resolved_project_id, (None, None, None, None, None))
                    if resolved_project_id is not None
                    else (None, None, None, None, None)
                )
                project_name, project_description, client_name, project_created_at, project_updated_at = project_info

                chat_info = (
                    chat_metadata.get(effective_chat_session_id, (None, None, None, None))
                    if effective_chat_session_id is not None
                    else (None, None, None, None)
                )
                _chat_project_id, chat_title, chat_last_activity_at, chat_created_at = chat_info

                if row.entity_type == "agent":
                    row_title = _AGENT_METADATA["title"]
                    row_description = _AGENT_METADATA["description"]
                    row_agent_name = _AGENT_METADATA["agent_name"]
                    row_tool_name = _AGENT_METADATA["tool_name"]
                    row_rating = _AGENT_METADATA["rating"]
                    row_price = _AGENT_METADATA["price"]
                    row_last_accessed = row.favorite_created_at
                elif row.entity_type == "tool":
                    row_title = _TOOL_METADATA["title"]
                    row_description = _TOOL_METADATA["description"]
                    row_agent_name = _TOOL_METADATA["agent_name"]
                    row_tool_name = _TOOL_METADATA["tool_name"]
                    row_rating = _TOOL_METADATA["rating"]
                    row_price = _TOOL_METADATA["price"]
                    row_last_accessed = row.favorite_created_at
                elif row.entity_type == "chat_session":
                    row_title = chat_title
                    row_description = project_description
                    row_agent_name = ""
                    row_tool_name = ""
                    row_rating = ""
                    row_price = ""
                    row_last_accessed = chat_last_activity_at
                else:  # project
                    row_title = project_name
                    row_description = project_description
                    row_agent_name = ""
                    row_tool_name = ""
                    row_rating = ""
                    row_price = ""
                    row_last_accessed = row.favorite_created_at

                responses.append(
                    FavoriteResponse(
                        id=row.id,
                        entity_type=row.entity_type,
                        project_id=resolved_project_id,
                        chat_session_id=effective_chat_session_id,
                        agent_id=row.agent_id,
                        tool_id=row.tool_id,
                        user_id=row.user_id,
                        is_favorite=True,
                        favorite_created_at=row.favorite_created_at,
                        entity_created_at=(
                            # project -> project.created_at
                            project_created_at
                            if row.entity_type == "project" and resolved_project_id is not None
                            else (
                                # chat_session -> chat.created_at
                                chat_created_at
                                if row.entity_type == "chat_session" and effective_chat_session_id is not None
                                else (row.entity_created_at or row.favorite_created_at)
                            )
                        ),
                        entity_updated_at=(
                            # project -> project.updated_at
                            project_updated_at
                            if row.entity_type == "project" and resolved_project_id is not None
                            else (
                                # chat_session -> chat.last_activity_at
                                chat_last_activity_at
                                if row.entity_type == "chat_session" and effective_chat_session_id is not None
                                else (row.entity_updated_at or row_last_accessed)
                            )
                        ),
                        title=row_title,
                        description=row_description,
                        client_name=client_name,
                        project_name=project_name,
                        agent_name=row_agent_name,
                        tool_name=row_tool_name,
                        rating=row_rating,
                        price=row_price,
                    )
                )

            return responses

    except Exception as e:
        logger.error(
            "Error listing favourites for tenant %s user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to list favourites",
            details=str(e),
        ) from e


def list_favorite_projects(tenant_id: str, user_id: str) -> list[FavoriteResponse]:
    """Backward-compat: list project favourites only."""
    return list_favorites(tenant_id=tenant_id, user_id=user_id, entity_type="project")
