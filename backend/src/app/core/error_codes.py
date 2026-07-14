"""Error-code normalization helpers for FE-safe API responses."""

from __future__ import annotations

from typing import Any


DEFAULT_ERROR_CODE_BY_STATUS: dict[int, str] = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMIT_EXCEEDED",
    500: "INTERNAL_SERVER_ERROR",
    502: "BAD_GATEWAY",
    503: "SERVICE_UNAVAILABLE",
    504: "GATEWAY_TIMEOUT",
}


def normalize_error_code(value: str | None) -> str | None:
    """Normalize error code strings to a stable uppercase snake-case format."""
    if not value:
        return None

    normalized = (
        value.strip()
        .replace("-", "_")
        .replace(" ", "_")
        .replace(".", "_")
        .upper()
    )
    return normalized or None


def extract_error_code_from_detail(detail: Any) -> str | None:
    """Extract an explicit error code from an HTTP/AppException detail payload."""
    if isinstance(detail, dict):
        for key in ("error_code", "code"):
            maybe_code = detail.get(key)
            if isinstance(maybe_code, str):
                normalized = normalize_error_code(maybe_code)
                if normalized:
                    return normalized

    if isinstance(detail, str):
        normalized = normalize_error_code(detail)
        if normalized and normalized.isidentifier() and normalized[0].isalpha():
            return normalized

    return None


def resolve_error_code(status_code: int, detail: Any = None, fallback: str = "INTERNAL_SERVER_ERROR") -> str:
    """Resolve a stable response error code from detail payload + HTTP status."""
    explicit = extract_error_code_from_detail(detail)
    if explicit:
        return explicit

    return DEFAULT_ERROR_CODE_BY_STATUS.get(status_code, normalize_error_code(fallback) or "INTERNAL_SERVER_ERROR")


def build_error_payload(
    *,
    status_code: int,
    error: str,
    error_code: str,
    debug: bool,
    debug_detail: Any = None,
) -> dict[str, Any]:
    """Create a standard FE-facing error payload."""
    payload: dict[str, Any] = {
        "error": error,
        "error_code": normalize_error_code(error_code) or "INTERNAL_SERVER_ERROR",
        "status_code": status_code,
    }

    if debug and debug_detail is not None:
        payload["debug_detail"] = debug_detail

    return payload
