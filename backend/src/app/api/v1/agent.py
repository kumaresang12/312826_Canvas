"""Agent endpoints."""

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import AppException
from app.core.security import extract_tenant_and_user
from app.models.agent import AgentResponse
from app.services.agent_service import (
    create_agent_from_multipart,
    list_agents_for_tenant,
)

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


@router.get("", response_model=list[AgentResponse], summary="List all agents for the authenticated tenant")
def list_agents(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return all agents belonging to the authenticated user's tenant."""
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        agents = list_agents_for_tenant(tenant_id=tenant_id)
        return agents
    except AppException as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error listing agents: %s", e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to list agents")

@router.post(
    "",
    response_model=AgentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an agent for the authenticated user",
)
async def create_agent(
    name: str = Form(...),
    desc: str = Form(...),
    icon: str = Form(...),
    instruction: str = Form(...),
    instruction_template: str = Form(...),
    protocol: str = Form(...),
    model: str = Form(...),
    kf_count: int = Form(0),
    tools: str | None = Form(None),
    knowledge_files: list[UploadFile] = File(default=[]),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create an agent using multipart form-data, including knowledge file uploads."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        return await create_agent_from_multipart(
            tenant_id=tenant_id,
            user_id=user_id,
            name=name,
            description=desc,
            icon=icon,
            instructions=instruction,
            instruction_template=instruction_template,
            protocol=protocol,
            model=model,
            kf_count=kf_count,
            raw_tools=tools,
            knowledge_files=knowledge_files,
        )
    except AppException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error creating agent: %s", e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to create agent")
