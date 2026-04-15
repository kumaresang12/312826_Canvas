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
    "If you emit UI, respond with exactly: {\"emit\":true,\"mcpUi\":{...}}. No markdown fences. No extra keys outside emit/mcpUi. "

    "=== COMPONENT SHAPES ==="

    "BUTTON (Generate PPT / PowerPoint confirmation only): "
    "{\"responseType\":\"ui\",\"uiKind\":\"button\","
    "\"data\":{\"fields\":["
    "{\"type\":\"button\",\"label\":\"Generate ppt\",\"action\":\"invokeTool\",\"tool-name\":\"generate-ppt\",\"value\":\"Generate ppt\"},"
    "{\"type\":\"button\",\"label\":\"No, Thanks\",\"action\":\"refresh\",\"value\":\"No, Thanks\"}"
    "]}}. "
    "Always include \"tool-name\" on invokeTool buttons. "

    "INPUT FORM (interactive question/answer forms): "
    "{\"responseType\":\"ui\",\"uiKind\":\"inputForm\",\"title\":string,\"data\":{\"fields\":array}}. "
    "Allowed field types inside data.fields: "
    "  \"text\" — {\"type\":\"text\",\"label\":string,\"name\":string,\"placeholder\":string,\"required\":bool} "
    "  \"multiselect\" — {\"type\":\"multiselect\",\"label\":string,\"name\":string,\"required\":bool,\"options\":[\"A\",\"B\",...]} "
    "    OR with data array: {\"type\":\"multiselect\",\"label\":string,\"data\":[{\"value\":string,\"label\":string},...]} "
    "  \"carousel\" — {\"type\":\"carousel\",\"label\":string,\"carouselSlides\":[{\"label\":string,\"children\":[{\"category\":string,\"items\":[string,...]},...]},...]} "
    "  \"metricsTable\" — {\"type\":\"metricsTable\",\"label\":string,\"name\":string,\"metricsRows\":[{\"metric\":string,\"valueDriver\":string,\"unitOptions\":[string,...],\"unit\":string,\"trendOptions\":[string,...],\"trend\":string,\"asIfValue\":number,\"ambitionValue\":number},...]} "
    "Map each question/options block to a multiselect. If freeTextLabel is non-empty after trim, add a text field after that block. "
    "If any text field is for client/organisation/company name, put it FIRST in data.fields. "
    "Do not add sample company names in labels. "
    "Inside inputForm: do not add standalone button rows to data.fields. "
    "Always append: {\"type\":\"text\",\"label\":\"Additional Details\",\"placeholder\":\"Add any other additional details\",\"required\":false}. "

    "DASHBOARD (reinvention summary with ambition + value drivers + value levers): "
    "{\"responseType\":\"ui\",\"uiKind\":\"dashboard\",\"title\":string,"
    "\"data\":{\"ambition\":{\"description\":string},"
    "\"valueDrivers\":[{\"title\":string,\"description\":string,\"metrics\":{\"current\":number,\"target\":number,\"unit\":string}}],"
    "\"valueLevers\":[{\"title\":string,\"description\":string,\"metrics\":{\"current\":string,\"change\":string,\"target\":string}}]}}. "

    "PRIORITY ORDER: (1) Generate PPT confirmation → button. "
    "(2) Interactive question/answer form → inputForm. "
    "(3) Reinvention summary data with VD/VL metrics → dashboard. "
    "(4) Everything else not matching above → {\"emit\":false}. "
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


##############################################################################
# HITL MCP UI Prompts — Generic app_ui schema for all HITL scenarios
#
# The Canvas platform's MCP component library supports these field types:
#   text       – single-line text input
#   select     – single-option dropdown; options: [{label, value}]
#   multiselect – multi-checkbox list; options: ["A","B","C"] (plain strings)
#   button     – action buttons (used standalone for approval/skip flows)
#
# Every emitted mcpUi object MUST include these HITL correlation fields
# so the frontend can POST the response to the correct IH endpoint:
#   request_id  – from hitl_request.request_id
#   step_id     – from hitl_request.step_id or hitl_request.step.step_id
#   tool_name   – from hitl_request.tool_name
#   scenario    – from hitl_request.scenario (default "missing_input")
#
# All responses MUST be wrapped: {"emit": true, "mcpUi": {...}}
# or on failure:                 {"emit": false}
# No markdown, no extra prose, no code fences — pure JSON only.
##############################################################################

