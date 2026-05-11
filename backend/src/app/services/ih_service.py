"""Integration Hub service - API wrappers for all Integration Hub endpoints."""

import logging
from typing import Any

import httpx
from fastapi import HTTPException, status

from app.core.config import Settings
from app.utils.keycloak import exchange_token_for_access

logger = logging.getLogger(__name__)
settings = Settings()


async def get_agent_details(access_token: str, agent_id: str) -> Any:
    """Fetch agent details from Integration Hub by *agent_id*.

    Performs a token exchange before calling the IH API so that the
    outgoing request carries a properly-scoped bearer token.
    """
    logger.info("Fetching agent details from Integration Hub for agent_id=%s", agent_id)
    try:
        ih_access_token = await exchange_token_for_access(
            access_token,
            audience=settings.ih_audience,
        )
    except Exception as exc:
        logger.error("Token exchange failed for IH audience: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Failed to exchange token for Integration Hub access",
        ) from exc

    logger.info("Token exchange successful for IH audience")

    if not ih_access_token:
        logger.warning(
            "Could not obtain IH access token via token exchange; "
            "proceeding without Authorization header."
        )

    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/agents/{agent_id}"

    headers: dict[str, str] = {
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }

    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/agents/{agent_id}"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
            logger.info("Successfully fetched agent details for agent_id=%s", agent_id)
            return data
    except httpx.HTTPStatusError as exc:
        resp_status = exc.response.status_code if exc.response is not None else None
        resp_body = exc.response.text if exc.response is not None else str(exc)
        logger.error(
            "Integration Hub returned status=%s for agent_id=%s: %s",
            resp_status, agent_id, resp_body,
        )
        raise HTTPException(
            status_code=resp_status or status.HTTP_502_BAD_GATEWAY,
            detail=resp_body or f"Failed to fetch agent '{agent_id}' from Integration Hub",
        ) from exc
    except httpx.TimeoutException as exc:
        logger.error(
            "Integration Hub request timed out for agent_id=%s: %s",
            agent_id, exc,
        )
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=f"Integration Hub request timed out for agent '{agent_id}'",
        ) from exc
    except httpx.HTTPError as exc:
        logger.error(
            "Integration Hub request error for agent_id=%s: %s",
            agent_id, exc, exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to fetch agent '{agent_id}' from Integration Hub",
        ) from exc
    except ValueError as exc:
        logger.error(
            "Integration Hub returned invalid JSON for agent_id=%s: %s",
            agent_id, exc,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Integration Hub returned invalid JSON",
        ) from exc


async def get_ih_journey_status(
    workflow_id: str,
    ih_access_token: str | None,
    tenant_id: str,
) -> dict:
    """Fetch current execution status for a journey workflow from IH.

    GET /v1/journeys/{workflow_id}
    """
    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/journeys/{workflow_id}"

    headers: dict[str, str] = {
        "accept": "application/json",
        "tenant-id": tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    logger.info("Fetching IH journey status for workflow_id=%s", workflow_id)
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
            logger.info(
                "IH journey status for workflow_id=%s: status=%s",
                workflow_id,
                data.get("status"),
            )
            return data
    except httpx.HTTPStatusError as exc:
        resp_status = exc.response.status_code if exc.response is not None else None
        resp_body = exc.response.text if exc.response is not None else str(exc)
        logger.error(
            "IH GET journey status returned %s for workflow_id=%s: %s",
            resp_status, workflow_id, resp_body,
        )
        raise HTTPException(
            status_code=resp_status or status.HTTP_502_BAD_GATEWAY,
            detail=resp_body or f"Failed to fetch journey status for '{workflow_id}' from IH",
        ) from exc
    except httpx.TimeoutException as exc:
        logger.error("IH journey status request timed out for workflow_id=%s", workflow_id)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=f"IH journey status request timed out for '{workflow_id}'",
        ) from exc
    except httpx.HTTPError as exc:
        logger.error(
            "IH journey status HTTP error for workflow_id=%s: %s",
            workflow_id, exc, exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to fetch journey status for '{workflow_id}' from IH",
        ) from exc


async def get_ih_step_output(
    workflow_id: str,
    step_id: str,
    ih_access_token: str | None,
    tenant_id: str,
) -> dict:
    """Fetch output for a specific step from IH.

    GET /v1/journeys/{workflow_id}/steps/{step_id}
    Returns parsed JSON dict; raises HTTPException 404 when step not found.
    """
    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/journeys/{workflow_id}/steps/{step_id}"

    headers: dict[str, str] = {
        "accept": "application/json",
        "tenant-id": tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    logger.info("Fetching IH step output for workflow_id=%s step_id=%s", workflow_id, step_id)
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
            logger.info(
                "IH step output retrieved for workflow_id=%s step_id=%s status=%s",
                workflow_id, step_id, data.get("status"),
            )
            return data
    except httpx.HTTPStatusError as exc:
        resp_status = exc.response.status_code if exc.response is not None else None
        resp_body = exc.response.text if exc.response is not None else str(exc)
        logger.error(
            "IH GET step output returned %s for workflow_id=%s step_id=%s: %s",
            resp_status, workflow_id, step_id, resp_body,
        )
        raise HTTPException(
            status_code=resp_status or status.HTTP_502_BAD_GATEWAY,
            detail=resp_body or f"Failed to fetch step '{step_id}' output from IH",
        ) from exc
    except httpx.TimeoutException as exc:
        logger.error(
            "IH step output request timed out for workflow_id=%s step_id=%s",
            workflow_id, step_id,
        )
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=f"IH step output request timed out for '{step_id}'",
        ) from exc
    except httpx.HTTPError as exc:
        logger.error(
            "IH step output HTTP error for workflow_id=%s step_id=%s: %s",
            workflow_id, step_id, exc, exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to fetch step '{step_id}' output from IH",
        ) from exc
