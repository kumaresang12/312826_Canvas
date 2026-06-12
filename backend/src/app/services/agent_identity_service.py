"""Agent identity registry & lifecycle (RIAI-6196, Phase 2).

Implements suspend / reinstate / decommission semantics over the `agent` table
with paired (old_state -> new_state) audit events, plus an invocation gate. All
functions are tenant-scoped and operate only on non-deleted agents.

Lifecycle:
    active  <-> suspended
    active/suspended -> decommissioned   (terminal; no recovery)
"""

import logging
import uuid
from datetime import datetime, timezone

from sqlmodel import Session, select

from app.api.exceptions import AppException, ForbiddenError, NotFoundError
from app.db.engine import engine
from app.db.models import Agent
from app.services.audit_service import emit_audit_event

logger = logging.getLogger(__name__)

ACTIVE = "active"
SUSPENDED = "suspended"
DECOMMISSIONED = "decommissioned"

_IDENTITY_SNAPSHOT_FIELDS = (
    "lifecycle_status",
    "owner_id",
    "team",
    "agent_type",
    "permissions",
    "expires_at",
    "public_id",
    "name",
    "status",
)


class LifecycleConflictError(AppException):
    """Raised when a lifecycle transition is not allowed from the current state."""

    def __init__(self, message: str):
        super().__init__(code="LIFECYCLE_CONFLICT", message=message, status_code=409)


def _identity_snapshot(agent: Agent) -> dict:
    data = agent.model_dump(mode="json")
    return {key: data.get(key) for key in _IDENTITY_SNAPSHOT_FIELDS}


def _load(session: Session, agent_id, tenant_id: str) -> Agent:
    agent = session.exec(
        select(Agent).where(
            Agent.agent_id == uuid.UUID(str(agent_id)),
            Agent.tenant_id == tenant_id,
            Agent.is_deleted == False,  # noqa: E712
        )
    ).first()
    if agent is None:
        raise NotFoundError("Agent not found", resource="agent")
    return agent


def get_lifecycle_status(agent_id, tenant_id: str) -> str | None:
    """Return the agent's lifecycle_status, or None if not found. Never raises."""
    try:
        with Session(engine) as session:
            agent = session.exec(
                select(Agent).where(
                    Agent.agent_id == uuid.UUID(str(agent_id)),
                    Agent.tenant_id == tenant_id,
                    Agent.is_deleted == False,  # noqa: E712
                )
            ).first()
            if agent is None:
                return None
            return agent.lifecycle_status or ACTIVE
    except Exception:
        logger.exception("Failed to read lifecycle_status for agent %s", agent_id)
        return None


def _transition(
    agent_id,
    tenant_id: str,
    *,
    actor: str | None,
    target: str,
    reason: str | None,
    event_type: str,
    allowed_from: set[str],
    set_expiry: bool = False,
) -> dict:
    with Session(engine) as session:
        agent = _load(session, agent_id, tenant_id)
        current = agent.lifecycle_status or ACTIVE

        if current == target:
            # Idempotent no-op — do not emit a duplicate audit event.
            return agent.model_dump(mode="json")
        if current not in allowed_from:
            verb = event_type.split(".")[-1]
            raise LifecycleConflictError(
                f"Cannot {verb} an agent in '{current}' state"
            )

        old_state = _identity_snapshot(agent)
        agent.lifecycle_status = target
        if set_expiry:
            agent.expires_at = datetime.now(timezone.utc)
        agent.updated_at = datetime.now(timezone.utc)
        session.add(agent)
        session.commit()
        session.refresh(agent)
        new_state = _identity_snapshot(agent)
        data = agent.model_dump(mode="json")

    emit_audit_event(
        event_type=event_type,
        resource_type="agent",
        resource_id=str(agent_id),
        tenant_id=tenant_id,
        user_id=actor,
        event_data={
            "public_id": data.get("public_id"),
            "old_state": old_state,
            "new_state": new_state,
            "reason": reason,
            "actor": actor,
        },
    )
    return data


def _revoke_credentials(agent_id, tenant_id: str, *, reason: str) -> None:
    """Best-effort revoke of an agent's active credentials on a lifecycle change."""
    try:
        from app.services import credential_service

        credential_service.revoke_all(str(agent_id), tenant_id=tenant_id, reason=reason)
    except Exception:
        logger.debug("credential revoke_all skipped for %s", agent_id)


def suspend(agent_id, tenant_id: str, *, reason: str | None = None, actor: str | None = None) -> dict:
    """Suspend an active agent (blocks invocation). Reversible via reinstate.

    Active credentials are revoked on suspend; reinstating an agent requires
    issuing new credentials.
    """
    data = _transition(
        agent_id,
        tenant_id,
        actor=actor,
        target=SUSPENDED,
        reason=reason,
        event_type="agent.suspended",
        allowed_from={ACTIVE},
    )
    _revoke_credentials(agent_id, tenant_id, reason="agent_suspended")
    return data


def reinstate(agent_id, tenant_id: str, *, reason: str | None = None, actor: str | None = None) -> dict:
    """Reinstate a suspended agent back to active. Decommissioned agents cannot be reinstated."""
    return _transition(
        agent_id,
        tenant_id,
        actor=actor,
        target=ACTIVE,
        reason=reason,
        event_type="agent.reinstated",
        allowed_from={SUSPENDED},
    )


def decommission(agent_id, tenant_id: str, *, reason: str | None = None, actor: str | None = None) -> dict:
    """Permanently retire an agent. Terminal — sets expiry and revokes credentials."""
    data = _transition(
        agent_id,
        tenant_id,
        actor=actor,
        target=DECOMMISSIONED,
        reason=reason,
        event_type="agent.decommissioned",
        allowed_from={ACTIVE, SUSPENDED},
        set_expiry=True,
    )
    _revoke_credentials(agent_id, tenant_id, reason="agent_decommissioned")
    return data


def assert_invocable(agent_id, tenant_id: str) -> None:
    """Raise if identity enforcement is enabled and the agent is not active.

    No-op when ``agent_identity_enabled`` is false so existing behavior is preserved.
    """
    from app.core.config import settings

    if not settings.agent_identity_enabled:
        return
    state = get_lifecycle_status(agent_id, tenant_id)
    if state is None:
        raise NotFoundError("Agent not found", resource="agent")
    if state != ACTIVE:
        raise ForbiddenError(f"Agent is {state} and cannot be invoked")
