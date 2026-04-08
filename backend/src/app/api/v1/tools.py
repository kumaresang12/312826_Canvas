"""Tools related endpoints."""

import logging
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
)
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.models.tools import GeneratePPTResponse, InvokeToolResponse
from app.services.artifact_service import ArtifactService
from app.services.tools_service import ToolsService

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()

@router.post("/generate-ppt", status_code=status.HTTP_200_OK, response_model=GeneratePPTResponse, summary="Generate PPT from conversation")
async def generate_ppt(
    chat_id: UUID,
    project_id: UUID | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Generate a PowerPoint presentation from a conversation."""
    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Generate PPT request: tenant=%s, project=%s, chat=%s",
            tenant_id,
            project_id,
            chat_id,
        )

        # Validate that the chat session exists (project_id is optional)
        artifact_service = ArtifactService()
        # Validate by chat_id only so project_id is not required
        artifact_service.validate_chat_session_exists(str(chat_id))

        tools_service = ToolsService()
        ppt_response = await tools_service.generate_ppt(
            str(project_id) if project_id else None,
            str(chat_id),
            tenant_id,
            _user_id,
            credentials.credentials,
        )
        return ppt_response

    except ValueError as e:
        logger.warning("Validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("PPT Generation failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="PPT Generation failed.",
        ) from exc


@router.post("/invoke", status_code=status.HTTP_200_OK, response_model=InvokeToolResponse, summary="Invoke a tool by name")
async def invoke_tool(
    tool_name: str,
    chat_id: UUID,
    project_id: UUID | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Generalized tool invocation endpoint.

    Routes to the appropriate tool handler based on ``tool_name``.
    """
    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Invoke tool request: tool=%s, tenant=%s, project=%s, chat=%s",
            tool_name,
            tenant_id,
            project_id,
            chat_id,
        )

        artifact_service = ArtifactService()
        artifact_service.validate_chat_session_exists(str(chat_id))

        tools_service = ToolsService()
        result = await tools_service.invoke_tool(
            tool_name,
            str(project_id) if project_id else None,
            str(chat_id),
            tenant_id,
            _user_id,
            credentials.credentials,
        )
        return result

    except ValueError as e:
        logger.warning("Validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Tool invocation failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Tool invocation failed.",
        ) from exc
