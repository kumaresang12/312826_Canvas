"""Tools related endpoints."""

import logging
from urllib.parse import quote
from uuid import UUID

import httpx
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Request,
    status,
)
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings
from app.core.security import extract_tenant_and_user, extract_tenant_and_user_from_cookie_or_bearer
from app.models.tools import GeneratePPTResponse, InvokeToolResponse
from app.services.artifact_service import ArtifactService
from app.services.bff_auth import load_session
from app.services.tools_service import ToolsService
from app.utils.keycloak import exchange_token_for_access

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()
security_optional = HTTPBearer(auto_error=False)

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


@router.post("/invoke", status_code=status.HTTP_200_OK, summary="Invoke a tool by name")
async def invoke_tool(
    background_tasks: BackgroundTasks,
    tool_name: str,
    chat_id: UUID,
    project_id: UUID | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Generalized tool invocation endpoint — fire and forget.

    Validates the request synchronously then dispatches tool execution as a
    background task, returning 200 immediately so the client is not blocked.
    """
    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Invoke tool request (fire-and-forget): tool=%s, tenant=%s, project=%s, chat=%s",
            tool_name,
            tenant_id,
            project_id,
            chat_id,
        )

        artifact_service = ArtifactService()
        artifact_service.validate_chat_session_exists(str(chat_id))

        tools_service = ToolsService()

        async def _run_tool() -> None:
            try:
                await tools_service.invoke_tool(
                    tool_name,
                    str(project_id) if project_id else None,
                    str(chat_id),
                    tenant_id,
                    _user_id,
                    credentials.credentials,
                )
            except Exception as exc:
                logger.error("Background tool invocation failed: tool=%s, chat=%s, error=%s", tool_name, chat_id, exc)

        background_tasks.add_task(_run_tool)
        return {"status": "accepted"}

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


@router.post("/artifact-export", status_code=status.HTTP_200_OK, summary="Proxy artifact export to tools service")
async def export_artifact(
    request: Request,
    artifact_id: str,
    tenant_id: str,
    credentials: HTTPAuthorizationCredentials | None = Depends(security_optional),
):
    """Proxy artifact export to the tools service, injecting a tools-audience Bearer token.

    The browser cannot call the tools service directly (no Bearer token).
    This endpoint accepts the BFF session cookie or Bearer token, exchanges it
    for a tools-audience token, and forwards the request.
    """
    try:
        await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)

        # Get the access token — prefer session cookie, fall back to Bearer
        access_token: str | None = None
        session = getattr(request.state, "auth_session", None)
        if not session:
            session = await load_session(request)
        if session and session.access_token:
            access_token = session.access_token
        elif credentials and credentials.credentials:
            access_token = credentials.credentials

        if not access_token:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No access token available")

        target_audience = (settings.tools_audience or "").strip()
        if not target_audience:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="TOOLS_AUDIENCE not configured")

        exchanged_token = await exchange_token_for_access(access_token=access_token, audience=target_audience)
        if not exchanged_token:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token exchange failed")

        tools_url = settings.tools_service_url.rstrip("/")
        target_url = f"{tools_url}/v1/artifacts/{quote(artifact_id, safe='')}:export?tenant_id={quote(tenant_id, safe='')}"

        body = await request.body()
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                target_url,
                content=body,
                headers={"Authorization": f"Bearer {exchanged_token}", "Content-Type": "application/json"},
            )

        try:
            data = resp.json()
        except Exception:
            data = resp.text

        return JSONResponse(content=data, status_code=resp.status_code)

    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Artifact export proxy failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Artifact export failed") from exc
