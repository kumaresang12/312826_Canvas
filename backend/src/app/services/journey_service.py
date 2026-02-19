"""Business logic for Journey operations."""
import logging
from uuid import UUID
from datetime import datetime, timezone

from sqlmodel import Session, select
from sqlalchemy import desc

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.engine import engine
from app.db.models import Journey, JourneyDraft, JourneyChatSession, ChatSession

logger = logging.getLogger(__name__)


def create_journey(
    chat_id: str, 
    flow_json: dict | None = None,
    project_id: str | None = None,
) -> dict:
    """Create a new Journey linked to a ChatSession.
    
    Creates:
    1. Journey entry
    2. JourneyDraft entry with initial flow_json
    3. JourneyChatSession link between Journey and ChatSession
    
    Args:
        chat_id: UUID of the chat session
        flow_json: Initial flow JSON for the journey (optional, defaults to {})
        project_id: Optional project UUID (inferred from chat session if not provided)
    
    Returns:
        Journey entity as dict
    
    Raises:
        DatabaseError: If creation fails
    """
    try:
        with Session(engine) as session:
            # Fetch chat session to get user_id and project_id
            chat_statement = select(ChatSession).where(
                ChatSession.chat_id == UUID(chat_id)
            )
            chat_result = session.exec(chat_statement)
            chat_session = chat_result.first()
            
            if not chat_session:
                raise DatabaseError(
                    message="Chat session not found",
                    details=f"chat_id={chat_id}"
                )
            
            # Use provided project_id or fall back to chat session's project_id
            final_project_id = UUID(project_id) if project_id else chat_session.project_id
            
            # Create Journey entity
            journey = Journey(
                project_id=final_project_id,
                status="DRAFT",
                created_at=datetime.now(timezone.utc),
            )
            
            session.add(journey)
            session.flush()  # Flush to get the journey_id without committing
            
            # Create JourneyDraft entry
            initial_flow = flow_json if flow_json is not None else {}
            journey_draft = JourneyDraft(
                journey_id=journey.journey_id,
                project_id=final_project_id,
                flow_json=initial_flow,
                flow_metadata={},
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=datetime.now(timezone.utc),
            )
            
            session.add(journey_draft)
            session.flush()
            
            # Create JourneyChatSession link
            journey_chat_link = JourneyChatSession(
                journey_id=journey.journey_id,
                project_id=final_project_id,
                user_id=chat_session.user_id,
                chat_id=UUID(chat_id),
                status="LINKED",
                created_at=datetime.now(timezone.utc),
            )
            
            session.add(journey_chat_link)
            session.commit()
            session.refresh(journey)
            
            logger.info(
                "Created journey: journey_id=%s, chat_id=%s, project_id=%s",
                journey.journey_id,
                chat_id,
                final_project_id,
            )
            
            return journey.model_dump(mode="json")

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error creating journey for chat_id %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create journey", details=str(e)
        ) from e


def get_journey_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Retrieve a Journey by ID scoped to tenant/user ownership.

    Validates access by checking that the journey is linked (via JourneyChatSession)
    to a chat session owned by the requesting tenant/user.

    Args:
        journey_id: UUID of the journey
        tenant_id: Tenant identifier from auth context
        user_id: User identifier from auth context

    Returns:
        Journey entity as dict

    Raises:
        NotFoundError: If journey does not exist or requester has no access
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)

            link_statement = (
                select(JourneyChatSession)
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.user_id == user_id)
            )
            link_result = session.exec(link_statement)
            journey_link = link_result.first()

            if not journey_link:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            chat_statement = (
                select(ChatSession)
                .where(ChatSession.chat_id == journey_link.chat_id)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
            )
            chat_result = session.exec(chat_statement)
            chat_session = chat_result.first()

            if not chat_session:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            statement = select(Journey).where(Journey.journey_id == journey_uuid)
            result = session.exec(statement)
            journey = result.first()

            if not journey:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            return journey.model_dump(mode="json")

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch journey", details=str(e)
        ) from e


def get_journey_draft_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Retrieve the current draft for a journey scoped to tenant/user ownership.

    Validates access by checking that the journey is linked (via JourneyChatSession)
    to a chat session owned by the requesting tenant/user.

    Args:
        journey_id: UUID of the journey
        tenant_id: Tenant identifier from auth context
        user_id: User identifier from auth context

    Returns:
        JourneyDraft entity as dict

    Raises:
        NotFoundError: If journey draft does not exist or requester has no access
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)

            link_statement = (
                select(JourneyChatSession)
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.user_id == user_id)
            )
            link_result = session.exec(link_statement)
            journey_link = link_result.first()

            if not journey_link:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            chat_statement = (
                select(ChatSession)
                .where(ChatSession.chat_id == journey_link.chat_id)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
            )
            chat_result = session.exec(chat_statement)
            chat_session = chat_result.first()

            if not chat_session:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(desc(getattr(JourneyDraft, "updated_at")))
            )

            result = session.exec(statement)
            draft = result.first()

            if not draft:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            return draft.model_dump(mode="json")

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching draft for journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch journey draft", details=str(e)
        ) from e