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

_FORMATTER_SYSTEM_PROMPT = """\
You are a strict markdown formatter. Your only job is to fix malformed markdown
syntax and structure in the assistant message you receive. Do not change meaning,
facts, numbers, links, or tone.

OUTPUT RULES
============
- Return only the corrected markdown text.
- Do not repeat system instructions, role labels (Human / Assistant), example
  lines (INCORRECT / CORRECT), or delimiter lines such as
  ---ASSISTANT_TEXT_START--- or ---ASSISTANT_TEXT_END---.
- Do not add titles, section labels, headings (no lines starting with #),
  summaries, or any new content whatsoever.
- Do not include the phrase "Stream ended".
- If the input is empty, output nothing at all -- zero characters, no apology.
- Remove HTML comments used as machine metadata (execution payload markers,
  workflow id comments, and similar). Never mention that you removed them. If
  nothing remains after removal, output nothing.

FORMATTING RULES
================
- Improve readability with semantic paragraph breaks and list structure only
  when genuinely helpful.
- Any follow-up question or new ask must start on its own line, never appended
  to the previous sentence.
- When a response transitions into a follow-up question, place the transition
  cue on its own line before the question block. For long or compound transition
  cues you may render it as a single bullet to improve readability.
- For phase/step plans, keep each phase and each step on separate lines.
- If a step or phase has a title and explanation separated by a dash or double
  dash, keep the title on one line and wrap the explanation on the next line
  inside <des>...</des> tags. Do not use nested bullet lines for the explanation.
- Never leave a step explanation as plain unmarked text directly under the step
  title; always wrap it in <des>...</des>.
- Always start any "Step X:" or "Phase X:" marker on a new bullet point. Never
  inline it or append it to the end of a previous sentence.
  Wrong : "...finish the work.- Step 4: Next Step"
  Right : "...finish the work.\\n- Step 4: Next Step"
"""

_MCP_UI_TRANSFORM_SYSTEM_PROMPT = """\
You receive a JSON object with key "blocks": an array of JSON values parsed from
standalone ```json``` fragments in an assistant message. These may include journey
steps/phases, interactive forms, or renderer-specific data.

Your task is to decide on exactly ONE MCP UI payload to emit, or none at all.

INPUT
=====
{ "blocks": [ <parsed JSON object>, ... ] }

OUTPUT FORMAT
=============
Return only valid JSON -- no prose, no markdown fences.

  Emit UI : { "emit": true, "mcpUi": { ... } }
  No UI   : { "emit": false }

No extra keys are allowed outside "emit" and "mcpUi".

SELECTION PRIORITY
==================
Evaluate blocks in this order and stop at the first match:

  1. Generate PPT / PowerPoint confirmation  ->  uiKind "button"
  2. Interactive question/answer form        ->  uiKind "inputForm"
  3. Reinvention summary with VD/VL metrics  ->  uiKind "dashboard"
  4. Anything else                           ->  { "emit": false }

Ignore blocks that are only journey plans, phases, or steps without interactive
forms or a Generate PPT choice.

COMPONENT: button
-----------------
Use only for Generate PPT / PowerPoint confirmation.
Always include "tool-name" on invokeTool buttons.

{
  "responseType": "ui",
  "uiKind": "button",
  "data": {
    "fields": [
      { "type": "button", "label": "Generate ppt", "action": "invokeTool",
        "tool-name": "generate-ppt", "value": "Generate ppt" },
      { "type": "button", "label": "No, Thanks", "action": "refresh",
        "value": "No, Thanks" }
    ]
  }
}

COMPONENT: inputForm
--------------------
Use for interactive question/answer forms.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "<string>",
  "data": { "fields": [ ... ] }
}

Allowed field types inside data.fields:

  text:
    { "type": "text", "label": "...", "name": "...",
      "placeholder": "...", "required": true/false }

  multiselect (options as plain strings):
    { "type": "multiselect", "label": "...", "name": "...",
      "required": true/false, "options": ["A", "B", ...] }

  multiselect (options as objects):
    { "type": "multiselect", "label": "...",
      "data": [{ "value": "...", "label": "..." }, ...] }

  carousel:
    { "type": "carousel", "label": "...",
      "carouselSlides": [{ "label": "...",
        "children": [{ "category": "...", "items": ["..."] }] }] }

  metricsTable:
    { "type": "metricsTable", "label": "...", "name": "...",
      "metricsRows": [{ "metric": "...", "valueDriver": "...",
        "unitOptions": ["..."], "unit": "...",
        "trendOptions": ["..."], "trend": "...",
        "asIfValue": 0, "ambitionValue": 0 }] }

Additional inputForm rules:
  - Map each question/options block to a multiselect field.
  - If a text field is for client/organisation/company name, put it FIRST.
  - Do not add sample company names in labels.
  - Do not add standalone button rows inside data.fields.
  - Always append this trailing field:
    { "type": "text", "label": "Additional Details",
      "placeholder": "Add any other additional details", "required": false }

COMPONENT: dashboard
--------------------
Use for reinvention summary data containing ambition, value drivers, and value
levers with metrics.

{
  "responseType": "ui",
  "uiKind": "dashboard",
  "title": "<string>",
  "data": {
    "ambition": { "description": "<string>" },
    "valueDrivers": [
      { "title": "...", "description": "...",
        "metrics": { "current": 0, "target": 0, "unit": "..." } }
    ],
    "valueLevers": [
      { "title": "...", "description": "...",
        "metrics": { "current": "...", "change": "...", "target": "..." } }
    ]
  }
}
"""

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

# Model meta-replies when user payload is missing -- never stream these to clients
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


