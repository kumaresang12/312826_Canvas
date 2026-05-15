"""Detect which UI render mode a journey/flow belongs to.

A ``flow_name`` is the authoritative signal. The orchestrator emits it on
the ``journey_source`` SSE event and the backend persists it into
``JourneyDraft.flow_metadata.flow_name``.

When ``flow_name`` is absent (legacy flows, mid-rollout), fall back to
agent-name inspection on the flow JSON: any step whose
``primaryAgent.agentId`` starts with one of the AMS orchestrator prefixes
counts as an AMS flow.
"""

from __future__ import annotations

from typing import Any, Iterable

AMS_FLOW_NAMES: frozenset[str] = frozenset({"itsm_engineering"})

_AMS_AGENT_ID_PREFIXES: tuple[str, ...] = ("itsm-orchestrator",)


def is_ams_flow_name(flow_name: str | None) -> bool:
    return bool(flow_name) and str(flow_name).strip().lower() in AMS_FLOW_NAMES


def detect_flow_name_from_flow_json(flow_json: Any) -> str | None:
    """Return a recognized ``flow_name`` derived from the flow JSON, or None.

    Fallback used when the orchestrator hasn't emitted ``journey_source`` yet.
    Currently only recognizes the ITSM AMS flow via agent-id prefix.
    """
    steps = _iter_steps(flow_json)
    for step in steps:
        agent_id = _primary_agent_id(step)
        if agent_id and any(agent_id.startswith(p) for p in _AMS_AGENT_ID_PREFIXES):
            return "itsm_engineering"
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
