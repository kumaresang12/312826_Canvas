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
    # Defensive .strip() — env files commonly land with leading/trailing
    # whitespace (e.g. "VAR= value"), which Keycloak rejects as invalid creds.
    token_url = settings.marketplace_access_token_generation_url.strip()
    grant_type = settings.mp_grant_type.strip()
    client_id = settings.mp_client_id.strip()
    client_secret = settings.mp_client_secret.strip()
    logger.debug(
        "Marketplace token request: url=%s grant_type=%s client_id=%s "
        "client_secret_len=%d",
        token_url,
        grant_type,
        client_id,
        len(client_secret),
    )
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                token_url,
                data={
                    "grant_type": grant_type,
                    "client_id": client_id,
                    "client_secret": client_secret,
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

    result = payload.get("result")
    if isinstance(result, dict):
        structured_content = result.get("structuredContent")
        if isinstance(structured_content, dict):
            return structured_content

        content = result.get("content")
        if isinstance(content, list):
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


_FETCH_MCPS_QUERY = """query FetchMCPs($lang: String, $page: Int, $limit: Int, $assetId: String, $assetIds: [String], $catalogId: Int, $catalogDataId: Int) {
  fetchMCPs(
    lang: $lang
    page: $page
    limit: $limit
    assetId: $assetId
    assetIds: $assetIds
    catalogId: $catalogId
    catalogDataId: $catalogDataId
  ) {
    statusCode
    statusMessage
    totalCount
    data
    __typename
  }
}"""


async def fetch_marketplace_mcps_graphql(
    access_token: str,
    *,
    lang: str | None = "en-English",
    page: int | None = None,
    limit: int | None = None,
    asset_id: str | None = None,
    asset_ids: list[str] | None = None,
    catalog_id: int | None = None,
    catalog_data_id: int | None = None,
) -> dict[str, Any]:
    """Call the marketplace GraphQL ``FetchMCPs`` query and return its JSON body.

    Mirrors the behaviour of ``get_marketplace_agents`` but talks to the
    marketplace's GraphQL API (``MARKETPLACE_GRAPHQL_URL``) instead of the MCP
    endpoint, using the same client-credentials access token for auth.
    """
    graphql_url = settings.marketplace_graphql_url.strip()
    if not graphql_url:
        raise ExternalServiceError(
            service="Marketplace",
            message="MARKETPLACE_GRAPHQL_URL is not configured",
        )

    payload = {
        "operationName": "FetchMCPs",
        "variables": {
            "lang": lang,
            "page": page,
            "limit": limit,
            "assetId": asset_id,
            "assetIds": asset_ids,
            "catalogId": catalog_id,
            "catalogDataId": catalog_data_id,
        },
        "extensions": {
            "clientLibrary": {"name": "canvas-backend", "version": "1.0.0"},
        },
        "query": _FETCH_MCPS_QUERY,
    }

    headers = {
        "accept": "application/graphql-response+json,application/json;q=0.9",
        "content-type": "application/json",
        "authorization": f"Bearer {access_token}",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(graphql_url, headers=headers, json=payload)
            response.raise_for_status()
            body: Any = response.json()
            if not isinstance(body, dict):
                return {"data": body}
            if body.get("errors"):
                logger.error("Marketplace GraphQL returned errors: %s", body["errors"])
                raise ExternalServiceError(
                    service="Marketplace",
                    message="Marketplace GraphQL responded with errors",
                )
            return body

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Marketplace GraphQL returned %d: %s",
            exc.response.status_code,
            exc.response.text,
        )
        raise ExternalServiceError(
            service="Marketplace",
            message=f"Request failed with status code {exc.response.status_code}",
        ) from exc
    except httpx.RequestError as exc:
        logger.error("Marketplace GraphQL request failed: %s", exc)
        raise ExternalServiceError(
            service="Marketplace",
            message="Marketplace GraphQL service is unreachable",
        ) from exc


_CATALOG_SEARCH_QUERY = """query catalogSearch($query: String!) {
  catalogSearch(query: $query) {
    statusCode
    statusMessage
    searchResult {
      assetId
      name
      description
      score
      __typename
    }
    __typename
  }
}"""


async def search_marketplace_catalog_graphql(
    access_token: str,
    *,
    query: str,
) -> dict[str, Any]:
    """Call the marketplace GraphQL ``catalogSearch`` query and return its JSON body.

    Mirrors ``fetch_marketplace_mcps_graphql``: posts to the same GraphQL URL
    using the caller's bearer token. ``query`` is a required ``String!`` in the
    upstream schema, so we validate before sending to surface a clean 400 from
    the route layer instead of a confusing GraphQL error.
    """
    graphql_url = settings.marketplace_graphql_url.strip()
    if not graphql_url:
        raise ExternalServiceError(
            service="Marketplace",
            message="MARKETPLACE_GRAPHQL_URL is not configured",
        )

    if not query or not query.strip():
        raise ValueError("`query` is required and must be non-empty for catalogSearch")

    payload = {
        "operationName": "catalogSearch",
        "variables": {"query": query},
        "extensions": {
            "clientLibrary": {"name": "canvas-backend", "version": "1.0.0"},
        },
        "query": _CATALOG_SEARCH_QUERY,
    }

    headers = {
        "accept": "application/graphql-response+json,application/json;q=0.9",
        "content-type": "application/json",
        "authorization": f"Bearer {access_token}",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(graphql_url, headers=headers, json=payload)
            response.raise_for_status()
            body: Any = response.json()
            if not isinstance(body, dict):
                return {"data": body}
            if body.get("errors"):
                logger.error(
                    "Marketplace catalogSearch returned errors: %s", body["errors"]
                )
                raise ExternalServiceError(
                    service="Marketplace",
                    message="Marketplace GraphQL responded with errors",
                )
            return body

    except httpx.HTTPStatusError as exc:
        logger.error(
            "Marketplace catalogSearch returned %d: %s",
            exc.response.status_code,
            exc.response.text,
        )
        raise ExternalServiceError(
            service="Marketplace",
            message=f"Request failed with status code {exc.response.status_code}",
        ) from exc
    except httpx.RequestError as exc:
        logger.error("Marketplace catalogSearch request failed: %s", exc)
        raise ExternalServiceError(
            service="Marketplace",
            message="Marketplace GraphQL service is unreachable",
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
