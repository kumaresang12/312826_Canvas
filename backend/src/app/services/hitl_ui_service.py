"""HITL MCP UI generation.

A single LLM-driven entry (`_build_hitl_ui_via_llm`) decides the right
``responseType:"ui"`` payload for every HITL_request event — either a
``quickActions`` button group (binary/N-way choices) or an ``inputForm``
(free-text / multi-field). A deterministic fallback (``_build_missing_params_ui``)
preserves password/text/checkbox rendering when the LLM call fails.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)


_HITL_PARAM_TYPE_MAP = {
    "string": "text",
    "str": "text",
    "text": "text",
    "password": "password",
    "secret": "password",
    "email": "text",
    "url": "text",
    "number": "text",
    "integer": "text",
    "int": "text",
    "boolean": "checkbox",
    "bool": "checkbox",
}


_HITL_UI_SYSTEM_PROMPT = (
    "You receive a JSON object describing a Human-In-The-Loop (HITL) request "
    "from an automated journey and must produce the MCP UI payload the user "
    "will see in chat. Return JSON only — no markdown fences, no prose.\n\n"
    "Generate all button labels and titles in the same language as the event 'message' field.\n"
    "Choose ONE uiKind:\n"
    "  - \"quickActions\" — one-tap buttons. Use for binary yes/no approvals "
    "(approve/confirm/proceed/resolve/reject/etc.) or short closed sets of "
    "options (~2–4 choices). Each item maps to a single value submitted to "
    "the agent.\n"
    "  - \"inputForm\" — free-text / multi-field collection. Use when the "
    "user must type values (repo URLs, passwords, names, comments).\n\n"
    "Schemas:\n"
    "{\"responseType\":\"ui\",\"uiKind\":\"quickActions\",\"title\":<short title>,"
    "\"data\":{\"items\":[{\"label\":<button text <=4 words>,\"value\":<submission "
    "value>},…]},\"hitl_field_name\":<missing_params[*].name to submit under>}\n"
    "{\"responseType\":\"ui\",\"uiKind\":\"inputForm\",\"title\":<short title>,"
    "\"data\":{\"fields\":[{\"type\":<text|password|checkbox|multiselect>,"
    "\"name\":<missing_params[*].name>,\"label\":<…>,\"required\":<bool>,"
    "\"placeholder\":<optional>,\"default\":<optional>},…]}}\n\n"
    "Rules:\n"
    "  - Use the event 'message' as the title (keep it short, <= 12 words).\n"
    "  - Verb-led button labels when natural (Approve, Resolve, Reject, Skip).\n"
    "  - quickActions ALWAYS includes hitl_field_name; inputForm field names "
    "MUST match missing_params[*].name exactly so provided_inputs round-trips.\n"
    "  - Preserve password fields as type=\"password\" (never quickActions).\n"
    "  - If the event carries an 'options' array (legacy), prefer quickActions "
    "with one item per option."
)


def _parse_llm_mcp_ui_output(raw: str | None) -> dict | None:
    """Parse the LLM output to an MCP UI dict, or None on failure."""
    if not raw or not str(raw).strip():
        return None
    text = str(raw).strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start < 0 or end <= start:
            return None
        try:
            parsed = json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            return None
    if not isinstance(parsed, dict):
        return None
    ui_kind = parsed.get("uiKind")
    if ui_kind not in ("quickActions", "inputForm"):
        return None
    parsed.setdefault("responseType", "ui")
    return parsed


async def _build_hitl_ui_via_llm(event_data: dict) -> str | None:
    """Single LLM call: produce the final MCP UI payload for the HITL event."""
    source = {
        "message": event_data.get("message"),
        "missing_params": event_data.get("missing_params"),
        "options": event_data.get("options"),
        "scenario": event_data.get("scenario"),
        "step": event_data.get("step") or event_data.get("step_name"),
    }
    try:
        source_json = json.dumps(source, ensure_ascii=False)
    except (TypeError, ValueError):
        return None

    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _HITL_UI_SYSTEM_PROMPT},
                {"role": "user", "content": source_json},
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("HITL UI LLM call failed")
        return None

    ui_obj = _parse_llm_mcp_ui_output(raw or "")
    if not ui_obj:
        return None
    try:
        return json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("HITL UI serialization failed")
        return None


def _build_missing_params_ui(event_data: dict) -> str | None:
    """Deterministic inputForm fallback when the LLM call fails."""
    params = event_data.get("missing_params")
    if not isinstance(params, list) or not params:
        return None

    fields: list[dict] = []
    for p in params:
        if not isinstance(p, dict):
            continue
        name = p.get("name")
        if not name:
            continue
        raw_type = str(p.get("type") or "string").lower()
        field_type = _HITL_PARAM_TYPE_MAP.get(raw_type, "text")
        field: dict[str, Any] = {
            "type": field_type,
            "name": str(name),
            "label": str(p.get("label") or name),
            "required": bool(p.get("required", False)),
        }
        desc = p.get("description")
        if desc:
            field["placeholder"] = str(desc)
        if p.get("default") is not None:
            field["default"] = p.get("default")
        fields.append(field)

    if not fields:
        return None

    step = event_data.get("step") if isinstance(event_data.get("step"), dict) else {}
    title = (
        str(event_data.get("message") or "").strip()
        or str(step.get("name") or "").strip()
        or "Additional information required"
    )

    ui_obj = {
        "responseType": "ui",
        "uiKind": "inputForm",
        "title": title,
        "data": {"fields": fields},
    }
    try:
        return json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("HITL missing_params MCP UI serialization failed")
        return None


async def generate_hitl_mcp_ui(event_data: dict) -> tuple[bool, str | None]:
    """Generate an MCP UI payload for a HITL request event.

    Tries the unified LLM call first (handles binary approvals via
    quickActions, free-text via inputForm). Falls back to the deterministic
    missing_params builder when the LLM declines or errors out.
    """
    if not isinstance(event_data, dict):
        return False, None

    llm_ui = await _build_hitl_ui_via_llm(event_data)
    if llm_ui:
        return True, llm_ui

    missing_ui = _build_missing_params_ui(event_data)
    if missing_ui:
        return True, missing_ui

    return False, None
