"""Service for marketplace operations."""

import json
import logging
from typing import Any

import httpx

from app.api.exceptions import ExternalServiceError
from app.core.config import settings

logger = logging.getLogger(__name__)


async def get_marketplace_access_token() -> str:
    """Fetch an access token for the marketplace from the token generation endpoint."""
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                settings.marketplace_access_token_generation_url,
                data={
                    "grant_type": settings.mp_grant_type,
                    "client_id": settings.keycloak_client_id,
                    "client_secret": settings.keycloak_client_secret,
                },
                headers={
                    "Content-Type": "application/x-www-form-urlencoded",
                },
            )
            response.raise_for_status()
            token_data = response.json()
            access_token = token_data.get("access_token")
            if not access_token:
                raise ExternalServiceError(
                    service="Marketplace",
                    message="Access token was not returned in the response",
                )
            return access_token

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Token generation endpoint returned %d: %s",
            exc.response.status_code,
            exc.response.text,
        )
        raise ExternalServiceError(
            service="Marketplace",
            message=(
                f"Token generation failed with status code {exc.response.status_code}"
            ),
        ) from exc
    except httpx.RequestError as exc:
        logger.error("Token generation request failed: %s", exc)
        raise ExternalServiceError(
            service="Marketplace",
            message="Token generation service is unreachable",
        ) from exc


def _parse_sse_payload(body_text: str) -> dict[str, Any]:
    """Defensive fallback: Parse Server-Sent Events payload and return the last JSON `data` event."""
    json_payload: Any | None = None

    for line in body_text.splitlines():
        if not line.startswith("data:"):
            continue

        data_text = line[len("data:") :].strip()
        if not data_text:
            continue

        try:
            json_payload = json.loads(data_text)
        except json.JSONDecodeError:
            continue

    if json_payload is None:
        return {"raw_response": body_text}

    return json_payload if isinstance(json_payload, dict) else {"data": json_payload}


def _normalize_mcp_tool_response(payload: Any) -> dict[str, Any]:
    """Return a clean payload from MCP JSON-RPC tool responses when possible."""
    if not isinstance(payload, dict):
        return {"data": payload}

    def _extract_from_content(content: Any) -> dict[str, Any] | None:
        if not isinstance(content, list):
            return None

        for item in content:
            if not isinstance(item, dict):
                continue
            if item.get("type") != "text":
                continue
            text_value = item.get("text")
            if not isinstance(text_value, str):
                continue
            try:
                parsed = json.loads(text_value)
            except json.JSONDecodeError:
                continue
            return parsed if isinstance(parsed, dict) else {"data": parsed}

        return None

    result = payload.get("result")
    if isinstance(result, dict):
        structured_content = result.get("structuredContent")
        if isinstance(structured_content, dict):
            return structured_content

        parsed_from_result_content = _extract_from_content(result.get("content"))
        if parsed_from_result_content is not None:
            return parsed_from_result_content

    # Some MCP integrations return the tool payload directly at top level
    # (for example: {"content": [{"type": "text", "text": "[...]"}], ...}).
    parsed_from_top_level_content = _extract_from_content(payload.get("content"))
    if parsed_from_top_level_content is not None:
        return parsed_from_top_level_content

    return payload


def _extract_agents_list(payload: dict[str, Any]) -> list[Any]:
    """Extract the agents list from a normalized MCP payload.

    _normalize_mcp_tool_response can return several different shapes depending
    on the MCP transport (structuredContent, content[].text, raw result, etc.).
    This helper resolves them all to a plain list so the API endpoint can always
    return a stable ``{"result": [...]}`` envelope to the frontend.

    Resolution order:
    1. ``payload["result"]``  – already the expected envelope key.
    2. ``payload["data"]``    – produced when the MCP response is a bare list.
    3. First ``list`` value found among all top-level dict values – covers
       arbitrary structuredContent shapes (e.g. ``{"agents": [...]}``,
       ``{"items": [...]}``, …).
    4. Empty list as a safe fallback.
    """
    for key in ("result", "data"):
        candidate = payload.get(key)
        if isinstance(candidate, list):
            return candidate

    for value in payload.values():
        if isinstance(value, list):
            return value

    return []