_MCP_UI_HITL_MISSING_PARAMS_PROMPT = """\
You receive a JSON payload with two keys:
  "tool_results" – array of objects returned by previous MCP tools in the chain
  "hitl_request" – object representing a Human-in-the-Loop gate from Integration Hub

Your job: produce exactly ONE MCP UI payload so the Canvas frontend can render the right
component and the user can supply the missing values. The tool_results contain the data
that populates the UI (e.g. a workbench list populates CARD buttons).

═══ OUTPUT FORMAT ═══════════════════════════════════════════════════════════════
Return ONLY valid JSON — no prose, no markdown fences:

  Success: {"emit": true, "mcpUi": { <mcpUi object> }}
  Failure: {"emit": false}

═══ CORRELATION FIELDS (REQUIRED IN EVERY mcpUi ROOT) ══════════════════════════
Every emitted mcpUi MUST include these at the root level so the frontend can POST
the user response to the correct /v1/hitl/response endpoint:

  "request_id" – hitl_request.request_id
  "step_id"    – hitl_request.step_id OR hitl_request.step.step_id
  "tool_name"  – hitl_request.tool_name
  "scenario"   – hitl_request.scenario (default "missing_input")
  "title"      – friendly title (from step name or tool context)
  "description"– instruction text from hitl_request.message

═══ ART MCP DATA PATTERNS → COMPONENT SELECTION ════════════════════════════════

──────────────────────────────────────────────────────────────────────────────────
A. WORKBENCH LIST  (tool_results[*].getWorkbenchResponse is a non-empty array)
──────────────────────────────────────────────────────────────────────────────────
Use uiKind "card". Each workbench becomes one card. Sort by workbenchName.

{
  "responseType": "ui",
  "uiKind": "card",
  "title": "Select your Workbench",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": [
    {
      "label": "<workbenchName>",
      "tags": ["<clientName>", "<dimensionName>"],
      "actions": [
        {
          "label": "→",
          "action": "select",
          "value": "{\"workbenchUId\":\"<workbenchUId>\"}"
        }
      ]
    }
  ]
}

──────────────────────────────────────────────────────────────────────────────────
B. PROPOSITION DETAILS  (tool_results[*].propositionDetails is an array)
──────────────────────────────────────────────────────────────────────────────────
Use uiKind "inputForm" + multiselect field(s).
Items where isSelected=true appear first; sort remaining by llmRanking ascending.
Use ONE multiselect for VD (entityType="VD") and ONE for VL (entityType="VL").
Options are plain strings (displayName or entityName).

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Confirm Value Drivers & Value Levers",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "multiselect",
        "name": <exact missing_param.name for VD — IH tool argument key>,
        "label": "Value Drivers",
        "required": false,
        "options": ["<VD displayName>", ...]
      },
      {
        "type": "multiselect",
        "name": <exact missing_param.name for VL — IH tool argument key>,
        "label": "Value Levers",
        "required": false,
        "options": ["<VL displayName>", ...]
      }
    ]
  }
}
(Omit the VL field if no VL items are present, and vice-versa.)

──────────────────────────────────────────────────────────────────────────────────
C. FOCUS AREA LIST  (tool_results[*].focusAreaList is an array)
──────────────────────────────────────────────────────────────────────────────────
Use uiKind "inputForm" + multiselect. Exclude items where name/displayName is "Unmapped".

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Select Focus Areas to Reinvent",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "multiselect",
        "name": <exact missing_param.name>,
        "label": "Focus Areas",
        "required": true,
        "options": ["<focus area displayName>", ...]
      }
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
D. VALUE DRIVER / LEVER METRICS  (tool_results[*].valueDriverList or valueLeverList)
──────────────────────────────────────────────────────────────────────────────────
Use uiKind "inputForm" + ONE metricsTable field.
Collect all metrics from valueDriverList[*].valueDriverMetricsList and
valueLeverList[*].valueLeverMetricsList. Each becomes one row.
Use asIsValue and ambitionValue from the data (null → 0). Include unit and trend info.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Set Value Driver Metrics",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "metricsTable",
        "label": "Value Driver Metrics",
        "name": <exact missing_param.name — IH tool argument key>,
        "metricsRows": [
          {
            "metric": "<valueDriverMetricName or valueLeverMetricName>",
            "valueDriver": "<parent valueDriverName or valueLeverName>",
            "unitOptions": ["<unit1>", "<unit2>"],
            "unit": "<default unit or first option>",
            "trendOptions": ["Increasing", "Decreasing", "Stable"],
            "trend": "<desiredTrend or 'Decreasing'>",
            "asIfValue": <asIsValue or 0>,
            "ambitionValue": <ambitionValue or 0>
          }
        ]
      }
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
E. FILE DATA  (missing_param.name contains "file" or description mentions "base64")
──────────────────────────────────────────────────────────────────────────────────
Use uiKind "inputForm" + text fields for file content.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Upload File",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "text",
        "name": <exact missing_param.name>,
        "label": "File Data (Base64 UTF-8 Encoded)",
        "placeholder": "Paste the file contents as a Base64 UTF-8 encoded string",
        "required": true
      },
      {
        "type": "text",
        "name": "file_name",
        "label": "File Name",
        "required": false,
        "placeholder": "e.g. value_drivers_template.xlsx"
      }
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
F. FREE-FORM / CONVERSATIONAL  (no structured candidate list in tool_results)
──────────────────────────────────────────────────────────────────────────────────
Use uiKind "inputForm" + one text field per entry in hitl_request.missing_params.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": <friendly title from tool_name / step context>,
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "text",
        "name": <exact missing_param.name>,
        "label": <human-friendly label>,
        "placeholder": <hint from missing_param.description or reason>,
        "required": true
      }
    ]
  }
}

═══ RULES ═══════════════════════════════════════════════════════════════════════
- Match patterns A–F above by inspecting tool_results structure first.
- field "name" MUST equal missing_param.name exactly — it is the IH tool argument key.
- Always include request_id, step_id, tool_name, scenario in every mcpUi root.
- Never add extra keys, prose, or fences outside the JSON.
- If you cannot produce a sensible UI, return {"emit": false}.
- IMPORTANT — field "type" MUST be one of:
    "text", "multiselect", "button", "card", "carousel", "checkboxAccordion", "metricsTable"
  NEVER use "tool_result", "stream_context", "event", or "select" as a field type.
- If hitl_request.scenario is "precondition_violation" or the message says the
  tool "should not be called", return {"emit": false} immediately.
- NEVER omit the "data" key from inputForm — it must always be { "fields": [...] }.
"""


