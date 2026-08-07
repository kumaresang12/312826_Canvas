"""Integration Hub service - API wrappers for all Integration Hub endpoints."""

import logging
import json
from collections.abc import AsyncGenerator
from typing import TYPE_CHECKING, Any

import httpx
from fastapi import HTTPException, status

from app.core.config import Settings
from app.utils.keycloak import exchange_token_for_access

if TYPE_CHECKING:
    from uuid import UUID

logger = logging.getLogger(__name__)
settings = Settings()

_IH_STREAM_TIMEOUT = httpx.Timeout(connect=10.0, read=None, write=30.0, pool=30.0)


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


async def stream_ih_journey_reconnect(
    workflow_id: str,
    access_token: str | None,
    tenant_id: str,
    reconnect_mode: str,
) -> AsyncGenerator[str, None]:
    """Proxy an IH reconnect SSE stream for a previously-started execution."""
    try:
        ih_access_token = await exchange_token_for_access(
            access_token,
            audience=settings.ih_audience,
        ) if access_token else None
    except Exception as exc:
        logger.error(
            "Token exchange failed for IH reconnect stream workflow_id=%s mode=%s: %s",
            workflow_id,
            reconnect_mode,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Failed to exchange token for Integration Hub access",
        ) from exc

    endpoint_path = (
        f"/v1/chat/journeys/{workflow_id}/reconnect/stream"
        if reconnect_mode == "chat"
        else f"/v1/journeys/{workflow_id}/stream"
    )
    error_event = (
        "chat_journey_reconnect_error"
        if reconnect_mode == "chat"
        else "journey_reconnect_error"
    )
    url = f"{settings.ih_url.rstrip('/')}{endpoint_path}"

    headers: dict[str, str] = {
        "accept": "text/event-stream",
        "tenant-id": tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    logger.info(
        "Opening IH reconnect stream workflow_id=%s mode=%s url=%s",
        workflow_id,
        reconnect_mode,
        endpoint_path,
    )

    try:
        async with httpx.AsyncClient(timeout=_IH_STREAM_TIMEOUT) as client:
            async with client.stream("GET", url, headers=headers) as response:
                if response.status_code >= 400:
                    raw_error = await response.aread()
                    error_text = raw_error.decode("utf-8", errors="replace").strip()
                    if len(error_text) > 500:
                        error_text = error_text[:500]
                    logger.error(
                        "IH reconnect stream failed workflow_id=%s mode=%s status=%s body=%s",
                        workflow_id,
                        reconnect_mode,
                        response.status_code,
                        error_text,
                    )
                    yield "data: " + json.dumps(
                        {
                            "type": "error",
                            "metadata": {
                                "event": error_event,
                                "message": error_text or "IH reconnect stream request failed",
                                "status_code": response.status_code,
                            },
                        }
                    ) + "\n\n"
                    return

                async for line in response.aiter_lines():
                    if line == "":
                        yield "\n"
                        continue
                    yield line + "\n"
    except httpx.TimeoutException:
        logger.error(
            "IH reconnect stream timed out workflow_id=%s mode=%s",
            workflow_id,
            reconnect_mode,
            exc_info=True,
        )
        yield "data: " + json.dumps(
            {
                "type": "error",
                "metadata": {
                    "event": error_event,
                    "message": "IH reconnect stream request timed out",
                    "status_code": 504,
                },
            }
        ) + "\n\n"
    except httpx.HTTPError:
        logger.error(
            "IH reconnect stream HTTP error workflow_id=%s mode=%s",
            workflow_id,
            reconnect_mode,
            exc_info=True,
        )
        yield "data: " + json.dumps(
            {
                "type": "error",
                "metadata": {
                    "event": error_event,
                    "message": "Failed to communicate with IH reconnect stream",
                    "status_code": 502,
                },
            }
        ) + "\n\n"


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


async def create_ih_journey(
    phases: list[dict],
    access_token: str,
) -> str:
    """Create a journey workflow in IH via ``POST /v1/journeys`` (true copy).

    Unlike the chat-completion stream (which rebuilds the flow from IH matches
    and can drop manually-added steps), this endpoint copies the supplied
    ``phases`` array verbatim. Returns the IH-assigned workflow id.

    Args:
        phases: Flat match-style step list (see ``build_ih_phases_from_flow_json``).
        access_token: Caller bearer token; exchanged for an IH-scoped token.

    Returns:
        The IH workflow id (e.g. ``"WF_540581_89"``).

    Raises:
        HTTPException: If the token exchange or IH call fails, or no id returned.
    """
    ih_access_token: str | None = None
    if access_token:
        try:
            ih_access_token = await exchange_token_for_access(
                access_token,
                audience=settings.ih_audience,
            )
        except Exception as exc:
            logger.error(
                "Token exchange failed for IH create-journey: %s", exc, exc_info=True
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Failed to exchange token for Integration Hub access",
            ) from exc

    if not ih_access_token:
        logger.warning(
            "Could not obtain IH access token via token exchange for create-journey; "
            "proceeding without Authorization header."
        )

    headers: dict[str, str] = {
        "accept": "application/json",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/journeys"
    payload = {"phases": phases}

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            data = response.json() if response.content else {}
    except httpx.HTTPStatusError as exc:
        resp_status = exc.response.status_code if exc.response is not None else None
        resp_body = exc.response.text if exc.response is not None else str(exc)
        logger.error(
            "IH create-journey returned status=%s: %s", resp_status, resp_body
        )
        raise HTTPException(
            status_code=resp_status or status.HTTP_502_BAD_GATEWAY,
            detail=resp_body or "Failed to create journey in Integration Hub",
        ) from exc
    except httpx.TimeoutException as exc:
        logger.error("IH create-journey request timed out: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Integration Hub create-journey request timed out",
        ) from exc
    except httpx.HTTPError as exc:
        logger.error("IH create-journey HTTP error: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to communicate with Integration Hub create-journey",
        ) from exc
    except ValueError as exc:
        logger.error("IH create-journey returned invalid JSON: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Integration Hub create-journey returned invalid JSON",
        ) from exc

    workflow_id = data.get("journey_id") if isinstance(data, dict) else None
    if not workflow_id:
        logger.error("IH create-journey response missing journey_id: %s", data)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Integration Hub create-journey did not return a journey_id",
        )

    logger.info("IH create-journey succeeded workflow_id=%s", workflow_id)
    return str(workflow_id)


async def clone_ih_journey(workflow_id: str, access_token: str, tenant_id: str) -> str:
    """Create an independent IH workflow copy for a shared journey."""
    try:
        token = await exchange_token_for_access(access_token, audience=settings.ih_audience)
        # Workflow IDs belong to the Integration Hub tenant, which can differ
        # from Canvas' application tenant passed by the share request.
        ih_tenant_id = settings.ih_tenant_id or tenant_id
        headers = {"accept": "application/json", "tenant-id": ih_tenant_id, "Authorization": f"Bearer {token}"}
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(f"{settings.ih_url.rstrip('/')}/v1/journeys/{workflow_id}/clone", headers=headers)
            response.raise_for_status()
            cloned_id = response.json().get("cloned_journey_id")
        if not cloned_id:
            raise ValueError("IH clone response did not contain cloned_journey_id")
        return str(cloned_id)
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=exc.response.status_code, detail="Integration Hub failed to clone workflow") from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Integration Hub workflow clone failed") from exc
