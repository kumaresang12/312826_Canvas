"""
LLM Client
Async client supporting two backends, selected via ``LLM_BACKEND`` env var:

  proxy  (default) — HTTP POST directly to the LiteLLM proxy, matching the
                     Integration Hub MCPConnector pattern (httpx, Bearer token).
  azure            — Azure OpenAI via the ``litellm`` Python library.

Whichever backend is configured as primary automatically falls back to the
other on failure. If both fail, ``None`` is returned so callers degrade
gracefully (e.g. response_formatter yields raw text unchanged).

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
    LLM_BACKEND               — 'proxy' (default) or 'azure'
    LLM_PROXY_URL             — LiteLLM proxy base URL  e.g. http://litellm:4000
    LLM_PROXY_API_KEY         — Bearer token for the proxy
    LLM_MODEL_NAME            — Default model name sent to the proxy
    LLM_REQUEST_TIMEOUT       — HTTP timeout seconds (default 60)
    AZURE_OPENAI_API_KEY      — Azure OpenAI key
    AZURE_OPENAI_ENDPOINT     — e.g. https://<resource>.openai.azure.com
    AZURE_OPENAI_DEPLOYMENT   — deployment / model name
    AZURE_OPENAI_API_VERSION  — API version (default 2024-02-01)
"""

import json
import logging
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


