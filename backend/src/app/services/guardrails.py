"""Guardrails HTTP client — no external SDK required.

Calls the Guardrails Service over HTTP. Any module (Canvas, IH, EM) can copy
this file and point it at their own deployment — no shared package needed.
"""
from __future__ import annotations

import asyncio
import base64
import logging
from dataclasses import dataclass, field
from time import monotonic
from typing import Any

import httpx

from app.core.config import settings
from app.core.keycloak_config import CLIENT_ID, CLIENT_SECRET, KEYCLOAK_URL, REALM
from app.helpers.translation_helpers import resolve_language

logger = logging.getLogger(__name__)

_service_token_cache: str | None = None
_service_token_expires_at: float = 0.0
_service_token_lock = asyncio.Lock()


def _request_headers(*, service_token: str, accept_language: str | None = None) -> dict[str, str]:
    """Build headers matching the Guardrails Service contract (Auth + Accept-Language)."""
    return {
        "Authorization": f"Bearer {service_token}",
        "Content-Type": "application/json",
        "Accept-Language": resolve_language(accept_language),
    }


async def _get_service_token() -> str:
    """Fetch a Keycloak service token via client credentials grant, cached until near-expiry."""
    global _service_token_cache, _service_token_expires_at

    if _service_token_cache and monotonic() < _service_token_expires_at - 30:
        return _service_token_cache

    async with _service_token_lock:
        if _service_token_cache and monotonic() < _service_token_expires_at - 30:
            return _service_token_cache

        token_url = f"{KEYCLOAK_URL.rstrip('/')}/realms/{REALM}/protocol/openid-connect/token"
        async with httpx.AsyncClient(timeout=10.0) as http:
            resp = await http.post(
                token_url,
                data={
                    "grant_type": "client_credentials",
                    "client_id": CLIENT_ID,
                    "client_secret": CLIENT_SECRET,
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            resp.raise_for_status()
            token_data = resp.json()

        _service_token_cache = token_data["access_token"]
        _service_token_expires_at = monotonic() + token_data.get("expires_in", 300)
        return _service_token_cache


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
    selected_language: str | None = None
    detected_language: str | None = None


def _parse(data: dict[str, Any]) -> RailDecision:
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
        suggested_actions=data.get("suggested_actions") or [],
        latency_ms=data.get("latency_ms", 0),
        selected_language=data.get("selected_language"),
        detected_language=data.get("detected_language"),
    )


def _fail_open() -> RailDecision:
    return RailDecision(allowed=True)


async def check_prompt(
    *,
    message: str,
    chat_id: str = "",
    workflow_context: str = "",
    uploaded_documents: list[str] | None = None,
    conversation_history: list[dict[str, Any]] | None = None,
    project_context: str = "",
    guardrails_confirmed: bool = False,
    enabled_rules: list[str] | None = None,
    skip_default_rules: list[str] | None = None,
    policy_descriptions: list[str] | None = None,
    accept_language: str | None = None,
) -> RailDecision:
    resolved_lang = resolve_language(accept_language)
    if not settings.guardrails_service_url:
        logger.warning(
            "guardrails.check_prompt SKIPPED chat=%s — guardrails_service_url not configured",
            chat_id,
        )
        return _fail_open()

    url = f"{settings.guardrails_service_url.rstrip('/')}/v1/check/prompt"
    logger.info(
        "guardrails.check_prompt CALLING chat=%s accept_language=%s url=%s prompt_len=%d",
        chat_id,
        resolved_lang,
        url,
        len(message or ""),
    )

    payload: dict[str, Any] = {
        "module_id": "canvas-backend-core",
        "request_context": {"session_id": chat_id},
        "policies_context": {
            "enabled_rules": enabled_rules or [],
            "skip_default_rules": skip_default_rules or [],
        },
        "policies_context_description": {
            "descriptions": policy_descriptions or [],
        },
        "prompt": message,
        "preferred_language": resolved_lang,
        "workflow_context": workflow_context or "",
        "uploaded_documents": uploaded_documents or [],
        "conversation_history": conversation_history or [],
        "project_context": project_context or "",
        "guardrails_confirmed": guardrails_confirmed,
    }
    try:
        service_token = await _get_service_token()
        async with httpx.AsyncClient(timeout=settings.guardrails_service_timeout) as http:
            resp = await http.post(
                url,
                json=payload,
                headers=_request_headers(
                    service_token=service_token,
                    accept_language=resolved_lang,
                ),
            )
            if resp.status_code == 422:
                logger.error("guardrails.check_prompt 422 body: %s", resp.text)
            resp.raise_for_status()
            response_body = resp.json()
            logger.info(
                "guardrails.check_prompt RESPONSE chat=%s status=%s body=%s",
                chat_id,
                resp.status_code,
                response_body,
            )
            return _parse(response_body)
    except Exception as exc:
        logger.error("guardrails.check_prompt failed: %s — failing open", exc)
        return _fail_open()


@dataclass
class DocumentCheckResult:
    file_name: str
    status: str  # "allowed" | "soft_blocked" | "hard_blocked"
    rule_violated: str | None = None
    reason: str | None = None
    confirmation_message: str | None = None
    suggested_actions: list[str] = field(default_factory=list)


@dataclass
class BatchDocumentDecision:
    allowed_documents: list[str] = field(default_factory=list)
    soft_blocked_documents: list[DocumentCheckResult] = field(default_factory=list)
    hard_blocked_documents: list[DocumentCheckResult] = field(default_factory=list)
    request_allowed: bool = True
    requires_user_confirmation: bool = False
    can_proceed_partially: bool = False
    confirmation_type: str = "none"
    message: str = ""
    suggested_actions: list[str] = field(default_factory=list)
    latency_ms: float = 0


def _fail_open_batch(file_names: list[str]) -> BatchDocumentDecision:
    return BatchDocumentDecision(allowed_documents=file_names)


def _parse_doc_result(r: dict[str, Any]) -> DocumentCheckResult:
    return DocumentCheckResult(
        file_name=r.get("file_name", ""),
        status=r.get("status", "allowed"),
        rule_violated=r.get("rule_violated"),
        reason=r.get("reason"),
        confirmation_message=r.get("confirmation_message"),
        suggested_actions=r.get("suggested_actions") or [],
    )


def _parse_batch(data: dict[str, Any]) -> BatchDocumentDecision:
    return BatchDocumentDecision(
        allowed_documents=data.get("allowed_documents") or [],
        soft_blocked_documents=[_parse_doc_result(r) for r in data.get("soft_blocked_documents") or []],
        hard_blocked_documents=[_parse_doc_result(r) for r in data.get("hard_blocked_documents") or []],
        request_allowed=data.get("request_allowed", True),
        requires_user_confirmation=data.get("requires_user_confirmation", False),
        can_proceed_partially=data.get("can_proceed_partially", False),
        confirmation_type=data.get("confirmation_type", "none"),
        message=data.get("message", ""),
        suggested_actions=data.get("suggested_actions") or [],
        latency_ms=data.get("latency_ms", 0),
    )


async def check_documents_batch(
    *,
    documents: list[dict[str, Any]],  # [{"file_name": str, "file_bytes": bytes, "declared_type": str}]
    chat_id: str = "",
    workflow_context: str = "",
    project_context: str = "",
    guardrails_confirmed: bool = False,
    confidential_confirmed: bool = False,
    enabled_rules: list[str] | None = None,
    skip_default_rules: list[str] | None = None,
    policy_descriptions: list[str] | None = None,
    accept_language: str | None = None,
) -> BatchDocumentDecision:
    file_names = [d["file_name"] for d in documents]
    if not settings.guardrails_service_url:
        return _fail_open_batch(file_names)

    docs_payload = [
        {
            "file_name": d["file_name"],
            "file_content_b64": base64.b64encode(d["file_bytes"]).decode(),
            "declared_type": d.get("declared_type", ""),
        }
        for d in documents
    ]
    payload: dict[str, Any] = {
        "module_id": "canvas-backend-core",
        "request_context": {"session_id": chat_id},
        "policies_context": {
            "enabled_rules": enabled_rules or [],
            "skip_default_rules": skip_default_rules or [],
        },
        "policies_context_description": {
            "descriptions": policy_descriptions or [],
        },
        "chat_id": chat_id,
        "documents": docs_payload,
        "workflow_context": workflow_context or "",
        "project_context": project_context or "",
        "guardrails_confirmed": guardrails_confirmed,
        "confidential_confirmed": confidential_confirmed,
    }
    try:
        service_token = await _get_service_token()
        async with httpx.AsyncClient(timeout=settings.guardrails_service_timeout) as http:
            resp = await http.post(
                f"{settings.guardrails_service_url.rstrip('/')}/v1/check/documents",
                json=payload,
                headers=_request_headers(
                    service_token=service_token,
                    accept_language=accept_language,
                ),
            )
            if resp.status_code == 422:
                logger.error("guardrails.check_documents 422 body: %s", resp.text)
            resp.raise_for_status()
            response_body = resp.json()
            logger.info(
                "guardrails.check_documents RESPONSE chat=%s status=%s body=%s",
                chat_id,
                resp.status_code,
                response_body,
            )
            return _parse_batch(response_body)
    except Exception as exc:
        logger.error("guardrails.check_documents failed: %s — failing open", exc)
        return _fail_open_batch(file_names)


async def check_document(
    *,
    file_name: str,
    file_bytes: bytes,
    chat_id: str = "",
    declared_type: str = "",
    workflow_context: str = "",
    project_context: str = "",
    confirmations: list[str] | None = None,
    accept_language: str | None = None,
) -> RailDecision:
    """Single-document check — delegates to the batch endpoint."""
    if not settings.guardrails_service_url:
        return _fail_open()

    guardrails_confirmed = bool(confirmations)
    payload = {
        "module_id": "canvas-backend-core",
        "request_context": {"session_id": chat_id},
        "chat_id": chat_id,
        "file_name": file_name,
        "file_content_b64": base64.b64encode(file_bytes).decode(),
        "declared_type": declared_type or "",
        "workflow_context": workflow_context or "",
        "project_context": project_context or "",
        "guardrails_confirmed": guardrails_confirmed,
    }
    try:
        service_token = await _get_service_token()
        async with httpx.AsyncClient(timeout=settings.guardrails_service_timeout) as http:
            resp = await http.post(
                f"{settings.guardrails_service_url.rstrip('/')}/v1/check/documents",
                json=payload,
                headers=_request_headers(
                    service_token=service_token,
                    accept_language=accept_language,
                ),
            )
            if resp.status_code == 422:
                logger.error("guardrails.check_document 422 body: %s", resp.text)
            resp.raise_for_status()
            batch = resp.json()
            logger.info(
                "guardrails.check_document RESPONSE chat=%s file=%s status=%s body=%s",
                chat_id,
                file_name,
                resp.status_code,
                batch,
            )
            hard = batch.get("hard_blocked_documents") or []
            soft = batch.get("soft_blocked_documents") or []
            if hard:
                r = hard[0]
                return RailDecision(
                    allowed=False, block=True,
                    rule_violated=r.get("rule_violated"),
                    reason=r.get("reason"),
                    message=r.get("reason"),
                    suggested_actions=r.get("suggested_actions") or [],
                )
            if soft:
                r = soft[0]
                return RailDecision(
                    allowed=False, block=False, requires_confirmation=True,
                    rule_violated=r.get("rule_violated"),
                    reason=r.get("reason"),
                    confirmation_message=r.get("confirmation_message"),
                    suggested_actions=r.get("suggested_actions") or [],
                )
            return RailDecision(allowed=True)
    except Exception as exc:
        logger.error("guardrails.check_document failed: %s — failing open", exc)
        return _fail_open()
