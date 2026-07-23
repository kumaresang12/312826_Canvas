"""Workspaces BFF endpoint.

This endpoint proxies requests to the Control Plane API (CP_API_BASE_URL)
so that the frontend can fetch available workspaces and tenants using the
BFF cookie-based auth model rather than calling the CP API directly.

The Control Plane endpoint is protected by tenant isolation; this wrapper
ensures the request is made server-side with proper credentials.
"""

import logging
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Request, status

from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter()


# ---------------------------------------------------------------------------
# Environment Configuration
# ---------------------------------------------------------------------------

def get_cp_api_base_url() -> str:
    """Get Control Plane API base URL from environment."""
    url = settings.cp_api_base_url
    if not url:
        logger.warning("CP_API_BASE_URL not configured; workspaces endpoint will return empty array")
        return ""
    return url.rstrip("/")


# ---------------------------------------------------------------------------
# Response Models
# ---------------------------------------------------------------------------

class WorkspaceItem(dict):
    """Workspace/Tenant response item from Control Plane API."""
    pass


class WorkspacesResponse(dict):
    """Response model for workspaces list."""
    pass


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.get(
    "/workspaces/my",
    summary="Get user's workspaces and tenants",
    description="Proxy endpoint to fetch available workspaces and tenants from Control Plane API. Uses server-side BFF auth.",
    tags=["Workspaces"],
)
async def get_my_workspaces(request: Request) -> dict[str, Any]:
    """
    Fetch workspaces and tenants available to the current user.

    This endpoint proxies to the Control Plane API endpoint:
    GET {CP_API_BASE_URL}/v1/workspaces/my

    The response is forwarded directly to the frontend. If the CP API is not
    configured or unavailable, returns an empty workspaces array.

    **Response:**
    ```json
    {
        "workspaces": [
            {
                "id": "uuid",
                "name": "Workspace Name",
                "description": "Workspace Description",
                "workspace_type": "workspace" | "tenant",
                "status": "active" | "inactive",
                "owners": [...],
                "created_at": "2026-07-23T..."
            }
        ]
    }
    ```

    **Error Handling:**
    - CP_API_BASE_URL not configured: Returns `{"workspaces": []}`
    - CP API timeout (>10s): Returns `{"workspaces": []}`
    - CP API error: Returns `{"workspaces": []}`
    - Network error: Returns `{"workspaces": []}`

    Errors are logged but do not fail the request, allowing graceful degradation
    on the frontend.

    Returns:
        dict: Workspaces response with `workspaces` array
    """
    cp_base_url = get_cp_api_base_url()

    # Return empty array if CP API not configured
    if not cp_base_url:
        logger.debug("CP_API_BASE_URL not configured; returning empty workspaces")
        return {"workspaces": []}

    # Prepare request to Control Plane API
    cp_endpoint = f"{cp_base_url}/v1/workspaces/my"

    try:
        # Get session cookie from incoming request
        cookies = {}
        if "cookie" in request.headers:
            # In production, httpx will handle cookies from the Cookie header
            # For server-to-server calls, we propagate the session
            cookies = dict(request.cookies)

        logger.debug(f"Proxying request to Control Plane API: {cp_endpoint}")

        # Make request to Control Plane API
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                cp_endpoint,
                cookies=cookies,
                headers={
                    "User-Agent": "Canvas-Backend-BFF/1.0",
                },
                follow_redirects=True,
            )

        # Handle response status
        if response.status_code == 200:
            data = response.json()
            logger.debug(f"Received workspaces from CP API: {len(data.get('workspaces', []))} items")
            return data

        # Log non-200 responses but return empty array
        if response.status_code == 401:
            logger.warning(f"CP API returned 401 Unauthorized for /v1/workspaces/my")
        elif response.status_code == 403:
            logger.warning(f"CP API returned 403 Forbidden for /v1/workspaces/my")
        else:
            logger.warning(
                f"CP API returned {response.status_code} for /v1/workspaces/my; "
                f"response: {response.text[:200]}"
            )

        return {"workspaces": []}

    except httpx.TimeoutException:
        logger.error(f"Timeout calling Control Plane API (>{10}s): {cp_endpoint}")
        return {"workspaces": []}

    except httpx.RequestError as e:
        logger.error(f"Request error calling Control Plane API: {e}")
        return {"workspaces": []}

    except ValueError as e:
        logger.error(f"Failed to parse Control Plane API response as JSON: {e}")
        return {"workspaces": []}

    except Exception as e:
        logger.error(f"Unexpected error calling Control Plane API: {type(e).__name__}: {e}")
        return {"workspaces": []}
