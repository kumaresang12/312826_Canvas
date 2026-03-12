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
    "Do not change meaning, facts, numbers, links, or tone. "
    "Never add markdown headings of any level (no lines starting with '#'). "
    "Do not add titles, section labels, summaries, or any other extra content. "
    "Do not add new content or commentary. "
    "Return only corrected markdown text."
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
