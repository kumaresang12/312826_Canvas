"""AWS Secrets Manager helper for agent credentials (RIAI-6196, Phase 7).

Stores agent credentials in Secrets Manager keyed by the agent's public id so
that secret *values* never live in the database, Lambda env, or logs — only a
secret *reference* (``AGENT_CREDENTIAL_SECRET_ID``) is injected, and the runtime
resolves the value on demand. All functions are best-effort and never raise.
"""

import logging

from app.core.config import settings

logger = logging.getLogger(__name__)


def secret_id_for(public_id: str) -> str:
    """Return the Secrets Manager name for an agent, e.g. ``prod/agents/agt_...``."""
    return f"{settings.agent_secrets_prefix.rstrip('/')}/{public_id}"


def _client():
    import boto3

    return boto3.client("secretsmanager", region_name=settings.aws_region)


def store_agent_credential(public_id: str, raw_key: str) -> str | None:
    """Create or update the agent's secret. Returns the secret id, or None if disabled/failed."""
    if not settings.agent_secrets_manager_enabled or not public_id:
        return None
    secret_id = secret_id_for(public_id)
    try:
        client = _client()
        try:
            client.create_secret(Name=secret_id, SecretString=raw_key)
        except client.exceptions.ResourceExistsException:
            client.put_secret_value(SecretId=secret_id, SecretString=raw_key)
        return secret_id
    except Exception:
        logger.warning("Secrets Manager store failed for agent %s", public_id, exc_info=True)
        return None


def get_agent_credential(public_id: str) -> str | None:
    """Resolve the agent's raw credential from Secrets Manager, or None."""
    if not settings.agent_secrets_manager_enabled or not public_id:
        return None
    try:
        resp = _client().get_secret_value(SecretId=secret_id_for(public_id))
        return resp.get("SecretString")
    except Exception:
        logger.warning("Secrets Manager read failed for agent %s", public_id, exc_info=True)
        return None


def delete_agent_credential(public_id: str) -> None:
    """Delete the agent's secret (best-effort) on revocation/decommission."""
    if not settings.agent_secrets_manager_enabled or not public_id:
        return
    try:
        _client().delete_secret(SecretId=secret_id_for(public_id), ForceDeleteWithoutRecovery=True)
    except Exception:
        logger.warning("Secrets Manager delete failed for agent %s", public_id, exc_info=True)
