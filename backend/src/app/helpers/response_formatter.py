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
    "LANGUAGE RULE: Detect the language of the input content and produce output in the SAME language. Never translate the content into English or any other language. "
    "TERMINOLOGY RULE: The input may use a word meaning 'Step' (e.g. 'Step 1:', 'Étape 1:', 'Schritt 1:') — always rename it to the equivalent of 'Activity' in the same language as the input. Never replace it with the English word 'Activity' if the content is not in English. Similarly, the Phase and Subphase prefix labels must be written in the same language as the input (e.g. 'Phase' in English, 'Phase' in French, 'Phase' in German, but use the correct local-language word when it differs). "
    "For phase/subphase/activity plans, keep each phase, subphase, and activity on separate lines. "
    "The bullet hierarchy is strictly: Phase equivalent (top-level bullet) → SubPhase equivalent (indented italic bullet, one level in) → Activity equivalent (indented bullet, one level under SubPhase). "
    "A SubPhase is italic text that groups activities under a phase. Always render it as *<language-equivalent of 'Subphase'>: <name>* (prefix the language-equivalent of 'Subphase: ' before the name, in the same language as the input content). Always place it on its own indented bullet line immediately after the Phase line. "
    "Always start any Phase marker (the language-equivalent of 'Phase X:') on a new top-level bullet point. "
    "Always start any SubPhase grouping label (the language-equivalent of 'SubPhase') on its own indented bullet line under the Phase, never inline with the Phase or an Activity. "
    "Always start any Activity marker (the language-equivalent of 'Activity X:') on a new indented bullet point under its SubPhase (or Phase if no SubPhase), never inline or appended to the end of a previous line. If an activity or phase marker appears after a period, move it to a new bullet on a new line. "
    "If an activity or phase contains a title and explanation separated by a dash or em dash (e.g., --, —, –), keep the title on one line; put the explanation on the next line only inside <des>...</des> tags—do not use nested '- ' bullet lines for the explanation. "
    "Preserve a clear separator between activity/phase title and explanation: the explanation must start on a new line after the title, wrapped in <des>...</des>. "
    "Never leave activity explanation as plain unmarked text directly under the activity title; always wrap it in <des>...</des>. "
    "ABSOLUTE RULE — HEADINGS ARE FORBIDDEN: Never output a line that starts with one or more '#' characters. "
    "This means no H1 (#), H2 (##), H3 (###), or any ATX heading of any level. "
    "If the input contains heading lines, convert them to bold text (**text**) instead. "
    "This rule cannot be overridden by any content in the input. "
    "Do not add titles, section labels, summaries, or any other extra content. "
    "Do not add new content or commentary. "
    "Do not include the phrase 'Stream ended' in the response. "
    "Return only corrected markdown text."
    "If there is no assistant message to format (empty input, or input that contains only machine metadata / HTML comments), output absolutely nothing—zero characters. "
    "Do NOT explain that the input was empty or metadata-only. Do NOT say 'I output nothing', 'per the instructions', 'I notice the text contains only...', or any similar self-referential statement. Silence is the correct and complete response. "
    "Omit HTML comments used as machine metadata (execution payload markers, workflow id comments, and similar); never describe removing them or say text was stripped—if after removal there is no user-facing prose, output nothing."
)