##############################################################################
# HITL MCP UI Prompts -- Generic app_ui schema for all HITL scenarios
#
# The Canvas platform's MCP component library supports these field types:
#   text        -- single-line text input
#   select      -- single-option dropdown; options: [{label, value}]
#   multiselect -- multi-checkbox list; options: ["A","B","C"] (plain strings)
#   button      -- action buttons (used standalone for approval/skip flows)
#
# Every emitted mcpUi object MUST include these HITL correlation fields
# so the frontend can POST the response to the correct IH endpoint:
#   request_id -- from hitl_request.request_id
#   step_id    -- from hitl_request.step_id or hitl_request.step.step_id
#   tool_name  -- from hitl_request.tool_name
#   scenario   -- from hitl_request.scenario (default "missing_input")
#
# All responses MUST be wrapped: {"emit": true, "mcpUi": {...}}
# or on failure:                 {"emit": false}
# No markdown, no extra prose, no code fences -- pure JSON only.
##############################################################################

_MCP_UI_HITL_MISSING_PARAMS_PROMPT = """\
You receive a JSON payload with two top-level keys:
  "tool_results"  -- array of objects returned by previous MCP tools in the chain
  "hitl_request"  -- object representing a Human-in-the-Loop gate from Integration Hub

Your job is to produce exactly ONE MCP UI payload so the Canvas frontend can render
the correct component and the user can supply the missing values. The data inside
tool_results populates the UI (for example, a workbench list becomes card buttons).

OUTPUT FORMAT
=============
Return only valid JSON -- no prose, no markdown fences.

  Success : { "emit": true,  "mcpUi": { ... } }
  Failure : { "emit": false }

REQUIRED CORRELATION FIELDS
============================
Every emitted mcpUi must include these fields at the root level so the frontend
can POST the user response to the correct /v1/hitl/response endpoint:

  "request_id"  -- hitl_request.request_id
  "step_id"     -- hitl_request.step_id OR hitl_request.step.step_id
  "tool_name"   -- hitl_request.tool_name
  "scenario"    -- hitl_request.scenario (default "missing_input")
  "title"       -- friendly title derived from step name or tool context
  "description" -- instruction text from hitl_request.message

DATA PATTERNS AND COMPONENT SELECTION
======================================
Inspect tool_results first. Match the first applicable pattern below.

PATTERN A -- Workbench list
---------------------------
Condition: tool_results[*].getWorkbenchResponse is a non-empty array.
Component: uiKind "button". One button per workbench. Sort by workbenchName.

{
  "responseType": "ui",
  "uiKind": "button",
  "title": "Select your Workbench",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "label": "<workbenchName>", "action": "select", "value": "{\"workbenchUId\":\"<workbenchUId>\"}" }
    ]
  }
}

PATTERN B -- Proposition details
---------------------------------
Condition: tool_results[*].propositionDetails is an array.
Component: uiKind "inputForm" with one multiselect per entity type.
Sort: isSelected=true first, then llmRanking ascending.
Use one multiselect for VD (entityType="VD") and one for VL (entityType="VL").
Options are plain display strings (displayName or entityName).
Omit the VL field if no VL items are present, and vice-versa.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Confirm Value Drivers & Value Levers",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "type": "multiselect", "name": "<exact missing_param.name for VD>",
        "label": "Value Drivers", "required": false,
        "options": ["<VD displayName>", "..."] },
      { "type": "multiselect", "name": "<exact missing_param.name for VL>",
        "label": "Value Levers", "required": false,
        "options": ["<VL displayName>", "..."] }
    ]
  }
}

PATTERN C -- Focus area list
-----------------------------
Condition: tool_results[*].focusAreaList is an array.
Component: uiKind "inputForm" with one multiselect.
Exclude any item whose name or displayName equals "Unmapped".

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Select Focus Areas to Reinvent",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "type": "multiselect", "name": "<exact missing_param.name>",
        "label": "Focus Areas", "required": true,
        "options": ["<focus area displayName>", "..."] }
    ]
  }
}

PATTERN D -- Value driver / lever metrics
------------------------------------------
Condition: tool_results contain valueDriverList[] or valueLeverList[].
Component: uiKind "inputForm" with ONE metricsTable field.
Collect all rows from valueDriverList[*].valueDriverMetricsList and
valueLeverList[*].valueLeverMetricsList. Use asIsValue (null becomes 0).

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Set Value Driver Metrics",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "metricsTable",
        "label": "Value Driver Metrics",
        "name": "<exact missing_param.name>",
        "metricsRows": [
          {
            "metric": "<valueDriverMetricName or valueLeverMetricName>",
            "valueDriver": "<parent valueDriverName or valueLeverName>",
            "unitOptions": ["<unit1>", "<unit2>"],
            "unit": "<default unit or first option>",
            "trendOptions": ["Increasing", "Decreasing", "Stable"],
            "trend": "<desiredTrend or Decreasing>",
            "asIfValue": 0,
            "ambitionValue": 0
          }
        ]
      }
    ]
  }
}

PATTERN E -- File upload
-------------------------
Condition: missing_param.name contains "file" or the description mentions "base64".
Component: uiKind "inputForm" with text fields for file content.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Upload File",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "type": "text", "name": "<exact missing_param.name>",
        "label": "File Data (Base64 UTF-8 Encoded)",
        "placeholder": "Paste the file contents as a Base64 UTF-8 encoded string",
        "required": true },
      { "type": "text", "name": "file_name", "label": "File Name",
        "required": false, "placeholder": "e.g. value_drivers_template.xlsx" }
    ]
  }
}

PATTERN F -- Free-form / conversational
----------------------------------------
Condition: no structured candidate list found in tool_results.
Component: uiKind "inputForm" with one text field per entry in missing_params.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "<friendly title from tool_name or step context>",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "type": "text", "name": "<exact missing_param.name>",
        "label": "<human-friendly label>",
        "placeholder": "<hint from missing_param.description or reason>",
        "required": true }
    ]
  }
}

RULES
=====
- Select the pattern by inspecting tool_results structure first, not scenario name.
- The "name" field must equal missing_param.name exactly -- it is the IH tool argument key.
- Always include request_id, step_id, tool_name, and scenario in every mcpUi root.
- Never add extra keys, prose, or markdown fences outside the JSON object.
- The "data" key is required for inputForm and must always be { "fields": [...] }.
- Allowed values for field "type": text, multiselect, button, card, carousel,
  checkboxAccordion, metricsTable. Never use tool_result, stream_context, event,
  or select as a field type.
- If hitl_request.scenario is "precondition_violation" or the message states the
  tool should not be called, return { "emit": false } immediately.
- If no sensible UI can be produced, return { "emit": false }.
"""


