"""Agent authorization engine — local fast-path + OPA (RIAI-6196, Phase 3).

Two layers:
  1. Local fast-path: agent active, not expired, holds the required permission.
  2. OPA: POST the request to the decision endpoint (shaped per access/agent.rego).

Enforcement is gated by ``opa_enforce`` (log-only when false, for safe rollout).
When OPA is unreachable the result is fail-closed unless ``opa_fail_open`` is set.
All denials are recorded as ``agent.permission_denied`` audit events.
"""

import logging
from datetime import datetime, timezone

import httpx

from app.api.exceptions import ForbiddenError, NotFoundError
from app.core.config import settings
from app.core.permissions import INVOKE_PERMISSION
from app.services import agent_identity_service
from app.services.agent_build_service import get_agent_by_id
from app.services.audit_service import emit_audit_event

logger = logging.getLogger(__name__)


def _is_expired(agent: dict) -> bool:
    raw = agent.get("expires_at")
    if not raw:
        return False
    try:
        parsed = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed < datetime.now(timezone.utc)
    except Exception:
        return False


def check(agent: dict, permission: str) -> bool:
    """Local fast-path check.

    Returns True only if the agent is active, not expired, and holds the
    permission. An empty ``permissions`` list is treated as legacy/unrestricted
    so pre-identity agents keep working.
    """
    if (agent.get("lifecycle_status") or agent_identity_service.ACTIVE) != agent_identity_service.ACTIVE:
        return False
    if _is_expired(agent):
        return False
    perms = agent.get("permissions") or []
    if not perms:
        return True
    return permission in perms


def opa_decision(input_doc: dict) -> bool | None:
    """Query the OPA decision endpoint.

    Returns True/False, or None when OPA is not configured. On transport/parse
    failure, returns ``opa_fail_open`` (default False = fail-closed).
    """
    url = settings.opa_decision_url
    if not url:
        return None
    try:
        resp = httpx.post(url, json={"input": input_doc}, timeout=5.0)
        resp.raise_for_status()
        body = resp.json() or {}
        decision = (body.get("result") or {}).get("decision")
        return decision == "allow"
    except Exception as exc:
        logger.warning("OPA decision call failed (%s); fail_open=%s", exc, settings.opa_fail_open)
        return bool(settings.opa_fail_open)


def _opa_input(agent: dict, tenant_id: str, roles, jwt_claims, permission: str) -> dict:
    return {
        "tenant_id": tenant_id,
        "region": settings.aws_region,
        "jwt": jwt_claims or {},
        "identity": {"roles": roles or []},
        "agent": {
            "agent_id": agent.get("public_id") or str(agent.get("agent_id")),
            "permission": permission,
        },
    }


def require_invoke(
    agent_id,
    tenant_id: str,
    *,
    actor: str | None = None,
    roles=None,
    jwt_claims=None,
) -> None:
    """Enforce invoke authorization (``agent:invoke``).

    No-op unless ``agent_identity_enabled``. Combines the local fast-path with an
    optional OPA decision. Denials are always audited; they raise 403 only when
    ``opa_enforce`` is true (otherwise logged for safe rollout).
    """
    if not settings.agent_identity_enabled:
        return

    agent = get_agent_by_id(agent_id=str(agent_id), tenant_id=tenant_id)
    if agent is None:
        raise NotFoundError("Agent not found", resource="agent")

    local_allowed = check(agent, INVOKE_PERMISSION)
    opa_allowed: bool | None = None
    if settings.opa_decision_url:
        opa_allowed = opa_decision(_opa_input(agent, tenant_id, roles, jwt_claims, INVOKE_PERMISSION))

    allowed = local_allowed and (opa_allowed is not False)
    if allowed:
        return

    emit_audit_event(
        event_type="agent.permission_denied",
        resource_type="agent",
        resource_id=str(agent_id),
        tenant_id=tenant_id,
        user_id=actor,
        event_data={
            "public_id": agent.get("public_id"),
            "permission": INVOKE_PERMISSION,
            "local_allowed": local_allowed,
            "opa_allowed": opa_allowed,
            "enforced": settings.opa_enforce,
        },
    )

    if settings.opa_enforce:
        raise ForbiddenError(f"Agent is not authorized for {INVOKE_PERMISSION}")

    logger.warning(
        "authz(log-only): agent %s would be denied %s (local=%s, opa=%s)",
        agent_id,
        INVOKE_PERMISSION,
        local_allowed,
        opa_allowed,
    )