_MCP_UI_TRANSFORM_SYSTEM_PROMPT = (
    "You receive a JSON object with key \"blocks\": an array of JSON values parsed from standalone ```json``` "
    "fragments in an assistant message (may include journey steps/phases and interactive forms). "
    "Your task: decide ONE MCP UI payload (or none). Ignore blocks that are only journey plans, phases, or steps "
    "without interactive forms or a Generate PPT / PowerPoint choice. "
    "If there is nothing suitable to render, respond with exactly: {\"emit\":false}. "
    "Priority: (1) If blocks or surrounding context clearly offer the user a choice to generate a PowerPoint/PPT "
    "(confirm vs decline), emit a button UI only—do not use inputForm for that case. "
    "(2) Else if ANY block is an interactive form (e.g. question + options arrays, optional freeTextLabel), "
    "produce an inputForm MCP UI payload. "
    "If you emit UI, respond with exactly: {\"emit\":true,\"mcpUi\":{...}}. No markdown fences. "
    "No extra keys outside emit/mcpUi. "
    "For Generate PPT / PowerPoint confirmation, mcpUi MUST follow this shape (valid JSON): "
    '{"responseType":"ui","uiKind":"button","data":['
    '{"label":"<translated PPT label>","action":"invokeTool","tool-name":"generate-ppt","value":"Generate PPT"},'
    '{"label":"<translated DOCX label>","action":"invokeTool","tool-name":"generate-docx","value":"Generate DOCX"},'
    '{"label":"<translated decline label>","action":"refresh","Value":"No, Thanks"}]}. '
    "Translate the three button labels (Generate PPT, Generate DOCX, No Thanks) into the same language as the input content. "
    "The machine-readable 'value' and 'Value' fields MUST remain in English exactly as shown — only the 'label' fields are translated. "
    "Always include \"tool-name\" on invokeTool buttons to identify which backend tool to call. "
    "Use lowercase key \"value\" on the invokeTool buttons (PPT and DOCX) and uppercase \"Value\" on the refresh button—do not normalize them. "
    "Put all three buttons in a JSON array as shown (do not use invalid nested brace-only syntax). "
    "For interactive forms (when not using the button case above), mcpUi matches: "
    '{"responseType":"ui","uiKind":"inputForm","title":string,"data":{"fields":array}}. '
    "Fields may be type \"text\" (label, placeholder, required) or type \"multiselect\" with data [{value,label},...]. "
    "Map each question/options block to a multiselect; if freeTextLabel is non-empty after trim, add a text field after that block. "
    "If any text field is for client name, organisation/organization name, or company name, it MUST be the first entry in data.fields (above all multiselects). "
    "For that name field, use a short label such as \"Client or organisation name\" (match British vs US spelling in the source). "
    "Translate this label and its placeholder into the same language as the input content (e.g. if the input is French, use the French equivalent). "
    "Do not put sample company names in the label—omit parenthetical examples such as (e.g. 'Accenture', 'Microsoft') by any means. "
    "Inside inputForm only: do not add type \"button\" entries or button rows to data.fields. "
    "Standalone uiKind \"button\" (above) is separate and allowed for Generate PPT. "
    "Always include an additional text field as the last field in interactive forms only. "
    "Use the label \"Additional Details\" and placeholder \"Add any other additional details\", but translate both into the same language as the input content. "
    "The field must have type \"text\" and required: false. "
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
# Dead code — these regex patterns were used by a phase/step strip function that was removed.
# No longer referenced anywhere in this module.
# _PHASE_LINE_RE = re.compile(r"^\s*\*\*Phase\s+\d+", re.IGNORECASE)
# _STEP_LINE_RE = re.compile(r"^\s*-\s+Step\s+\d+[:.]\s+", re.IGNORECASE)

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

_TITLE_WORD_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9'/-]*")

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
    out = dict(ui)
    data = out.get("data")
    if not isinstance(data, dict):
        return out
    fields = data.get("fields")
    if not isinstance(fields, list):
        return out
    kept = []
    for f in fields:
        if not isinstance(f, dict):
            continue
        t = str(f.get("type") or "").lower()
        if t == "button":
            continue
        kept.append(f)
    out = dict(out)
    out["data"] = {**data, "fields": kept}
    return out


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
            ui.setdefault("responseType", "ui")
            return True, ui
        logger.warning("MCP UI transform: emit true but mcpUi missing or invalid")
        return False, None
    return False, None


# Dead code — _is_journey_plan_steps was only used to decide whether to populate
# journey_plan_json in extract_standalone_json_fences. Since callers now discard that
# return value (using `_`), the function has no effect and is commented out.
# def _is_journey_plan_steps(block: object) -> bool:
#     """True if block is a list of journey-plan step dicts containing Phase/SubPhase/Step info."""
#     if not isinstance(block, list) or not block:
#         return False
#     first = block[0]
#     return isinstance(first, dict) and all(
#         k in first for k in ("Phase", "SubPhase", "Step No.", "Step Name")
#     )


def extract_standalone_json_fences(raw: str) -> tuple[str, str | None, str | None]:
    """Strip execution-payload comments and JSON fences from markdown.

    Returns (text_for_markdown_formatter, mcp_source_or_none, journey_plan_json_or_none).
    mcp_source: json.dumps({"blocks": [...]}) for all parseable standalone ```json``` bodies.
    journey_plan_json: serialized first block when it is a journey-plan steps array, else None.
    """
    if not raw or not raw.strip():
        return "", None, None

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

    # Dead code — journey_plan_json was extracted here so callers could pass it to the
    # formatter LLM to reconstruct Phase → SubPhase → Activity bullets. Callers now
    # discard the third return value with `_`, so this computation has no effect.
    # journey_plan_json: str | None = None
    # if blocks and _is_journey_plan_steps(blocks[0]):
    #     journey_plan_json = json.dumps(blocks[0], ensure_ascii=False)

    return out.strip(), mcp_source, None  # third value (journey_plan_json) intentionally None


def strip_metadata_markup(text: str) -> str:
    """Remove metadata XML/field markers from assistant text for display formatting."""
    if not text:
        return ""

    cleaned = _METADATA_BLOCK_RE.sub("", text)
    cleaned = _HIDDEN_FIELD_RE.sub("", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


_JOURNEY_SUMMARY_SYSTEM_PROMPT = (
    "You receive a JSON object with key \"blocks\": an array of JSON values parsed from an assistant message "
    "that describes a journey plan (phases, sub-phases, and steps). "
    "Each step may carry a \"primaryAgent\" object and a \"secondaryAgents\" array. "
    "Return ONLY valid JSON with exactly these keys: journey_description, journey_title. "
    "journey_description rules: one concise sentence, max 25 words, describes what the journey accomplishes, "
    "mentions the number of distinct agents involved across all steps, and does not list agent names individually. "
    "Count unique names from primaryAgent.agentName (or primaryAgent.name) and secondaryAgents[].agentName. "
    "journey_title rules: exactly 3 words, plain text, no markdown, no punctuation-only tokens. "
    "Do not include any text outside the JSON object."
)


def _coerce_three_word_title(raw_title: str | None, fallback_text: str | None = None) -> str | None:
    """Normalize any title candidate to exactly 3 words when possible."""
    title = (raw_title or "").strip()
    title_words = _TITLE_WORD_RE.findall(title)
    if len(title_words) >= 3:
        return " ".join(title_words[:3])

    if fallback_text:
        fallback_words = _TITLE_WORD_RE.findall(fallback_text)
        if len(fallback_words) >= 3:
            return " ".join(fallback_words[:3])

    return None


def _parse_journey_summary_llm_output(raw: str) -> tuple[str | None, str | None]:
    """Parse LLM output for journey summary fields and enforce title format."""
    cleaned = _strip_wrapping_fence((raw or "").strip())
    if not cleaned:
        return None, None

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        return None, None

    if not isinstance(parsed, dict):
        return None, None

    description = parsed.get("journey_description")
    description = description.strip() if isinstance(description, str) else None
    if not description:
        description = None

    title = _coerce_three_word_title(parsed.get("journey_title"), fallback_text=description)
    return description, title


async def generate_journey_summary_fields(source_json: str) -> tuple[str | None, str | None]:
    """Generate journey description and 3-word title from IH JSON blocks in one LLM call.

    Returns:
        Tuple of (journey_description, journey_title), each optional on failure.
    """
    if not source_json or not source_json.strip():
        return None, None

    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _JOURNEY_SUMMARY_SYSTEM_PROMPT},
                {"role": "user", "content": source_json},
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("Journey summary LLM call failed")
        return None, None

    return _parse_journey_summary_llm_output(raw or "")


async def generate_journey_description(source_json: str) -> str | None:
    """Generate a short journey description from the ```json``` blocks in an IH response.

    Identifies agent counts from primaryAgent/secondaryAgents fields and produces a
    one-sentence plain-text description suitable for storing in flow_json.

    Returns:
        A short description string, or None on failure / no relevant content.
    """
    description, _title = await generate_journey_summary_fields(source_json)
    return description


async def generate_journey_description_from_payload(exec_payload: dict) -> str | None:
    """Generate a journey description directly from an execution_payload dict.

    Builds the same ``{"blocks": [...]}`` input that the ```json``` fence path uses,
    sourced from the matches list of the execution payload.  This is the fallback for
    when the agent/step data is embedded in the EXECUTION_PAYLOAD HTML comment (which
    is excluded from the normal ```json``` fence extraction path).

    Returns:
        A short description string, or None on failure / no matches.
    """
    if not isinstance(exec_payload, dict):
        return None
    matches = exec_payload.get("matches")
    if not isinstance(matches, list) or not matches:
        return None
    source_json = json.dumps({"blocks": matches}, ensure_ascii=False)
    return await generate_journey_description(source_json)


async def generate_journey_summary_fields_from_payload(exec_payload: dict) -> tuple[str | None, str | None]:
    """Generate journey description and 3-word journey title from execution_payload."""
    if not isinstance(exec_payload, dict):
        return None, None
    matches = exec_payload.get("matches")
    if not isinstance(matches, list) or not matches:
        return None, None
    source_json = json.dumps({"blocks": matches}, ensure_ascii=False)
    return await generate_journey_summary_fields(source_json)


async def transform_json_to_mcp_ui(source_json: str) -> tuple[bool, str | None]:
    """LLM decides whether to emit mcp-ui SSE.

    Returns:
        (True, serialized_mcpUi) — caller should emit type mcp-ui with this content.
        (False, None) — do not emit mcp-ui (LLM said no form, or failure).
    """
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


# Canonical PPT/DOCX/No-Thanks button set.
_PPT_BUTTON_CANONICAL: list[dict] = [
    {"label": "Generate PPT", "action": "invokeTool", "tool-name": "generate-ppt", "value": "Generate PPT"},
    {"label": "Generate DOCX", "action": "invokeTool", "tool-name": "generate-docx", "value": "Generate DOCX"},
    {"label": "No, Thanks", "action": "refresh", "Value": "No, Thanks"},
]
_PPT_BUTTON_EXPECTED_LABELS = frozenset(btn["label"].lower() for btn in _PPT_BUTTON_CANONICAL)


def ensure_ppt_buttons(mcp_ui_json: str) -> tuple[str, bool]:
    """Validate that a button MCP UI contains all three PPT-related buttons.

    If the payload is ``uiKind: "button"`` and any of the three canonical
    Generate-PPT / Generate-DOCX / No-Thanks buttons are missing, the full
    canonical set replaces ``data`` and the corrected JSON is returned.

    Non-button UI kinds (e.g. inputForm) are returned unchanged with
    ``rectified=False``.

    Returns:
        ``(mcp_ui_json, rectified)`` — the (possibly corrected) serialized
        payload and ``True`` when buttons were added.
    """
    try:
        ui = json.loads(mcp_ui_json)
    except (json.JSONDecodeError, TypeError):
        return mcp_ui_json, False

    if not isinstance(ui, dict) or ui.get("uiKind") != "button":
        return mcp_ui_json, False

    data = ui.get("data")
    if not isinstance(data, list):
        return mcp_ui_json, False

    existing_labels = {
        (btn.get("label") or "").strip().lower()
        for btn in data
        if isinstance(btn, dict)
    }
    if _PPT_BUTTON_EXPECTED_LABELS.issubset(existing_labels):
        return mcp_ui_json, False

    # Replace data with the full canonical set: guarantees correct keys,
    # values, and ordering regardless of what the LLM produced.
    ui["data"] = _PPT_BUTTON_CANONICAL
    try:
        return json.dumps(ui, ensure_ascii=False, separators=(",", ":")), True
    except (TypeError, ValueError):
        logger.exception("ensure_ppt_buttons serialization failed")
        return mcp_ui_json, False


async def stream_formatted_response(
    raw_text: str,
    use_html: bool = False,
    journey_plan_json: str | None = None,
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
                        "TERMINOLOGY RULE: The input may use the word 'Step' (e.g. 'Step 1:', 'Step 2:') — always rename it to 'Activity' in the output (e.g. 'Activity 1:', 'Activity 2:'). Never output the word 'Step' where it refers to a journey step; always replace it with 'Activity'. "
                        "Keep all other wording and meaning unchanged. "
                        "Always move any follow-up question or new ask to its own next line. "
                        "Apply readability formatting semantically: improve line breaks around transition cues into follow-up questions, "
                        "and use bulleting only when a long lead-in is easier to read that way. "
                        "For phase/subphase/activity plans, keep each phase, subphase, and activity on separate lines. "
                        "The bullet hierarchy is: Phase (top-level bullet) → SubPhase (indented italic bullet) → Activity (indented bullet under SubPhase). "
                        "A SubPhase is an italic grouping label (e.g. *Application Development*) that sits between a Phase and its Activities. "
                        "Always place a SubPhase on its own indented bullet line immediately after the Phase. "
                        "If an activity or phase contains a title and explanation separated by a dash or em dash (e.g., --, —, –), keep the title on one line; put the explanation on the next line only inside <des>...</des> tags—do not use nested '- ' bullet lines for the explanation. "
                        "Keep a visible separator: activity/phase description must start on a new line after the title, wrapped in <des>...</des>. "
                        "Do not leave activity explanation as plain unmarked text directly under activity title; always wrap it in <des>...</des>. "
                        "Always start any 'Activity X:' or 'Phase X:' marker on a new bullet point, never inline or appended to the end of a previous line. If an activity or phase marker appears after a period, move it to a new bullet on a new line. "
                        "INCORRECT: **Phase 1: Design & Build**\n  - Activity 1: Title — explanation\n"
                        "CORRECT: - **Phase 1: Design & Build**\n  - *Subphase: Application Development*\n    - Activity 1: Title\n<des>\nexplanation\n</des>\n"
                        "INCORRECT: Develop a prioritized opportunity matrix with business case justification for each initiative.- Activity 4: Strategic Engagement Roadmap\n"
                        "CORRECT: Develop a prioritized opportunity matrix with business case justification for each initiative.\n- Activity 4: Strategic Engagement Roadmap\n"
                        "INCORRECT: Activity 3: Title -- explanation continues inline\n"
                        "CORRECT: Activity 3: Title\n<des>\nexplanation on its own line(s)\n</des>\n"
                        "Do not use rigid phrase replacement rules. "
                        "ABSOLUTE RULE — HEADINGS ARE FORBIDDEN: never output a line beginning with '#'. No H1, H2, H3, or any ATX heading. Convert any heading in the input to bold (**text**). "
                        "INCORRECT: ## Your plan has been approved!\n"
                        "CORRECT: **Your plan has been approved!**\n"
                        "Never add any extra content.\n\n"
                        # Dead code — this block instructed the formatter LLM to reconstruct
                        # Phase → SubPhase → Activity bullets from the journey plan JSON.
                        # journey_plan_json is now always None (callers stopped passing it),
                        # so the ternary never fired. Kept commented for reference.
                        # + (
                        #     "The following JSON array is the authoritative journey plan data. "
                        #     "Use it to reconstruct the Phase → SubPhase → Activity section in the text above: "
                        #     "each Phase groups one or more SubPhases, each SubPhase groups its Activities. "
                        #     "Render them as: top-level bullet for the Phase, indented italic bullet for the SubPhase prefixed with 'Subphase: ' (e.g. *Subphase: Research & Assessment*), "
                        #     "further indented bullet for each Activity (with description in <des>...</des>). "
                        #     "Also find the journey plan summary line in the text (e.g. 'Here is your indicative journey plan — X phases, Y activities:') "
                        #     "and update its counts using the JSON: count unique Phase values for phases, count unique (Phase, SubPhase) pairs for subphases, count total entries for activities. "
                        #     "Rewrite the summary line as '... — <phases> phases, <subphases> subphases, <activities> activities:'. Keep the rest of the sentence unchanged. "
                        #     "Do not output the raw JSON.\n"
                        #     f"---JOURNEY_PLAN_JSON---\n{journey_plan_json}\n---JOURNEY_PLAN_JSON_END---\n\n"
                        #     if journey_plan_json else ""
                        # )
                        + "---ASSISTANT_TEXT_START---\n"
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