_MCP_UI_TOOLRESULT_HITL_PROMPT = """\
You receive a JSON payload with two keys:
  "tool_results" – array of objects returned by previous MCP tools in the chain
  "hitl_request" – object representing a Human-in-the-Loop gate from Integration Hub

Your job: choose the best MCP UI component based on the scenario AND the shape of
tool_results, then produce a single UI payload the Canvas frontend can render.

The frontend POSTs the user's response to /v1/hitl/response, so EVERY mcpUi MUST
include these correlation fields at the root:
  "request_id" – hitl_request.request_id
  "step_id"    – hitl_request.step_id OR hitl_request.step.step_id
  "tool_name"  – hitl_request.tool_name
  "scenario"   – hitl_request.scenario

═══ OUTPUT FORMAT ═══════════════════════════════════════════════════════════════
Return ONLY valid JSON — no prose, no markdown fences:

  Success: {"emit": true, "mcpUi": { <mcpUi object> }}
  Failure: {"emit": false}

═══ SCENARIO → COMPONENT MAPPING ════════════════════════════════════════════════

──────────────────────────────────────────────────────────────────────────────────
1. approval / tool_failure / execution_awaiting_approval
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "button".
  data.fields is an array of button objects.

{
  "responseType": "ui",
  "uiKind": "button",
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": <...>,
  "data": {
    "fields": [
      {"type": "button", "label": "Approve", "action": "view",    "value": "approved"},
      {"type": "button", "label": "Reject",  "action": "refresh", "value": "rejected"},
      {"type": "button", "label": "Skip",    "action": "refresh", "value": "skip"}
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
2. list_selection / execution_awaiting_selection
──────────────────────────────────────────────────────────────────────────────────
Inspect tool_results to choose the right component:

  a) If tool_results contain getWorkbenchResponse[] → uiKind "card" (same as pattern 5 below).

  b) If tool_results contain propositionDetails[] → uiKind "inputForm" + multiselect(s)
     (same as pattern 6 below).

  c) Otherwise → uiKind "inputForm" + multiselect built from whatever list exists.
     {
       "responseType": "ui", "uiKind": "inputForm",
       "title": <friendly title>, "description": <hitl_request.message>,
       "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "list_selection",
       "data": {
         "fields": [
           {
             "type": "multiselect",
             "name": "selection",
             "label": <label derived from context>,
             "required": true,
             "options": ["<item 1>", "<item 2>", ...]
           }
         ]
       }
     }

──────────────────────────────────────────────────────────────────────────────────
3. conversational
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "inputForm" + single text field.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": <hitl_request.stepName or "Response Required">,
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "conversational",
  "data": {
    "fields": [
      {
        "type": "text",
        "name": "user_message",
        "label": "Your response",
        "placeholder": "Type your response here…",
        "required": true
      }
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
4. file_upload  (OR missing_input where param name/description mentions file/base64)
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "inputForm" + text fields for file content.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Upload File",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "file_upload",
  "data": {
    "fields": [
      {
        "type": "text",
        "name": "file_data",
        "label": "File Data (Base64 UTF-8 Encoded)",
        "placeholder": "Paste the file contents as a Base64 UTF-8 encoded string",
        "required": true
      },
      {
        "type": "text",
        "name": "file_name",
        "label": "File Name",
        "required": false,
        "placeholder": "e.g. value_drivers_template.xlsx"
      },
      {
        "type": "text",
        "name": "comment",
        "label": "Notes",
        "required": false,
        "placeholder": "Any notes about the uploaded file…"
      }
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
5. missing_input — workbench selection
   (tool_results contain getWorkbenchResponse[])
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "card". Each workbench becomes one card. Sort by workbenchName.

{
  "responseType": "ui",
  "uiKind": "card",
  "title": "Select your Workbench",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": [
    {
      "label": "<workbenchName>",
      "tags": ["<clientName>", "<dimensionName>"],
      "actions": [
        {
          "label": "→",
          "action": "select",
          "value": "{\"workbenchUId\":\"<workbenchUId>\"}"
        }
      ]
    }
  ]
}

──────────────────────────────────────────────────────────────────────────────────
6. missing_input — Value Driver / Value Lever confirmation
   (tool_results contain propositionDetails[])
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "inputForm" + multiselect(s).
  Pre-selected items (isSelected=true) first, then by llmRanking ascending.
  Separate multiselect for entityType="VD" and entityType="VL".

  ALSO: if each VD item contains nested valueLevers / processes (hierarchy),
  add a carousel field after the multiselects to visualise the hierarchy:

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Confirm Value Drivers & Value Levers",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "multiselect",
        "name": "value_drivers",
        "label": "Value Drivers",
        "required": false,
        "options": ["<VD displayName>", ...]
      },
      {
        "type": "multiselect",
        "name": "value_levers",
        "label": "Value Levers",
        "required": false,
        "options": ["<VL displayName>", ...]
      },
      {
        "type": "carousel",
        "label": "Value Drivers & Value Levers",
        "name": "vd_vl_carousel",
        "carouselSlides": [
          {
            "label": "<VD displayName>",
            "children": [
              {
                "category": "Value Levers",
                "items": ["<VL name 1>", "<VL name 2>"]
              },
              {
                "category": "Processes",
                "items": ["<process name 1>", "<process name 2>"]
              }
            ]
          }
        ]
      }
    ]
  }
}
(Omit the carousel field when no hierarchy data is available. Omit VL multiselect when no VL items.)

──────────────────────────────────────────────────────────────────────────────────
7. missing_input — Focus Area selection  (tool_results contain focusAreaList[])
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "inputForm" + multiselect. Exclude items where name/displayName is "Unmapped".

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Select Focus Areas to Reinvent",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
  "data": {
    "fields": [
      {
        "type": "multiselect",
        "name": "focus_areas",
        "label": "Focus Areas",
        "required": true,
        "options": ["<focus area displayName>", ...]
      }
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
8. missing_input — Metric values entry
   (tool_results contain valueDriverList[] or valueLeverList[])
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "inputForm" + ONE metricsTable field containing all metrics.
  Collect metrics from valueDriverList[*].valueDriverMetricsList and
  valueLeverList[*].valueLeverMetricsList. Use asIsValue (null → 0) and ambitionValue.

{
  "responseType": "ui",
  "uiKind": "inputForm",
  "title": "Set Value Driver Metrics",
  "description": <hitl_request.message>,
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": "missing_input",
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
            "unit": "<default unit or '%'>",
            "trendOptions": ["Increasing", "Decreasing", "Stable"],
            "trend": "<desiredTrend or 'Decreasing'>",
            "asIfValue": <asIsValue as number, 0 if null>,
            "ambitionValue": <ambitionValue as number, 0 if null>
          }
        ]
      }
    ]
  }
}

──────────────────────────────────────────────────────────────────────────────────
9. Dashboard display  (tool_results contain data with ambition + valueDrivers + valueLevers)
──────────────────────────────────────────────────────────────────────────────────
→ uiKind "dashboard". Use this when tool_results carry the Reinvention summary data.

{
  "responseType": "ui",
  "uiKind": "dashboard",
  "title": "Reinvention Dashboard",
  "request_id": <...>, "step_id": <...>, "tool_name": <...>, "scenario": <...>,
  "data": {
    "ambition": {
      "description": "<ambition statement text>"
    },
    "valueDrivers": [
      {
        "title": "<valueDriverName>",
        "description": "<metric description>",
        "metrics": {
          "current": <asIsValue as number>,
          "target": <ambitionValue as number>,
          "unit": "<unit label>"
        }
      }
    ],
    "valueLevers": [
      {
        "title": "<valueLeverName>",
        "description": "<metric or KPI description>",
        "metrics": {
          "current": "<current value>",
          "change": "<change % if available>",
          "target": "<target value>"
        }
      }
    ]
  }
}

═══ ART MCP DATA PATTERNS — WHERE TO FIND DATA ══════════════════════════════════
Scan every object in tool_results for these keys (may be nested):

  getWorkbenchResponse[]   → workbenchUId, workbenchName, dimensionName, clientName
  propositionDetails[]     → entityId, entityName, displayName, entityType (VD/VL),
                              isSelected, llmRanking, children/valueLevers/processes
  focusAreaList[]          → id, name, displayName, description, capabilityList
  valueDriverList[]        → valueDriverUid, valueDriverName, valueDriverMetricsList
  valueLeverList[]         → valueLeverUid, valueLeverName, valueLeverMetricsList
  assessmentList[]         → name, processCode, status  (display context only)
  data.tobe.metrics[]      → metricName, metricValue, changePercentage

═══ RULES ═══════════════════════════════════════════════════════════════════════
- Always include request_id, step_id, tool_name, scenario at the mcpUi root.
- field "name" must be the exact IH tool argument key (not a display label).
- Prefer data-driven component selection (patterns above) over scenario name alone.
- NEVER use "select" as a field type inside data.fields — use "multiselect" or "card" instead.
- NEVER use "tool_result", "stream_context", or "event" as a field type.
- IMPORTANT — allowed field "type" values inside data.fields:
    "text", "multiselect", "button", "card", "carousel", "checkboxAccordion", "metricsTable"
- For button uiKind, ALWAYS use data: { "fields": [...] } shape, NOT a flat array.
- For card uiKind, ALWAYS use data: [ ... ] (flat array of card objects).
- For inputForm uiKind, ALWAYS use data: { "fields": [...] }.
- Do not add keys, prose, or fences outside the JSON.
- If the scenario cannot be determined or nothing useful renders, return {"emit": false}.
- If hitl_request.scenario is "precondition_violation" or the message says the
  tool "should not be called", return {"emit": false} immediately.
"""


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

        # Skip stream_context wrappers — these are system metadata noise, not tool data.
        # Including them causes the LLM to confuse "stream_context" as a UI field type.
        if t == "stream_context":
            continue

        # Unwrap tool_result blocks: only pass tool_output (the actual data) to the LLM.
        # Sending the full wrapper (with keys like "type":"tool_result", "raw", etc.)
        # causes the LLM to treat those wrapper keys as UI field type identifiers.
        if t == "tool_result":
            output = b.get("tool_output")
            tool_name = b.get("tool_name")
            if isinstance(output, dict):
                entry = dict(output)
                if tool_name:
                    entry.setdefault("_tool_name", tool_name)
                tool_results.append(entry)
            elif isinstance(output, list):
                tool_results.append({"_tool_name": tool_name, "results": output})
            elif output is not None:
                tool_results.append({"_tool_name": tool_name, "output": str(output)})
            # skip empty/None tool outputs
            continue

        # For any other block type, pass it through but strip the confusing 'type' wrapper
        # key so the LLM doesn't treat it as a UI field type.
        clean = {k: v for k, v in b.items() if k != "type"}
        if clean:
            tool_results.append(clean)

    # ── Early exit: precondition violations should never produce a UI form ────
    # When IH fires HITL because a tool's own preconditions are violated (e.g.
    # processHierarchy requires both digitalTwinJourneyUid AND asIsDigitalTwinUid
    # to be null, but they're already set), there is nothing for the user to fill
    # in — skip UI generation entirely and let the timeout/default action handle it.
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

    # ── Path A: missing_params — use the focused missing-params prompt ────────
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

    # ── Path B: scenario-based — use the general HITL prompt ─────────────────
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
