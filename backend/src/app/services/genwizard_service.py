"""Service for GenWizard webhook operations."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import os
import time
from dataclasses import dataclass
from typing import Any
from uuid import UUID

import httpx
from sqlmodel import Session

from app.db.engine import engine
from app.services.visualization_service import VisualizationService

logger = logging.getLogger(__name__)

SIGNATURE_HEADER = "x-genwiz-signature"
TIMESTAMP_HEADER = "x-genwiz-timestamp"
REPLAY_WINDOW_SECONDS = 300
FETCH_TIMEOUT_SECONDS = 20.0
MAX_MARKDOWN_BYTES = 2 * 1024 * 1024


@dataclass(frozen=True)
class NormalizedWebhookPayload:
    run_id: str
    status: str
    conv_id: str | None
    step_id: str | None
    presigned_url: str | None
    error_reason: str | None
    source: str
    payload: dict[str, Any]


class IdempotencyStore:
    def __init__(self) -> None:
        self._seen: set[str] = set()
        self._lock = asyncio.Lock()

    async def claim(self, key: str) -> bool:
        async with self._lock:
            if key in self._seen:
                return False
            self._seen.add(key)
            return True


_idempotency_store = IdempotencyStore()


def _safe_json_loads(value: Any) -> dict[str, Any] | None:
    if isinstance(value, dict):
        return value
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        return None
    return parsed if isinstance(parsed, dict) else None


def _is_http_url(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    lowered = value.strip().lower()
    return lowered.startswith("http://") or lowered.startswith("https://")


def _status_to_terminal(status_value: str | None) -> str:
    normalized = str(status_value or "").strip().lower()
    if normalized in {"completed", "succeeded", "success", "ok", "done"}:
        return "completed"
    if normalized in {"failed", "error", "failure"}:
        return "failed"
    if normalized in {"cancelled", "canceled"}:
        return "cancelled"
    if normalized in {"needs_hitl", "hitl", "waiting"}:
        return "needs_hitl"
    return normalized or "unknown"


def _first_non_empty_str(*values: Any) -> str | None:
    for value in values:
        text = str(value or "").strip()
        if text:
            return text
    return None


def _extract_presigned_url(*candidates: Any) -> str | None:
    keys = (
        "presigned_url",
        "presignedUrl",
        "result_ref",
        "resultRef",
        "download_url",
        "downloadUrl",
        "url",
        "artifact_url",
    )

    def _walk(value: Any) -> str | None:
        if _is_http_url(value):
            return str(value).strip()
        if isinstance(value, str):
            nested = _safe_json_loads(value)
            if nested is not None:
                return _walk(nested)
            return None
        if isinstance(value, dict):
            for key in keys:
                candidate = value.get(key)
                if _is_http_url(candidate):
                    return str(candidate).strip()
            for nested_value in value.values():
                found = _walk(nested_value)
                if found:
                    return found
            return None
        if isinstance(value, list):
            for item in value:
                found = _walk(item)
                if found:
                    return found
            return None
        return None

    for candidate in candidates:
        found = _walk(candidate)
        if found:
            return found
    return None


def _normalize_payload(payload: dict[str, Any]) -> NormalizedWebhookPayload:
    # Shape A: manager-shared envelope (data.output is stringified JSON)
    data = payload.get("data") if isinstance(payload.get("data"), dict) else None
    if data is not None:
        parsed_output = _safe_json_loads(data.get("output"))
        metadata = parsed_output.get("metadata") if isinstance(parsed_output, dict) else {}
        if not isinstance(metadata, dict):
            metadata = {}

        conv_id = _first_non_empty_str(
            metadata.get("conversation_id"),
            data.get("conversation_id"),
            payload.get("conv_id"),
        )
        step_id = _first_non_empty_str(
            metadata.get("step_id"),
            data.get("step_id"),
            payload.get("step_id"),
        )
        run_id = _first_non_empty_str(
            data.get("id"),
            metadata.get("run_id"),
            payload.get("run_id"),
            conv_id,
        ) or "unknown-run"
        status = _status_to_terminal(
            (parsed_output or {}).get("status") if isinstance(parsed_output, dict) else None
        )
        presigned_url = _extract_presigned_url(parsed_output, data.get("output"))
        error_reason = _first_non_empty_str(
            (parsed_output or {}).get("error_reason") if isinstance(parsed_output, dict) else None,
            (parsed_output or {}).get("error") if isinstance(parsed_output, dict) else None,
            payload.get("error"),
        )
        return NormalizedWebhookPayload(
            run_id=run_id,
            status=status,
            conv_id=conv_id,
            step_id=step_id,
            presigned_url=presigned_url,
            error_reason=error_reason,
            source="manager-envelope",
            payload=payload,
        )

    # Shape B: sample run-completed schema
    if payload.get("run_id") is not None or payload.get("result_ref") is not None:
        result_payload = _safe_json_loads(payload.get("output"))
        metadata = result_payload.get("metadata") if isinstance(result_payload, dict) else {}
        if not isinstance(metadata, dict):
            metadata = {}

        run_id = _first_non_empty_str(payload.get("run_id"), payload.get("id")) or "unknown-run"
        conv_id = _first_non_empty_str(
            payload.get("conv_id"),
            metadata.get("conversation_id"),
        )
        step_id = _first_non_empty_str(
            payload.get("step_id"),
            metadata.get("step_id"),
        )
        status = _status_to_terminal(payload.get("status"))
        presigned_url = _extract_presigned_url(
            payload.get("result_ref"),
            result_payload,
            payload.get("output"),
        )
        error_reason = _first_non_empty_str(payload.get("error"))
        return NormalizedWebhookPayload(
            run_id=run_id,
            status=status,
            conv_id=conv_id,
            step_id=step_id,
            presigned_url=presigned_url,
            error_reason=error_reason,
            source="run-completed",
            payload=payload,
        )

    # Shape C: documented target schema {conv_id, step_id, output}
    parsed_output = _safe_json_loads(payload.get("output"))
    conv_id = _first_non_empty_str(payload.get("conv_id"), payload.get("conversation_id"))
    step_id = _first_non_empty_str(payload.get("step_id"))
    run_id = _first_non_empty_str(payload.get("run_id"), conv_id, step_id) or "unknown-run"
    parsed_output_status = parsed_output.get("status") if isinstance(parsed_output, dict) else None
    status = _status_to_terminal(payload.get("status") or parsed_output_status)
    presigned_url = _extract_presigned_url(parsed_output, payload.get("output"))
    error_reason = _first_non_empty_str(
        payload.get("error"),
        (parsed_output or {}).get("error_reason") if isinstance(parsed_output, dict) else None,
    )
    return NormalizedWebhookPayload(
        run_id=run_id,
        status=status,
        conv_id=conv_id,
        step_id=step_id,
        presigned_url=presigned_url,
        error_reason=error_reason,
        source="conv-step-output",
        payload=payload,
    )


async def _download_markdown(presigned_url: str) -> str:
    timeout = httpx.Timeout(FETCH_TIMEOUT_SECONDS)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        response = await client.get(presigned_url)
        response.raise_for_status()

    body = response.content or b""
    if len(body) > MAX_MARKDOWN_BYTES:
        raise ValueError("markdown artifact too large")

    content_type = str(response.headers.get("content-type") or "").lower()
    if content_type and not any(
        marker in content_type
        for marker in ("text/", "markdown", "application/json", "application/octet-stream")
    ):
        logger.warning("Unexpected content-type while downloading markdown: %s", content_type)

    return body.decode("utf-8", errors="replace")


def _persist_visualization(step_id: str | None, markdown: str, raw_output: dict[str, Any]) -> bool:
    step_text = str(step_id or "").strip()
    if not step_text:
        logger.info("Skipping visualization persistence; step_id missing")
        return False

    try:
        step_uuid = UUID(step_text)
    except ValueError:
        logger.warning("Skipping visualization persistence; step_id is not UUID: %s", step_text)
        return False

    with Session(engine) as db_session:
        service = VisualizationService(db_session)
        service.store_visual_output(
            step_id=step_uuid,
            visualization_output=markdown,
            raw_output=raw_output,
            visualization_type="markdown",
        )

    logger.info("Persisted GenWizard markdown visualization for step_id=%s", step_text)
    return True


async def _post_json_if_configured(url: str | None, body: dict[str, Any], sink_name: str) -> bool:
    target = str(url or "").strip()
    if not target:
        logger.info("Skipping %s fan-out; no endpoint configured", sink_name)
        return False

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(target, json=body)
            response.raise_for_status()
        return True
    except Exception as exc:
        logger.error("%s fan-out failed: %s", sink_name, exc, exc_info=True)
        return False


def _verify_signature_if_configured(
    *,
    raw_body: bytes,
    signature: str | None,
    timestamp: str | None,
) -> None:
    secret = os.environ.get("GENWIZ_WEBHOOK_SECRET", "").strip()
    if not secret:
        return

    if not signature or not timestamp:
        raise ValueError("missing webhook signature headers")

    try:
        ts = int(timestamp)
    except (TypeError, ValueError) as exc:
        raise ValueError("bad timestamp header") from exc

    if abs(time.time() - ts) > REPLAY_WINDOW_SECONDS:
        raise ValueError("stale webhook (replay window)")

    signed = f"{ts}.".encode() + raw_body
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        raise ValueError("invalid signature")


class GenWizardService:
    """Handles GenWizard webhook business logic."""

    async def handle_webhook(
        self,
        payload: dict[str, Any],
        *,
        raw_body: bytes,
        signature: str | None,
        timestamp: str | None,
    ) -> dict[str, Any]:
        """Process an incoming GenWizard webhook payload.

        Args:
            payload: The raw webhook payload from GenWizard.

        Returns:
            A dict acknowledging receipt of the webhook.
        """
        _verify_signature_if_configured(
            raw_body=raw_body,
            signature=signature,
            timestamp=timestamp,
        )

        normalized = _normalize_payload(payload)
        dedupe_key = normalized.run_id
        if not await _idempotency_store.claim(dedupe_key):
            logger.info("Duplicate GenWizard webhook ignored run_id=%s", normalized.run_id)
            return {
                "status": "duplicate-ignored",
                "run_id": normalized.run_id,
            }

        logger.info(
            "Processing GenWizard webhook run_id=%s source=%s status=%s conv_id=%s step_id=%s",
            normalized.run_id,
            normalized.source,
            normalized.status,
            normalized.conv_id,
            normalized.step_id,
        )

        markdown_output: str | None = None
        processing_error: str | None = None

        if normalized.presigned_url:
            try:
                markdown_output = await _download_markdown(normalized.presigned_url)
            except Exception as exc:
                processing_error = f"markdown fetch failed: {exc}"
                logger.error(
                    "Failed to fetch markdown for run_id=%s url=%s: %s",
                    normalized.run_id,
                    normalized.presigned_url,
                    exc,
                    exc_info=True,
                )
        elif normalized.status == "completed":
            processing_error = "missing presigned_url for completed webhook"

        persisted = False
        if markdown_output:
            try:
                persisted = _persist_visualization(
                    normalized.step_id,
                    markdown_output,
                    raw_output={
                        "run_id": normalized.run_id,
                        "status": normalized.status,
                        "conv_id": normalized.conv_id,
                        "step_id": normalized.step_id,
                        "presigned_url": normalized.presigned_url,
                        "source": normalized.source,
                        "payload": normalized.payload,
                    },
                )
            except Exception as exc:
                processing_error = f"visualization persistence failed: {exc}"
                logger.error(
                    "Failed to persist visualization for run_id=%s step_id=%s: %s",
                    normalized.run_id,
                    normalized.step_id,
                    exc,
                    exc_info=True,
                )

        outbound = {
            "run_id": normalized.run_id,
            "status": "failed" if processing_error else normalized.status,
            "conv_id": normalized.conv_id,
            "step_id": normalized.step_id,
            "presigned_url": normalized.presigned_url,
            "markdown": markdown_output,
            "error_reason": processing_error or normalized.error_reason,
        }

        ih_callback_url = os.environ.get("GENWIZ_IH_CALLBACK_URL")
        user_notify_url = os.environ.get("GENWIZ_USER_NOTIFY_URL")
        await asyncio.gather(
            _post_json_if_configured(ih_callback_url, outbound, "IH"),
            _post_json_if_configured(user_notify_url, outbound, "user-notify"),
            return_exceptions=True,
        )

        return {
            "status": "accepted",
            "run_id": normalized.run_id,
            "source": normalized.source,
            "step_persisted": persisted,
            "has_markdown": markdown_output is not None,
            "error": processing_error,
        }