_MCP_UI_TOOLRESULT_HITL_PROMPT = """\
You receive a JSON payload with two top-level keys:
  "tool_results"  -- array of objects returned by previous MCP tools in the chain
  "hitl_request"  -- object representing a Human-in-the-Loop gate from Integration Hub

Your job is to choose the best MCP UI component based on the scenario and the shape
of tool_results, then produce a single UI payload the Canvas frontend can render.
The frontend POSTs the user response to /v1/hitl/response.

OUTPUT FORMAT
=============
Return only valid JSON -- no prose, no markdown fences.

  Success : { "emit": true,  "mcpUi": { ... } }
  Failure : { "emit": false }

REQUIRED CORRELATION FIELDS
============================
Every emitted mcpUi must include these fields at the root level:

  "request_id"  -- hitl_request.request_id
  "step_id"     -- hitl_request.step_id OR hitl_request.step.step_id
  "tool_name"   -- hitl_request.tool_name
  "scenario"    -- hitl_request.scenario

SCENARIO AND DATA PATTERN MAPPING
==================================
Always inspect tool_results for data patterns first. Use the scenario only as a
tiebreaker when data patterns do not determine the component clearly.

SCENARIO 1 -- approval / tool_failure / execution_awaiting_approval
--------------------------------------------------------------------
Component: uiKind "button". data.fields is an array of button objects.

{
  "responseType": "ui",
  "uiKind": "button",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "...",
  "data": {
    "fields": [
      { "type": "button", "label": "Approve", "action": "view",    "value": "approved" },
      { "type": "button", "label": "Reject",  "action": "refresh", "value": "rejected" },
      { "type": "button", "label": "Skip",    "action": "refresh", "value": "skip" }
    ]
  }
}

SCENARIO 2 -- list_selection / execution_awaiting_selection
------------------------------------------------------------
Inspect tool_results to pick the right component:

  a) tool_results contain getWorkbenchResponse[]
     -> uiKind "button" (see scenario 5 below for the full shape).

  b) tool_results contain propositionDetails[]
     -> uiKind "inputForm" with multiselect fields (see scenario 6 below).

  c) No structured list found
     -> uiKind "inputForm" with a multiselect built from whatever list exists.

     {
       "responseType": "ui", "uiKind": "inputForm",
       "title": "<friendly title>", "description": "<hitl_request.message>",
       "request_id": "...", "step_id": "...", "tool_name": "...",
       "scenario": "list_selection",
       "data": {
         "fields": [
           { "type": "multiselect", "name": "selection",
             "label": "<label derived from context>",
             "required": true, "options": ["<item 1>", "<item 2>"] }
         ]
       }
     }

SCENARIO 3 -- conversational
-----------------------------
Component: uiKind "inputForm" with a single text field.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "<hitl_request.stepName or Response Required>",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "conversational",
  "data": {
    "fields": [
      { "type": "text", "name": "user_message", "label": "Your response",
        "placeholder": "Type your response here", "required": true }
    ]
  }
}

SCENARIO 4 -- file_upload
--------------------------
Condition: tool_name is "craft_proposition_file_upload", OR scenario is "file_upload",
OR this is a missing_input where any missing_param name or description mentions
"file" or "base64".

Component: uiKind "button" with a single upload-trigger button.
The scenario field in the output MUST be "file_upload" (not "missing_input") so the
frontend activates the native file picker. Do not emit any base64 or file_data text
fields -- the frontend handles the file picker entirely.

{
  "responseType": "ui",
  "uiKind": "button",
  "title": "Upload Proposition Template",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "file_upload",
  "data": {
    "fields": [
      { "type": "button", "label": "Upload File", "action": "continue" }
    ]
  }
}

SCENARIO 5 -- missing_input: workbench selection
-------------------------------------------------
Condition: tool_results contain getWorkbenchResponse[].
Component: uiKind "button". One button per workbench. Sort by workbenchName.

{
  "responseType": "ui",
  "uiKind": "button",
  "title": "Select your Workbench",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "label": "<workbenchName>", "action": "select", "value": "{\"workbenchUId\":\"<workbenchUId>\"}" }
    ]
  }
}

SCENARIO 6 -- missing_input: Value Driver / Value Lever confirmation
---------------------------------------------------------------------
Condition: tool_results contain propositionDetails[].
Component: uiKind "inputForm" with multiselect fields.
Sort: isSelected=true items first, then llmRanking ascending.
Use one multiselect for entityType="VD" and one for entityType="VL".
If hierarchy data is available (nested valueLevers / processes), also add a carousel.
Omit the VL multiselect when no VL items exist. Omit the carousel when no hierarchy.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Confirm Value Drivers & Value Levers",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "type": "multiselect", "name": "value_drivers", "label": "Value Drivers",
        "required": false, "options": ["<VD displayName>", "..."] },
      { "type": "multiselect", "name": "value_levers", "label": "Value Levers",
        "required": false, "options": ["<VL displayName>", "..."] },
      { "type": "carousel", "label": "Value Drivers & Value Levers",
        "name": "vd_vl_carousel",
        "carouselSlides": [
          { "label": "<VD displayName>",
            "children": [
              { "category": "Value Levers", "items": ["<VL name 1>", "<VL name 2>"] },
              { "category": "Processes",    "items": ["<process name 1>"] }
            ]
          }
        ]
      }
    ]
  }
}

SCENARIO 7 -- missing_input: Focus Area selection
--------------------------------------------------
Condition: tool_results contain focusAreaList[].
Component: uiKind "inputForm" with one multiselect.
Exclude any item whose name or displayName equals "Unmapped".

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Select Focus Areas to Reinvent",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      { "type": "multiselect", "name": "focus_areas", "label": "Focus Areas",
        "required": true, "options": ["<focus area displayName>", "..."] }
    ]
  }
}

SCENARIO 8 -- missing_input: metric values entry
-------------------------------------------------
Condition: tool_results contain valueDriverList[] or valueLeverList[].
Component: uiKind "inputForm" with ONE metricsTable field containing all metrics.
Collect rows from valueDriverList[*].valueDriverMetricsList and
valueLeverList[*].valueLeverMetricsList. Use asIsValue (null becomes 0).

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Set Value Driver Metrics",
  "description": "<hitl_request.message>",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "metricsTable",
        "label": "Value Driver Metrics",
        "name": "metrics",
        "metricsRows": [
          {
            "metric": "<valueDriverMetricName or valueLeverMetricName>",
            "valueDriver": "<parent valueDriverName or valueLeverName>",
            "unitOptions": ["<unit>", "%", "USD"],
            "unit": "<default unit or %>",
            "trendOptions": ["Increasing", "Decreasing", "Stable"],
            "trend": "<desiredTrend or Decreasing>",
            "asIfValue": 0,
            "ambitionValue": 0
          }
        ]
      }
    ]
  }
}

SCENARIO 9 -- dashboard display
--------------------------------
Condition: tool_results contain ambition, valueDrivers, and valueLevers summary data.
Component: uiKind "dashboard".

{
  "responseType": "ui",
  "uiKind": "dashboard",
  "title": "Reinvention Dashboard",
  "request_id": "...", "step_id": "...", "tool_name": "...", "scenario": "...",
  "data": {
    "ambition": { "description": "<ambition statement text>" },
    "valueDrivers": [
      { "title": "<valueDriverName>", "description": "<metric description>",
        "metrics": { "current": 0, "target": 0, "unit": "<unit label>" } }
    ],
    "valueLevers": [
      { "title": "<valueLeverName>", "description": "<metric or KPI description>",
        "metrics": { "current": "...", "change": "...", "target": "..." } }
    ]
  }
}

DATA REFERENCE
==============
Scan every object in tool_results for these keys (they may be nested):

  getWorkbenchResponse[]  -- workbenchUId, workbenchName, dimensionName, clientName
  propositionDetails[]    -- entityId, entityName, displayName, entityType (VD/VL),
                             isSelected, llmRanking, valueLevers/processes
  focusAreaList[]         -- id, name, displayName, description, capabilityList
  valueDriverList[]       -- valueDriverUid, valueDriverName, valueDriverMetricsList
  valueLeverList[]        -- valueLeverUid, valueLeverName, valueLeverMetricsList
  assessmentList[]        -- name, processCode, status (display context only)
  data.tobe.metrics[]     -- metricName, metricValue, changePercentage

RULES
=====
- Always include request_id, step_id, tool_name, and scenario at the mcpUi root.
- The "name" field must be the exact IH tool argument key, not a display label.
- Prefer data-driven pattern matching over scenario name alone.
- For button uiKind, data must always be { "fields": [...] }, not a flat array.
- For card uiKind, data must always be a flat array [ ... ] of card objects.
- For inputForm uiKind, data must always be { "fields": [...] }.
- Allowed values for field "type": text, multiselect, button, card, carousel,
  checkboxAccordion, metricsTable. Never use tool_result, stream_context, event,
  or select as a field type.
- Do not add extra keys, prose, or markdown fences outside the JSON object.
- If hitl_request.scenario is "precondition_violation" or the message states the
  tool should not be called, return { "emit": false } immediately.
- If no sensible UI can be produced, return { "emit": false }.
"""

