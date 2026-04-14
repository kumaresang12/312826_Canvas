"""Response formatter for assistant markdown streamed from Integration Hub.

The formatter calls the configured LLM backend through ``LLMClient`` and asks
it to fix markdown structure only. If formatting fails for any reason, the raw
input is returned so the chat stream remains resilient.
"""

import json
import logging
import re
from collections.abc import AsyncIterator

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)

_FORMATTER_SYSTEM_PROMPT = (
    "You are a strict markdown formatter. "
    "Fix malformed markdown syntax and structure only. "
    "Return only the reformatted assistant message body. "
    "Never repeat system or user instructions, role labels (e.g. Human/Assistant), "
    "example lines (INCORRECT/CORRECT), or delimiter lines such as ---ASSISTANT_TEXT_START--- or ---ASSISTANT_TEXT_END---. "
    "Keep meaning, facts, numbers, links, and tone unchanged. "
    "Improve readability with semantic paragraph breaks and list structure only when helpful. "
    "Any follow-up question or new ask must start on its own next line, never appended to the previous sentence. "
    "When a response transitions into a follow-up question, place the transition cue on its own line before the question block. "
    "For long or compound transition cues, you may render the cue as a single bullet if that improves readability; otherwise keep it as a paragraph. "
    "For phase/step plans, keep each phase and each step on separate lines. "
    "If a step or phase contains a title and explanation separated by a dash or em dash (e.g., --, —, –), keep the title on one line; put the explanation on the next line only inside <des>...</des> tags—do not use nested '- ' bullet lines for the explanation. "
    "Preserve a clear separator between step/phase title and explanation: the explanation must start on a new line after the title, wrapped in <des>...</des>. "
    "Never leave step explanation as plain unmarked text directly under the step title; always wrap it in <des>...</des>. "
    "Always start any 'Step X:' or 'Phase X:' marker on a new bullet point, never inline or appended to the end of a previous line. If a step or phase marker appears after a period, move it to a new bullet on a new line. "
    "Never add markdown headings of any level (no lines starting with '#'). "
    "Do not add titles, section labels, summaries, or any other extra content. "
    "Do not add new content or commentary. "
    "Do not include the phrase 'Stream ended' in the response. "
    "Return only corrected markdown text."
    "If there is no assistant message to format (empty input), output absolutely nothing—zero characters, no apologies, no instructions."
    "Omit HTML comments used as machine metadata (execution payload markers, workflow id comments, and similar); never describe removing them or say text was stripped—if after removal there is no user-facing prose, output nothing."
)

