"""Detect which UI render mode a journey/flow belongs to.

``flow_name`` is the authoritative signal. The orchestrator emits it on
the ``journey_source`` SSE event; the backend persists it into
``JourneyDraft.flow_metadata.flow_name`` and the frontend reads it from
either the live event or the loaded draft.

Flows enrolled in :data:`CANVAS_WORKSPACE_FLOW_NAMES` render via the
canvas workspace layout. Other flows render the default hierarchical
journey view.
"""

from __future__ import annotations

CANVAS_WORKSPACE_FLOW_NAMES: frozenset[str] = frozenset({"itsm_engineering"})


def is_canvas_workspace_flow(flow_name: str | None) -> bool:
    """True when ``flow_name`` should render in the canvas workspace layout."""
    if not flow_name:
        return False
    return str(flow_name).strip().lower() in CANVAS_WORKSPACE_FLOW_NAMES