def _extract_mcp_details_list(payload: dict[str, Any]) -> list[Any]:
    """Extract MCP details as a plain list from varying marketplace payload shapes.

    The marketplace can return details as:
    - top-level list wrappers (``result``/``data``)
    - nested containers under ``result``
    - custom top-level keys depending on MCP server implementation

    This helper ensures the API always returns a stable list payload.
    """
    preferred_keys = ("result", "data", "assets", "items", "mcp_details")

    for key in preferred_keys:
        candidate = payload.get(key)
        if isinstance(candidate, list):
            return candidate

    nested_result = payload.get("result")
    if isinstance(nested_result, dict):
        for key in preferred_keys:
            candidate = nested_result.get(key)
            if isinstance(candidate, list):
                return candidate

        for value in nested_result.values():
            if isinstance(value, list):
                return value

    for value in payload.values():
        if isinstance(value, list):
            return value

    return []


def _build_headers(access_token: str | None = None) -> dict[str, str]:
    """Build base headers for marketplace MCP requests."""
    headers: dict[str, str] = {
        "accept": "application/json, text/event-stream",
    }
    if access_token:
        headers["authorization"] = f"Bearer {access_token}"
    return headers


async def _initialize_marketplace_session(
    client: httpx.AsyncClient,
    headers: dict[str, str],
) -> str:
    """Initialize MCP session and return session ID."""
    initialize_response = await client.post(
        settings.marketplace_service_url,
        headers={
            **headers,
            "content-type": "application/json",
        },
        json={
            "jsonrpc": "2.0",
            "id": "marketplace-init",
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {
                    "name": "canvas-backend",
                    "version": "1.0.0",
                },
            },
        },
    )
    initialize_response.raise_for_status()

    session_id = initialize_response.headers.get("mcp-session-id")
    if not session_id:
        raise ExternalServiceError(
            service="Marketplace",
            message="Marketplace MCP session ID was not returned during initialization",
        )

    initialized_notification = await client.post(
        settings.marketplace_service_url,
        headers={
            **headers,
            "content-type": "application/json",
            "mcp-session-id": session_id,
        },
        json={
            "jsonrpc": "2.0",
            "method": "notifications/initialized",
            "params": {},
        },
    )
    if initialized_notification.status_code >= 400:
        logger.warning(
            "Marketplace MCP initialized notification failed with status %d: %s",
            initialized_notification.status_code,
            initialized_notification.text,
        )
    else:
        logger.info(
            "Marketplace MCP initialized notification response status=%d",
            initialized_notification.status_code,
        )

    return session_id


async def _send_marketplace_mcp_request(
    client: httpx.AsyncClient,
    headers: dict[str, str],
    session_id: str,
    request_id: str,
    method: str,
    params: dict[str, Any],
) -> httpx.Response:
    """Send a JSON-RPC MCP request using an existing session."""
    response = await client.post(
        settings.marketplace_service_url,
        headers={
            **headers,
            "content-type": "application/json",
            "mcp-session-id": session_id,
        },
        json={
            "jsonrpc": "2.0",
            "id": request_id,
            "method": method,
            "params": params,
        },
    )
    response.raise_for_status()
    return response


def _parse_marketplace_response(
    response: httpx.Response,
    *,
    normalize_tool_response: bool,
) -> dict[str, Any]:
    """Parse marketplace MCP response body with optional tool payload normalization."""
    content_type = response.headers.get("content-type", "")

    if "application/json" in content_type.lower():
        payload: Any = response.json()
    elif "text/event-stream" in content_type.lower():
        payload = _parse_sse_payload(response.text)
    else:
        body_text = response.text
        try:
            payload = json.loads(body_text)
        except json.JSONDecodeError:
            return {"raw_response": body_text}

    if normalize_tool_response:
        return _normalize_mcp_tool_response(payload)

    return payload if isinstance(payload, dict) else {"data": payload}


async def get_list_tools(
    access_token: str | None = None,
) -> dict[str, Any]:
    """Fetch list of tools from the marketplace MCP endpoint."""
    headers = _build_headers(access_token)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            session_id = await _initialize_marketplace_session(client, headers)
            response = await _send_marketplace_mcp_request(
                client=client,
                headers=headers,
                session_id=session_id,
                request_id="marketplace-tools-list",
                method="tools/list",
                params={},
            )
            return _parse_marketplace_response(response, normalize_tool_response=False)

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Marketplace service returned %d: %s",
            exc.response.status_code,
            exc.response.text,
        )
        raise ExternalServiceError(
            service="Marketplace",
            message=(f"Request failed with status code {exc.response.status_code}"),
        ) from exc
    except httpx.RequestError as exc:
        logger.error("Marketplace service request failed: %s", exc)
        raise ExternalServiceError(
            service="Marketplace",
            message="Marketplace service is unreachable",
        ) from exc


