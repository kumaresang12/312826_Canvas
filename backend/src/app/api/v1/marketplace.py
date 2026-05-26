"""Marketplace API endpoints."""

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.api.exceptions import ExternalServiceError

from app.core.security import extract_tenant_and_user
from app.services.marketplace_service import (
    fetch_marketplace_mcps_graphql,
    get_list_tools,
    get_marketplace_access_token,
    get_marketplace_agents,
    search_marketplace_catalog_graphql,
)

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
    """Wrapper around the marketplace MCP ``get_agent_details`` tool.

    Forwards the caller's bearer token directly to the marketplace MCP
    endpoint. The MCP tool authorizes against per-user roles/groups
    (``resource_access.marketplace-backend-core.roles``,
    ``groups: [...marketplace-N-user]``); a client-credentials service
    account has no user identity and resolves to an empty result set, which
    is why this endpoint previously returned ``200 OK`` with an empty list.
    """
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        return await get_marketplace_agents(access_token=credentials.credentials)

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


@router.get("/fetch-mcps")
async def api_fetch_marketplace_mcps(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    lang: str | None = Query(default="en-English", description="Locale code for marketplace results"),
    page: int | None = Query(default=None, description="Page number (1-based)"),
    limit: int | None = Query(default=None, description="Page size"),
    asset_id: str | None = Query(default=None, alias="assetId"),
    asset_ids: list[str] | None = Query(default=None, alias="assetIds"),
    catalog_id: int | None = Query(default=None, alias="catalogId"),
    catalog_data_id: int | None = Query(default=None, alias="catalogDataId"),
):
    """Wrapper around the marketplace GraphQL ``FetchMCPs`` query.

    Forwards the caller's bearer token straight to the marketplace GraphQL
    endpoint. The marketplace API authorizes against user roles/groups
    (``resource_access.marketplace-backend-core.roles``,
    ``groups: [...marketplace-N-user]``), which a client-credentials service
    account would lack — so a user-issued JWT is required for this call.
    """
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        return await fetch_marketplace_mcps_graphql(
            access_token=credentials.credentials,
            lang=lang,
            page=page,
            limit=limit,
            asset_id=asset_id,
            asset_ids=asset_ids,
            catalog_id=catalog_id,
            catalog_data_id=catalog_data_id,
        )

    except ExternalServiceError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e.message),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in fetch marketplace MCPs: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch marketplace MCPs",
        ) from e


@router.get("/search-catalog")
async def api_search_marketplace_catalog(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    query: str = Query(..., min_length=1, description="Free-text search query (required)"),
):
    """Wrapper around the marketplace GraphQL ``catalogSearch`` query.

    Forwards the caller's bearer token to the marketplace GraphQL endpoint,
    same as ``/fetch-mcps``, since the upstream authorizes against per-user
    roles/groups that a service-account token would lack.
    """
    try:
        _tenant_id, _user_id = extract_tenant_and_user(credentials)
        return await search_marketplace_catalog_graphql(
            access_token=credentials.credentials,
            query=query,
        )

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e
    except ExternalServiceError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e.message),
        ) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in search marketplace catalog: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to search marketplace catalog",
        ) from e