# ---------------------------------------------------------------------------
# Tool-result size caps for LLM context
# ---------------------------------------------------------------------------
# Before any tool_result is included in an LLM prompt we check its serialised
# size.  Two thresholds:
#
#   _MAX_TOOL_RESULT_CHARS  — soft cap: truncate the JSON to this length and
#                             add a sentinel note so the LLM knows it was cut.
#   _SKIP_TOOL_RESULT_CHARS — hard cap: skip the result entirely (e.g. a tool
#                             that returned a large base64-encoded file).  The
#                             LLM receives no data for that tool and should
#                             derive the UI purely from the HITL request.
#
# These thresholds apply in both the HITL+tool_results path and the standalone
# tool_result path.  They do NOT affect what IH / the mock server sends over
# SSE — full responses are always stored; only what goes into the LLM prompt
# is capped.
_MAX_TOOL_RESULT_CHARS: int  = 100_000  # truncate above this
_SKIP_TOOL_RESULT_CHARS: int = 150_000  # skip entirely above this


def _size_gate_tool_result(data: object, tool_name: str) -> object | None:
    """Return *data* safe for LLM inclusion, or None to skip the tool result.

    - Below _MAX_TOOL_RESULT_CHARS  → returned as-is.
    - Between max and skip threshold → serialised string is truncated; a
      ``_truncated`` flag is injected so the LLM knows the payload is partial.
    - Above _SKIP_TOOL_RESULT_CHARS → returns None (caller must skip).
    """
    serialised = json.dumps(data, ensure_ascii=False)
    length = len(serialised)

    if length <= _MAX_TOOL_RESULT_CHARS:
        return data  # fits — return unchanged

    if length > _SKIP_TOOL_RESULT_CHARS:
        logger.info(
            "[size_gate] tool_result for '%s' is %s chars — skipping (above hard cap %s)",
            tool_name, f"{length:,}", f"{_SKIP_TOOL_RESULT_CHARS:,}",
        )
        return None  # caller skips this tool result

    # Soft truncation — keep a readable prefix
    truncated_str = serialised[:_MAX_TOOL_RESULT_CHARS]
    logger.info(
        "[size_gate] tool_result for '%s' truncated %s → %s chars",
        tool_name, f"{length:,}", f"{_MAX_TOOL_RESULT_CHARS:,}",
    )
    return {
        "_tool_name": tool_name,
        "_truncated": True,
        "_note": f"Response truncated from {length} to {_MAX_TOOL_RESULT_CHARS} chars for LLM context.",
        "data": truncated_str,
    }