async def get_marketplace_agents(
    access_token: str | None = None,
) -> dict[str, Any]:
    """Fetch marketplace agents from the marketplace MCP endpoint."""
    headers = _build_headers(access_token)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            session_id = await _initialize_marketplace_session(client, headers)
            response = await _send_marketplace_mcp_request(
                client=client,
                headers=headers,
                session_id=session_id,
                request_id="marketplace-get-mp-agents",
                method="tools/call",
                params={
                    "name": "get_agent_details",
                    "arguments": {},
                },
            )
            normalized = _parse_marketplace_response(response, normalize_tool_response=True)
            return {"result": _extract_agents_list(normalized)}

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Marketplace service returned %d: %s",
            exc.response.status_code,
            exc.response.text,
        )
        raise ExternalServiceError(
            service="Marketplace",
            message=(f"Request failed with status code {exc.response.status_code}"),
        ) from exc
    except httpx.RequestError as exc:
        logger.error("Marketplace service request failed: %s", exc)
        raise ExternalServiceError(
            service="Marketplace",
            message="Marketplace service is unreachable",
        ) from exc

async def search_marketplace_catalog(
    query: str,
    access_token: str | None = None,
) -> dict[str, Any]:
    """Search marketplace catalog using a query string."""
    headers = _build_headers(access_token)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            session_id = await _initialize_marketplace_session(client, headers)
            response = await _send_marketplace_mcp_request(
                client=client,
                headers=headers,
                session_id=session_id,
                request_id="marketplace-search-catalog",
                method="tools/call",
                params={
                    "name": "search_catalog",
                    "arguments": {
                        "query": query,
                    },
                },
            )
            return _parse_marketplace_response(response, normalize_tool_response=True)

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Marketplace service returned %d: %s",
            exc.response.status_code,
            exc.response.text,
        )
        raise ExternalServiceError(
            service="Marketplace",
            message=(
                f"Request failed with status code {exc.response.status_code}"
            ),
        ) from exc
    except httpx.RequestError as exc:
        logger.error("Marketplace service request failed: %s", exc)
        raise ExternalServiceError(
            service="Marketplace",
            message="Marketplace service is unreachable",
        ) from exc

async def get_mcp_details(
    access_token: str | None = None,
) -> dict[str, Any]:
    """Fetch MCP details and return a stable ``{"result": [...]}`` payload."""
    headers = _build_headers(access_token)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            session_id = await _initialize_marketplace_session(client, headers)
            response = await _send_marketplace_mcp_request(
                client=client,
                headers=headers,
                session_id=session_id,
                request_id="marketplace-mcp-details",
                method="tools/call",
                params={
                    "name": "get_mcp_details",
                    "arguments": {},
                },
            )
            parsed = _parse_marketplace_response(
                response,
                normalize_tool_response=False,
            )

            if "error" in parsed:
                error_payload = parsed.get("error")
                if isinstance(error_payload, dict):
                    error_message = error_payload.get("message")
                    if isinstance(error_message, str) and error_message.strip():
                        raise ExternalServiceError(
                            service="Marketplace",
                            message=f"MCP get_mcp_details failed: {error_message}",
                        )
                raise ExternalServiceError(
                    service="Marketplace",
                    message="MCP get_mcp_details failed",
                )

            normalized = _normalize_mcp_tool_response(parsed)
            details = _extract_mcp_details_list(normalized)
            if not details:
                logger.warning(
                    "Marketplace MCP details response did not contain a list payload. keys=%s",
                    list(normalized.keys()),
                )
            return {"result": details}

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Marketplace service returned %d: %s",
            exc.response.status_code,
            exc.response.text,
        )
        raise ExternalServiceError(
            service="Marketplace",
            message=(f"Request failed with status code {exc.response.status_code}"),
        ) from exc
    except httpx.RequestError as exc:
        logger.error("Marketplace service request failed: %s", exc)
        raise ExternalServiceError(
            service="Marketplace",
            message="Marketplace service is unreachable",
        ) from exc