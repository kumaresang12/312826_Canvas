"""Agent credential management (RIAI-6196, Phase 4).

Issue / rotate / revoke / verify hashed agent credentials. The raw key is
returned exactly once at issuance; only its sha256 hash is stored, so the
plaintext is unrecoverable afterwards. All mutations emit audit events that
never contain secret material.
"""

import hashlib
import logging
import secrets
import uuid as _uuid
from datetime import datetime, timedelta, timezone

from sqlmodel import Session, select

from app.core.config import settings
from app.db.engine import engine
from app.db.models import Agent, AgentCredential
from app.services.audit_service import emit_audit_event
from app.utils import agent_secrets

logger = logging.getLogger(__name__)

ACTIVE = "active"
REVOKED = "revoked"

# Human-recognizable, non-secret prefix on the raw key ("agent key").
RAW_KEY_PREFIX = "agk"
_RAW_KEY_DISPLAY_LEN = 12


def _hash(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def _to_uuid(agent_id) -> _uuid.UUID:
    return agent_id if isinstance(agent_id, _uuid.UUID) else _uuid.UUID(str(agent_id))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _agent_public_id(agent_id) -> str | None:
    """Best-effort lookup of an agent's public_id for Secrets Manager keying."""
    try:
        with Session(engine) as session:
            agent = session.get(Agent, _to_uuid(agent_id))
            return agent.public_id if agent else None
    except Exception:
        logger.debug("public_id lookup failed for %s", agent_id)
        return None


def issue(agent_id, tenant_id: str, *, actor: str | None = None, ttl_hours: int | None = None) -> dict:
    """Issue a new active credential.

    Returns the stored metadata plus a one-time ``raw_key`` that is never
    persisted and cannot be retrieved again.
    """
    raw_key = f"{RAW_KEY_PREFIX}_{secrets.token_urlsafe(32)}"
    ttl = settings.agent_credential_ttl_hours if ttl_hours is None else ttl_hours
    expires_at = _now() + timedelta(hours=ttl) if ttl and ttl > 0 else None

    with Session(engine) as session:
        cred = AgentCredential(
            agent_id=_to_uuid(agent_id),
            tenant_id=tenant_id,
            key_hash=_hash(raw_key),
            key_prefix=raw_key[:_RAW_KEY_DISPLAY_LEN],
            status=ACTIVE,
            expires_at=expires_at,
            created_by=actor,
        )
        session.add(cred)
        session.commit()
        session.refresh(cred)
        data = cred.model_dump(mode="json")

    # Store the raw key in Secrets Manager (by reference) when enabled, so the
    # value never persists in the DB/env/logs.
    secret_id = None
    if settings.agent_secrets_manager_enabled:
        public_id = _agent_public_id(agent_id)
        secret_id = agent_secrets.store_agent_credential(public_id, raw_key)

    emit_audit_event(
        event_type="agent.credential_issued",
        resource_type="agent",
        resource_id=str(agent_id),
        tenant_id=tenant_id,
        user_id=actor,
        event_data={
            "cred_id": data["cred_id"],
            "key_prefix": data.get("key_prefix"),
            "expires_at": data.get("expires_at"),
            "secret_id": secret_id,
        },
    )

    # raw_key is attached only to the returned object — never stored or logged.
    data["raw_key"] = raw_key
    if secret_id:
        data["secret_id"] = secret_id
    return data


def rotate(
    agent_id,
    tenant_id: str,
    *,
    actor: str | None = None,
    grace_minutes: int = 5,
    ttl_hours: int | None = None,
) -> dict:
    """Issue a fresh credential and expire existing active ones after a grace window.

    During the grace window both the old and new credentials authenticate; after
    it, only the new one does.
    """
    new_cred = issue(agent_id, tenant_id, actor=actor, ttl_hours=ttl_hours)
    grace_until = _now() + timedelta(minutes=grace_minutes)

    rotated: list[str] = []
    with Session(engine) as session:
        rows = session.exec(
            select(AgentCredential).where(
                AgentCredential.agent_id == _to_uuid(agent_id),
                AgentCredential.tenant_id == tenant_id,
                AgentCredential.status == ACTIVE,
                AgentCredential.cred_id != new_cred["cred_id"],
            )
        ).all()
        for cred in rows:
            if cred.expires_at is None or cred.expires_at > grace_until:
                cred.expires_at = grace_until
                session.add(cred)
                rotated.append(cred.cred_id)
        session.commit()

    emit_audit_event(
        event_type="agent.credential_rotated",
        resource_type="agent",
        resource_id=str(agent_id),
        tenant_id=tenant_id,
        user_id=actor,
        event_data={
            "new_cred_id": new_cred["cred_id"],
            "rotated_cred_ids": rotated,
            "grace_until": grace_until.isoformat(),
        },
    )

    new_cred["rotated_grace_until"] = grace_until.isoformat()
    return new_cred


def revoke_all(agent_id, *, reason: str | None = None, tenant_id: str | None = None, actor: str | None = None) -> int:
    """Revoke every active credential for an agent. Returns the count revoked.

    Called by lifecycle transitions (suspend/decommission). Idempotent — a
    second call revokes nothing and emits no event.
    """
    now = _now()
    revoked_tenant = tenant_id
    count = 0
    with Session(engine) as session:
        stmt = select(AgentCredential).where(
            AgentCredential.agent_id == _to_uuid(agent_id),
            AgentCredential.status == ACTIVE,
        )
        if tenant_id:
            stmt = stmt.where(AgentCredential.tenant_id == tenant_id)
        for cred in session.exec(stmt).all():
            cred.status = REVOKED
            cred.revoked_at = now
            cred.revoke_reason = reason
            session.add(cred)
            revoked_tenant = revoked_tenant or cred.tenant_id
            count += 1
        session.commit()

    if count:
        if settings.agent_secrets_manager_enabled:
            agent_secrets.delete_agent_credential(_agent_public_id(agent_id))
        emit_audit_event(
            event_type="agent.credentials_revoked",
            resource_type="agent",
            resource_id=str(agent_id),
            tenant_id=revoked_tenant or "unknown",
            user_id=actor,
            event_data={"revoked_count": count, "reason": reason},
        )
    return count


def verify(raw_key: str, *, agent_id=None, tenant_id: str | None = None) -> dict | None:
    """Return the credential metadata if ``raw_key`` matches an active, unexpired
    credential (optionally scoped to an agent/tenant); otherwise ``None``.
    """
    if not raw_key:
        return None
    key_hash = _hash(raw_key)
    now = _now()
    with Session(engine) as session:
        stmt = select(AgentCredential).where(
            AgentCredential.key_hash == key_hash,
            AgentCredential.status == ACTIVE,
        )
        if agent_id:
            stmt = stmt.where(AgentCredential.agent_id == _to_uuid(agent_id))
        if tenant_id:
            stmt = stmt.where(AgentCredential.tenant_id == tenant_id)
        cred = session.exec(stmt).first()
        if cred is None:
            return None
        if cred.expires_at is not None and cred.expires_at <= now:
            return None
        return cred.model_dump(mode="json")


def list_credentials(agent_id, tenant_id: str) -> list[dict]:
    """List credential metadata (no secrets) for an agent, newest first."""
    with Session(engine) as session:
        rows = session.exec(
            select(AgentCredential)
            .where(
                AgentCredential.agent_id == _to_uuid(agent_id),
                AgentCredential.tenant_id == tenant_id,
            )
            .order_by(AgentCredential.created_at.desc())
        ).all()
        return [r.model_dump(mode="json") for r in rows]