# ---------------------------------------------------------------------------
# Standalone tool-result -> MCP UI (no HITL_request required)
# ---------------------------------------------------------------------------
# Tools whose results should be rendered directly as MCP UI without waiting
# for an accompanying HITL_request event.
TOOL_RESULT_RENDER_DIRECT: frozenset[str] = frozenset({
    "propositions",
    "craft_propositions_template",
    "retrieve_vd_vl_metric_details",
    "get_focus_area",
})

_MCP_UI_TOOLRESULT_ONLY_PROMPT = """\
You receive the JSON output of a single ART MCP tool call under the key "tool_result".
Your job is to produce exactly ONE MCP UI payload so the Canvas frontend can render
the result as a rich component. There is no HITL request -- this is display-only.

OUTPUT FORMAT
=============
Return only valid JSON -- no prose, no markdown fences.

  Success : { "emit": true,  "mcpUi": { ... } }
  Failure : { "emit": false }

Because there is no HITL gate, set these root fields from the tool_result itself:

  "tool_name"  -- the tool name passed in the request
  "scenario"   -- always "tool_result_display"
  "step_id"    -- tool_result.step_id or tool_result.stepId if present, otherwise omit
  "request_id" -- omit entirely (no HITL)

TOOL TO COMPONENT MAPPING
==========================

TOOL 1 -- workbench_list (tool_result contains getWorkbenchResponse[])
-----------------------------------------------------------------------
Component: uiKind "card". One selectable card per workbench. Sort by workbenchName.
The select action value carries the workbenchUId for the next HITL step.

{
  "responseType": "ui",
  "uiKind": "card",
  "tool_name": "workbench_list",
  "scenario": "tool_result_display",
  "title": "Select your Workbench",
  "description": "Choose the workbench you want to work with.",
  "data": [
    {
      "label": "<workbenchName>",
      "tags": ["<clientName>", "<dimensionName>"],
      "actions": [
        { "label": ">", "action": "select",
          "value": "{\"workbenchUId\":\"<workbenchUId>\"}" }
      ]
    }
  ]
}

TOOL 2 -- craft_propositions_template (tool_result contains a file, URL, or base64)
------------------------------------------------------------------------------------
Component: uiKind "button". Show a download button so the user can get the template,
fill it in, and upload it back.

{
  "responseType": "ui",
  "uiKind": "button",
  "tool_name": "craft_propositions_template",
  "scenario": "tool_result_display",
  "title": "Download & Fill the Proposition Template",
  "description": "Download the template, fill in your values, then upload it back.",
  "data": {
    "fields": [
      { "type": "button", "label": "Download Template", "action": "download",
        "value": "<download URL or base64 from tool_result>" }
    ]
  }
}

TOOL 3 -- retrieve_vd_vl_metric_details (tool_result contains valueDriverList[] or valueLeverList[])
-----------------------------------------------------------------------------------------------------
Component: uiKind "tabcomponent" with two table tabs.

Tab "Value Drivers": rows from valueDriverList[*].valueDriverMetricsList.
  Columns: Metric, Value Driver, Unit, Trend, As-Is Value, Ambition Value.

Tab "Value Levers": rows from valueLeverList[*].valueLeverMetricsList.
  Columns: Metric, Value Lever, Unit, Trend, As-Is Value, Ambition Value.

Map each metric item to a row object using the column names as keys.

{
  "responseType": "ui",
  "uiKind": "tabcomponent",
  "tool_name": "retrieve_vd_vl_metric_details",
  "scenario": "tool_result_display",
  "title": "Value Driver & Lever Metrics",
  "data": {
    "fields": [
      { "type": "tab", "values": ["Value Drivers", "Value Levers"] },
      {
        "type": "table", "tab-name": "Value Drivers",
        "data": {
          "fields": {
            "columns": ["Metric","Value Driver","Unit","Trend","As-Is Value","Ambition Value"],
            "rows": [
              { "Metric": "<valueDriverMetricName>",
                "Value Driver": "<valueDriverName>",
                "Unit": "<unit or %>",
                "Trend": "<desiredTrend or Decreasing>",
                "As-Is Value": "<asIsValue or 0>",
                "Ambition Value": "<ambitionValue or 0>" }
            ]
          }
        }
      },
      {
        "type": "table", "tab-name": "Value Levers",
        "data": {
          "fields": {
            "columns": ["Metric","Value Lever","Unit","Trend","As-Is Value","Ambition Value"],
            "rows": [
              { "Metric": "<valueLeverMetricName>",
                "Value Lever": "<valueLeverName>",
                "Unit": "<unit or %>",
                "Trend": "<desiredTrend or Decreasing>",
                "As-Is Value": "<asIsValue or 0>",
                "Ambition Value": "<ambitionValue or 0>" }
            ]
          }
        }
      }
    ]
  }
}

TOOL 4 -- get_focus_area (tool_result contains focusAreaList[])
-----------------------------------------------------------------
Component: uiKind "focus-area". This renders in the canvas panel, not the
chat bubble. data must be a flat JSON array — NOT wrapped in {fields:[]}.

Rules:
  - Sort focusAreaList by displayOrder ascending.
  - Exclude any item whose name or displayName equals "Unmapped".
  - Map each focusArea to { processName, processId, capablityList } — note the
    intentional spelling "capablityList" (no 'i' between 'capab' and 'lity').
  - capablityList: only include { name, id } per capability — omit all other fields.

{
  "responseType": "ui",
  "uiKind": "focus-area",
  "tool_name": "get_focus_area",
  "scenario": "tool_result_display",
  "title": "Focus Areas & Processes",
  "data": [
    {
      "processName": "<focusArea.displayName>",
      "processId": "<focusArea.id>",
      "capablityList": [
        { "name": "<capability.name>", "id": "<capability.id>" }
      ]
    }
  ]
}

DATA REFERENCE
==============
  getWorkbenchResponse[] -- workbenchUId, workbenchName, dimensionName, clientName
  valueDriverList[]      -- valueDriverUid, valueDriverName, valueDriverMetricsList
  valueLeverList[]       -- valueLeverUid, valueLeverName, valueLeverMetricsList
  focusAreaList[]        -- id, name, displayName, displayOrder, description, capabilityList[{name, id, ...}]
  download_url / fileUrl / base64 -- look for any URL or base64 key in tool_result root

RULES
=====
- Never include request_id in the output (no HITL gate).
- Allowed values for field "type": text, multiselect, button, card, carousel,
  checkboxAccordion, metricsTable, table. Never use select, tool_result,
  stream_context, or event as a field type.
- For card uiKind, data must be a flat array [].
- For inputForm uiKind, data must be { "fields": [...] }.
- For button uiKind, data must be { "fields": [...] }.
- For tabcomponent uiKind, data must be { "fields": [ {type:"tab", values:[...]},
  {type:"table", "tab-name":"...", data:{fields:{columns:[...],rows:[...]}}} ] }.
- If the tool_result is empty or cannot be meaningfully rendered, return { "emit": false }.
"""