_MCP_UI_TRANSFORM_SYSTEM_PROMPT = (
    "You receive a JSON object with key \"blocks\": an array of JSON values parsed from standalone ```json``` "
    "fragments in an assistant message (may include journey steps/phases, interactive forms, or renderer-specific data). "
    "Your task: decide ONE MCP UI payload (or none). Ignore blocks that are only journey plans, phases, or steps "
    "without interactive forms or a Generate PPT / PowerPoint choice. "
    "If there is nothing suitable to render, respond with exactly: {\"emit\":false}. "
    "Priority: (1) If blocks or surrounding context clearly offer the user a choice to generate a PowerPoint/PPT "
    "(confirm vs decline), emit a button UI only—do not use inputForm for that case. "
    "(2) Else if ANY block is an interactive form (e.g. question + options arrays, optional freeTextLabel), "
    "produce an inputForm MCP UI payload. "
    "(3) For renderer-specific data (e.g., charts, tables, or visualizations), emit a renderer UI payload. "
    "(4) For any other supported components (e.g., MCP Renderer, MCP Forms), follow these rules: "
    "- MCP Renderer: Use {\"responseType\":\"ui\",\"uiKind\":\"renderer\",\"data\":{...}}. Ensure data includes "
    "  visualization-specific properties like type (e.g., chart, table) and configuration. "
    "- MCP Forms: Use {\"responseType\":\"ui\",\"uiKind\":\"inputForm\",\"title\":string,\"data\":{\"fields\":array}}. "
    "  Fields may be type \"text\" (label, placeholder, required) or type \"multiselect\" with data [{value,label},...]. "
    "If you emit UI, respond with exactly: {\"emit\":true,\"mcpUi\":{...}}. No markdown fences. "
    "No extra keys outside emit/mcpUi. "
    "For Generate PPT / PowerPoint confirmation, mcpUi MUST be exactly this shape (valid JSON): "
    '{"responseType":"ui","uiKind":"button","data":['
    '{"label":"Generate ppt","action":"invokeTool","tool-name":"generate-ppt","value":"Generate ppt"},'
    '{"label":"No, Thanks","action":"refresh","Value":"No, Thanks"}]}. '
    "Always include \"tool-name\" on invokeTool buttons to identify which backend tool to call. "
    "Use lowercase key \"value\" on the first button and uppercase \"Value\" on the second—do not normalize them. "
    "Put the two buttons in a JSON array as shown (do not use invalid nested brace-only syntax). "
    "For interactive forms (when not using the button case above), mcpUi matches: "
    "{\"responseType\":\"ui\",\"uiKind\":\"inputForm\",\"title\":string,\"data\":{\"fields\":array}}. "
    "Fields may be type \"text\" (label, placeholder, required) or type \"multiselect\" with data [{value,label},...]. "
    "For renderer-specific data, mcpUi matches: "
    "{\"responseType\":\"ui\",\"uiKind\":\"renderer\",\"data\":{...}}. "
    "Map each question/options block to a multiselect; if freeTextLabel is non-empty after trim, add a text field after that block. "
    "If any text field is for client name, organisation/organization name, or company name, it MUST be the first entry in data.fields (above all multiselects). "
    "For that name field, use a short label such as \"Client or organisation name\" (match British vs US spelling in the source). "
    "Do not put sample company names in the label—omit parenthetical examples such as (e.g. 'Accenture', 'Microsoft') by any means. "
    "Inside inputForm only: do not add type \"button\" entries or button rows to data.fields. "
    "Standalone uiKind \"button\" (above) is separate and allowed for Generate PPT. "
    "Always include an additional text field with the following properties in interactive forms only: "
    "{\"type\": \"text\", \"label\": \"Additional Details\", \"placeholder\": \"Add any other additional details\", \"required\": false}\". "
)

_METADATA_BLOCK_RE = re.compile(
    r"<metadata\b[^>]*>.*?</metadata>",
    flags=re.IGNORECASE | re.DOTALL,
)
_HIDDEN_FIELD_RE = re.compile(
    r"<field\b[^>]*\btype\s*=\s*\"hidden\"[^>]*/?>",
    flags=re.IGNORECASE,
)

_EXECUTION_PAYLOAD_COMMENT_RE = re.compile(
    r"<!--\s*EXECUTION_PAYLOAD\b[\s\S]*?-->",
    flags=re.IGNORECASE,
)
_JSON_FENCE_RE = re.compile(
    r"```json\s*(.+?)\s*```",
    flags=re.IGNORECASE | re.DOTALL,
)

# Model meta-replies when user payload is missing — never stream these to clients
_FORMATTER_REFUSAL_PATTERNS = re.compile(
    r"(?:"
    r"please\s+provide|"
    r"i['']?m\s+ready\s+to|"
    r"i\s+am\s+ready\s+to|"
    r"provide\s+the\s+assistant|"
    r"assistant\s+response\s+text\s+that\s+needs|"
    r"needs\s+to\s+be\s+corrected|"
    r"fix\s+the\s+markdown\s+formatting\s*[.?!]?\s*please|"
    r"no\s+text\s+(?:was\s+)?(?:provided|given)|"
    r"nothing\s+to\s+format|"
    r"did\s+not\s+receive\s+any|"
    r"paste\s+the\s+|"
    r"share\s+the\s+assistant\s+response|"
    r"could\s+you\s+paste|"
    r"happy\s+to\s+help.*format"
    r")",
    re.IGNORECASE,
)


_ASSISTANT_TEXT_START = "---ASSISTANT_TEXT_START---"
_ASSISTANT_TEXT_END = "---ASSISTANT_TEXT_END---"

# Echoed formatter user message (optional Human:), through the opening delimiter
_FORMATTER_PROMPT_PREAMBLE_RE = re.compile(
    r"(?is)^(?:Human:\s*)?Fix markdown formatting in the following assistant response\."
    r"[\s\S]*?"
    + re.escape(_ASSISTANT_TEXT_START)
    + r"\s*"
)


