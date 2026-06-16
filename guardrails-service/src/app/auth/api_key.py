from fastapi import Header, HTTPException, Security
from fastapi.security.api_key import APIKeyHeader

from app.core.config import settings

_key_header = APIKeyHeader(name="X-Guardrails-Key", auto_error=False)
_admin_header = APIKeyHeader(name="X-Admin-Key", auto_error=False)


def require_caller(x_guardrails_key: str | None = Security(_key_header)) -> str:
    """Returns caller_id for a valid API key. Raises 401 otherwise."""
    key_map = settings.get_api_key_map()
    if not x_guardrails_key or x_guardrails_key not in key_map:
        raise HTTPException(status_code=401, detail="Missing or invalid X-Guardrails-Key.")
    return key_map[x_guardrails_key]


def require_admin(x_admin_key: str | None = Security(_admin_header)) -> None:
    """Validates admin key. Raises 403 for non-admin requests."""
    if not settings.admin_api_key or x_admin_key != settings.admin_api_key:
        raise HTTPException(status_code=403, detail="Missing or invalid X-Admin-Key.")
