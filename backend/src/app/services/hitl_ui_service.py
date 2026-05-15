"""HITL MCP UI generation.

Builds the ``responseType:"ui"`` MCP UI payload the frontend renders for a
Human-In-The-Loop request from Integration Hub.

Two scenarios are supported:

* ``tool_awaiting_missing_input`` — IH supplies a structured ``missing_params``
  list, so the form is built deterministically (no LLM call).
* ``options``-style HITL — IH supplies a free-form ``message`` plus an
  ``options`` array; an LLM generates a multiselect form.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from app.core.llm_client import LLMClient
from app.helpers.response_formatter import _parse_mcp_transform_llm_output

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


_HITL_OPTIONS_SYSTEM_PROMPT = (
    "You receive a JSON object describing a Human-In-The-Loop (HITL) request from an automated journey execution. "
    "Your task: produce an MCP UI payload that presents the HITL situation to the user and asks them to choose one of the provided options. "
    "Respond with exactly: {\"emit\":true,\"mcpUi\":{...}}. No markdown fences. No extra keys outside emit/mcpUi. "
    "The mcpUi MUST be exactly this shape: "
    "{\"responseType\":\"ui\",\"uiKind\":\"inputForm\",\"title\":\"<short title>\",\"data\":{\"fields\":[<fields>]}}. "
    "Fields: include ONE multiselect field with the available options. "
    "The multiselect field must have: {\"type\":\"multiselect\",\"label\":\"<question or 'What would you like to do?'>\","
    "\"required\":true,\"data\":[{\"value\":\"<option>\",\"label\":\"<Option>\"},...]}. "
    "Use the 'message' field from the input as the title of the form. "
    "Keep the title concise (under 10 words). "
    "Do NOT add a free-text 'Additional Details' field for HITL requests — only the multiselect. "
    "Never include more than one field."
)


def _build_missing_params_ui(event_data: dict) -> str | None:
    """Deterministic inputForm built from a ``missing_params`` HITL event.

    Returns the serialized mcpUi JSON, or None if the event has no usable params.
    """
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


async def _build_options_ui(event_data: dict) -> str | None:
    """LLM-driven multiselect form for HITL events that supply an ``options`` array."""
    message = str(event_data.get("message") or "Action required").strip()
    options = event_data.get("options") or []
    if not isinstance(options, list) or not options:
        return None

    source_json = json.dumps(
        {
            "message": message,
            "options": [str(o) for o in options],
            "step_name": event_data.get("step_name"),
            "scenario": event_data.get("scenario"),
        },
        ensure_ascii=False,
    )

    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _HITL_OPTIONS_SYSTEM_PROMPT},
                {"role": "user", "content": source_json},
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("HITL options MCP UI LLM call failed")
        return None

    emit, ui_obj = _parse_mcp_transform_llm_output(raw or "")
    if not emit or not ui_obj:
        return None
    try:
        return json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("HITL options MCP UI serialization failed")
        return None


async def generate_hitl_mcp_ui(event_data: dict) -> tuple[bool, str | None]:
    """Generate an MCP UI payload for a HITL request event.

    Deterministic ``missing_params`` path is tried first; falls back to the
    LLM-driven ``options`` path when no structured params are present.

    Returns:
        (True, serialized_mcpUi) — caller should emit hitl-mcp-ui SSE with this content.
        (False, None) — generation failed; caller should fall back.
    """
    if not isinstance(event_data, dict):
        return False, None

    missing_ui = _build_missing_params_ui(event_data)
    if missing_ui:
        return True, missing_ui

    options_ui = await _build_options_ui(event_data)
    if options_ui:
        return True, options_ui

    return False, None
