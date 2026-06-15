"""Integration Hub service - API wrappers for all Integration Hub endpoints."""

import logging
from typing import TYPE_CHECKING, Any

import httpx
from fastapi import HTTPException, status

from app.core.config import Settings
from app.utils.keycloak import exchange_token_for_access

if TYPE_CHECKING:
    from uuid import UUID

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


async def send_step_output(
    journey_id: "UUID",
    step_id: "UUID",
    markdown_output: str,
    access_token: str | None,
) -> dict | None:
    """Send final markdown output to Integration Hub step output endpoint.

    Args:
        journey_id: Journey ID
        step_id: Step ID
        markdown_output: The markdown content to send
        access_token: Bearer token for authentication

    Returns:
        Response JSON from IH or None if failed (best-effort)
    """
    if not settings.ih_url or not settings.ih_tenant_id:
        logger.warning("IH configuration incomplete; skipping output sync")
        return None

    ih_access_token = None
    if access_token:
        try:
            ih_access_token = await exchange_token_for_access(
                access_token,
                audience=settings.ih_audience,
            )
        except Exception as exc:
            logger.error(
                "Token exchange failed for IH step output sync journey=%s step=%s: %s",
                journey_id,
                step_id,
                exc,
                exc_info=True,
            )
            return None

    if not ih_access_token:
        logger.warning("Could not obtain IH access token via token exchange")
        return None

    headers = {
        "accept": "application/json",
        "content-type": "application/json",
        "tenant-id": settings.ih_tenant_id,
        "Authorization": f"Bearer {ih_access_token}",
    }

    url = f"{settings.ih_url.rstrip('/')}/v1/journeys/{journey_id}/steps/{step_id}/output"
    payload = {"output": markdown_output}

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.put(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        body = exc.response.text if exc.response is not None else str(exc)
        logger.error(
            "IH step output sync failed with status=%s for journey=%s step=%s: %s",
            status_code,
            journey_id,
            step_id,
            body,
        )
        return None
    except httpx.TimeoutException as exc:
        logger.error(
            "IH step output sync timed out for journey=%s step=%s: %s",
            journey_id,
            step_id,
            exc,
        )
        return None
    except httpx.HTTPError as exc:
        logger.error(
            "IH step output sync request error for journey=%s step=%s: %s",
            journey_id,
            step_id,
            exc,
            exc_info=True,
        )
        return None
    except ValueError as exc:
        logger.error(
            "IH step output sync returned invalid JSON for journey=%s step=%s: %s",
            journey_id,
            step_id,
            exc,
        )
        return None


async def get_ih_journey_status(
    workflow_id: str,
    ih_access_token: str,
    tenant_id: str,
) -> dict[str, Any]:
    """Fetch Integration Hub journey/workflow status payload."""
    if not settings.ih_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Integration Hub URL is not configured",
        )

    url = f"{settings.ih_url.rstrip('/')}/v1/journeys/{workflow_id}"
    headers = {
        "accept": "application/json",
        "tenant-id": tenant_id,
        "Authorization": f"Bearer {ih_access_token}",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
            return data if isinstance(data, dict) else {}
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        body = exc.response.text if exc.response is not None else str(exc)
        logger.error(
            "IH journey status fetch failed with status=%s for workflow=%s: %s",
            status_code,
            workflow_id,
            body,
        )
        raise HTTPException(
            status_code=status_code or status.HTTP_502_BAD_GATEWAY,
            detail=body or "Failed to fetch journey status from Integration Hub",
        ) from exc
    except httpx.TimeoutException as exc:
        logger.error(
            "IH journey status fetch timed out for workflow=%s: %s",
            workflow_id,
            exc,
        )
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Integration Hub journey status request timed out",
        ) from exc
    except httpx.HTTPError as exc:
        logger.error(
            "IH journey status fetch request error for workflow=%s: %s",
            workflow_id,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to fetch journey status from Integration Hub",
        ) from exc
    except ValueError as exc:
        logger.error(
            "IH journey status fetch returned invalid JSON for workflow=%s: %s",
            workflow_id,
            exc,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Integration Hub returned invalid JSON",
        ) from exc


async def get_ih_step_output(
    workflow_id: str,
    step_id: str,
    ih_access_token: str,
    tenant_id: str,
) -> dict[str, Any]:
    """Fetch Integration Hub step output for a workflow step."""
    if not settings.ih_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Integration Hub URL is not configured",
        )

    url = f"{settings.ih_url.rstrip('/')}/v1/journeys/{workflow_id}/steps/{step_id}/output"
    headers = {
        "accept": "application/json",
        "tenant-id": tenant_id,
        "Authorization": f"Bearer {ih_access_token}",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
            return data if isinstance(data, dict) else {}
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        body = exc.response.text if exc.response is not None else str(exc)
        logger.error(
            "IH step output fetch failed with status=%s for workflow=%s step=%s: %s",
            status_code,
            workflow_id,
            step_id,
            body,
        )
        raise HTTPException(
            status_code=status_code or status.HTTP_502_BAD_GATEWAY,
            detail=body or "Failed to fetch step output from Integration Hub",
        ) from exc
    except httpx.TimeoutException as exc:
        logger.error(
            "IH step output fetch timed out for workflow=%s step=%s: %s",
            workflow_id,
            step_id,
            exc,
        )
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Integration Hub step output request timed out",
        ) from exc
    except httpx.HTTPError as exc:
        logger.error(
            "IH step output fetch request error for workflow=%s step=%s: %s",
            workflow_id,
            step_id,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to fetch step output from Integration Hub",
        ) from exc
    except ValueError as exc:
        logger.error(
            "IH step output fetch returned invalid JSON for workflow=%s step=%s: %s",
            workflow_id,
            step_id,
            exc,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Integration Hub returned invalid JSON",
        ) from exc