def _sanitize_markdown_formatter_output(model_output: str, source_text: str) -> str:
    """Remove echoed instructions, role prefixes, and delimiter lines the model sometimes regurgitates."""
    t = (model_output or "").strip()
    if not t:
        return t

    if _ASSISTANT_TEXT_START in t and _ASSISTANT_TEXT_END in t:
        inner = t.split(_ASSISTANT_TEXT_START, 1)[1].split(_ASSISTANT_TEXT_END, 1)[0].strip()
        if inner:
            return inner

    t = _FORMATTER_PROMPT_PREAMBLE_RE.sub("", t).strip()
    if _ASSISTANT_TEXT_END in t:
        t = t.split(_ASSISTANT_TEXT_END, 1)[0].strip()

    t = t.replace(_ASSISTANT_TEXT_START, "").replace(_ASSISTANT_TEXT_END, "").strip()

    lower = t.lower()
    if lower.startswith("human:"):
        t = t[6:].lstrip()
    elif lower.startswith("assistant:"):
        t = t[10:].lstrip()

    # Drop echoed user-instruction block when the real content matches the source (prefix anchor)
    src = (source_text or "").strip()
    if len(src) >= 40:
        needle = src[: min(160, len(src))]
        idx = t.find(needle)
        if idx > 0:
            t = t[idx:]

    # Last resort: strip known opening line of the formatter user message if still prefixed
    leak = "Fix markdown formatting in the following assistant response."
    pos = t.lower().find(leak.lower())
    if pos == 0 and len(src) >= 40:
        rest = t[len(leak) :].lstrip()
        n2 = src[: min(160, len(src))]
        j = rest.find(n2)
        if j >= 0:
            t = rest[j:].strip()
        else:
            t = rest

    return t.strip()


def _is_spurious_markdown_formatter_output(text: str, source_stripped: str) -> bool:
    """True if we should not send this to the client (empty or meta/refusal)."""
    t = (text or "").strip()
    if not t:
        return True
    if _FORMATTER_REFUSAL_PATTERNS.search(t):
        return True
    # Short generic help when there was little or nothing to format
    if len(source_stripped) < 20 and len(t) < 400 and re.search(
        r"\b(format|correct|markdown|provide|paste)\b.*\b(please|text|message)\b",
        t,
        re.IGNORECASE,
    ):
        return True
    return False


