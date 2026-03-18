"""Response formatter for assistant markdown streamed from Integration Hub.

The formatter calls the configured LLM backend through ``LLMClient`` and asks
it to fix markdown structure only. If formatting fails for any reason, the raw
input is returned so the chat stream remains resilient.
"""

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

_METADATA_BLOCK_RE = re.compile(
    r"<metadata\b[^>]*>.*?</metadata>",
    flags=re.IGNORECASE | re.DOTALL,
)
_HIDDEN_FIELD_RE = re.compile(
    r"<field\b[^>]*\btype\s*=\s*\"hidden\"[^>]*/?>",
    flags=re.IGNORECASE,
)


def _strip_wrapping_fence(text: str) -> str:
    """Remove a single outer markdown fence if the model wraps output."""
    fence_match = re.match(
        r"^\s*```(?:markdown|md)?\s*(.*?)\s*```\s*$",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if fence_match:
        return fence_match.group(1).strip()
    return text


def strip_metadata_markup(text: str) -> str:
    """Remove metadata XML/field markers from assistant text for display formatting."""
    if not text:
        return ""

    cleaned = _METADATA_BLOCK_RE.sub("", text)
    cleaned = _HIDDEN_FIELD_RE.sub("", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def chunk_text_for_sse(text: str, max_chunk_chars: int = 1200) -> list[str]:
    """Split text into SSE-friendly chunks while preferring newline boundaries."""
    if not text:
        return []

    if len(text) <= max_chunk_chars:
        return [text]

    chunks: list[str] = []
    remaining = text
    while len(remaining) > max_chunk_chars:
        split_at = remaining.rfind("\n\n", 0, max_chunk_chars + 1)
        if split_at <= 0:
            split_at = remaining.rfind("\n", 0, max_chunk_chars + 1)
        if split_at <= 0:
            split_at = max_chunk_chars

        chunk = remaining[:split_at].rstrip()
        if chunk:
            chunks.append(chunk)
        remaining = remaining[split_at:].lstrip("\n")

    if remaining:
        chunks.append(remaining)

    return chunks


async def format_response_markdown(raw_text: str) -> str:
    """Format assistant markdown via LLM and fall back to raw text on failure."""
    if not raw_text or not raw_text.strip():
        return ""

    client = LLMClient()
    try:
        formatted = await client.complete(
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
                        "Do not use rigid phrase replacement rules. "
                        "Never add markdown headings (no lines starting with '#'). "
                        "Never add any extra content.\n\n"
                        f"{raw_text}"
                    ),
                },
            ],
            extra_body={"temperature": 0},
        )
    except Exception:
        logger.exception("response formatter failed; falling back to raw text")
        return raw_text

    if not formatted or not str(formatted).strip():
        logger.warning("response formatter returned empty output; falling back to raw text")
        return raw_text

    return _strip_wrapping_fence(str(formatted).strip())


async def stream_formatted_response(
    raw_text: str,
    use_html: bool = False,
    formatted_text: str | None = None,
) -> AsyncIterator[str]:
    """Yield formatted response chunks for SSE delivery.

    Args:
        raw_text: Assistant text accumulated from Integration Hub.
        use_html: Kept for API compatibility; currently unused.
        formatted_text: Optional preformatted text to avoid a second LLM call.
    """
    _ = use_html
    if formatted_text is None:
        formatted_text = await format_response_markdown(raw_text)

    for chunk in chunk_text_for_sse(formatted_text):
        yield chunk
