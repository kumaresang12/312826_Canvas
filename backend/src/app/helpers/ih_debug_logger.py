import json
import logging
import os

logger = logging.getLogger(__name__)

_ENABLED = os.environ.get("DEBUG_IH_LOGGER", "true").strip().lower() not in {"0", "false", "no"}

# When true: emit everything as one single SSE event bundled.
# When false (default): emit in order, with consecutive content chunks merged into one event.
_ACCUMULATE = os.environ.get("DEBUG_IH_LOGGER_ACCUMULATE", "false").strip().lower() not in {"0", "false", "no"}


class IHDebugLogger:
    """Accumulates the outgoing IH payload and all raw incoming IH stream events
    for a single stream request, then serializes them as SSE logger events.

    Consecutive content chunks are merged into a single event preserving arrival
    order relative to other event types:
        stream_lifecycle → [all content chunks as one] → agent_activity

    Two emission modes (controlled by DEBUG_IH_LOGGER_ACCUMULATE env var):

    Multi-event mode (default, DEBUG_IH_LOGGER_ACCUMULATE=false):
        data: {"type": "logger", "metadata": {"payload": <outgoing payload>}}\n\n
        data: {"type": "logger", "metadata": {"IH": <non-content event>}}\n\n
        data: {"type": "logger", "metadata": {"IH": {"type": "content", "content": "<all chunks joined>"}}}\n\n
        ...  (order preserved, content runs collapsed to one event each)

    Single-event mode (DEBUG_IH_LOGGER_ACCUMULATE=true):
        data: {"type": "logger", "metadata": {"payload": <outgoing payload>, "IH": [<ordered events>]}}\n\n

    Controlled by DEBUG_IH_LOGGER env var (enabled by default).
    When disabled, build_sse_events() returns an empty list — zero overhead.
    """

    def __init__(self) -> None:
        self._enabled: bool = _ENABLED
        self._accumulate: bool = _ACCUMULATE
        self._outgoing_payload: dict | None = None
        # Ordered list of recorded events. Consecutive content chunks are stored
        # as a single sentinel dict {"_content_run": True, "parts": [...]} and
        # flushed into a merged event at emit time.
        self._ordered: list[dict] = []
        self._emitted: bool = False

    def set_outgoing_payload(self, payload: dict) -> None:
        if not self._enabled:
            return
        self._outgoing_payload = payload

    def record_ih_event(self, event_data: dict) -> None:
        if not self._enabled:
            return
        if str(event_data.get("type") or "").strip().lower() == "content":
            # Append to the current content run if one is already open, else start a new one
            if self._ordered and self._ordered[-1].get("_content_run"):
                self._ordered[-1]["parts"].append(event_data.get("content") or "")
            else:
                self._ordered.append({"_content_run": True, "parts": [event_data.get("content") or ""]})
        else:
            self._ordered.append(event_data)

    def _resolve_event(self, entry: dict) -> dict:
        """Convert internal content-run sentinel to a merged content event dict."""
        if entry.get("_content_run"):
            return {"type": "content", "content": "".join(entry["parts"])}
        return entry

    def build_sse_events(self) -> list[str]:
        """Return ordered SSE strings ready to yield. Only produces output on first call."""
        if not self._enabled or self._emitted:
            return []

        self._emitted = True

        if self._accumulate:
            return self._build_single_event()
        return self._build_multi_events()

    def _build_single_event(self) -> list[str]:
        """Emit everything as one SSE event: payload + ordered IH events."""
        ih_all = [self._resolve_event(e) for e in self._ordered]
        try:
            sse = json.dumps(
                {
                    "type": "logger",
                    "metadata": {
                        "payload": self._outgoing_payload,
                        "IH": ih_all,
                    },
                },
                ensure_ascii=False,
            )
            return [f"data: {sse}\n\n"]
        except Exception:
            logger.debug("IHDebugLogger: failed to serialize accumulated event", exc_info=True)
            return []

    def _build_multi_events(self) -> list[str]:
        """Emit payload first, then one SSE per ordered entry (content runs collapsed)."""
        events: list[str] = []

        if self._outgoing_payload is not None:
            try:
                payload_sse = json.dumps(
                    {"type": "logger", "metadata": {"payload": self._outgoing_payload}},
                    ensure_ascii=False,
                )
                events.append(f"data: {payload_sse}\n\n")
            except Exception:
                logger.debug("IHDebugLogger: failed to serialize outgoing payload", exc_info=True)

        for entry in self._ordered:
            try:
                event_sse = json.dumps(
                    {"type": "logger", "metadata": {"IH": self._resolve_event(entry)}},
                    ensure_ascii=False,
                )
                events.append(f"data: {event_sse}\n\n")
            except Exception:
                logger.debug("IHDebugLogger: failed to serialize IH event", exc_info=True)

        return events
