import re

from typing import Any


def _estimate_token_count(text: str) -> int:
    """Estimate token count using a simple heuristic.

    Approximates tokens as roughly 1 token per 4 characters.
    """
    return max(1, len(text) // 4)


def determine_message_type(task_name: str | None) -> str:
    """Determine message type based on task_name from stream_end event.

    Returns "journey_json" when task_name == "journey", otherwise "chat_message".
    """
    if task_name == "journey":
        return "journey_json"
    return "chat_message"


def parse_metadata_block(metadata_buffer: str) -> dict[str, Any] | None:
    """Parse an HTML-like metadata block and extract form fields.

    Currently extracts the ConversationTitle value if present.
    Returns a dict of extracted fields or None if nothing found.
    """
    try:
        match = re.search(r'name="ConversationTitle"[^>]*value="([^\"]+?)"', metadata_buffer, re.DOTALL)
        if match:
            return {"ConversationTitle": match.group(1)}
    except Exception:
        return None
    return None