def _strip_wrapping_fence(text: str) -> str:
    """Remove a single outer markdown fence if the model wraps output."""
    fence_match = re.match(
        r"^\s*```(?:json|markdown|md)?\s*(.*?)\s*```\s*$",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if fence_match:
        return fence_match.group(1).strip()
    return text


def _strip_mcp_button_fields(ui: dict) -> dict:
    """Remove button fields from data.fields (defensive)."""
    # Preserve button fields. Historically we removed all `button` typed
    # fields defensively, but that strips important correlation data such as
    # `request_id` that the frontend needs to forward HITL responses. Keep the
    # UI unchanged and rely on downstream validation instead.
    try:
        return dict(ui)
    except Exception:
        return ui


def _parse_mcp_transform_llm_output(raw: str | None) -> tuple[bool, dict | None]:
    """Parse LLM output: (should_emit_mcp_ui_sse, mcpUi dict or None)."""
    if not raw or not str(raw).strip():
        return False, None
    cleaned = _strip_wrapping_fence(str(raw).strip())
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start < 0 or end <= start:
            return False, None
        try:
            parsed = json.loads(cleaned[start : end + 1])
        except json.JSONDecodeError:
            logger.warning("MCP UI transform: unparseable LLM output")
            return False, None

    if not isinstance(parsed, dict):
        return False, None
    if parsed.get("emit") is False:
        return False, None
    if parsed.get("emit") is True:
        ui = parsed.get("mcpUi")
        if isinstance(ui, dict):
            return True, _strip_mcp_button_fields(ui)
        logger.warning("MCP UI transform: emit true but mcpUi missing or invalid")
        return False, None
    return False, None


def extract_standalone_json_fences(raw: str) -> tuple[str, str | None]:
    """Strip execution-payload comments and JSON fences from markdown.

    Returns (text_for_markdown_formatter, json_string_for_mcp_or_none).
    Second value is json.dumps({"blocks": [...]}) with every parseable standalone
    ```json``` body (excluding EXECUTION_PAYLOAD), order preserved. No filtering.
    """
    if not raw or not raw.strip():
        return "", None

    text = strip_metadata_markup(raw)
    exec_spans = [
        (m.start(), m.end())
        for m in _EXECUTION_PAYLOAD_COMMENT_RE.finditer(text)
    ]

    def _inside_execution_payload(start: int, end: int) -> bool:
        return any(s <= start and end <= e for s, e in exec_spans)

    blocks: list[object] = []
    for m in _JSON_FENCE_RE.finditer(text):
        if _inside_execution_payload(m.start(), m.end()):
            continue
        inner = m.group(1).strip()
        try:
            blocks.append(json.loads(inner))
        except json.JSONDecodeError:
            continue

    mcp_source = json.dumps({"blocks": blocks}, ensure_ascii=False) if blocks else None

    out = _EXECUTION_PAYLOAD_COMMENT_RE.sub("", text)
    out = re.sub(r"```json\s*.*?\s*```", "", out, flags=re.DOTALL | re.IGNORECASE)
    out = re.sub(r"\n{3,}", "\n\n", out)
    return out.strip(), mcp_source


def strip_metadata_markup(text: str) -> str:
    """Remove metadata XML/field markers from assistant text for display formatting."""
    if not text:
        return ""

    cleaned = _METADATA_BLOCK_RE.sub("", text)
    cleaned = _HIDDEN_FIELD_RE.sub("", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


async def transform_json_to_mcp_ui(source_json: str) -> tuple[bool, str | None]:
    """LLM decides whether to emit mcp-ui SSE, including renderer-specific transformations."""
    if not source_json or not source_json.strip():
        return False, None

    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _MCP_UI_TRANSFORM_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": source_json,
                },
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("MCP UI transform LLM call failed")
        return False, None

    emit, ui_obj = _parse_mcp_transform_llm_output(raw or "")
    if not emit or not ui_obj:
        return False, None
    try:
        return True, json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("MCP UI transform serialization failed")
        return False, None


_MCP_UI_TOOLRESULT_HITL_PROMPT = (
    "You receive a JSON payload with two keys: \"tool_results\" (an array of tool output objects)"
    " and \"hitl_request\" (an object representing a human-in-the-loop request).\n"
    "Your task: decide whether to emit exactly one MCP UI payload for the frontend.\n"
    "If nothing appropriate can be rendered, respond with exactly: {\"emit\":false}.\n"
    "If you choose to emit, respond with exactly: {\"emit\":true,\"mcpUi\":{...}} and no other keys.\n"
    "Rules: prefer a \"button\" UI for simple confirm/decline flows (e.g., generate vs cancel).\n"
    "Otherwise map interactive question+options blocks to an \"inputForm\" (responseType=\"ui\", uiKind=\"inputForm\").\n"
    "For charts/tables/visualizations, emit uiKind=\"renderer\" with a data object.\n"
    "Always include any \"request_id\" found in the inputs on the top-level returned mcpUi as mcpUi.request_id.\n"
    "Do not add extra explanatory text, metadata, or markdown fences. Return only valid JSON.")


# Focused prompt for missing_params: instruct LLM to build an inputForm where
# each missing param becomes a field named exactly as the missing param.
_MCP_UI_HITL_MISSING_PARAMS_PROMPT = (
    "You are given two JSON objects: `tool_results` (array) and `hitl_request` (object) which includes a `missing_params` array.\n"
    "Your task: produce a single valid JSON object for MCP UI that exactly matches the platform's `mcpUi` shape.\n"
    "Requirements:\n"
    "- Return only valid JSON object (no surrounding text).\n"
    "- The returned object must be of the form {\"responseType\":\"ui\", \"uiKind\":\"inputForm\", \"request_id\": <value>, \"title\": <string>, \"description\": <string>, \"fields\": [ ... ] }.\n"
    "- For each entry in `hitl_request.missing_params`, emit a field whose `name` equals the missing param `name`.\n"
    "- If you can extract candidate options from `tool_results` (common keys: items, results, data, options, rows, workbenches), produce `select` fields where each option's `value` is a JSON-stringified object matching the expected schema (e.g., '{\"workbenchUId\":\"<guid>\"}').\n"
    "- Field properties: `type` (text/select/multiselect), `label`, `name`, `required` (true/false), and optional `options` array for selects.\n"
    "- Always include `request_id` (from hitl_request.request_id or hitl_request.requestId) at top-level of returned object.\n"
    "- Do not invent new top-level keys. Keep the mcpUi minimal and functional.\n"
    "If nothing sensible can be constructed, return {\"emit\":false}."
)


async def transform_tool_results_and_hitl_request_to_mcp_ui(blocks: list) -> tuple[bool, str | None]:
    """Specialized transformer: send tool_result list + HITL request content to the LLM.

    `blocks` is expected to be a list mixing tool_result dicts and possibly a hitl payload dict.
    This function calls the LLM with a focused prompt and returns (emit_bool, mcp_ui_json_string|None).
    """
    if not isinstance(blocks, list) or not blocks:
        return False, None

    # Separate potential hitl payload (last item often the HITL request) for clarity
    hitl = None
    tool_results = []
    for b in blocks:
        if not isinstance(b, dict):
            continue
        # Heuristic: HITL payload carries type 'hitl' or 'hitl_request' or eventName == 'HITL_request'
        t = str(b.get("type") or "").lower()
        if t in {"hitl", "hitl_request"} or str(b.get("eventName") or "").lower() == "hitl_request":
            hitl = b
            continue
        tool_results.append(b)

    payload = {"tool_results": tool_results, "hitl_request": hitl}
    # If hitl_request indicates missing_params, synthesize a deterministic
    # MCP UI that will return values matching the expected missing param
    # names (so responses map directly back to IH tool arguments).
    # If hitl_request indicates missing_params, try LLM-driven synthesis first
    try:
        if isinstance(hitl, dict) and isinstance(hitl.get("missing_params"), list):
            client = LLMClient()
            try:
                raw = await client.complete(
                    messages=[
                        {"role": "system", "content": _MCP_UI_HITL_MISSING_PARAMS_PROMPT},
                        {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
                    ],
                    extra_body={"temperature": 0},
                )
            except Exception:
                logger.exception("LLM synthesize mcp-ui failed")
                raw = None

            if raw:
                emit, ui_obj = _parse_mcp_transform_llm_output(raw or "")
                if emit and isinstance(ui_obj, dict):
                    # ensure request_id and basic fields present
                    if isinstance(hitl, dict):
                        req = hitl.get("request_id") or hitl.get("requestId")
                        if req:
                            ui_obj["request_id"] = req
                        if "title" not in ui_obj:
                            ui_obj["title"] = hitl.get("stepName") or (hitl.get("step") or {}).get("name") or "Human input required"
                        if "description" not in ui_obj:
                            ui_obj["description"] = hitl.get("message") or "Please provide the missing values."
                    try:
                        return True, json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
                    except Exception:
                        logger.exception("Failed to serialize LLM-produced mcpUi")
    except Exception:
        logger.debug("LLM attempt for missing_params failed; falling back to deterministic synth", exc_info=True)

    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _MCP_UI_TOOLRESULT_HITL_PROMPT},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("MCP UI tool_result+HITL transform LLM call failed")
        return False, None

    emit, ui_obj = _parse_mcp_transform_llm_output(raw or "")
    if not emit or not ui_obj:
        return False, None

    try:
        # ensure request_id propagation if present
        if isinstance(hitl, dict) and isinstance(ui_obj, dict):
            # request id
            req = hitl.get("request_id") or hitl.get("requestId")
            if req:
                ui_obj["request_id"] = req

            # step id: prefer embedded `step` object, fall back to top-level keys
            step_id = None
            step_obj = hitl.get("step") or hitl.get("step_id") or hitl.get("stepId")
            if isinstance(step_obj, dict):
                step_id = step_obj.get("step_id") or step_obj.get("stepId")
            else:
                step_id = step_obj if isinstance(step_obj, str) else None
            if not step_id:
                step_id = hitl.get("step_id") or hitl.get("stepId")
            if step_id:
                ui_obj["step_id"] = step_id

            # tool name
            tool_name = (
                hitl.get("tool_name")
                or hitl.get("toolName")
                or hitl.get("tool")
                or (hitl.get("step") or {}).get("tool_name")
            )
            if tool_name:
                ui_obj["tool_name"] = tool_name

        return True, json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("MCP UI transform (tool_result+hitl) serialization failed")
        return False, None


async def stream_formatted_response(
    raw_text: str,
    use_html: bool = False,
) -> AsyncIterator[str]:
    """Yield formatted response chunks for SSE delivery, streaming from LLM.

    Empty or whitespace-only input: no LLM call, no chunks.
    Meta/refusal replies (e.g. \"please provide the text\") are suppressed.
    """
    _ = use_html
    stripped = (raw_text or "").strip()
    if not stripped:
        return

    client = LLMClient()
    accumulated: list[str] = []
    try:
        stream = client.stream_complete(
            messages=[
                {"role": "system", "content": _FORMATTER_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        "Fix markdown formatting in the following assistant response. "
                        "Reply with the formatted text only—do not repeat this message, examples, or delimiters. "
                        "Keep wording and meaning unchanged. "
                        "Always move any follow-up question or new ask to its own next line. "
                        "Apply readability formatting semantically: improve line breaks around transition cues into follow-up questions, "
                        "and use bulleting only when a long lead-in is easier to read that way. "
                        "For phase/step plans, keep each step title and step description on separate lines. "
                        "If a step or phase contains a title and explanation separated by a dash or em dash (e.g., --, —, –), keep the title on one line; put the explanation on the next line only inside <des>...</des> tags—do not use nested '- ' bullet lines for the explanation. "
                        "Keep a visible separator: step/phase description must start on a new line after the title, wrapped in <des>...</des>. "
                        "Do not leave step explanation as plain unmarked text directly under step title; always wrap it in <des>...</des>. "
                        "Always start any 'Step X:' or 'Phase X:' marker on a new bullet point, never inline or appended to the end of a previous line. If a step or phase marker appears after a period, move it to a new bullet on a new line. "
                        "INCORRECT: Develop a prioritized opportunity matrix with business case justification for each initiative.- Step 4: Strategic Engagement Roadmap\n"
                        "CORRECT: Develop a prioritized opportunity matrix with business case justification for each initiative.\n- Step 4: Strategic Engagement Roadmap\n"
                        "INCORRECT: Step 3: Title -- explanation continues inline\n"
                        "CORRECT: Step 3: Title\n<des>\nexplanation on its own line(s)\n</des>\n"
                        "Do not use rigid phrase replacement rules. "
                        "Never add markdown headings (no lines starting with '#'). "
                        "Never add any extra content.\n\n"
                        "---ASSISTANT_TEXT_START---\n"
                        f"{stripped}\n"
                        "---ASSISTANT_TEXT_END---"
                    ),
                },
            ],
            extra_body={"temperature": 0},
        )
        async for chunk in stream:
            if chunk:
                accumulated.append(chunk)
    except Exception:
        logger.exception("response formatter streaming failed")
        if stripped and not _is_spurious_markdown_formatter_output(stripped, stripped):
            yield stripped
        return

    full = _sanitize_markdown_formatter_output("".join(accumulated), stripped)
    if _is_spurious_markdown_formatter_output(full, stripped):
        logger.debug(
            "Suppressed markdown formatter output (empty or meta). source_len=%d out_len=%d",
            len(stripped),
            len(full.strip()),
        )
        return
    if full:
        yield full