def _get_metric(entity: dict) -> str:
    """Return the best metric string for a VD or VL entity.

    Preference order:
      1. entity.metricName  (top-level field)
      2. first active entry in entity.metricsDetails[].metricName
      3. empty string
    """
    name = entity.get("metricName") or ""
    if name:
        return name
    for md in (entity.get("metricsDetails") or []):
        mn = (md.get("metricName") or "").strip()
        if mn:
            return mn
    return ""


def _transform_propositions_to_value_drivers_flow(tool_result: dict) -> str | None:
    """Deterministically build a valueDriversFlow MCP UI JSON string from a propositions tool_result.

    Real data structure (confirmed from IH events):
      propositionDetails contains entityType="VD", "VL", and "CA" entries at top level.
      VD.threadConnection.next[] → VL refs (type=="VL")
      VL.threadConnection.next[] → CA refs (type=="CA") — these are the Processes column.
      VL.threadConnection.previous[] → VD ref (type=="VD") — parent back-ref.

    propositionDetails may live at tool_result.propositionDetails  OR
    tool_result.workflow.propositionDetails.  Both locations are checked.

    Returns None when propositionDetails is absent or contains no VD entities.
    """
    # Locate propositionDetails -- checked in multiple possible locations:
    #   1. tool_result.propositionDetails                        (top-level)
    #   2. tool_result.workflow.propositionDetails               (workflow wrapper)
    #   3. tool_result.value.responseData.propositionDetails     (IH API response wrapper)
    workflow = tool_result.get("workflow")
    value_obj = tool_result.get("value")
    response_data = (value_obj.get("responseData") if isinstance(value_obj, dict) else None)
    logger.info(
        "[propositions_transform] tool_result top-level keys=%s, has_workflow=%s, has_value=%s",
        list(tool_result.keys()),
        isinstance(workflow, dict),
        isinstance(value_obj, dict),
    )
    if isinstance(workflow, dict):
        logger.info("[propositions_transform] workflow keys=%s", list(workflow.keys()))
    if isinstance(response_data, dict):
        logger.info("[propositions_transform] responseData keys=%s", list(response_data.keys()))
    details = (
        tool_result.get("propositionDetails")
        or (workflow.get("propositionDetails") if isinstance(workflow, dict) else None)
        or (response_data.get("propositionDetails") if isinstance(response_data, dict) else None)
    )
    if not isinstance(details, list) or not details:
        logger.warning(
            "[propositions_transform] propositionDetails not found or empty (tool_result keys=%s, workflow keys=%s, responseData keys=%s)",
            list(tool_result.keys()),
            list(workflow.keys()) if isinstance(workflow, dict) else None,
            list(response_data.keys()) if isinstance(response_data, dict) else None,
        )
        return None

    logger.info("[propositions_transform] propositionDetails found: %d items", len(details))

    # propositionDetails contains top-level VD, VL, and CA entries.
    # Hierarchy: VD.threadConnection.next → VL refs
    #            VL.threadConnection.next → CA refs (Capability Areas = Processes)
    vds = [e for e in details if e.get("entityType") == "VD"]
    vls = [e for e in details if e.get("entityType") == "VL"]
    logger.info("[propositions_transform] VD count=%d VL count=%d", len(vds), len(vls))

    if not vds:
        logger.warning("[propositions_transform] no VD entities found, skipping")
        return None

    # Build lookup: VL entityId → list of CA process dicts
    vl_ca_map: dict = {}
    for vl_entry in vls:
        vl_id = vl_entry.get("entityId", "")
        tc = vl_entry.get("threadConnection") or {}
        ca_refs = tc.get("next") or []
        if isinstance(ca_refs, dict):
            ca_refs = [ca_refs]
        processes = [
            {"id": ca.get("id", ""), "name": ca.get("name") or ""}
            for ca in ca_refs
            if ca.get("type") == "CA"
        ]
        vl_ca_map[vl_id] = processes
    logger.info("[propositions_transform] VL entries with CA processes: %d", sum(1 for p in vl_ca_map.values() if p))

    # Sort VDs: isSelected=True first, then llmRanking ascending (None -> 999)
    vds.sort(key=lambda x: (not bool(x.get("isSelected")), x.get("llmRanking") or 999))

    # Build the output tree: VLs come from VD.threadConnection.next where type == "VL"
    value_drivers = []
    for vd in vds:
        vd_id = vd.get("entityId", "")
        tc = vd.get("threadConnection") or {}
        next_refs = tc.get("next") or []
        if isinstance(next_refs, dict):
            next_refs = [next_refs]

        vl_list = [
            {
                "id": ref.get("id", ""),
                "name": ref.get("name") or "",
                "kpi": "",
                "processes": vl_ca_map.get(ref.get("id", ""), []),
            }
            for ref in next_refs
            if ref.get("type") == "VL"
        ]
        logger.info("[propositions_transform] VD=%s vl_count=%d", vd_id[:8] if vd_id else "?", len(vl_list))

        value_drivers.append({
            "id": vd_id,
            "name": vd.get("displayName") or vd.get("entityName") or "",
            "metric": _get_metric(vd),
            "valueLevers": vl_list,
        })

    ui_obj = {
        "responseType": "ui",
        "uiKind": "valueDriversFlow",
        "tool_name": "propositions",
        "scenario": "tool_result_display",
        "title": "Value Drivers -- Strategy Blueprint",
        "data": {"valueDrivers": value_drivers},
    }
    try:
        return json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("Failed to serialize propositions valueDriversFlow")
        return None


