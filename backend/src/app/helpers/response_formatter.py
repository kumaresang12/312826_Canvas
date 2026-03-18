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
    "Keep meaning, facts, numbers, links, and tone unchanged. "
    "Improve readability with semantic paragraph breaks and list structure only when helpful. "
    "Any follow-up question or new ask must start on its own next line, never appended to the previous sentence. "
    "When a response transitions into a follow-up question, place the transition cue on its own line before the question block. "
    "For long or compound transition cues, you may render the cue as a single bullet if that improves readability; otherwise keep it as a paragraph. "
    "For phase/step plans, keep each phase and each step on separate lines. "
    "If a step or phase contains a title and explanation separated by a dash or em dash (e.g., --, —, –), always keep the title on one line and move the explanation to the next line. The explanation must always be on its own line, never inline. Prefer formatting the explanation as a nested '- ' sub-bullet under the step/phase title, otherwise start it with a dash marker. "
    "Preserve a visible separator between step title and step explanation. "
    "Never leave step explanation as plain unmarked text directly under the step title. "
    "Always start any 'Step X:' or 'Phase X:' marker on a new bullet point, never inline or appended to the end of a previous line. If a step or phase marker appears after a period, move it to a new bullet on a new line. "
    "Never add markdown headings of any level (no lines starting with '#'). "
    "Do not add titles, section labels, summaries, or any other extra content. "
    "Do not add new content or commentary. "
    "Return only corrected markdown text."
    "<!-- EXECUTION_PAYLOAD\n--> always strip this marker or similar metadata markers from the output, as they are not meant for user display."
)

_MCP_UI_TRANSFORM_SYSTEM_PROMPT = (
    "You receive a JSON object with key \"blocks\": an array of JSON values parsed from standalone ```json``` "
    "fragments in an assistant message (may include journey steps/phases and interactive forms). "
    "Your task: if ANY block is an interactive form (e.g. question + options arrays, optional freeTextLabel), "
    "produce ONE MCP UI payload. Ignore blocks that are only journey plans, phases, steps without such forms. "
    "If there is nothing suitable to render as a form, respond with exactly: {\"emit\":false} "
    "If you produce UI, respond with exactly: {\"emit\":true,\"mcpUi\":{...}} where mcpUi matches: "
    '{"responseType":"ui","uiKind":"inputForm","title":string,"data":{"fields":array}}. '
    "Fields may be type \"text\" (label, placeholder, required) or type \"multiselect\" with data [{value,label},...]. "
    "Map each question/options block to a multiselect; if freeTextLabel is non-empty after trim, add a text field after that block. "
    "If any text field is for client name, organisation/organization name, or company name, it MUST be the first entry in data.fields (above all multiselects). "
    "Do not include type \"button\" or any button rows. No markdown fences. No extra keys outside emit/mcpUi."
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


async def stream_formatted_response(
    raw_text: str,
    use_html: bool = False,
) -> AsyncIterator[str]:
    """Yield formatted response chunks for SSE delivery, streaming directly from LLM."""
    _ = use_html
    if not raw_text or not raw_text.strip():
        return

    client = LLMClient()
    try:
        stream = client.stream_complete(
            messages=[
                {"role": "system", "content": _FORMATTER_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        "Fix markdown formatting in the following assistant response. "
                        "Keep wording and meaning unchanged. "
                        "Always move any follow-up question or new ask to its own next line. "
                        "Apply readability formatting semantically: improve line breaks around transition cues into follow-up questions, "
                        "and use bulleting only when a long lead-in is easier to read that way. "
                        "For phase/step plans, keep each step title and step description on separate lines. "
                        "If a step or phase contains a title and explanation separated by a dash or em dash (e.g., --, —, –), always keep the title on one line and move the explanation to the next line. The explanation must always be on its own line, never inline. Prefer formatting the explanation as a nested '- ' sub-bullet under the step/phase title, otherwise start it with a dash marker. "
                        "Keep a visible separator for step explanations: prefer nested '- ' sub-bullet lines, otherwise keep a dash marker at explanation start. "
                        "Do not leave step explanation as plain unmarked text directly under step title. "
                        "Always start any 'Step X:' or 'Phase X:' marker on a new bullet point, never inline or appended to the end of a previous line. If a step or phase marker appears after a period, move it to a new bullet. "
                        "INCORRECT: Develop a prioritized opportunity matrix with business case justification for each initiative.- Step 4: Strategic Engagement Roadmap\n"
                        "CORRECT: Develop a prioritized opportunity matrix with business case justification for each initiative.\n- Step 4: Strategic Engagement Roadmap\n"
                        "INCORRECT: Step 3: Title -- explanation continues inline\n"
                        "CORRECT: Step 3: Title\n  - explanation continues on new line\n"
                        "Do not use rigid phrase replacement rules. "
                        "Never add markdown headings (no lines starting with '#'). "
                        "Never add any extra content.\n\n"
                        f"{raw_text}"
                    ),
                },
            ],
            extra_body={"temperature": 0},
        )
        async for chunk in stream:
            if chunk:
                yield chunk
    except Exception:
        logger.exception("response formatter streaming failed; falling back to raw text")
        yield raw_text
