import copy
import json
import logging
from typing import Any, Callable, Coroutine

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)

# Registry maps a lookup key to an async handler.
# Keys are matched against agent_id (exact then prefix), mcp_tool_name, or step_name.
# Each handler receives the raw output string and returns a Markdown string.
_REGISTRY: dict[str, Callable[[str], Coroutine[Any, Any, str]]] = {}

_SYSTEM_PROMPT = (
    "You are a technical documentation formatter. "
    "The user will give you a raw agent output, which may be a Python dict string, JSON, "
    "or plain text. Convert it into clean, readable Markdown. "
    "Use tables for key-value data, bullet lists for arrays, and headings where appropriate. "
    "Return ONLY the Markdown — no preamble, no code fences, no explanation."
    "Preserve the original language of the input — do not translate any content into English if the input is not English."
)


def register_handler(key: str) -> Callable:
    """Decorator to register an async tool response handler under *key*."""
    def decorator(fn: Callable[[str], Coroutine[Any, Any, str]]) -> Callable:
        _REGISTRY[key] = fn
        return fn
    return decorator


def _lookup_handler(event_data: dict) -> Callable[[str], Coroutine[Any, Any, str]] | None:
    agent_id = (
        event_data.get("agent_id")
        or event_data.get("matched_agent_id")
        or ""
    )
    mcp_tool_name = event_data.get("mcp_tool_name") or ""
    step_name = (
        event_data.get("stepName") or event_data.get("step_name") or ""
    ).strip()

    for key in (agent_id, mcp_tool_name, step_name):
        if key and key in _REGISTRY:
            return _REGISTRY[key]

    # Prefix match — "brdanalyzer" matches "brdanalyzer-012"
    for key, handler in _REGISTRY.items():
        if agent_id and agent_id.startswith(key):
            return handler
        if mcp_tool_name and mcp_tool_name.startswith(key):
            return handler

    return None


async def handle_tool_response(event_data: dict) -> dict:
    """Apply an agent/tool-specific LLM transformation to *event_data*.

    When a registered handler exists, it sends the raw output string to the LLM
    and wraps the returned Markdown in ``{"md_content": "..."}`` so the existing
    visualization pipeline stores proper Markdown without further changes.

    Returns the original event_data unchanged when no handler is found or when
    the LLM call fails.
    """
    handler = _lookup_handler(event_data)
    if handler is None:
        return event_data

    output_raw = event_data.get("output")
    if not output_raw:
        return event_data

    if not isinstance(output_raw, str):
        output_raw = str(output_raw)

    try:
        md_content = await handler(output_raw)
        if not md_content:
            return event_data

        new_output = json.dumps({"md_content": md_content})

        modified = copy.deepcopy(event_data)
        modified["output"] = new_output
        if "step_output" in modified:
            modified["step_output"] = new_output
        result = modified.get("result")
        if isinstance(result, dict):
            result["output"] = new_output
            output_data_field = result.get("output_data")
            if isinstance(output_data_field, dict) and "output" in output_data_field:
                output_data_field["output"] = new_output

        logger.debug(
            "tool_response_handler transformed output for agent_id=%s step_name=%s",
            event_data.get("agent_id"),
            event_data.get("stepName") or event_data.get("step_name"),
        )
        return modified

    except Exception:
        logger.exception(
            "tool_response_handler failed for agent_id=%s", event_data.get("agent_id")
        )
        return event_data


# ---------------------------------------------------------------------------
# Registered handlers
# ---------------------------------------------------------------------------

@register_handler("brdanalyzer")
async def _handle_brd_analyzer(output_raw: str) -> str:
    """Use LLM to convert brdanalyzer raw output (Python dict or JSON) to Markdown."""
    client = LLMClient()
    result = await client.complete(
        messages=[
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": output_raw},
        ],
        extra_body={"temperature": 0},
    )
    return result or ""
