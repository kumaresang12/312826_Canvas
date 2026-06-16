"""Helpers for removing internal guardrail diagnostics from user-facing reasons."""

from __future__ import annotations

import re


def sanitize_user_visible_reason(reason: str | None) -> str:
    """Return a user-safe reason string without internal/debug implementation details."""
    if not reason:
        return ""

    sanitized = reason

    # Internal scoring / confidence fragments.
    sanitized = re.sub(r"\bC\d+\s*=\s*[-+]?\d*\.?\d+\b", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(
        r"\b(?:score|confidence)\s*(?:=|:|<|>|<=|>=)\s*[-+]?\d*\.?\d+\b",
        "",
        sanitized,
        flags=re.IGNORECASE,
    )

    # Internal context/debug fragments.
    sanitized = re.sub(r"\bworkflow\s+has\s+only\s+bare\s+chat_id\b\.?", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(r"\bworkflow\s+context\s+is\s+bare\s+chat_id\s+only\b\.?", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(r"\bworkflow\s+context\s+is\s+only\s+bare\s+chat_id\b\.?", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(r"\b(?:workflow\s+context\s+is\s+)?(?:only\s+)?bare\s+chat_id(?:\s+only)?\b\.?", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(r"\b[a-z_]+\s*=\s*(?:true|false|null|none|[-+]?\d*\.?\d+)\b:?", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(r"\bheader\s+reads\b:?", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(r"\bheader/footer\b", "", sanitized, flags=re.IGNORECASE)

    # Internal rule-label prefixes emitted by the LLM classifier (e.g. "Context switch: …").
    # These are classifier-internal labels and must not surface in user-facing text.
    sanitized = re.sub(r"^context\s+switch\s*:\s*", "", sanitized, flags=re.IGNORECASE)

    # Internal trigger labels.
    sanitized = re.sub(r"\btrigger\s+[a-z0-9]+\s*\([^)]*\)", "", sanitized, flags=re.IGNORECASE)
    sanitized = re.sub(r"\btrigger\s+[a-z0-9]+\b\s*:?", "", sanitized, flags=re.IGNORECASE)

    # Cleanup punctuation artifacts after removals.
    sanitized = re.sub(r"\s*\+\s*", " ", sanitized)
    sanitized = re.sub(r"\s{2,}", " ", sanitized)
    sanitized = re.sub(r"\s+,", ",", sanitized)
    sanitized = re.sub(r"\(\s*\)", "", sanitized)
    sanitized = re.sub(r"\s*[:;]\s*(?=[.,]|$)", "", sanitized)
    sanitized = re.sub(r"\s+([.;:])", r"\1", sanitized)

    return sanitized.strip()
