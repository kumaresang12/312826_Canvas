"""Guardrails SDK — HTTP client for the Guardrails Service.

Any module (Canvas BFF, IH, EM) instantiates GuardrailsClient with its
own base_url, api_key, and timeout. No framework dependencies.
"""
from __future__ import annotations

import base64
import logging
from dataclasses import dataclass, field
from typing import Any

import httpx

logger = logging.getLogger(__name__)


@dataclass
class RailDecision:
    allowed: bool = True
    rule_violated: str | None = None
    block: bool = False
    soft_warning: bool = False
    warning_message: str | None = None
    requires_confirmation: bool = False
    confirmation_message: str | None = None
    reason: str | None = None
    message: str | None = None
    suggested_actions: list[str] = field(default_factory=list)
    latency_ms: float = 0


class GuardrailsClient:
    """Async HTTP client for the Guardrails Service.

    Usage:
        client = GuardrailsClient(
            base_url="http://guardrails-service:8001",
            api_key="canvas-secret-key",
        )
        decision = await client.check_prompt(message="...", chat_id="...")
    """

    def __init__(self, base_url: str, api_key: str, timeout: float = 30.0) -> None:
        self._base = base_url.rstrip("/")
        self._headers = {
            "X-Guardrails-Key": api_key,
            "Content-Type": "application/json",
        }
        self._timeout = timeout

    def _parse(self, data: dict[str, Any]) -> RailDecision:
        return RailDecision(
            allowed=data.get("allowed", True),
            rule_violated=data.get("rule_violated"),
            block=data.get("block", False),
            soft_warning=data.get("soft_warning", False),
            warning_message=data.get("warning_message"),
            requires_confirmation=data.get("requires_confirmation", False),
            confirmation_message=data.get("confirmation_message"),
            reason=data.get("reason"),
            message=data.get("message"),
            suggested_actions=data.get("suggested_actions", []),
            latency_ms=data.get("latency_ms", 0),
        )

    async def check_prompt(
        self,
        *,
        message: str,
        session_id: str = "",
        chat_id: str = "",
        workflow_context: str = "",
        uploaded_documents: list[str] | None = None,
        conversation_history: list[dict[str, Any]] | None = None,
        project_context: str = "",
        guardrails_confirmed: bool = False,
    ) -> RailDecision:
        if not self._base:
            return RailDecision(allowed=True)

        payload = {
            "session_id": session_id or chat_id,
            "chat_id": chat_id,
            "message": message,
            "workflow_context": workflow_context,
            "uploaded_documents": uploaded_documents or [],
            "conversation_history": conversation_history or [],
            "project_context": project_context,
            "guardrails_confirmed": guardrails_confirmed,
        }
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as http:
                resp = await http.post(
                    f"{self._base}/v1/check/prompt",
                    json=payload,
                    headers=self._headers,
                )
                resp.raise_for_status()
                return self._parse(resp.json())
        except Exception as exc:
            logger.error("guardrails_sdk.check_prompt failed: %s — failing open", exc)
            return RailDecision(allowed=True)

    async def check_document(
        self,
        *,
        file_name: str,
        file_bytes: bytes,
        session_id: str = "",
        chat_id: str = "",
        declared_type: str = "",
        workflow_context: str = "",
        project_context: str = "",
        confirmations: list[str] | None = None,
    ) -> RailDecision:
        if not self._base:
            return RailDecision(allowed=True)

        payload = {
            "session_id": session_id or chat_id,
            "chat_id": chat_id,
            "file_name": file_name,
            "file_content_b64": base64.b64encode(file_bytes).decode(),
            "declared_type": declared_type,
            "workflow_context": workflow_context,
            "project_context": project_context,
            "confirmations": confirmations or [],
        }
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as http:
                resp = await http.post(
                    f"{self._base}/v1/check/document",
                    json=payload,
                    headers=self._headers,
                )
                resp.raise_for_status()
                return self._parse(resp.json())
        except Exception as exc:
            logger.error("guardrails_sdk.check_document failed: %s — failing open", exc)
            return RailDecision(allowed=True)
