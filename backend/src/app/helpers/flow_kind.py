"""Detect which UI render mode a journey/flow belongs to.

A ``flow_name`` is the authoritative signal. The orchestrator emits it on
the ``journey_source`` SSE event and the backend persists it into
``JourneyDraft.flow_metadata.flow_name``.

Flows enrolled in :data:`CANVAS_WORKSPACE_FLOW_NAMES` render via the canvas
workspace layout (canvas pane + chat pane + agent-emitted ``canvas_view``
events). Other flows render the default hierarchical journey view.

When ``flow_name`` is absent (legacy flows, mid-rollout), fall back to
agent-name inspection on the flow JSON: any step whose
``primaryAgent.agentId`` starts with one of the registered workspace
orchestrator prefixes counts as a canvas workspace flow.
"""

from __future__ import annotations

from typing import Any, Iterable

# Flow names that render in the generic canvas workspace layout. Add new
# usecases here; no other backend code needs to change.
CANVAS_WORKSPACE_FLOW_NAMES: frozenset[str] = frozenset({"itsm_engineering"})

# Agent-id prefixes that imply a canvas workspace flow when ``journey_source``
# hasn't been emitted yet. Used as a fallback during agent prompt rollout.
_CANVAS_WORKSPACE_AGENT_PREFIXES: tuple[str, ...] = ("itsm-orchestrator",)

# Mapping prefix → fallback flow_name to assign when only the agent id is
# known. Extend per usecase if you want the fallback to recognize new agents.
_AGENT_PREFIX_TO_FLOW_NAME: dict[str, str] = {
    "itsm-orchestrator": "itsm_engineering",
}


def is_canvas_workspace_flow(flow_name: str | None) -> bool:
    """True when ``flow_name`` should render in the canvas workspace layout."""
    if not flow_name:
        return False
    return str(flow_name).strip().lower() in CANVAS_WORKSPACE_FLOW_NAMES


def detect_flow_name_from_flow_json(flow_json: Any) -> str | None:
    """Return a recognized ``flow_name`` derived from the flow JSON, or None.

    Fallback used when the orchestrator hasn't emitted ``journey_source`` yet.
    Recognizes any step whose primary agent matches a registered prefix.
    """
    for step in _iter_steps(flow_json):
        agent_id = _primary_agent_id(step)
        if not agent_id:
            continue
        for prefix in _CANVAS_WORKSPACE_AGENT_PREFIXES:
            if agent_id.startswith(prefix):
                return _AGENT_PREFIX_TO_FLOW_NAME.get(prefix)
    return None


def _iter_steps(flow_json: Any) -> Iterable[dict]:
    """Yield step-like dicts from a flow JSON in either ``matches`` or ``steps`` shape."""
    if not isinstance(flow_json, dict):
        return ()
    candidates = []
    for key in ("matches", "steps"):
        val = flow_json.get(key)
        if isinstance(val, list):
            candidates.extend(s for s in val if isinstance(s, dict))
    return candidates


def _primary_agent_id(step: dict) -> str | None:
    primary = step.get("primaryAgent") if isinstance(step, dict) else None
    if isinstance(primary, dict):
        agent_id = primary.get("agentId") or primary.get("agent_id")
        if agent_id:
            return str(agent_id)
    return None
