"""Agent identity tokens (RIAI-6196, Phase 4).

Issue and verify short-lived JWTs that let an agent prove its own identity.

Production target: Keycloak service-account / client-credentials exchange (see
``issue_via_keycloak_service_account`` — not yet wired). The implemented path is
the documented local signer fallback from the guide (Step 4): a JWS signed with
``settings.agent_token_signing_secret`` carrying ``sub=public_id``, ``permissions``
and ``owner``, with ``jti=tok_<ULID>`` for revocation.

``verify_agent_token`` rejects expired, revoked, malformed, and non-``active``-agent
tokens with distinct reasons.
"""

import hashlib
import logging
from datetime import datetime, timedelta, timezone

from jose import jwt
from jose.exceptions import ExpiredSignatureError, JWTError

from app.core.config import settings
from app.core.ids import generate_token_id
from app.services import agent_identity_service

logger = logging.getLogger(__name__)

TOKEN_USE = "agent_identity"

# Process-local revocation list keyed by jti. Cross-instance revocation relies on
# the registry check (a suspended/decommissioned agent's tokens fail regardless).
_revoked_jtis: set[str] = set()


class AgentTokenError(Exception):
    """Raised when a token cannot be issued or verified. ``reason`` is a stable code."""

    def __init__(self, reason: str):
        self.reason = reason
        super().__init__(reason)


def _signing_key() -> str:
    key = settings.agent_token_signing_secret
    if not key:
        raise AgentTokenError("token_signing_not_configured")
    return key


def issue_via_keycloak_service_account(agent: dict) -> dict:
    """Production path: exchange for a Keycloak service-account token.

    Not yet implemented — provisioning a per-agent Keycloak client/service account
    is tracked separately (Phase 7). Callers fall back to the local signer.
    """
    raise NotImplementedError("Keycloak service-account token issuance is not yet wired")


def _binding_hash(binding: str) -> str:
    return hashlib.sha256(binding.encode("utf-8")).hexdigest()


def issue_agent_token(agent: dict, *, ttl_minutes: int | None = None, binding: str | None = None) -> dict:
    """Issue a signed agent identity token. Returns ``{token, jti, expires_at}``.

    If ``binding`` is provided (e.g. a session/task identifier), the token is
    bound to it and ``verify_agent_token`` will reject mismatched contexts.
    """
    now = datetime.now(timezone.utc)
    ttl = settings.agent_token_ttl_minutes if ttl_minutes is None else ttl_minutes
    expires_at = now + timedelta(minutes=ttl)
    jti = generate_token_id()

    claims = {
        "sub": agent.get("public_id") or str(agent.get("agent_id")),
        "agent_id": str(agent.get("agent_id")),
        "tenant_id": agent.get("tenant_id"),
        "owner": agent.get("owner_id"),
        "permissions": agent.get("permissions") or [],
        "agent_type": agent.get("agent_type"),
        "token_use": TOKEN_USE,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    if binding:
        claims["bnd"] = _binding_hash(binding)

    token = jwt.encode(claims, _signing_key(), algorithm=settings.agent_token_algorithm)
    return {"token": token, "jti": jti, "expires_at": expires_at.isoformat()}


def revoke_token(jti: str) -> None:
    """Add a token's jti to the process-local revocation list."""
    if jti:
        _revoked_jtis.add(jti)


def is_revoked(jti: str) -> bool:
    return jti in _revoked_jtis


def verify_agent_token(token: str, *, tenant_id: str | None = None, binding: str | None = None) -> dict:
    """Verify a token and return its claims, or raise ``AgentTokenError``.

    Distinct reasons: ``expired``, ``invalid_signature``, ``invalid_token_use``,
    ``revoked``, ``binding_mismatch``, ``agent_not_found``, ``agent_not_active``.
    """
    try:
        claims = jwt.decode(token, _signing_key(), algorithms=[settings.agent_token_algorithm])
    except ExpiredSignatureError:
        raise AgentTokenError("expired")
    except JWTError:
        raise AgentTokenError("invalid_signature")

    if claims.get("token_use") != TOKEN_USE:
        raise AgentTokenError("invalid_token_use")

    if is_revoked(claims.get("jti", "")):
        raise AgentTokenError("revoked")

    bound = claims.get("bnd")
    if bound and bound != _binding_hash(binding or ""):
        raise AgentTokenError("binding_mismatch")

    agent_id = claims.get("agent_id")
    resolved_tenant = tenant_id or claims.get("tenant_id")
    state = agent_identity_service.get_lifecycle_status(agent_id, resolved_tenant)
    if state is None:
        raise AgentTokenError("agent_not_found")
    if state != agent_identity_service.ACTIVE:
        raise AgentTokenError("agent_not_active")

    return claims
