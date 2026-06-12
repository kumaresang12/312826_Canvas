"""Scheduled lifecycle jobs for the Agent Identity System (RIAI-6196, Phase 2).

``expire_stale_agents`` decommissions active agents whose ``expires_at`` has
passed. It is idempotent (only acts on ``lifecycle_status == 'active'`` rows) so
it is safe to run repeatedly from a scheduler or a Kubernetes CronJob.
"""

import logging
from datetime import datetime, timezone

from sqlmodel import Session, select

from app.core.config import settings
from app.db.engine import engine
from app.db.models import Agent
from app.services import agent_identity_service

logger = logging.getLogger(__name__)


def expire_stale_agents() -> int:
    """Decommission active agents past their ``expires_at``.

    Returns the number of agents decommissioned. No-op when the feature flag is off.
    """
    if not settings.agent_identity_enabled:
        return 0

    now = datetime.now(timezone.utc)
    expired: list[tuple] = []
    try:
        with Session(engine) as session:
            expired = session.exec(
                select(Agent.agent_id, Agent.tenant_id).where(
                    Agent.lifecycle_status == agent_identity_service.ACTIVE,
                    Agent.is_deleted == False,  # noqa: E712
                    Agent.expires_at != None,  # noqa: E711
                    Agent.expires_at < now,
                )
            ).all()
    except Exception:
        logger.exception("expire_stale_agents: query failed")
        return 0

    count = 0
    for agent_id, tenant_id in expired:
        try:
            agent_identity_service.decommission(
                str(agent_id), tenant_id, reason="auto_expired", actor="system"
            )
            count += 1
        except Exception:
            logger.exception("expire_stale_agents: failed to decommission %s", agent_id)

    if count:
        logger.info("expire_stale_agents: decommissioned %d expired agent(s)", count)
    return count