class LLMClient:
    """Async LLM client with LiteLLM-proxy and Azure OpenAI backends.

    Backend is chosen by ``LLM_BACKEND`` (default: ``proxy``).  The primary
    backend is tried first; on any exception the other is tried automatically.
    """

    def __init__(
        self,
        proxy_url: str | None = None,
        api_key: str | None = None,
        model: str | None = None,
        timeout: int | None = None,
        backend: str | None = None,
    ) -> None:
        self.proxy_url = (proxy_url or settings.llm_proxy_url).rstrip("/")
        self.api_key = api_key or settings.llm_proxy_api_key
        self.model = model or settings.llm_model_name
        self.timeout = timeout or settings.llm_request_timeout
        self.backend = (backend or settings.llm_backend or "proxy").lower()

    # ------------------------------------------------------------------
    # Configuration checks
    # ------------------------------------------------------------------

    def _proxy_configured(self) -> bool:
        return bool(self.proxy_url and self.model)

    def _azure_configured(self) -> bool:
        return bool(
            settings.azure_openai_api_key
            and settings.azure_openai_endpoint
            and settings.azure_openai_deployment
        )

    def _is_configured(self) -> bool:
        """Return True if at least one backend is ready."""
        return self._proxy_configured() or self._azure_configured()

    # ------------------------------------------------------------------
    # Backend: LiteLLM proxy (httpx, mirrors IH MCPConnector)
    # ------------------------------------------------------------------

    def _proxy_headers(self) -> dict[str, str]:
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    async def _complete_via_proxy(
        self,
        messages: list[dict[str, str]],
        model: str | None,
        extra_body: dict[str, Any] | None,
    ) -> str | None:
        if not self._proxy_configured():
            raise RuntimeError(
                "Proxy backend not configured (LLM_PROXY_URL / LLM_MODEL_NAME missing)"
            )

        url = f"{self.proxy_url}/chat/completions"
        payload: dict[str, Any] = {
            "model": model or self.model,
            "messages": messages,
            "stream": False,
        }
        if extra_body:
            payload.update(extra_body)

        # Strip top_p for Anthropic/Claude models (matches IH MCPConnector behaviour)
        model_name = (payload.get("model") or "").lower()
        if any(n in model_name for n in ["claude", "sonnet", "opus", "haiku", "anthropic"]):
            payload.pop("top_p", None)
            logger.debug("Removed top_p for Anthropic model: %s", model_name)

        logger.debug("LLMClient[proxy] POST %s  model=%s", url, payload["model"])
        async with httpx.AsyncClient(timeout=float(self.timeout)) as client:
            response = await client.post(url, json=payload, headers=self._proxy_headers())
            response.raise_for_status()

        data = response.json()
        return (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content")
        )

    async def _stream_via_proxy(
        self,
        messages: list[dict[str, str]],
        model: str | None,
        extra_body: dict[str, Any] | None,
    ) -> AsyncIterator[str]:
        """Yield text chunks from the LiteLLM proxy using SSE streaming."""
        if not self._proxy_configured():
            raise RuntimeError(
                "Proxy backend not configured (LLM_PROXY_URL / LLM_MODEL_NAME missing)"
            )

        url = f"{self.proxy_url}/chat/completions"
        payload: dict[str, Any] = {
            "model": model or self.model,
            "messages": messages,
            "stream": True,
        }
        if extra_body:
            payload.update(extra_body)

        # Strip top_p for Anthropic/Claude models (matches IH MCPConnector behaviour)
        model_name = (payload.get("model") or "").lower()
        if any(n in model_name for n in ["claude", "sonnet", "opus", "haiku", "anthropic"]):
            payload.pop("top_p", None)
            logger.debug("Removed top_p for Anthropic model: %s", model_name)

        logger.debug("LLMClient[proxy][stream] POST %s  model=%s", url, payload["model"])
        async with httpx.AsyncClient(timeout=float(self.timeout)) as client:
            async with client.stream(
                "POST", url, json=payload, headers=self._proxy_headers()
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    data = line[6:]  # strip "data: "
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
                            yield content
                    except json.JSONDecodeError:
                        continue

    # ------------------------------------------------------------------
    # Backend: Azure OpenAI (litellm)
    # ------------------------------------------------------------------

    async def _complete_via_azure(
        self,
        messages: list[dict[str, str]],
        model: str | None,
        extra_body: dict[str, Any] | None,
    ) -> str | None:
        if not self._azure_configured():
            raise RuntimeError(
                "Azure backend not configured "
                "(AZURE_OPENAI_API_KEY / AZURE_OPENAI_ENDPOINT / AZURE_OPENAI_DEPLOYMENT missing)"
            )

        import litellm  # lazy import — only needed when Azure backend is active

        deployment = model or settings.azure_openai_deployment
        litellm_model = f"azure/{deployment}"

        kwargs: dict[str, Any] = {
            "model": litellm_model,
            "messages": messages,
            "stream": False,
            "api_key": settings.azure_openai_api_key,
            "api_base": settings.azure_openai_endpoint.rstrip("/"),
            "api_version": settings.azure_openai_api_version or "2024-02-01",
        }
        if extra_body:
            kwargs.update(extra_body)

        logger.debug(
            "LLMClient[azure] model=%s  endpoint=%s", litellm_model, kwargs["api_base"]
        )
        response = await litellm.acompletion(**kwargs)
        return response.choices[0].message.content

    async def _stream_via_azure(
        self,
        messages: list[dict[str, str]],
        model: str | None,
        extra_body: dict[str, Any] | None,
    ) -> AsyncIterator[str]:
        """Yield text chunks from Azure OpenAI via litellm streaming."""
        if not self._azure_configured():
            raise RuntimeError(
                "Azure backend not configured "
                "(AZURE_OPENAI_API_KEY / AZURE_OPENAI_ENDPOINT / AZURE_OPENAI_DEPLOYMENT missing)"
            )

        import litellm  # lazy import

        deployment = model or settings.azure_openai_deployment
        litellm_model = f"azure/{deployment}"

        kwargs: dict[str, Any] = {
            "model": litellm_model,
            "messages": messages,
            "stream": True,
            "api_key": settings.azure_openai_api_key,
            "api_base": settings.azure_openai_endpoint.rstrip("/"),
            "api_version": settings.azure_openai_api_version or "2024-02-01",
        }
        if extra_body:
            kwargs.update(extra_body)

        logger.debug(
            "LLMClient[azure][stream] model=%s  endpoint=%s", litellm_model, kwargs["api_base"]
        )
        response = await litellm.acompletion(**kwargs)
        async for chunk in response:
            content = chunk.choices[0].delta.content
            if content:
                yield content

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def stream_complete(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        extra_body: dict[str, Any] | None = None,
    ) -> AsyncIterator[str]:
        """Async generator that yields text chunks from the configured backend.

        Uses exactly the backend specified by ``LLM_BACKEND`` — no cross-backend
        fallback.  ``proxy`` stays proxy, ``azure`` stays azure.

        Args:
            messages: OpenAI-format messages array.
            model: Optional model/deployment override.
            extra_body: Optional extra keys merged into the request payload.

        Yields:
            Text chunks as they arrive from the LLM.
        """
        if not self._is_configured():
            logger.warning("LLMClient: no backend configured — skipping stream")
            return

        if self.backend == "proxy":
            backend_fn = self._stream_via_proxy
            backend_name = "proxy"
        else:
            backend_fn = self._stream_via_azure
            backend_name = "azure"

        chunks_yielded = 0
        try:
            async for chunk in backend_fn(messages, model, extra_body):
                chunks_yielded += 1
                yield chunk
        except Exception as exc:
            if chunks_yielded > 0:
                logger.error(
                    "LLMClient[%s] stream failed mid-stream after %d chunks (%s) — partial output already sent",
                    backend_name, chunks_yielded, exc,
                )
            else:
                logger.error("LLMClient[%s] stream failed: %s", backend_name, exc)

    async def complete(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        extra_body: dict[str, Any] | None = None,
    ) -> str | None:
        """Send a non-streaming chat completion using the configured backend.

        Uses exactly the backend specified by ``LLM_BACKEND`` — no cross-backend
        fallback.  ``proxy`` stays proxy, ``azure`` stays azure.

        Args:
            messages: OpenAI-format messages array.
            model: Optional model/deployment override.
            extra_body: Optional extra keys merged into the request payload.

        Returns:
            The assistant content string, or ``None`` if the backend fails.
        """
        if not self._is_configured():
            logger.warning("LLMClient: no backend configured — skipping")
            return None

        if self.backend == "proxy":
            backend_fn = self._complete_via_proxy
            backend_name = "proxy"
        else:
            backend_fn = self._complete_via_azure
            backend_name = "azure"

        try:
            content = await backend_fn(messages, model, extra_body)
            logger.debug("LLMClient[%s] success  length=%d", backend_name, len(content or ""))
            return content
        except Exception as exc:
            logger.error("LLMClient[%s] failed: %s", backend_name, exc)
            return None
