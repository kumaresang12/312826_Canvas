"""Build MCP UI primitives from agent-emitted ``canvas_view`` semantic data.

Mirrors :mod:`app.services.hitl_ui_service`: the agent emits structured
semantic events, the BFF translates them into renderable MCP UI payloads
the FE knows how to draw.

Generic across usecases — there is no AMS- or ITSM-specific code here. A
new usecase only needs to emit ``canvas_view`` events with the right
``view`` discriminator; this service handles the transformation.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Iterable

logger = logging.getLogger(__name__)


_ALLOWED_TONES = {"neutral", "info", "success", "warning", "danger"}


def _coerce_cell(value: Any) -> Any:
    """Normalize a value to the FE ``cellValue`` schema.

    Accepts:
      * raw scalars (str/int/float/bool/None) — passed through.
      * a structured dict with ``{kind: "text"|"chip", text, tone}`` — preserved.
      * a dict with ``value`` + ``tone`` — converted to a chip.
    Falls back to a plain string repr for anything else.
    """
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, dict):
        kind = value.get("kind")
        if kind in ("text", "chip"):
            cell: dict[str, Any] = {"kind": kind, "text": str(value.get("text") or "")}
            tone = value.get("tone")
            if isinstance(tone, str) and tone in _ALLOWED_TONES:
                cell["tone"] = tone
            return cell
        # Heuristic: dict carrying a value + tone is a chip.
        if "value" in value or "tone" in value:
            tone = value.get("tone")
            cell = {"kind": "chip" if tone else "text", "text": str(value.get("value") or value.get("text") or "")}
            if isinstance(tone, str) and tone in _ALLOWED_TONES:
                cell["tone"] = tone
            return cell
    return str(value)


def _serialize(ui_obj: dict) -> str:
    return json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))


def build_table_view(data: dict) -> dict:
    """Build a ``table`` uiKind payload from semantic data.

    Expected ``data`` shape::

        {
          "title": "Tickets assigned today",
          "columns": [{"key": "ticket", "label": "Ticket"}, ...],
          "rows": [{"ticket": "INC...", "priority": {"value":"Critical","tone":"danger"}, ...}],
          "emptyText": "No tickets"
        }
    """
    columns = []
    for col in data.get("columns") or []:
        if isinstance(col, dict) and col.get("key") and col.get("label"):
            columns.append({"key": str(col["key"]), "label": str(col["label"])})

    rows: list[dict[str, Any]] = []
    for row in data.get("rows") or []:
        if not isinstance(row, dict):
            continue
        rows.append({k: _coerce_cell(v) for k, v in row.items()})

    table_data: dict[str, Any] = {"columns": columns, "rows": rows}
    if data.get("emptyText"):
        table_data["emptyText"] = str(data["emptyText"])

    ui_obj: dict[str, Any] = {
        "responseType": "ui",
        "uiKind": "table",
        "data": table_data,
    }
    if data.get("title"):
        ui_obj["title"] = str(data["title"])
    return ui_obj


def build_key_value_grid(data: dict) -> dict:
    """Build a ``keyValueGrid`` payload from a flat list of labeled fields."""
    items: list[dict[str, Any]] = []
    for item in data.get("items") or data.get("fields") or []:
        if not isinstance(item, dict):
            continue
        label = item.get("label")
        if not label:
            continue
        entry: dict[str, Any] = {"label": str(label)}
        # Accept either explicit cellValue or "value" + optional "tone".
        if "value" in item or "tone" in item:
            entry["value"] = _coerce_cell({"value": item.get("value"), "tone": item.get("tone")} if item.get("tone") else item.get("value"))
        items.append(entry)

    ui_obj: dict[str, Any] = {
        "responseType": "ui",
        "uiKind": "keyValueGrid",
        "data": {"items": items},
    }
    if data.get("title"):
        ui_obj["title"] = str(data["title"])
    return ui_obj


def build_quick_actions(data: dict) -> dict:
    items: list[dict[str, Any]] = []
    for item in data.get("items") or []:
        if not isinstance(item, dict):
            continue
        label = item.get("label")
        if not label:
            continue
        entry: dict[str, Any] = {"label": str(label)}
        prompt = item.get("prompt")
        if isinstance(prompt, str) and prompt.strip():
            entry["prompt"] = prompt
        items.append(entry)

    ui_obj: dict[str, Any] = {
        "responseType": "ui",
        "uiKind": "quickActions",
        "data": {"items": items},
    }
    if data.get("title"):
        ui_obj["title"] = str(data["title"])
    return ui_obj


def build_composite(data: dict) -> dict:
    """Build a ``composite`` payload by recursively building each child."""
    children: list[dict] = []
    for child in data.get("children") or []:
        built = build_view(child) if isinstance(child, dict) else None
        if built:
            children.append(built)

    return {
        "responseType": "ui",
        "uiKind": "composite",
        "data": {"children": children},
    }


def build_record_view(data: dict) -> dict:
    """Build a ``recordView`` payload — top bar + body of child uiKinds."""
    ui_data: dict[str, Any] = {}
    for k in ("kicker", "title", "description"):
        if data.get(k):
            ui_data[k] = str(data[k])

    action = data.get("primaryAction")
    if isinstance(action, dict) and action.get("label"):
        pa: dict[str, Any] = {"label": str(action["label"])}
        if isinstance(action.get("prompt"), str) and action["prompt"].strip():
            pa["prompt"] = action["prompt"]
        ui_data["primaryAction"] = pa

    meta: list[dict[str, Any]] = []
    for m in data.get("meta") or []:
        if isinstance(m, str):
            meta.append({"text": m})
        elif isinstance(m, dict) and m.get("text"):
            meta.append({"text": str(m["text"])})
    if meta:
        ui_data["meta"] = meta

    # `fields` is a convenience: auto-wrap into a keyValueGrid in body.
    body: list[dict] = []
    if data.get("fields"):
        kvg = build_key_value_grid({"items": data["fields"]})
        if kvg["data"]["items"]:
            body.append(kvg)

    for child in data.get("body") or []:
        if isinstance(child, dict):
            built = build_view(child)
            if built:
                body.append(built)

    if body:
        ui_data["body"] = body

    return {
        "responseType": "ui",
        "uiKind": "recordView",
        "data": ui_data,
    }


_BUILDERS = {
    "record": build_record_view,
    "recordView": build_record_view,
    "table": build_table_view,
    "keyValueGrid": build_key_value_grid,
    "kvg": build_key_value_grid,
    "composite": build_composite,
    "quickActions": build_quick_actions,
}


def build_view(event_or_child: dict) -> dict | None:
    """Build a single MCP UI payload from a ``canvas_view`` event or composite child.

    Accepts either:
      * the top-level event ``{view, data}`` shape
      * an inline child shape ``{uiKind, data}`` (passthrough, lightly normalized)

    Returns the MCP UI payload dict, or None if the shape is unrecognized.
    """
    if not isinstance(event_or_child, dict):
        return None

    # Inline child uiKind passthrough — useful when an agent embeds a fully
    # formed MCP UI block inside composite.children.
    if "uiKind" in event_or_child:
        ui_kind = str(event_or_child.get("uiKind") or "")
        if ui_kind in {"recordView", "table", "keyValueGrid", "composite", "quickActions"}:
            return event_or_child

    view = event_or_child.get("view")
    if not isinstance(view, str):
        return None
    builder = _BUILDERS.get(view)
    if not builder:
        logger.info("canvas_ui_service.build_view: unknown view=%s", view)
        return None
    payload = event_or_child.get("data")
    if not isinstance(payload, dict):
        payload = {}
    return builder(payload)


def build_canvas_view_ui(event_data: dict) -> tuple[dict | None, str | None]:
    """Public entry: turn an agent ``canvas_view`` event into (ui_obj, serialized).

    Returns (None, None) when the event shape is unbuildable.
    """
    ui = build_view(event_data)
    if not ui:
        return None, None
    try:
        return ui, _serialize(ui)
    except (TypeError, ValueError):
        logger.exception("canvas_ui_service: serialization failed")
        return None, None


__all__: Iterable[str] = (
    "build_view",
    "build_canvas_view_ui",
    "build_record_view",
    "build_table_view",
    "build_key_value_grid",
    "build_composite",
    "build_quick_actions",
)
