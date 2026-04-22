"""Agent endpoints."""

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import AppException
from app.core.security import extract_tenant_and_user
from app.models.agent import AgentResponse
from app.services.agent_service import list_agents_for_user

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


def _require_tenant_and_user(
    credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


@router.get("", response_model=list[AgentResponse], summary="List agents for the authenticated user")
def list_agents(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return all agents belonging to the authenticated user within their tenant."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        agents = list_agents_for_user(tenant_id=tenant_id, user_id=user_id)
        return agents
    except AppException as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error listing agents: %s", e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to list agents")
