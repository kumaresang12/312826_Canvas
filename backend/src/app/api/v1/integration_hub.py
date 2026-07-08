"""Integration Hub proxy endpoints."""

import json
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.services.ih_service import get_agent_details

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.get("/agents/{agent_id}", status_code=status.HTTP_200_OK)
async def get_agent(
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Proxy Integration Hub agent-details endpoint."""
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        if tenant_id is None or user_id is None:
            raise UnauthorizedError(
                "Token is missing required tenant_id or user_id",
                code=IntegrationHubErrors.UNAUTHORIZED,
            )
        return await get_agent_details(credentials.credentials, agent_id)
    except (AppException, HTTPException):
        raise
    except json.JSONDecodeError as exc:
        logger.error("Integration Hub agent response is not valid JSON: %s", exc)
        raise AppException(code=IntegrationHubErrors.FETCH_FAILED, message="Integration Hub returned invalid JSON", status_code=503)
    except httpx.HTTPStatusError as exc:
        logger.error(
            "Integration Hub agent request failed with status=%s: %s",
            exc.response.status_code if exc.response is not None else None,
            exc.response.text if exc.response is not None else str(exc),
        )
        raise AppException(
            code=IntegrationHubErrors.REQUEST_FAILED,
            message=exc.response.text if exc.response is not None and exc.response.text else "Failed to fetch agent from Integration Hub",
            status_code=exc.response.status_code if exc.response is not None else 502,
        ) from exc
    except httpx.HTTPError as exc:
        logger.error("Integration Hub agent request error: %s", exc, exc_info=True)
        raise AppException(code=IntegrationHubErrors.FETCH_FAILED, message="Failed to fetch agent from Integration Hub", status_code=503)
    except Exception as exc:
        logger.error("Unexpected error in get_agent: %s", exc, exc_info=True)
        raise AppException(code=IntegrationHubErrors.FETCH_FAILED, message="Failed to fetch agent details", status_code=500)

