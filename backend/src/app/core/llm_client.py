"""
LLM Client
Async client that calls the LiteLLM proxy via HTTP POST (httpx, Bearer token),
matching the Integration Hub MCPConnector pattern.

If the call fails, ``None`` is returned so callers degrade gracefully
(e.g., response_formatter yields raw text unchanged).

Usage:
    from app.core.llm_client import LLMClient

    client = LLMClient()
    text = await client.complete(
        messages=[
            {"role": "system", "content": "You are a helpful assistant."},
            {"role": "user", "content": "Hello"},
        ]
    )

Env vars:
    LLM_PROXY_URL             ??? LiteLLM proxy base URL  e.g. http://litellm:4000
    LLM_PROXY_API_KEY         ??? Bearer token for the proxy
    LLM_MODEL_NAME            ??? Default model name sent to the proxy
    LLM_REQUEST_TIMEOUT       ??? HTTP timeout seconds (default 60)
"""

import json
import logging
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


class LLMClient:
    """Async LLM client that calls the LiteLLM proxy via httpx."""

    def __init__(
        self,
        proxy_url: str | None = None,
        api_key: str | None = None,
        model: str | None = None,
        timeout: int | None = None,
    ) -> None:
        self.proxy_url = (proxy_url or settings.llm_proxy_url).rstrip("/")
        self.api_key = api_key or settings.llm_proxy_api_key
        self.model = model or settings.llm_model_name
        self.timeout = timeout or settings.llm_request_timeout

    # ------------------------------------------------------------------
    # Configuration check
    # ------------------------------------------------------------------

    def _is_configured(self) -> bool:
        return bool(self.proxy_url and self.model)

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _headers(self) -> dict[str, str]:
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    def _build_payload(
        self,
        messages: list[dict[str, str]],
        model: str | None,
        extra_body: dict[str, Any] | None,
        stream: bool,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "model": model or self.model,
            "messages": messages,
            "stream": stream,
        }
        if extra_body:
            payload.update(extra_body)

        # Strip top_p for Anthropic/Claude models (matches IH MCPConnector behaviour)
        model_name = (payload.get("model") or "").lower()
        if any(n in model_name for n in ["claude", "sonnet", "opus", "haiku", "anthropic"]):
            payload.pop("top_p", None)
            logger.debug("Removed top_p for Anthropic model: %s", model_name)

        return payload

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def complete(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        extra_body: dict[str, Any] | None = None,
    ) -> str | None:
        """Send a non-streaming chat completion to the LiteLLM proxy.

        Args:
            messages: OpenAI-format messages array.
            model: Optional model override.
            extra_body: Optional extra keys merged into the request payload.

        Returns:
            The assistant content string, or ``None`` if the call fails.
        """
        if not self._is_configured():
            logger.warning("LLMClient: not configured (LLM_PROXY_URL / LLM_MODEL_NAME missing) ??? skipping")
            return None

        url = f"{self.proxy_url}/chat/completions"
        payload = self._build_payload(messages, model, extra_body, stream=False)

        try:
            logger.debug("LLMClient POST %s  model=%s", url, payload["model"])
            async with httpx.AsyncClient(timeout=float(self.timeout)) as client:
                response = await client.post(url, json=payload, headers=self._headers())
                response.raise_for_status()

            data = response.json()
            content = (
                data.get("choices", [{}])[0]
                .get("message", {})
                .get("content")
            )
            logger.debug("LLMClient success  length=%d", len(content or ""))
            return content
        except Exception as exc:
            logger.error("LLMClient failed: %s", exc)
            return None

    async def stream_complete(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        extra_body: dict[str, Any] | None = None,
    ) -> AsyncIterator[str]:
        """Async generator that yields text chunks from the LiteLLM proxy via SSE.

        Args:
            messages: OpenAI-format messages array.
            model: Optional model override.
            extra_body: Optional extra keys merged into the request payload.

        Yields:
            Text chunks as they arrive from the LLM.
        """
        if not self._is_configured():
            logger.warning("LLMClient: not configured ??? skipping stream")
            return

        url = f"{self.proxy_url}/chat/completions"
        payload = self._build_payload(messages, model, extra_body, stream=True)

        chunks_yielded = 0
        try:
            logger.debug("LLMClient[stream] POST %s  model=%s", url, payload["model"])
            async with httpx.AsyncClient(timeout=float(self.timeout)) as client:
                async with client.stream(
                    "POST", url, json=payload, headers=self._headers()
                ) as response:
                    response.raise_for_status()
                    async for line in response.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        data = line[6:]
                        if data.strip() == "[DONE]":
                            break
                        try:
                            chunk_data = json.loads(data)
                            content = (
                                chunk_data.get("choices", [{}])[0]
                                .get("delta", {})
                                .get("content")
                            )
                            if content:
                                chunks_yielded += 1
                                yield content
                        except json.JSONDecodeError:
                            continue
        except Exception as exc:
            if chunks_yielded > 0:
                logger.error(
                    "LLMClient stream failed mid-stream after %d chunks (%s) ??? partial output already sent",
                    chunks_yielded, exc,
                )
            else:
                logger.error("LLMClient stream failed: %s", exc)
