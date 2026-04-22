import logging
from uuid import UUID

from sqlmodel import Session, select, desc

from app.api.exceptions import DatabaseError
from app.db.engine import engine
from app.db.models import Agent

logger = logging.getLogger(__name__)


def list_agents_for_user(tenant_id: str, user_id: str) -> list[dict]:
    """Return all non-deleted agents for a given tenant and user, ordered by created_at desc."""
    try:
        with Session(engine) as session:
            stmt = (
                select(Agent)
                .where(Agent.tenant_id == tenant_id)
                .where(Agent.user_id == user_id)
                .where(Agent.is_deleted == False)  # noqa: E712
                .order_by(desc(Agent.created_at))
            )
            agents = session.exec(stmt).all()
            return [agent.model_dump(mode="json") for agent in agents]
    except Exception as e:
        logger.error(
            "Error listing agents for tenant=%s user=%s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to list agents", details=str(e)) from e
