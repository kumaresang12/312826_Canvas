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
    "You map Integration Hub JSON into a fixed MCP UI JSON schema for rendering forms in the client. "
    "Output a single JSON object only, no markdown fences, no commentary. "
    "Schema: "
    '{"responseType":"ui","uiKind":"inputForm"|"other","title":string,"data":{"fields":array}}. '
    "Each field is an object. Supported field shapes: "
    '{"label":string,"type":"text","placeholder":string,"required":boolean}; '
    '{"label":string,"type":"multiselect","data":[{"value":string,"label":string},...]}; '
    '{"type":"button","data":[{"label":string,"action":"invokeTool"|"refresh","value":string},...]}. '
    "Infer uiKind inputForm when the source describes questions, options, or data collection. "
    "Map source keys and options into labels, placeholders, and multiselect data faithfully. "
    "Use title from a clear heading or first question in the source when present, else a short default. "
    "If the source is already close to this schema, normalize keys to match exactly."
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


def _parse_json_object_from_llm(text: str) -> dict | None:
    """Best-effort parse of a JSON object from LLM output."""
    if not text or not text.strip():
        return None
    cleaned = _strip_wrapping_fence(text.strip())
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        pass
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start >= 0 and end > start:
        try:
            parsed = json.loads(cleaned[start : end + 1])
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None
    return None


def extract_standalone_json_fences(raw: str) -> tuple[str, str | None]:
    """Strip execution-payload comments and JSON fences from markdown input.

    Returns (text_for_markdown_formatter, first_parseable_json_body_or_none).
    `` ```json `` blocks inside ``<!-- EXECUTION_PAYLOAD ... -->`` are ignored
    for MCP extraction but removed with the comment from formatter input.
    Standalone fences are removed and the first valid JSON document is kept
    for MCP UI transformation.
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

    mcp_source: str | None = None
    for m in _JSON_FENCE_RE.finditer(text):
        if _inside_execution_payload(m.start(), m.end()):
            continue
        inner = m.group(1).strip()
        try:
            json.loads(inner)
            mcp_source = inner
            break
        except json.JSONDecodeError:
            continue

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


async def transform_json_to_mcp_ui(source_json: str) -> str | None:
    """Map IH JSON to MCP UI JSON via non-streaming LLM. Returns minified JSON string or None."""
    if not source_json or not source_json.strip():
        return None

    client = LLMClient()
    try:
        raw = await client.complete(
            messages=[
                {"role": "system", "content": _MCP_UI_TRANSFORM_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        "Transform the following JSON into the MCP UI schema. "
                        "Return only the JSON object.\n\n"
                        f"{source_json}"
                    ),
                },
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("MCP UI transform LLM call failed")
        return None

    obj = _parse_json_object_from_llm(raw or "")
    if not obj:
        logger.warning("MCP UI transform produced no valid JSON object")
        return None
    try:
        return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        logger.exception("MCP UI transform serialization failed")
        return None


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
