"""Integration Hub service - API wrappers for all Integration Hub endpoints."""

import logging
from typing import Any

import httpx

from app.core.config import Settings
from app.utils.keycloak import exchange_token_for_access

logger = logging.getLogger(__name__)
settings = Settings()


async def get_agent_details(access_token: str, agent_id: str) -> Any:
    """Fetch agent details from Integration Hub by *agent_id*.

    Performs a token exchange before calling the IH API so that the
    outgoing request carries a properly-scoped bearer token.
    """
    ih_access_token = await exchange_token_for_access(
        access_token,
        audience=settings.ih_audience,
    )

    if not ih_access_token:
        logger.warning(
            "Could not obtain IH access token via token exchange; "
            "proceeding without Authorization header."
        )

    headers: dict[str, str] = {
        "accept": "application/json",
        "tenant-id": settings.ih_tenant_id,
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/agents/{agent_id}"

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(url, headers=headers)
        response.raise_for_status()
        return response.json()
