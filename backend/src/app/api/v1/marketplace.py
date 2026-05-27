"""Marketplace API endpoints."""

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.api.exceptions import ExternalServiceError

from app.core.security import extract_tenant_and_user
from app.services.marketplace_service import get_marketplace_access_token, get_list_tools, get_marketplace_agents, get_mcp_details, search_marketplace_catalog

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()

@router.get("/get-tools-list")
async def api_get_tools_list(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        # Extract and validate access token
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        access_token = await get_marketplace_access_token()
        return await get_list_tools(access_token=access_token)

    except ExternalServiceError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e.message),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get tools list: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get tools list",
        ) from e


@router.get("/get-marketplace-agents")
async def api_get_marketplace_agents(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        # Extract and validate access token
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        access_token = await get_marketplace_access_token()
        return await get_marketplace_agents(access_token=access_token)

    except ExternalServiceError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e.message),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get marketplace agents: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get marketplace agents",
        ) from e

# Add an endpoint for searching agents using query - { "query": "" }
@router.get("/search-catalog")
async def api_search_marketplace_catalog(
    query: str,
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    """Natural language query to semantically search the Marketplace catalog of assets. Returns the most relevant assets based on meaning (vector similarity), not exact keyword match."""
    try:
        # Extract and validate access token
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        access_token = await get_marketplace_access_token()
        # Call the search catalog function with the query and access token
        return await search_marketplace_catalog(query=query, access_token=access_token)

    except ExternalServiceError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e.message),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in search catalog: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to search catalog",
        ) from e

@router.get("/get-mcp-details")
async def api_get_mcp_details(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    """Get normalized MCP connector details as ``{"result": [...]}``."""
    try:
        # Extract and validate access token
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        access_token = await get_marketplace_access_token()

        return await get_mcp_details(access_token=access_token)

    except ExternalServiceError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e.message),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get MCP details: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get MCP details",
        ) from e