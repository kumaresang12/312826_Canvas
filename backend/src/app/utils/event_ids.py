"""Event ID generation utilities for SSE streams.

Provides monotonically increasing, per-stream event IDs that conform to the
SSE ``id:`` field specification. Format: ``{chat_id_prefix}:{counter}`` where
*chat_id_prefix* is the first 8 characters of the chat UUID and *counter* is a
zero-based monotonic integer.

These IDs enable:
- Client-side deduplication on reconnect
- Server-side replay via ``Last-Event-ID``
- Ordering guarantees within a single stream
"""

from __future__ import annotations

import itertools
import json
import uuid
from typing import Callable
from uuid import UUID


def create_event_id_generator(chat_id: UUID | str) -> Callable[[], str]:
    """Return a closure that produces monotonically increasing event IDs.

    Each call to the returned function yields the next ID in the sequence::

        gen = create_event_id_generator("a1b2c3d4-...")
        gen()  # "a1b2c3d4-f9e1:0"
        gen()  # "a1b2c3d4-f9e1:1"

    The ID includes a random 4-char stream suffix so that two generators
    for the *same* chat_id (e.g. two sequential messages) produce distinct
    IDs and are never treated as duplicates by client-side dedup.

    Args:
        chat_id: The chat session UUID (or its string representation).

    Returns:
        A zero-argument callable that returns the next ``str`` event ID.
    """
    chat_prefix = str(chat_id).replace("-", "")[:8]
    stream_suffix = uuid.uuid4().hex[:4]
    prefix = f"{chat_prefix}-{stream_suffix}"
    counter = itertools.count()
    return lambda: f"{prefix}:{next(counter)}"


def generate_global_event_id() -> str:
    """Generate a one-off event ID for non-chat events (e.g. ``auth_expired``).

    Format: ``global:{8-char-hex}`` using a random UUID4 fragment.
    """
    return f"global:{uuid.uuid4().hex[:8]}"


def wrap_sse_with_event_id(sse_string: str, event_id: str) -> str:
    """Prepend an SSE ``id:`` field and inject ``event_id`` into the JSON payload.

    Takes an already-formatted SSE string like ``"data: {...}\\n\\n"`` and
    returns ``"id: {event_id}\\ndata: {..., \\"event_id\\": ...}\\n\\n"``.

    If the data payload is not valid JSON (e.g. the ``[DONE]`` sentinel), the
    original string is returned unchanged.

    Args:
        sse_string: A pre-formatted SSE data line.
        event_id: The event ID to inject.

    Returns:
        The SSE string with ``id:`` line prepended and ``event_id`` in payload.
    """
    # Only process lines that start with "data: "
    if not sse_string.startswith("data: "):
        return sse_string

    data_part = sse_string[6:].strip()  # strip "data: " prefix and trailing \n\n

    # Don't inject into non-JSON payloads like [DONE]
    if not data_part.startswith("{"):
        return sse_string

    try:
        payload = json.loads(data_part)
        payload["event_id"] = event_id
        return f"id: {event_id}\ndata: {json.dumps(payload)}\n\n"
    except (json.JSONDecodeError, TypeError):
        return sse_string
