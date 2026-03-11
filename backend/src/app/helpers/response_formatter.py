"""Minimal response formatter.

This module intentionally keeps formatting simple and avoids any LLM-based
rewriting or metadata post-processing. It preserves the public API used by the
chat streaming pipeline.
"""

import logging

logger = logging.getLogger(__name__)


async def stream_formatted_response(raw_text: str, use_html: bool = False):
    """Yield the input content as-is.

    Args:
        raw_text: Assistant text accumulated from Integration Hub.
        use_html: Kept for API compatibility; currently unused.
    """
    _ = use_html
    if not raw_text or not raw_text.strip():
        return

    logger.debug("stream_formatted_response passthrough mode; length=%d", len(raw_text))
    yield raw_text
