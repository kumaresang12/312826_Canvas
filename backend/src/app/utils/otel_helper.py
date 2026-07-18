"""OpenTelemetry helpers shared across Canvas backend.

Single source of truth for resolving the current OTel trace_id. Used by:
- event_helper (Kafka domain events)
- audit_service (audit_events DB writes)
- artifact_service (EM ingestion polling)
- tools_service (MCP ExecutionContext)
- em_poller (outgoing EM correlation header)
"""
from __future__ import annotations

try:
    from opentelemetry import trace as _otel_trace
except ImportError:  # optional for lightweight local/simple server
    _otel_trace = None


def current_otel_trace_hex() -> str | None:
    """Return the live OTel trace_id as 32-char lowercase hex, or None.

    Returns None when no active span is recording — e.g. when called from
    a background task that ran outside an instrumented request.
    """
    if _otel_trace is None:
        return None
    try:
        ctx = _otel_trace.get_current_span().get_span_context()
        if ctx and ctx.is_valid:
            return format(ctx.trace_id, "032x")
    except Exception:
        pass
    return None