def format_response_for_ui_renderer(raw_json: str) -> dict:
    """
    Transform raw JSON into a format compatible with MCP UI renderers, including HITL-specific content.

    Args:
        raw_json (str): The raw JSON string to be transformed.

    Returns:
        dict: A dictionary formatted for MCP UI renderers.
    """
    try:
        # Parse the raw JSON string
        parsed_json = json.loads(raw_json)

        # Ensure the response contains the required structure for MCP UI
        if not isinstance(parsed_json, dict) or "blocks" not in parsed_json:
            raise ValueError("Invalid JSON structure for MCP UI renderers")

        # Transform the blocks into the expected MCP UI format
        transformed_blocks = []
        for block in parsed_json["blocks"]:
            if isinstance(block, dict):
                # Handle HITL-specific content
                if block.get("type") == "hitl_request":
                    transformed_blocks.append({
                        "type": "button",
                        "label": block.get("label", "Submit HITL Response"),
                        "action": "invokeTool",
                        "value": block.get("actionValue", "submit_hitl_response"),
                        "request_id": block.get("request_id"),
                    })
                else:
                    transformed_blocks.append({
                        "type": block.get("type", "unknown"),
                        "content": block.get("content", {}),
                    })

        return {
            "responseType": "ui",
            "uiKind": "inputForm",
            "data": {
                "fields": transformed_blocks
            }
        }
    except (json.JSONDecodeError, ValueError) as e:
        logger.error("Failed to format response for UI renderer: %s", e)
        return {}