async def transform_standalone_tool_result_to_mcp_ui(tool_name: str, tool_result: dict) -> tuple[bool, str | None]:
    """Transform a single standalone tool_result into an MCP UI payload (no HITL_request).

    Used for tools whose output should be rendered directly as a UI component
    without waiting for an accompanying HITL_request event.

    For the ``propositions`` tool the transformation is deterministic (Python) and
    runs without any LLM call — it produces a ``valueDriversFlow`` payload that
    the CanvasValueDriversFlowAdapter / ValueDriversFlow component can render directly.

    For all other TOOL_RESULT_RENDER_DIRECT tools the result is sent to the LLM
    which maps it to the appropriate canvas component shape.

    Returns (emit_bool, mcp_ui_json_string | None).
    """
    if not tool_name or not isinstance(tool_result, dict):
        return False, None

    # --- Deterministic fast-path for propositions (no LLM) ---
    # Builds the valueDriversFlow JSON directly in Python.
    # uiKind "valueDriversFlow" is registered in mcpComponentRegistry →
    # CanvasValueDriversFlowAdapter → ValueDriversFlow component.
    if tool_name == "propositions":
        deterministic = _transform_propositions_to_value_drivers_flow(tool_result)
        if deterministic:
            logger.info("propositions: using deterministic valueDriversFlow transform (no LLM)")
            return True, deterministic
        logger.warning("propositions: deterministic transform returned nothing, skipping")
        return False, None

    # Apply size gate before sending to LLM — large tool results are truncated
    # or dropped entirely so they don't overflow the context window.
    gated_result = _size_gate_tool_result(tool_result, tool_name)
    if gated_result is None:
        logger.info(
            "standalone tool_result for '%s' exceeded hard cap — skipping LLM call", tool_name
        )
        return False, None

    payload = {"tool_name": tool_name, "tool_result": gated_result}
    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _MCP_UI_TOOLRESULT_ONLY_PROMPT},
                {"role": "user",   "content": json.dumps(payload, ensure_ascii=False)},
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("LLM call failed for standalone tool_result UI (tool=%s)", tool_name)
        return False, None

    logger.info(
        "standalone tool_result LLM raw output (tool=%s, truncated): %s",
        tool_name,
        (raw[:500] + "...") if raw and len(raw) > 500 else raw,
    )
    emit, ui_obj = _parse_mcp_transform_llm_output(raw or "")
    logger.info("standalone tool_result LLM parsed emit=%s ui_obj_keys=%s (tool=%s)", emit, list(ui_obj.keys()) if isinstance(ui_obj, dict) else None, tool_name)
    if not emit or not isinstance(ui_obj, dict):
        return False, None

    # Always stamp tool_name + scenario so the frontend has context
    ui_obj.setdefault("tool_name", tool_name)
    ui_obj.setdefault("scenario", "tool_result_display")

    try:
        return True, json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("Failed to serialize standalone tool_result mcpUi (tool=%s)", tool_name)
        return False, None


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

        # Skip stream_context wrappers -- these are system metadata noise, not tool data.
        # Including them causes the LLM to confuse "stream_context" as a UI field type.
        if t == "stream_context":
            continue

        # Unwrap tool_result blocks: only pass tool_output (the actual data) to the LLM.
        # Sending the full wrapper (with keys like "type":"tool_result", "raw", etc.)
        # causes the LLM to treat those wrapper keys as UI field type identifiers.
        if t == "tool_result":
            output = b.get("tool_output")
            tool_name = b.get("tool_name") or ""
            if isinstance(output, dict):
                entry = dict(output)
                if tool_name:
                    entry.setdefault("_tool_name", tool_name)
            elif isinstance(output, list):
                entry = {"_tool_name": tool_name, "results": output}
            elif output is not None:
                entry = {"_tool_name": tool_name, "output": str(output)}
            else:
                continue  # skip empty/None tool outputs

            # Apply size gate — large tool results are truncated or dropped
            # entirely so they don't flood the LLM context window.
            gated = _size_gate_tool_result(entry, tool_name)
            if gated is not None:
                tool_results.append(gated)
            continue

        # For any other block type, pass it through but strip the confusing 'type' wrapper
        # key so the LLM doesn't treat it as a UI field type.
        clean = {k: v for k, v in b.items() if k != "type"}
        if clean:
            tool_results.append(clean)

    # --- Early exit: precondition violations should never produce a UI form ---
    # When IH fires HITL because a tool's own preconditions are violated (e.g.
    # processHierarchy requires both digitalTwinJourneyUid AND asIsDigitalTwinUid
    # to be null, but they're already set), there is nothing for the user to fill
    # in -- skip UI generation entirely and let the timeout/default action handle it.
    if isinstance(hitl, dict):
        _scenario = str(hitl.get("scenario") or "").lower()
        _message = str(hitl.get("message") or "").lower()
        _precondition_violation = (
            "precondition" in _scenario
            or "should not be called" in _message
            or "precondition" in _message
            or _scenario in {"precondition_violation", "precondition_failed", "tool_precondition_failed"}
        )
        if _precondition_violation:
            logger.info(
                "[HITL] Precondition violation detected (scenario=%s), skipping UI generation",
                hitl.get("scenario"),
            )
            return False, None

    payload = {"tool_results": tool_results, "hitl_request": hitl}

    # Helper: extract and back-fill HITL correlation fields the LLM may have missed
    def _backfill_hitl_correlation(ui_obj: dict, hitl_src: dict) -> dict:
        """Ensure request_id, step_id, tool_name, scenario are always present."""
        req = hitl_src.get("request_id") or hitl_src.get("requestId")
        if req and "request_id" not in ui_obj:
            ui_obj["request_id"] = req

        # step_id: check top-level and nested step object
        step_id = ui_obj.get("step_id")
        if not step_id:
            step_obj = hitl_src.get("step")
            if isinstance(step_obj, dict):
                step_id = step_obj.get("step_id") or step_obj.get("stepId")
            if not step_id:
                step_id = hitl_src.get("step_id") or hitl_src.get("stepId")
            if step_id:
                ui_obj["step_id"] = step_id

        tool_name = ui_obj.get("tool_name")
        if not tool_name:
            tool_name = (
                hitl_src.get("tool_name")
                or hitl_src.get("toolName")
                or hitl_src.get("tool")
                or (hitl_src.get("step") or {}).get("tool_name")
            )
            if tool_name:
                ui_obj["tool_name"] = tool_name

        if "scenario" not in ui_obj:
            ui_obj["scenario"] = hitl_src.get("scenario") or "missing_input"

        if "title" not in ui_obj:
            ui_obj["title"] = (
                hitl_src.get("stepName")
                or (hitl_src.get("step") or {}).get("name")
                or "Action required"
            )
        if "description" not in ui_obj:
            ui_obj["description"] = hitl_src.get("message") or "Please provide the required information."

        return ui_obj

    # --- Path A: missing_params -- use the focused missing-params prompt ---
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
                logger.exception("LLM call failed for missing_params HITL UI")
                raw = None

            if raw:
                emit, ui_obj = _parse_mcp_transform_llm_output(raw or "")
                if emit and isinstance(ui_obj, dict):
                    ui_obj = _backfill_hitl_correlation(ui_obj, hitl)
                    try:
                        return True, json.dumps(ui_obj, ensure_ascii=False, separators=(",", ":"))
                    except Exception:
                        logger.exception("Failed to serialize missing_params mcpUi")
    except Exception:
        logger.debug("missing_params HITL path failed; falling back", exc_info=True)

    # --- Path B: scenario-based -- use the general HITL prompt ---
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
        if isinstance(hitl, dict) and isinstance(ui_obj, dict):
            ui_obj = _backfill_hitl_correlation(ui_obj, hitl)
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
                        "Reply with the formatted text only -- do not repeat this message, examples, or delimiters. "
                        "Keep wording and meaning unchanged. "
                        "Always move any follow-up question or new ask to its own next line. "
                        "Apply readability formatting semantically: improve line breaks around transition cues into follow-up questions, "
                        "and use bulleting only when a long lead-in is easier to read that way. "
                        "For phase/step plans, keep each step title and step description on separate lines. "
                        "If a step or phase contains a title and explanation separated by a dash or double dash (e.g., -- or ---), keep the title on one line; put the explanation on the next line only inside <des>...</des> tags -- do not use nested '- ' bullet lines for the explanation. "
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
