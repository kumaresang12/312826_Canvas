import logging
import json
import copy
from typing import Any, Optional
from uuid import UUID
import uuid
from datetime import datetime, timezone
import re

from sqlmodel import Session, select, desc
from sqlalchemy import func

from app.db.engine import engine
from app.db.models import JourneyDraft, JourneyCollaborator

logger = logging.getLogger(__name__)


def ensure_owner_registered_as_step_collaborator(
    db: Session,
    *,
    step_id: UUID | str,
    tenant_id: str,
    user_id: str,
    journey_id: Optional[UUID] = None,
    project_id: Optional[UUID] = None,
) -> bool:
    """Ensure journey owner has a collaborator entry for the given step.

    Behavior:
    - If requester is not the journey owner for the step, do nothing.
    - If owner already exists in journey_collaborator for the step, do nothing.
    - Otherwise add an owner row with role=editor and status=accepted.

    The function mutates the active session (adds a pending row) but does not commit.
    Returns True only when a new row was added.
    """
    step_id_text = str(step_id or "").strip()
    if not step_id_text or not tenant_id or not user_id:
        return False

    try:
        step_uuid = UUID(step_id_text)
    except Exception:
        return False

    # Keep import local to avoid circular import at module load time.
    from app.helpers.authorization_helpers import (
        get_journey_id_linked_to_step,
        get_project_id_linked_to_step,
        is_user_journey_owner,
    )

    if journey_id is None:
        journey_id = get_journey_id_linked_to_step(
            db,
            step_id=step_uuid,
            tenant_id=tenant_id,
        )
    if journey_id is None:
        return False

    if not is_user_journey_owner(
        db,
        user_id=user_id,
        tenant_id=tenant_id,
        journey_id=journey_id,
    ):
        return False

    existing = db.exec(
        select(JourneyCollaborator).where(
            JourneyCollaborator.journey_id == journey_id,
            JourneyCollaborator.step_id == step_uuid,
            JourneyCollaborator.user_id == user_id,
        )
    ).first()
    if existing is not None:
        return False

    if project_id is None:
        project_id = get_project_id_linked_to_step(
            db,
            step_id=step_uuid,
            tenant_id=tenant_id,
        )

    db.add(
        JourneyCollaborator(
            journey_id=journey_id,
            step_id=step_uuid,
            user_id=user_id,
            project_id=project_id,
            collab_role="owner",
            collab_status="accepted",
            invited_by=None,
            invited_at=datetime.now(timezone.utc),
        )
    )
    return True


def invite_step_collaborators(
    db: Session,
    *,
    step_id: UUID | str,
    tenant_id: str,
    invited_by: str,
    invitees: list[dict],
    journey_id: Optional[UUID] = None,
    project_id: Optional[UUID] = None,
) -> list[dict]:
    """Upsert invite state for each invitee in journey_collaborator.

    Each invitee dict must contain 'user_id' and optionally 'collab_role' (default 'viewer').
    Returns a list of result dicts: {user_id, collab_role, collab_status, detail, action}.
    Action values: invited_new | already_invited | already_accepted | reinvited | error.
    """
    from app.helpers.authorization_helpers import (
        get_journey_id_linked_to_step,
        get_project_id_linked_to_step,
    )

    step_id_text = str(step_id or "").strip()
    if not step_id_text:
        return [{"collab_id": None, "user_id": i.get("user_id", ""), "collab_role": i.get("collab_role", "viewer"),
                 "collab_status": "error", "detail": "Invalid step_id", "action": "error"} for i in invitees]

    try:
        step_uuid = UUID(step_id_text)
    except Exception:
        return [{"collab_id": None, "user_id": i.get("user_id", ""), "collab_role": i.get("collab_role", "viewer"),
                 "collab_status": "error", "detail": "Invalid step_id format", "action": "error"} for i in invitees]

    if journey_id is None:
        journey_id = get_journey_id_linked_to_step(db, step_id=step_uuid, tenant_id=tenant_id)
    if project_id is None and journey_id is not None:
        project_id = get_project_id_linked_to_step(db, step_id=step_uuid, tenant_id=tenant_id)

    results = []
    for invitee in invitees:
        user_id = str(invitee.get("user_id") or "").strip()
        collab_role = str(invitee.get("collab_role") or "viewer").strip()
        if not user_id:
            results.append({"collab_id": None, "user_id": user_id, "collab_role": collab_role,
                             "collab_status": "error", "detail": "user_id is required", "action": "error"})
            continue
        if journey_id is None:
            results.append({"collab_id": None, "user_id": user_id, "collab_role": collab_role,
                             "collab_status": "error", "detail": "Could not resolve journey for step", "action": "error"})
            continue

        existing = db.exec(
            select(JourneyCollaborator).where(
                JourneyCollaborator.journey_id == journey_id,
                JourneyCollaborator.step_id == step_uuid,
                JourneyCollaborator.user_id == user_id,
            )
        ).first()

        if existing is not None:
            existing_status = str(getattr(existing, "collab_status", "") or "").strip().lower()

            if existing_status == "accepted":
                results.append(
                    {
                        "collab_id": getattr(existing, "id", None),
                        "user_id": user_id,
                        "collab_role": str(getattr(existing, "collab_role", collab_role) or collab_role),
                        "collab_status": "accepted",
                        "detail": "User is already invited and has accepted the invitation.",
                        "action": "already_accepted",
                    }
                )
                continue

            if existing_status == "invited":
                results.append(
                    {
                        "collab_id": getattr(existing, "id", None),
                        "user_id": user_id,
                        "collab_role": str(getattr(existing, "collab_role", collab_role) or collab_role),
                        "collab_status": "invited",
                        "detail": "User is already invited.",
                        "action": "already_invited",
                    }
                )
                continue

            existing.collab_status = "invited"
            existing.invited_by = invited_by
            existing.invited_at = datetime.now(timezone.utc)
            results.append(
                {
                    "collab_id": getattr(existing, "id", None),
                    "user_id": user_id,
                    "collab_role": str(getattr(existing, "collab_role", collab_role) or collab_role),
                    "collab_status": "invited",
                    "detail": f"Existing collaborator status changed from '{existing_status or 'unknown'}' to 'invited'.",
                    "action": "reinvited",
                }
            )
            continue

        collaborator = JourneyCollaborator(
            journey_id=journey_id,
            step_id=step_uuid,
            user_id=user_id,
            project_id=project_id,
            collab_role=collab_role,
            collab_status="invited",
            invited_by=invited_by,
            invited_at=datetime.now(timezone.utc),
        )
        db.add(collaborator)
        results.append({"collab_id": getattr(collaborator, "id", None), "user_id": user_id, "collab_role": collab_role,
                         "collab_status": "invited", "detail": None, "action": "invited_new"})

    db.commit()
    return results


def _normalize_text(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip().lower()
    return " ".join(text.split())


def _extract_step_index(step: dict) -> int | None:
    if not isinstance(step, dict):
        return None
    raw = step.get("stepIndex")
    if raw is None:
        raw = step.get("order")
    try:
        if raw is None:
            return None
        return int(raw)
    except Exception:
        return None


def _extract_step_name(step: dict) -> str:
    if not isinstance(step, dict):
        return ""
    return (
        step.get("stepName")
        or step.get("Step Name")
        or step.get("title")
        or step.get("step_full_name")
        or ""
    )


def _extract_step_description(step: dict) -> str:
    if not isinstance(step, dict):
        return ""
    return step.get("stepDescription") or step.get("description") or ""


def _extract_step_phase(step: dict) -> str:
    if not isinstance(step, dict):
        return ""
    phase = step.get("phase") or {}
    if isinstance(phase, dict):
        return phase.get("phaseName") or step.get("phaseTitle") or ""
    return step.get("phaseTitle") or ""


def _step_identity_token(step: dict) -> str:
    if not isinstance(step, dict):
        return ""

    raw = (
        step.get("ih_step_id")
        or step.get("step_id")
        or step.get("stepNumber")
        or step.get("step_number")
        or step.get("Step No.")
    )
    if raw is None:
        return ""

    token = _normalize_text(raw)
    if not token:
        return ""

    match = re.search(r"(\d+)", token)
    if match:
        return f"step:{match.group(1)}"
    return token


def _extract_agent_signature(step: dict) -> tuple[str, str, str]:
    if not isinstance(step, dict):
        return "", "", ""
    agent = step.get("agent") or {}
    if not isinstance(agent, dict):
        return "", "", ""
    return (
        _normalize_text(agent.get("name")),
        _normalize_text(agent.get("type")),
        _normalize_text(agent.get("model")),
    )


def _to_int_or_none(value: Any) -> int | None:
    try:
        if value is None:
            return None
        return int(value)
    except Exception:
        return None


def _ordered_steps(flow: dict | None) -> list[dict]:
    if not isinstance(flow, dict):
        return []

    steps = [copy.deepcopy(step) for step in list(flow.get("steps") or []) if isinstance(step, dict)]

    indexed_steps = list(enumerate(steps))
    indexed_steps.sort(
        key=lambda item: (
            _to_int_or_none(item[1].get("order"))
            or _to_int_or_none(item[1].get("stepIndex"))
            or _to_int_or_none((item[1].get("layout") or {}).get("rowIndex"))
            or (item[0] + 1),
            item[0],
        )
    )
    return [step for _, step in indexed_steps]


def _extract_phase_title_from_phase(phase: dict) -> str:
    if not isinstance(phase, dict):
        return ""
    return (
        phase.get("title")
        or phase.get("phaseTitle")
        or phase.get("phase_title")
        or phase.get("phaseName")
        or phase.get("phase_name")
        or ""
    )


def _requested_phase_source_key(step: dict, fallback_index: int) -> str:
    if not isinstance(step, dict):
        return f"__phase_{fallback_index}"

    phase_id = step.get("phaseId") or (step.get("phase") or {}).get("phaseId")
    if phase_id is not None and str(phase_id).strip():
        return str(phase_id)

    phase_title = _extract_step_phase(step)
    if phase_title:
        return f"title:{_normalize_text(phase_title)}"

    return f"__phase_{fallback_index}"


def _normalize_requested_phases(
    requested_flow: dict,
    requested_steps: list[dict],
) -> tuple[list[dict], dict[str, dict], dict[str, dict]]:
    phase_sources: list[tuple[str, dict]] = []
    source_keys_seen: set[str] = set()

    raw_phases = [copy.deepcopy(phase) for phase in list(requested_flow.get("phases") or []) if isinstance(phase, dict)]
    indexed_phases = list(enumerate(raw_phases))
    indexed_phases.sort(
        key=lambda item: (
            (
                _to_int_or_none(item[1].get("order"))
                if _to_int_or_none(item[1].get("order")) is not None
                else (
                    _to_int_or_none(item[1].get("phaseIndex"))
                    if _to_int_or_none(item[1].get("phaseIndex")) is not None
                    else (
                        (_to_int_or_none((item[1].get("layout") or {}).get("columnIndex")) + 1)
                        if _to_int_or_none((item[1].get("layout") or {}).get("columnIndex")) is not None
                        else (item[0] + 1)
                    )
                )
            ),
            item[0],
        )
    )

    for idx, phase in indexed_phases:
        source_key = str(phase.get("id") or f"__phase_{idx + 1}")
        phase_sources.append((source_key, phase))
        source_keys_seen.add(source_key)

    for idx, step in enumerate(requested_steps, start=1):
        source_key = _requested_phase_source_key(step, idx)
        if source_key in source_keys_seen:
            continue

        phase_title = _extract_step_phase(step) or f"Phase {len(phase_sources) + 1}"
        phase_sources.append(
            (
                source_key,
                {
                    "title": phase_title,
                    "phaseIndex": len(phase_sources) + 1,
                    "order": len(phase_sources) + 1,
                },
            )
        )
        source_keys_seen.add(source_key)

    if not phase_sources and requested_steps:
        phase_sources.append(
            (
                "__phase_1",
                {
                    "title": _extract_step_phase(requested_steps[0]) or "Phase 1",
                    "phaseIndex": 1,
                    "order": 1,
                },
            )
        )

    phases: list[dict] = []
    phase_by_source: dict[str, dict] = {}
    phase_by_title: dict[str, dict] = {}

    for idx, (source_key, phase_source) in enumerate(phase_sources, start=1):
        title = _extract_phase_title_from_phase(phase_source) or f"Phase {idx}"
        phase_out = {
            "id": f"phase-{idx}",
            "order": idx,
            "title": title,
            "phaseIndex": idx,
            "layout": {"columnIndex": idx - 1},
        }

        if phase_source.get("description") is not None:
            phase_out["description"] = phase_source.get("description")
        if phase_source.get("color") is not None:
            phase_out["color"] = phase_source.get("color")

        phases.append(phase_out)
        phase_by_source[source_key] = phase_out

        normalized_title = _normalize_text(title)
        if normalized_title and normalized_title not in phase_by_title:
            phase_by_title[normalized_title] = phase_out

    return phases, phase_by_source, phase_by_title


def _resolve_requested_phase(
    requested_step: dict,
    fallback_index: int,
    phases: list[dict],
    phase_by_source: dict[str, dict],
    phase_by_title: dict[str, dict],
) -> dict:
    source_key = _requested_phase_source_key(requested_step, fallback_index)
    phase = phase_by_source.get(source_key)
    if phase:
        return phase

    normalized_title = _normalize_text(_extract_step_phase(requested_step))
    if normalized_title and normalized_title in phase_by_title:
        return phase_by_title[normalized_title]

    if phases:
        return phases[0]

    return {
        "id": "phase-1",
        "order": 1,
        "title": "Phase 1",
        "phaseIndex": 1,
        "layout": {"columnIndex": 0},
    }


def _merge_generated_step_into_requested_step(
    requested_step: dict,
    generated_step: dict | None,
    existing_step: dict | None,
    resolved_id: str,
    step_index: int,
    phase_info: dict,
) -> dict:
    base = copy.deepcopy(generated_step) if isinstance(generated_step, dict) else {}
    generated = copy.deepcopy(generated_step) if isinstance(generated_step, dict) else {}
    requested = copy.deepcopy(requested_step) if isinstance(requested_step, dict) else {}
    existing = copy.deepcopy(existing_step) if isinstance(existing_step, dict) else {}

    # Preserve UI context from request/existing while keeping IH-generated data canonical.
    for ui_key in ("users", "documents", "layout", "mapStepId", "parentStepId", "subPhaseId"):
        if ui_key in requested and requested.get(ui_key) is not None:
            base[ui_key] = copy.deepcopy(requested.get(ui_key))
        elif ui_key in existing and existing.get(ui_key) is not None and ui_key not in base:
            base[ui_key] = copy.deepcopy(existing.get(ui_key))

    if isinstance(requested.get("dependsOn"), list):
        base["dependsOn"] = copy.deepcopy(requested.get("dependsOn"))
    elif "dependsOn" not in base and isinstance(existing.get("dependsOn"), list):
        base["dependsOn"] = copy.deepcopy(existing.get("dependsOn"))

    for key in (
        "agent",
        "agent_matches",
        "icon",
        "primaryAgent",
        "primaryScore",
        "secondaryAgents",
        "toolMetadata",
        "justification",
        "skills",
        "isParallelizable",
    ):
        generated_value = generated.get(key)
        if generated_value is None:
            continue
        if isinstance(generated_value, str) and not generated_value.strip():
            continue
        base[key] = copy.deepcopy(generated_value)

    title = (
        _extract_step_name(generated)
        or _extract_step_name(requested)
        or _extract_step_name(existing)
        or f"Step {step_index}"
    )
    description = (
        _extract_step_description(generated)
        or _extract_step_description(requested)
        or _extract_step_description(existing)
    )

    base["id"] = resolved_id
    base["title"] = title
    base["Step Name"] = title
    base["description"] = description or ""
    if "stepDescription" in base or "stepDescription" in generated:
        base["stepDescription"] = description or ""
    if "Description" in base or "Description" in generated:
        base["Description"] = description or ""

    status = generated.get("status")
    if status is None or (isinstance(status, str) and not status.strip()):
        status = requested.get("status")
    if status is None or (isinstance(status, str) and not status.strip()):
        status = existing.get("status")
    base["status"] = status or ""

    layout = copy.deepcopy(base.get("layout") or generated.get("layout") or existing.get("layout") or {})
    if not isinstance(layout, dict):
        layout = {}
    layout["rowIndex"] = step_index
    base["layout"] = layout

    if base.get("users") is None:
        base["users"] = copy.deepcopy(existing.get("users") or [])
    if base.get("documents") is None:
        base["documents"] = copy.deepcopy(existing.get("documents") or [])
    if "count" not in base:
        if requested.get("count") is not None:
            base["count"] = copy.deepcopy(requested.get("count"))
        elif existing.get("count") is not None:
            base["count"] = copy.deepcopy(existing.get("count"))

    base["order"] = step_index
    base["stepIndex"] = step_index

    generated_ih_step_id = (
        generated.get("ih_step_id")
        or generated.get("step_id")
        or generated.get("stepNumber")
        or generated.get("step_number")
    )
    if generated_ih_step_id is not None and str(generated_ih_step_id).strip():
        base["ih_step_id"] = str(generated_ih_step_id).strip()
    elif existing.get("ih_step_id") is not None:
        base["ih_step_id"] = copy.deepcopy(existing.get("ih_step_id"))

    if generated.get("step_id") is not None and str(generated.get("step_id")).strip():
        base["step_id"] = str(generated.get("step_id")).strip()
    elif base.get("step_id") is None and base.get("ih_step_id") is not None:
        base["step_id"] = copy.deepcopy(base.get("ih_step_id"))

    step_number = generated.get("stepNumber")
    if step_number is None:
        step_number = generated.get("step_number")
    if step_number is not None:
        base["stepNumber"] = step_number
        base["Step No."] = f"Step {step_number}"
    elif base.get("Step No.") is None:
        base["Step No."] = f"Step {step_index}"

    base["phaseId"] = phase_info["id"]
    base["phaseTitle"] = phase_info["title"]
    base["phase"] = {
        "phaseNum": phase_info["phaseIndex"],
        "phaseName": phase_info["title"],
    }
    base["stepType"] = (
        generated.get("stepType")
        or requested.get("stepType")
        or existing.get("stepType")
        or "independent"
    )

    return base


def _build_edges_from_step_relationships(steps: list[dict]) -> list[dict]:
    step_ids = {str(step.get("id")) for step in steps if step.get("id") is not None}
    edges: list[dict] = []
    seen: set[str] = set()

    for step in steps:
        target = step.get("id")
        if target is None:
            continue

        parent_id = step.get("parentStepId")
        if parent_id is not None and str(parent_id) in step_ids and str(parent_id) != str(target):
            edge_id = f"e-sub-{parent_id}-{target}"
            if edge_id not in seen:
                edges.append({"id": edge_id, "source": str(parent_id), "target": str(target)})
                seen.add(edge_id)

        map_step_id = step.get("mapStepId")
        if map_step_id is not None and str(map_step_id) in step_ids and str(map_step_id) != str(target):
            edge_id = f"e-{map_step_id}-{target}"
            if edge_id not in seen:
                edges.append({"id": edge_id, "source": str(map_step_id), "target": str(target)})
                seen.add(edge_id)

    return edges


def _build_reconciled_execution(
    existing_flow: dict,
    requested_flow: dict,
    generated_flow: dict,
    final_steps: list[dict],
    phases: list[dict],
    phase_by_source: dict[str, dict],
    phase_by_title: dict[str, dict],
) -> dict:
    existing_execution = copy.deepcopy(existing_flow.get("execution") or {})
    requested_execution = copy.deepcopy(requested_flow.get("execution") or {})
    generated_execution = copy.deepcopy(generated_flow.get("execution") or {})

    existing_states = dict(existing_execution.get("stepStates") or {})
    requested_states = dict(requested_execution.get("stepStates") or {})
    generated_states = dict(generated_execution.get("stepStates") or {})
    final_step_states: dict[str, dict] = {}

    for step in final_steps:
        step_id = step.get("id")
        if not step_id:
            continue
        if step_id in generated_states:
            final_step_states[str(step_id)] = copy.deepcopy(generated_states[step_id])
        elif step_id in requested_states:
            final_step_states[str(step_id)] = copy.deepcopy(requested_states[step_id])
        elif step_id in existing_states:
            final_step_states[str(step_id)] = copy.deepcopy(existing_states[step_id])

    progress = copy.deepcopy(
        generated_execution.get("progress")
        or requested_execution.get("progress")
        or existing_execution.get("progress")
        or {
            "failed": 0,
            "success": 0,
            "warning": 0,
            "percentage": 0,
            "timeElapsed": "00:00",
        }
    )
    status = (
        generated_execution.get("status")
        or requested_execution.get("status")
        or existing_execution.get("status")
        or "paused"
    )

    active_phase_id = None
    active_phase_source = requested_execution.get("activePhaseId") or existing_execution.get("activePhaseId")
    if active_phase_source is not None:
        active_phase = phase_by_source.get(str(active_phase_source))
        if active_phase is None:
            active_phase = phase_by_title.get(_normalize_text(active_phase_source))
        if active_phase is not None:
            active_phase_id = active_phase.get("id")

    if active_phase_id is None and phases:
        active_phase_id = phases[0].get("id")

    return {
        "status": status,
        "progress": progress,
        "stepStates": final_step_states,
        "activePhaseId": active_phase_id,
    }


def reconcile_put_draft_update_flow(
    existing_flow: dict | None,
    requested_flow: dict | None,
    generated_flow: dict | None,
) -> dict:
    """Reconcile PUT draft updates against IH-generated flow.

    IH-generated flow is treated as canonical for step content and ordering.
    Requested flow is used only to preserve UI context fields for matched steps.
    Existing draft state is used to preserve retained execution state.
    """
    if not isinstance(requested_flow, dict):
        return merge_incoming_flow_with_existing_step_state(existing_flow, generated_flow)

    requested_norm = copy.deepcopy(requested_flow or {"steps": []})

    try:
        existing_norm = convert_flow_to_workflow_definition(copy.deepcopy(existing_flow or {"steps": []}))
    except Exception:
        existing_norm = copy.deepcopy(existing_flow or {"steps": []})

    try:
        generated_norm = convert_flow_to_workflow_definition(copy.deepcopy(generated_flow or {"steps": []}))
    except Exception:
        generated_norm = copy.deepcopy(generated_flow or {"steps": []})

    generated_steps = _ordered_steps(generated_norm)
    if not generated_steps:
        return merge_incoming_flow_with_existing_step_state(existing_norm, generated_norm)

    requested_steps = _ordered_steps(requested_norm)
    if requested_steps and len(requested_steps) != len(generated_steps):
        logger.info(
            "PUT draft reconciliation step count mismatch: requested=%s generated=%s",
            len(requested_steps),
            len(generated_steps),
        )

    existing_steps = _ordered_steps(existing_norm)
    existing_steps_by_id = {
        str(step.get("id")): step
        for step in existing_steps
        if step.get("id") is not None
    }

    existing_steps_by_token: dict[str, dict] = {}
    existing_steps_by_title: dict[str, dict] = {}
    for step in existing_steps:
        token = _step_identity_token(step)
        if token and token not in existing_steps_by_token:
            existing_steps_by_token[token] = step
        title_key = _normalize_text(_extract_step_name(step))
        if title_key and title_key not in existing_steps_by_title:
            existing_steps_by_title[title_key] = step

    phases, phase_by_source, phase_by_title = _normalize_requested_phases(generated_norm, generated_steps)
    final_steps: list[dict] = []
    request_id_to_final_id: dict[str, str] = {}
    generated_id_to_final_id: dict[str, str] = {}
    matched_requested_pairs: list[tuple[dict, dict]] = []
    used_requested_indices: set[int] = set()
    used_final_step_ids: set[str] = set()

    requested_by_token: dict[str, list[int]] = {}
    requested_by_title: dict[str, list[int]] = {}
    for idx, step in enumerate(requested_steps):
        token = _step_identity_token(step)
        if token:
            requested_by_token.setdefault(token, []).append(idx)
        title_key = _normalize_text(_extract_step_name(step))
        if title_key:
            requested_by_title.setdefault(title_key, []).append(idx)

    for index, generated_step in enumerate(generated_steps, start=1):
        requested_step: dict = {}
        requested_match_index: int | None = None

        generated_token = _step_identity_token(generated_step)
        generated_title_key = _normalize_text(_extract_step_name(generated_step))

        for candidate_index in requested_by_token.get(generated_token, []):
            if candidate_index not in used_requested_indices:
                requested_match_index = candidate_index
                break

        if requested_match_index is None:
            for candidate_index in requested_by_title.get(generated_title_key, []):
                if candidate_index not in used_requested_indices:
                    requested_match_index = candidate_index
                    break

        if requested_match_index is None:
            fallback_index = index - 1
            if fallback_index < len(requested_steps) and fallback_index not in used_requested_indices:
                requested_match_index = fallback_index

        if requested_match_index is not None:
            requested_step = requested_steps[requested_match_index]
            used_requested_indices.add(requested_match_index)

        requested_id = requested_step.get("id")
        requested_id_text = (
            str(requested_id).strip() if requested_id is not None and str(requested_id).strip() else ""
        )

        existing_step = None
        if generated_token:
            existing_step = existing_steps_by_token.get(generated_token)
        if existing_step is None and generated_title_key:
            existing_step = existing_steps_by_title.get(generated_title_key)

        existing_id_text = (
            str(existing_step.get("id")).strip()
            if isinstance(existing_step, dict)
            and existing_step.get("id") is not None
            and str(existing_step.get("id")).strip()
            else ""
        )
        generated_id = generated_step.get("id") if isinstance(generated_step, dict) else None
        generated_id_text = (
            str(generated_id).strip() if generated_id is not None and str(generated_id).strip() else ""
        )

        is_new_requested_step = bool(requested_step) and not requested_id_text

        resolved_id = ""
        if is_new_requested_step:
            resolved_id = str(uuid.uuid4())
            logger.info(
                "Generated new backend step id for newly added requested step: position=%s id=%s",
                index,
                resolved_id,
            )
        elif requested_id_text and requested_id_text not in used_final_step_ids:
            resolved_id = requested_id_text
        elif existing_id_text and existing_id_text not in used_final_step_ids:
            resolved_id = existing_id_text
        elif generated_id_text and generated_id_text not in used_final_step_ids:
            resolved_id = generated_id_text
        else:
            if requested_id_text and requested_id_text in used_final_step_ids:
                logger.warning(
                    "Duplicate requested step id detected during PUT draft reconciliation: position=%s requested_id=%s; generating replacement id",
                    index,
                    requested_id_text,
                )
            resolved_id = str(uuid.uuid4())

        used_final_step_ids.add(resolved_id)

        phase_info = _resolve_requested_phase(
            generated_step,
            index,
            phases,
            phase_by_source,
            phase_by_title,
        )

        existing_step = existing_steps_by_id.get(resolved_id) or existing_step
        reconciled_step = _merge_generated_step_into_requested_step(
            requested_step=requested_step,
            generated_step=generated_step,
            existing_step=existing_step,
            resolved_id=resolved_id,
            step_index=index,
            phase_info=phase_info,
        )
        final_steps.append(reconciled_step)

        if requested_id_text:
            request_id_to_final_id.setdefault(requested_id_text, resolved_id)

        if generated_id_text:
            generated_id_to_final_id.setdefault(generated_id_text, resolved_id)

        if requested_step:
            matched_requested_pairs.append((requested_step, reconciled_step))

    for requested_step, final_step in matched_requested_pairs:
        requested_parent = requested_step.get("parentStepId")
        final_step["parentStepId"] = (
            request_id_to_final_id.get(str(requested_parent)) if requested_parent is not None else None
        )

        requested_map_step = requested_step.get("mapStepId")
        final_step["mapStepId"] = (
            request_id_to_final_id.get(str(requested_map_step)) if requested_map_step is not None else None
        )

        depends_on = requested_step.get("dependsOn")
        if isinstance(depends_on, list):
            remapped_depends: list[str] = []
            for dep in depends_on:
                if dep is None:
                    continue
                dep_text = str(dep)
                remapped_depends.append(request_id_to_final_id.get(dep_text, dep_text))
            final_step["dependsOn"] = remapped_depends

    # Preserve nested phase/subPhase structure.  Prefer the phases from the requested
    # (PUT) payload when it carries a richer multi-subphase arrangement: the generated
    # payload is produced by convert_flow_to_workflow_definition which collapses every
    # phase into a single synthetic subphase, destroying any explicit multi-subphase
    # layout the user built.
    _req_phases_raw = [p for p in list(requested_norm.get("phases") or []) if isinstance(p, dict)]
    _gen_phases_raw = [p for p in list(generated_norm.get("phases") or []) if isinstance(p, dict)]
    _has_multi_subphases_in_requested = any(
        len([sp for sp in list(p.get("subPhases") or []) if isinstance(sp, dict)]) > 1
        for p in _req_phases_raw
    )
    requested_phases = [
        copy.deepcopy(phase)
        for phase in (_req_phases_raw if _has_multi_subphases_in_requested else _gen_phases_raw)
    ]
    has_any_subphases = any(
        isinstance(phase.get("subPhases"), list) and len(phase.get("subPhases")) > 0
        for phase in requested_phases
    )
    if requested_phases and has_any_subphases:
        final_by_id = {
            str(step.get("id")): step
            for step in final_steps
            if step.get("id") is not None
        }

        preserved_phases: list[dict] = []
        preserved_phase_by_source: dict[str, dict] = {}
        preserved_phase_by_title: dict[str, dict] = {}
        used_final_ids: set[str] = set()

        indexed_phases = list(enumerate(requested_phases))
        indexed_phases.sort(
            key=lambda item: (
                (
                    _to_int_or_none(item[1].get("order"))
                    if _to_int_or_none(item[1].get("order")) is not None
                    else (
                        _to_int_or_none(item[1].get("phaseIndex"))
                        if _to_int_or_none(item[1].get("phaseIndex")) is not None
                        else (
                            (_to_int_or_none((item[1].get("layout") or {}).get("columnIndex")) + 1)
                            if _to_int_or_none((item[1].get("layout") or {}).get("columnIndex")) is not None
                            else (item[0] + 1)
                        )
                    )
                ),
                item[0],
            )
        )

        for phase_index, (_, phase_source) in enumerate(indexed_phases, start=1):
            phase_id = str(phase_source.get("id") or f"phase-{phase_index}")
            phase_title = _extract_phase_title_from_phase(phase_source) or f"Phase {phase_index}"
            phase_out = {
                "id": phase_id,
                "order": phase_index,
                "title": phase_title,
                "phaseIndex": phase_index,
                "layout": {"columnIndex": phase_index - 1},
            }
            if phase_source.get("description") is not None:
                phase_out["description"] = phase_source.get("description")
            if phase_source.get("color") is not None:
                phase_out["color"] = phase_source.get("color")

            subphases_out: list[dict] = []
            for subphase_index, subphase_source in enumerate(
                [sp for sp in list(phase_source.get("subPhases") or []) if isinstance(sp, dict)],
                start=1,
            ):
                subphase_id = str(
                    subphase_source.get("id") or f"subphase-{phase_index}-{subphase_index}"
                )
                subphase_out = {
                    "id": subphase_id,
                    "parentPhaseId": phase_id,
                    "order": subphase_index,
                    "title": subphase_source.get("title")
                    or subphase_source.get("subPhaseTitle")
                    or f"Subphase {subphase_index}",
                    "description": subphase_source.get("description") or "",
                    "steps": [],
                }

                for nested_order, requested_nested_step in enumerate(
                    [s for s in list(subphase_source.get("steps") or []) if isinstance(s, dict)],
                    start=1,
                ):
                    requested_nested_id = requested_nested_step.get("id")
                    if requested_nested_id is None:
                        # New step added via frontend — find the matching final_step by title
                        # since new steps have no id in the requested payload.
                        step_title_key = _normalize_text(_extract_step_name(requested_nested_step))
                        matched_new_step = next(
                            (s for s in final_steps
                             if _normalize_text(_extract_step_name(s)) == step_title_key
                             and str(s.get("id") or "") not in used_final_ids),
                            None,
                        )
                        if not matched_new_step:
                            continue
                        nested_step_out = copy.deepcopy(matched_new_step)
                        nested_step_out["order"] = nested_order
                        subphase_out["steps"].append(nested_step_out)
                        used_final_ids.add(str(matched_new_step.get("id") or ""))
                        continue
                    mapped_id = generated_id_to_final_id.get(str(requested_nested_id)) or request_id_to_final_id.get(
                        str(requested_nested_id), str(requested_nested_id)
                    )
                    final_step = final_by_id.get(mapped_id)
                    if not final_step:
                        continue
                    nested_step_out = copy.deepcopy(final_step)
                    nested_step_out["order"] = nested_order
                    subphase_out["steps"].append(nested_step_out)
                    used_final_ids.add(str(mapped_id))

                subphases_out.append(subphase_out)

            phase_out["subPhases"] = subphases_out
            preserved_phases.append(phase_out)
            preserved_phase_by_source[phase_id] = phase_out
            normalized_title = _normalize_text(phase_title)
            if normalized_title and normalized_title not in preserved_phase_by_title:
                preserved_phase_by_title[normalized_title] = phase_out

        # Keep unmatched flat steps visible in nested tree.
        for step in final_steps:
            step_id = str(step.get("id") or "")
            if not step_id or step_id in used_final_ids:
                continue
            phase_id = str(step.get("phaseId") or "")
            phase_target = preserved_phase_by_source.get(phase_id)
            if not phase_target:
                continue
            subphases = phase_target.get("subPhases") or []
            if not subphases:
                subphases = [
                    {
                        "id": f"subphase-{phase_target.get('phaseIndex', 1)}-1",
                        "parentPhaseId": phase_target["id"],
                        "order": 1,
                        "title": "Unspecified Subphase",
                        "description": "",
                        "steps": [],
                    }
                ]
                phase_target["subPhases"] = subphases

            nested_step_out = copy.deepcopy(step)
            nested_step_out["order"] = len(subphases[0].get("steps") or []) + 1
            subphases[0]["steps"].append(nested_step_out)

        phases = preserved_phases
        phase_by_source = preserved_phase_by_source
        phase_by_title = preserved_phase_by_title

        # Reflect subphase assignment on flat steps for UI consumers that rely on
        # top-level step fields in workflow-definition shape.
        step_subphase_id: dict[str, str] = {}
        for phase in phases:
            for subphase in list(phase.get("subPhases") or []):
                subphase_id = subphase.get("id")
                for nested_step in list(subphase.get("steps") or []):
                    sid = nested_step.get("id")
                    if sid is not None and subphase_id is not None:
                        step_subphase_id[str(sid)] = str(subphase_id)

        for step in final_steps:
            sid = step.get("id")
            if sid is None:
                continue
            resolved_subphase_id = step_subphase_id.get(str(sid))
            if resolved_subphase_id:
                step["subPhaseId"] = resolved_subphase_id

    workflow_source = copy.deepcopy(requested_norm.get("workflow") or {})
    if not workflow_source and requested_norm.get("workflow_title"):
        workflow_source = {"title": requested_norm.get("workflow_title")}

    if not workflow_source:
        workflow_source = copy.deepcopy(
            existing_norm.get("workflow")
            or generated_norm.get("workflow")
            or {}
        )

    workflow = {
        "id": workflow_source.get("id") or f"workflow-{uuid.uuid4()}",
        "title": workflow_source.get("title") or "Workflow",
    }

    # Strip subphases with no steps before saving to DB so GET /draft returns clean data.
    # Re-number order contiguously after filtering to avoid gaps (e.g. orders 1, 3).
    for _phase in phases:
        if isinstance(_phase, dict) and isinstance(_phase.get("subPhases"), list):
            _phase["subPhases"] = [
                sp for sp in _phase["subPhases"]
                if isinstance(sp, dict) and len(sp.get("steps") or []) > 0
            ]
            for _idx, _sp in enumerate(_phase["subPhases"], start=1):
                _sp["order"] = _idx

    return {
        "edges": _build_edges_from_step_relationships(final_steps),
        "steps": final_steps,
        "phases": phases,
        "$schema": str(
            requested_norm.get("$schema")
            or existing_norm.get("$schema")
            or generated_norm.get("$schema")
            or "workflow-definition"
        ),
        "version": str(
            requested_norm.get("version")
            or existing_norm.get("version")
            or generated_norm.get("version")
            or "1"
        ),
        "workflow": workflow,
        "execution": _build_reconciled_execution(
            existing_flow=existing_norm,
            requested_flow=requested_norm,
            generated_flow=generated_norm,
            final_steps=final_steps,
            phases=phases,
            phase_by_source=phase_by_source,
            phase_by_title=phase_by_title,
        ),
    }


def _step_definitions_match(existing_step: dict, incoming_step: dict) -> bool:
    """Return True when two steps represent the same definition.

    We treat a step as unchanged when non-empty definition fields do not conflict
    across name/description/phase/agent signatures.
    """
    ex_name = _normalize_text(_extract_step_name(existing_step))
    in_name = _normalize_text(_extract_step_name(incoming_step))
    ex_desc = _normalize_text(_extract_step_description(existing_step))
    in_desc = _normalize_text(_extract_step_description(incoming_step))
    ex_phase = _normalize_text(_extract_step_phase(existing_step))
    in_phase = _normalize_text(_extract_step_phase(incoming_step))
    ex_agent = _extract_agent_signature(existing_step)
    in_agent = _extract_agent_signature(incoming_step)

    has_any_definition = bool(ex_name or in_name or ex_desc or in_desc)
    if not has_any_definition:
        return False

    if ex_name and in_name and ex_name != in_name:
        return False
    if ex_desc and in_desc and ex_desc != in_desc:
        return False
    if ex_phase and in_phase and ex_phase != in_phase:
        return False

    # Only enforce agent equality when both sides contain concrete agent data.
    if any(ex_agent) and any(in_agent) and ex_agent != in_agent:
        return False

    return True


def normalize_flow_indexing(flow: dict | None) -> dict:
    """Renumber phases, subphases, and steps contiguously across both flow shapes.

    A flow can carry two parallel representations: the nested
    ``phases -> subPhases -> steps`` tree and a flat top-level ``steps`` array.
    This is the single source of truth for ordering/numbering so the two cannot
    drift and a deleted middle step never leaves a gap. It:

    - renumbers ``phases`` -> ``order``/``phaseIndex`` = 1..N by sorted position;
    - renumbers each phase's ``subPhases`` -> ``order`` = 1..M;
    - assigns steps a global ``stepNumber``/``stepIndex`` (and ``step_id`` /
      ``Step No.`` labels + ``layout.rowIndex``), with nested ``order`` kept as the
      per-subphase sequence;
    - reorders/renumbers the flat array to match the nested numbering by step id.

    All ids are preserved, so ``phaseId`` / ``parentPhaseId`` / step-id references
    stay valid. The function is idempotent — running it twice is a no-op.
    """
    if not isinstance(flow, dict):
        return {"steps": []}

    flow_out = dict(flow)

    step_number_by_id: dict[str, int] = {}
    nested_order: list[str] = []  # step ids in canonical nested order

    phases = flow_out.get("phases")
    if isinstance(phases, list) and phases:
        sorted_phases = sorted(
            [p for p in phases if isinstance(p, dict)],
            key=lambda p: (_to_int_or_none(p.get("order")) or _to_int_or_none(p.get("phaseIndex")) or 0),
        )
        global_step = 0
        for phase_index, phase in enumerate(sorted_phases, start=1):
            phase["order"] = phase_index
            phase["phaseIndex"] = phase_index

            subphases = phase.get("subPhases")
            if not isinstance(subphases, list) or not subphases:
                continue
            sorted_subphases = sorted(
                [sp for sp in subphases if isinstance(sp, dict)],
                key=lambda sp: _to_int_or_none(sp.get("order")) or 0,
            )
            phase["subPhases"] = sorted_subphases
            for subphase_index, subphase in enumerate(sorted_subphases, start=1):
                subphase["order"] = subphase_index
                steps = subphase.get("steps")
                if not isinstance(steps, list):
                    continue
                seq = 0
                for step in steps:
                    if not isinstance(step, dict):
                        continue
                    global_step += 1
                    seq += 1
                    _apply_step_numbering(step, global_number=global_step, nested_order=seq)
                    sid = step.get("id")
                    if sid is not None:
                        step_number_by_id[str(sid)] = global_step
                        nested_order.append(str(sid))
        flow_out["phases"] = sorted_phases

    flat_steps = flow_out.get("steps")
    if isinstance(flat_steps, list) and flat_steps:
        valid_flat = [s for s in flat_steps if isinstance(s, dict)]
        if step_number_by_id:
            # Align the flat array with the canonical nested numbering and order.
            order_index = {sid: i for i, sid in enumerate(nested_order)}
            valid_flat.sort(key=lambda s: order_index.get(str(s.get("id")), len(order_index)))
            for step in valid_flat:
                number = step_number_by_id.get(str(step.get("id")))
                if number is not None:
                    _apply_step_numbering(step, global_number=number, nested_order=number)
        else:
            # Flat-only (legacy) flow with no nested phases: renumber by position.
            for position, step in enumerate(valid_flat, start=1):
                _apply_step_numbering(step, global_number=position, nested_order=position)
        flow_out["steps"] = valid_flat

    return flow_out


def _apply_step_numbering(step: dict, *, global_number: int, nested_order: int) -> None:
    """Write contiguous numbering fields onto a single step dict in place."""
    step["order"] = nested_order
    step["stepIndex"] = global_number
    step["stepNumber"] = global_number
    step["step_id"] = f"Step: {global_number}"
    step["Step No."] = f"Step {global_number}"
    layout = step.get("layout")
    if isinstance(layout, dict):
        layout["rowIndex"] = global_number


def merge_incoming_flow_with_existing_step_state(existing_flow: dict | None, incoming_flow: dict | None) -> dict:
    """Merge incoming flow with existing draft step identity/state.

    For unchanged step definitions, preserve existing step UUID and execution
    status so already-completed outputs remain linked.
    """
    if not isinstance(incoming_flow, dict):
        return incoming_flow or {"steps": []}

    if not isinstance(existing_flow, dict):
        return incoming_flow

    incoming_steps = list(incoming_flow.get("steps") or [])
    existing_steps = list(existing_flow.get("steps") or [])
    if not incoming_steps or not existing_steps:
        return incoming_flow

    existing_by_index: dict[int, dict] = {}
    existing_by_signature: dict[tuple[str, str], dict] = {}
    existing_by_step_label: dict[str, dict] = {}
    existing_by_step_number: dict[int, dict] = {}

    for existing_step in existing_steps:
        if not isinstance(existing_step, dict):
            continue
        idx = _extract_step_index(existing_step)
        if idx is not None:
            existing_by_index[idx] = existing_step

        step_label = str(existing_step.get("step_id") or existing_step.get("Step No.") or "").strip()
        if step_label:
            existing_by_step_label.setdefault(_normalize_text(step_label), existing_step)

        step_number = _to_int_or_none(existing_step.get("stepNumber") or existing_step.get("step_number"))
        if step_number is None and step_label:
            try:
                m = re.search(r"(\d+)", step_label)
                step_number = _to_int_or_none(m.group(1)) if m else None
            except Exception:
                step_number = None
        if step_number is not None:
            existing_by_step_number.setdefault(step_number, existing_step)

        key = (
            _normalize_text(_extract_step_name(existing_step)),
            _normalize_text(_extract_step_description(existing_step)),
        )
        if key != ("", ""):
            existing_by_signature[key] = existing_step

    consumed_existing: set[int] = set()

    def _claim(candidate: dict | None) -> dict | None:
        if not isinstance(candidate, dict) or id(candidate) in consumed_existing:
            return None
        consumed_existing.add(id(candidate))
        return candidate

    incoming_dicts = [s for s in incoming_steps if isinstance(s, dict)]
    matches: list[dict | None] = [None] * len(incoming_dicts)

    # Pass 1 — content signature (stable across regenerated ids and deletes).
    for i, incoming_step in enumerate(incoming_dicts):
        key = (
            _normalize_text(_extract_step_name(incoming_step)),
            _normalize_text(_extract_step_description(incoming_step)),
        )
        if key == ("", ""):
            continue
        candidate = existing_by_signature.get(key)
        if candidate is not None and _step_definitions_match(candidate, incoming_step):
            matches[i] = _claim(candidate)

    # Pass 2 — positional fallback (label → number → index) for still-unmatched
    # incoming steps, claiming only existing records not already consumed above.
    for i, incoming_step in enumerate(incoming_dicts):
        if matches[i] is not None:
            continue

        incoming_label = str(incoming_step.get("step_id") or incoming_step.get("Step No.") or "").strip()
        incoming_number = _to_int_or_none(incoming_step.get("stepNumber") or incoming_step.get("step_number"))
        if incoming_number is None and incoming_label:
            try:
                m = re.search(r"(\d+)", incoming_label)
                incoming_number = _to_int_or_none(m.group(1)) if m else None
            except Exception:
                incoming_number = None

        candidate = None
        if incoming_label:
            candidate = _claim(existing_by_step_label.get(_normalize_text(incoming_label)))
        if candidate is None and incoming_number is not None:
            candidate = _claim(existing_by_step_number.get(incoming_number))
        if candidate is None:
            idx = _extract_step_index(incoming_step)
            if idx is not None:
                idx_candidate = existing_by_index.get(idx)
                if idx_candidate is not None and _step_definitions_match(idx_candidate, incoming_step):
                    candidate = _claim(idx_candidate)
        matches[i] = candidate

    merged_steps: list[dict] = []
    id_remap: dict[str, str] = {}
    for i, incoming_step in enumerate(incoming_dicts):
        merged_step = dict(incoming_step)
        matched_existing = matches[i]

        if matched_existing:
            original_incoming_id = merged_step.get("id")
            preserved_id = matched_existing.get("id")
            if preserved_id:
                merged_step["id"] = preserved_id
                if original_incoming_id and str(original_incoming_id) != str(preserved_id):
                    id_remap[str(original_incoming_id)] = str(preserved_id)

            existing_status = matched_existing.get("status")
            incoming_status = merged_step.get("status")
            if existing_status and (incoming_status is None or str(incoming_status).strip() == ""):
                merged_step["status"] = existing_status

            for passthrough_key in ("step_full_name", "updated_at"):
                if matched_existing.get(passthrough_key) and not merged_step.get(passthrough_key):
                    merged_step[passthrough_key] = matched_existing.get(passthrough_key)

        merged_steps.append(merged_step)

    flow_out = dict(incoming_flow)
    flow_out["steps"] = merged_steps

    # Keep nested v2.5 phase/subPhase steps aligned with the preserved top-level
    # steps: remap regenerated ids back to preserved ids and carry preserved status
    # so the nested tree (which the frontend renders) cannot drift from the flat array.
    preserved_status_by_id = {
        str(step.get("id")): step.get("status")
        for step in merged_steps
        if step.get("id") is not None and step.get("status")
    }
    try:
        for phase in list(flow_out.get("phases") or []):
            if not isinstance(phase, dict):
                continue
            for subphase in list(phase.get("subPhases") or []):
                if not isinstance(subphase, dict):
                    continue
                for step in list(subphase.get("steps") or []):
                    if not isinstance(step, dict):
                        continue
                    current_id = step.get("id")
                    if current_id is not None and str(current_id) in id_remap:
                        current_id = id_remap[str(current_id)]
                        step["id"] = current_id
                    nested_status = step.get("status")
                    if (nested_status is None or str(nested_status).strip() == "") and str(current_id) in preserved_status_by_id:
                        step["status"] = preserved_status_by_id[str(current_id)]
    except Exception:
        logger.debug("Failed to sync nested phase steps with preserved top-level steps", exc_info=True)

    # Carry journey_description: prefer incoming, fall back to existing.
    incoming_desc = incoming_flow.get("journey_description")
    existing_desc = existing_flow.get("journey_description") if isinstance(existing_flow, dict) else None
    resolved_desc = incoming_desc or existing_desc
    if resolved_desc:
        flow_out["journey_description"] = resolved_desc

    # Carry journey_title: prefer incoming, fall back to existing.
    incoming_title_jt = incoming_flow.get("journey_title")
    existing_title_jt = existing_flow.get("journey_title") if isinstance(existing_flow, dict) else None
    resolved_title = incoming_title_jt or existing_title_jt
    if resolved_title:
        flow_out["journey_title"] = resolved_title

    # Preserve existing execution stepStates entries for retained step UUIDs.
    try:
        existing_exec = (existing_flow.get("execution") or {}) if isinstance(existing_flow, dict) else {}
        incoming_exec = dict(flow_out.get("execution") or {})
        existing_step_states = dict(existing_exec.get("stepStates") or {})
        incoming_step_states = dict(incoming_exec.get("stepStates") or {})
        if id_remap and incoming_step_states:
            remapped_states: dict[str, dict] = {}
            for state_step_id, state_val in incoming_step_states.items():
                target_id = id_remap.get(str(state_step_id), str(state_step_id))
                if target_id not in remapped_states:
                    remapped_states[target_id] = state_val
            incoming_step_states = remapped_states

        for step in merged_steps:
            sid = step.get("id")
            if sid and sid in existing_step_states and sid not in incoming_step_states:
                incoming_step_states[sid] = existing_step_states[sid]

        incoming_exec["stepStates"] = incoming_step_states
        flow_out["execution"] = incoming_exec
    except Exception:
        logger.debug("Failed to merge execution.stepStates for incoming flow", exc_info=True)

    # Final pass: renumber phases/subphases/steps contiguously across both the
    # nested and flat representations so a deleted middle step leaves no gap.
    return normalize_flow_indexing(flow_out)


def patch_draft_top_level_fields(journey_id: UUID, fields: dict) -> bool:
    """Patch specific top-level keys into the latest draft's flow_json without touching steps.

    Fetches the latest JourneyDraft, merges the supplied ``fields`` dict into its
    ``flow_json`` at the top level (only the provided keys are written), and saves a
    new draft row.  All existing phases/steps/execution data is preserved.

    Returns True on success, False if no draft found or an error occurred.
    """
    if not fields:
        return False
    try:
        _jid = UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id
    except Exception:
        return False

    try:
        with Session(engine) as session:
            stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == _jid)
                .order_by(
                    desc(JourneyDraft.updated_at),
                    desc(JourneyDraft.draft_id),
                )
            )
            draft = session.exec(stmt).first()
            if not draft:
                return False

            existing_flow = draft.flow_json or {}
            if isinstance(existing_flow, str):
                try:
                    existing_flow = json.loads(existing_flow)
                except Exception:
                    existing_flow = {}

            updated_flow = dict(existing_flow)
            for k, v in fields.items():
                if v is not None:
                    updated_flow[k] = v

            prev_latest = session.exec(
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == _jid)
                .where(JourneyDraft.is_latest == True)
                .with_for_update()
            ).first()
            if prev_latest:
                prev_latest.is_latest = False
                session.add(prev_latest)

            try:
                next_draft_number = (
                    session.exec(
                        select(func.max(JourneyDraft.draft_number))
                        .where(JourneyDraft.journey_id == _jid)
                    ).one() or 0
                ) + 1
            except Exception:
                next_draft_number = 1

            new_draft = JourneyDraft(
                journey_id=_jid,
                project_id=draft.project_id,
                flow_json=updated_flow,
                execution_payload=draft.execution_payload,
                flow_metadata=draft.flow_metadata or {},
                draft_number=next_draft_number,
                is_latest=True,
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=datetime.now(timezone.utc),
                version_id=draft.version_id,
                is_draft=draft.is_draft,
                version_tag=draft.version_tag,
            )
            session.add(new_draft)
            session.commit()
            logger.debug("patch_draft_top_level_fields: patched journey %s with keys %s", _jid, list(fields.keys()))
            return True
    except Exception:
        logger.debug("patch_draft_top_level_fields failed for journey %s", journey_id, exc_info=True)
        return False


def patch_draft_flow_metadata(journey_id: UUID, fields: dict) -> bool:
    """Merge ``fields`` into the latest draft's ``flow_metadata`` and save a new draft row.

    Same in-place-via-new-row pattern as :func:`patch_draft_top_level_fields`, but
    targets the ``flow_metadata`` JSONB column. Only the provided keys are written;
    existing keys are preserved. ``None`` values are skipped.
    """
    if not fields:
        return False
    try:
        _jid = UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id
    except Exception:
        return False

    try:
        with Session(engine) as session:
            stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == _jid)
                .order_by(
                    desc(JourneyDraft.updated_at),
                    desc(JourneyDraft.draft_id),
                )
            )
            draft = session.exec(stmt).first()
            if not draft:
                return False

            existing_meta = draft.flow_metadata or {}
            if isinstance(existing_meta, str):
                try:
                    existing_meta = json.loads(existing_meta)
                except Exception:
                    existing_meta = {}

            updated_meta = dict(existing_meta)
            for k, v in fields.items():
                if v is not None:
                    updated_meta[k] = v

            if updated_meta == existing_meta:
                return True

            prev_latest = session.exec(
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == _jid)
                .where(JourneyDraft.is_latest == True)
                .with_for_update()
            ).first()
            if prev_latest:
                prev_latest.is_latest = False
                session.add(prev_latest)

            try:
                next_draft_number = (
                    session.exec(
                        select(func.max(JourneyDraft.draft_number))
                        .where(JourneyDraft.journey_id == _jid)
                    ).one() or 0
                ) + 1
            except Exception:
                next_draft_number = 1

            new_draft = JourneyDraft(
                journey_id=_jid,
                project_id=draft.project_id,
                flow_json=draft.flow_json or {},
                execution_payload=draft.execution_payload,
                flow_metadata=updated_meta,
                draft_number=next_draft_number,
                is_latest=True,
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=datetime.now(timezone.utc),
                version_id=draft.version_id,
                is_draft=draft.is_draft,
                version_tag=draft.version_tag,
            )
            session.add(new_draft)
            session.commit()
            logger.debug("patch_draft_flow_metadata: patched journey %s with keys %s", _jid, list(fields.keys()))
            return True
    except Exception:
        logger.debug("patch_draft_flow_metadata failed for journey %s", journey_id, exc_info=True)
        return False


def _resolve_version_scoped_base_flow(
    draft_update_context: dict | None,
    version_id: UUID | None,
) -> tuple[bool, dict | None]:
    """Return a server-resolved PUT baseline only for version-scoped updates."""
    if version_id is None or not isinstance(draft_update_context, dict):
        return False, None

    base_flow = draft_update_context.get("base_flow")
    if isinstance(base_flow, str):
        try:
            base_flow = json.loads(base_flow)
        except (TypeError, json.JSONDecodeError):
            return False, None

    if isinstance(base_flow, dict):
        return True, copy.deepcopy(base_flow)

    return False, None


def persist_flow_json_and_emit_event(
    chat_id: UUID,
    project_id: UUID | None,
    flow_json: dict,
    execution_payload: dict | None = None,
    existing_journey_id: UUID | None = None,
    draft_update_context: dict | None = None,
    tenant_id: str | None = None,
    ih_workflow_id: str | None = None,
    external_ref: dict | None = None,
    user_id: str | None = None,
) -> tuple[UUID | None, dict | None]:
    """Create or update a journey's flow_json and return (journey_id, system_event).

    If `existing_journey_id` is provided, this will append a new `JourneyDraft`
    for that journey. Otherwise it will call the higher-level `create_journey`
    service to create a new journey and return the created id.
    """
    try:
        from app.services.journey_service import create_journey

        draft_version_id = (
            draft_update_context.get("version_id")
            if isinstance(draft_update_context, dict)
            else None
        )
        draft_is_draft = bool(
            draft_update_context.get("is_draft", False)
            if isinstance(draft_update_context, dict)
            else False
        )
        draft_version_tag = (
            draft_update_context.get("version_tag")
            if isinstance(draft_update_context, dict)
            else None
        )

        # Update existing journey by creating a new draft
        if existing_journey_id:
            with Session(engine) as session:
                has_version_base, existing_flow = _resolve_version_scoped_base_flow(
                    draft_update_context,
                    draft_version_id,
                )
                if not has_version_base:
                    try:
                        latest_stmt = (
                            select(JourneyDraft)
                            .where(JourneyDraft.journey_id == UUID(str(existing_journey_id)))
                            .order_by(desc(JourneyDraft.updated_at))
                        )
                        latest_draft = session.exec(latest_stmt).first()
                        if latest_draft and latest_draft.flow_json:
                            existing_flow = latest_draft.flow_json
                            if isinstance(existing_flow, str):
                                try:
                                    existing_flow = json.loads(existing_flow)
                                except Exception:
                                    existing_flow = None
                    except Exception:
                        logger.debug("Failed to load latest draft for merge on journey %s", existing_journey_id, exc_info=True)

                try:
                    # convert incoming flow to workflow-definition shape before persisting
                    try:
                        flow_to_store = convert_flow_to_workflow_definition(flow_json)
                    except Exception:
                        flow_to_store = flow_json

                    try:
                        requested_flow = (
                            draft_update_context.get("requested_flow")
                            if isinstance(draft_update_context, dict)
                            else None
                        )
                        if requested_flow is not None:
                            flow_to_store = reconcile_put_draft_update_flow(
                                existing_flow=existing_flow,
                                requested_flow=requested_flow,
                                generated_flow=flow_to_store,
                            )
                        elif existing_flow:
                            flow_to_store = merge_incoming_flow_with_existing_step_state(existing_flow, flow_to_store)
                    except Exception:
                        logger.exception(
                            "Failed PUT draft reconciliation for journey %s; falling back to generic merge",
                            existing_journey_id,
                        )
                        if existing_flow:
                            flow_to_store = merge_incoming_flow_with_existing_step_state(existing_flow, flow_to_store)

                    _dump = json.dumps(flow_to_store, ensure_ascii=False)
                except Exception:
                    try:
                        _dump = str(flow_json)
                    except Exception:
                        _dump = "<unserializable>"
                logger.debug("Persisting new draft for existing journey %s: %s", existing_journey_id, _dump)

                _ej_id = UUID(str(existing_journey_id))
                try:
                    prev_latest = session.exec(
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == _ej_id)
                        .where(JourneyDraft.is_latest == True)
                        .with_for_update()
                    ).first()
                    if prev_latest:
                        prev_latest.is_latest = False
                        session.add(prev_latest)
                except Exception:
                    logger.debug("Failed to demote previous latest draft", exc_info=True)

                try:
                    next_draft_number = (
                        session.exec(
                            select(func.max(JourneyDraft.draft_number))
                            .where(JourneyDraft.journey_id == _ej_id)
                        ).one() or 0
                    ) + 1
                except Exception:
                    next_draft_number = 1

                new_draft = JourneyDraft(
                    journey_id=_ej_id,
                    project_id=project_id,
                    flow_json=flow_to_store,
                    flow_metadata={},
                    execution_payload=execution_payload,
                    draft_number=next_draft_number,
                    is_latest=True,
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=datetime.now(timezone.utc),
                    ih_workflow_id=ih_workflow_id,
                    version_id=draft_version_id,
                    is_draft=draft_is_draft,
                    version_tag=draft_version_tag,
                )
                session.add(new_draft)
                session.commit()

            system_event = {
                "type": "system_generated",
                "metadata": {
                    "event": "journey_created",
                    "journey_id": str(existing_journey_id),
                    "message": "Journey updated successfully",
                },
            }
            return existing_journey_id, system_event

        # Create a new journey via the journey service
        try:
            # convert to workflow-definition for storage
            try:
                flow_to_store = convert_flow_to_workflow_definition(flow_json)
            except Exception:
                flow_to_store = flow_json
            _dump = json.dumps(flow_to_store, ensure_ascii=False)
        except Exception:
            try:
                _dump = str(flow_json)
            except Exception:
                _dump = "<unserializable>"
        logger.debug("Creating new journey for chat %s with flow_json=%s", chat_id, _dump)

        journey_dict = create_journey(
            chat_id=str(chat_id),
            flow_json=flow_to_store,
            execution_payload=execution_payload or {},
            project_id=str(project_id) if project_id else None,
            tenant_id=tenant_id,
            source_type="User-created",
            repo_config=None,
            ih_workflow_id=ih_workflow_id,
            external_ref=external_ref,
        )

        new_jid = UUID(journey_dict["journey_id"])

        try:
            from app.helpers import canvas_otel
            _phase_count = len(flow_json.get("phases", [])) if isinstance(flow_json, dict) else 0
            _step_count = len(flow_json.get("steps", [])) if isinstance(flow_json, dict) else 0
            logger.info(
                "canvas_otel: emitting canvas.journey.created for journey=%s chat=%s phases=%s steps=%s",
                new_jid, chat_id, _phase_count, _step_count,
            )
            canvas_otel.record_journey_created(
                journey_id=str(new_jid),
                chat_id=str(chat_id),
                project_id=str(project_id) if project_id else "",
                project_name=str(project_id) if project_id else "",
                phase_count=_phase_count,
                step_count=_step_count,
                actor_id=str(user_id) if user_id else "",
                actor_name=str(user_id) if user_id else "",
            )
        except Exception:
            logger.error("Failed to emit canvas_otel.record_journey_created", exc_info=True)

        system_event = {
            "type": "system_generated",
            "metadata": {
                "event": "journey_created",
                "journey_id": str(new_jid),
                "message": "Journey created successfully",
            },
        }

        return new_jid, system_event

    except Exception as e:
        logger.error("Failed to persist flow_json for chat %s: %s", chat_id, e, exc_info=True)
        raise


def create_journey_from_flow(chat_id: UUID, project_id: UUID | None, flow_json: dict, tenant_id: str | None = None) -> UUID:
    """Thin wrapper around `create_journey` that returns a UUID."""
    from app.services.journey_service import create_journey

    journey_dict = create_journey(
        chat_id=str(chat_id),
        flow_json=flow_json,
        project_id=str(project_id) if project_id else None,
        tenant_id=tenant_id,
        source_type="User-created",
        repo_config=None,
    )
    return UUID(journey_dict["journey_id"])

def convert_flow_to_workflow_definition(flow_json: dict, workflow_id: str | None = None, title: str | None = None) -> dict:
    """Convert an existing `flow_json` into a workflow-definition-v2.5 schema.

    Outputs a nested phases → subPhases → steps structure. If the input is already
    v2.5 it is returned unchanged. Legacy v1 flat-steps documents are converted.

    Args:
        flow_json: Existing flow_json with `steps` (or already v2.5 with `phases`).
        workflow_id: Optional id for the workflow (defaults to a new uuid).
        title: Optional workflow title.

    Returns:
        A dict following the workflow-definition-v2.5 structure.
    """
    if not flow_json:
        flow_json = {"steps": []}

    def _flatten_steps_for_compat(phases: list[Any]) -> list[dict]:
        """Build a legacy-compatible top-level steps array from v2.5 phases/subPhases."""
        flat_steps: list[dict] = []
        global_index = 0

        for phase in list(phases or []):
            if not isinstance(phase, dict):
                continue
            phase_id = phase.get("id")
            phase_title = phase.get("title") or ""
            phase_num = _to_int_or_none(phase.get("phaseIndex") or phase.get("order"))

            for subphase in list(phase.get("subPhases") or []):
                if not isinstance(subphase, dict):
                    continue
                for step in list(subphase.get("steps") or []):
                    if not isinstance(step, dict):
                        continue

                    global_index += 1
                    compat = copy.deepcopy(step)
                    step_number = _to_int_or_none(compat.get("stepNumber") or compat.get("step_number"))
                    if step_number is None:
                        parsed_step_no = str(compat.get("Step No.") or compat.get("step_id") or "").strip()
                        m = re.search(r"(\d+)", parsed_step_no)
                        step_number = _to_int_or_none(m.group(1)) if m else None
                    if step_number is None:
                        step_number = global_index

                    compat["order"] = _to_int_or_none(compat.get("order")) or global_index
                    compat["stepIndex"] = _to_int_or_none(compat.get("stepIndex")) or global_index
                    compat["stepNumber"] = step_number
                    compat["stepName"] = compat.get("stepName") or compat.get("title") or f"Step {global_index}"
                    compat["Step Name"] = compat.get("Step Name") or compat["stepName"]
                    compat["stepDescription"] = (
                        compat.get("stepDescription")
                        or compat.get("step_description")
                        or compat.get("description")
                        or ""
                    )
                    compat["description"] = compat.get("description") or compat["stepDescription"]
                    compat["Step No."] = compat.get("Step No.") or f"Step: {step_number}"
                    compat["step_id"] = compat.get("step_id") or compat["Step No."]
                    compat["phaseId"] = compat.get("phaseId") or phase_id
                    compat["subPhaseId"] = compat.get("subPhaseId") or subphase.get("id")
                    compat["phaseTitle"] = compat.get("phaseTitle") or phase_title
                    compat["phaseDescription"] = compat.get("phaseDescription") or phase.get("description") or ""
                    compat["subPhaseDescription"] = compat.get("subPhaseDescription") or subphase.get("description") or ""
                    compat["phase"] = compat.get("phase") or {
                        "phaseNum": phase_num,
                        "phaseName": phase_title,
                    }

                    flat_steps.append(compat)

        return flat_steps

    # Pass through documents that are already in v2.5 format, but ensure
    # backward-compatible top-level `steps` exists for legacy status/update paths.
    if isinstance(flow_json, dict) and flow_json.get("$schema") == "workflow-definition-v2.5":
        flow_copy = copy.deepcopy(flow_json)
        flow_copy.pop("edges", None)
        if not isinstance(flow_copy.get("steps"), list) or not flow_copy.get("steps"):
            flow_copy["steps"] = _flatten_steps_for_compat(list(flow_copy.get("phases") or []))
        # journey_description is already present in flow_copy if set before conversion
        return flow_copy

    incoming_title = (
        title
        or flow_json.get("workflow_title")
        or (flow_json.get("workflow") or {}).get("title")
    )

    flat_steps = list(flow_json.get("steps") or [])

    # --- Build an ordered phases dict keyed by phase id ---
    # phases_order preserves insertion order; phases_data holds metadata + step buckets.
    phases_order: list[str] = []
    phases_data: dict[str, dict] = {}

    def _get_or_create_phase(pid: str, phase_num: int | None, phase_title: str, phase_description: str = "") -> dict:
        if pid not in phases_data:
            idx = phase_num if phase_num is not None else (len(phases_data) + 1)
            phases_data[pid] = {
                "id": pid,
                "order": idx,
                "phaseIndex": idx,
                "title": phase_title or f"Phase {idx}",
                "description": phase_description,
                "step_counter": 0,
                "steps": [],
            }
            phases_order.append(pid)
        else:
            if not phases_data[pid].get("description") and phase_description:
                phases_data[pid]["description"] = phase_description
        return phases_data[pid]

    for s in sorted(flat_steps, key=lambda x: x.get("order") or x.get("stepIndex") or 0):
        pid = s.get("phaseId") or (s.get("phase") or {}).get("phaseId")
        phase_num = None
        try:
            phase_num = int((s.get("phase") or {}).get("phaseNum") or s.get("phaseNum") or 0) or None
        except Exception:
            phase_num = None

        if not pid:
            pid = f"phase-{phase_num if phase_num else 1}"

        phase_title = (
            s.get("phaseTitle")
            or (s.get("phase") or {}).get("phaseName")
            or f"Phase {phase_num if phase_num else (len(phases_data) + 1)}"
        )

        phase_description = (
            s.get("phaseDescription")
            or (s.get("phase") or {}).get("phaseDescription")
            or ""
        )

        phase = _get_or_create_phase(pid, phase_num, phase_title, phase_description)
        phase["step_counter"] += 1
        seq = phase["step_counter"]
        p_idx = phase["phaseIndex"]

        step_id = s.get("id") or str(uuid.uuid4())
        step_title = s.get("stepName") or s.get("step_full_name") or s.get("title") or f"Step {seq}"
        step_desc = (
            s.get("step_description")
            or s.get("stepDescription")
            or s.get("description")
            or ""
        )
        step_number = _to_int_or_none(s.get("stepNumber") or s.get("step_number"))
        if step_number is None:
            parsed_step_no = str(s.get("Step No.") or s.get("step_id") or "").strip()
            m = re.search(r"(\d+)", parsed_step_no)
            step_number = _to_int_or_none(m.group(1)) if m else None
        if step_number is None:
            step_number = seq

        mapped_step = {
            "id": step_id,
            "order": seq,
            "step_id": f"Step: {step_number}",
            "title": step_title,
            "status": s.get("status") or "pending",
            "stepType": s.get("stepType") or s.get("type") or "task",
            "step_description": step_desc,
            "skills": s.get("skills") or [],
            "justification": s.get("justification") or "",
            "toolMetadata": s.get("toolMetadata") or {},
            "dependsOn": s.get("dependsOn") or [],
            "isParallelizable": s.get("isParallelizable") or False,
            "primaryAgent": s.get("primaryAgent") or {"agentId": ""},
            "primaryScore": s.get("primaryScore") or 0,
            "secondaryAgents": s.get("secondaryAgents") or [],
        }
        phase["steps"].append(mapped_step)

    # If no flat steps but phases_input present (e.g. partial v1 doc with only phases),
    # at minimum create empty phase entries so the output is well-formed.
    if not flat_steps:
        for p in list(flow_json.get("phases") or []):
            if not isinstance(p, dict):
                continue
            try:
                phase_num = int(p.get("phaseIndex") or p.get("order") or 0) or None
            except Exception:
                phase_num = None
            pid = p.get("id") or f"phase-{phase_num if phase_num else (len(phases_data) + 1)}"
            phase_title = p.get("title") or p.get("phase_title") or f"Phase {len(phases_data) + 1}"
            _get_or_create_phase(pid, phase_num, phase_title)

    # --- Assemble final v2.5 phases with subPhases ---
    # Collect subPhaseDescription from steps to propagate to the subPhase level
    final_phases: list[dict] = []
    for pid in phases_order:
        p = phases_data[pid]
        subphase_id = f"subphase-{p['phaseIndex']}-1"
        # Derive subPhaseDescription from the first step that has one
        sub_phase_desc = ""
        for st in p["steps"]:
            candidate = st.get("subPhaseDescription") or ""
            if candidate:
                sub_phase_desc = candidate
                break
        subphase = {
            "id": subphase_id,
            "parentPhaseId": p["id"],
            "title": p["title"],
            "order": 1,
            "description": sub_phase_desc,
            "steps": p["steps"],
        }
        final_phases.append({
            "id": p["id"],
            "order": p["order"],
            "title": p["title"],
            "phaseIndex": p["phaseIndex"],
            "description": p.get("description") or "",
            "subPhases": [subphase],
        })

    workflow_def = {
        "$schema": "workflow-definition-v2.5",
        "version": "2.5",
        "workflow": {
            "id": workflow_id or f"workflow-{uuid.uuid4()}",
            "title": incoming_title or "Workflow",
            "description": "",
        },
        "phases": final_phases,
        "execution": {
            "status": "idle",
            "progress": {
                "percentage": 0,
                "success": 0,
                "failed": 0,
                "warning": 0,
                "timeElapsed": "00:00",
            },
        },
    }

    incoming_description = flow_json.get("journey_description") if isinstance(flow_json, dict) else None
    if incoming_description:
        workflow_def["journey_description"] = incoming_description

    incoming_jt = flow_json.get("journey_title") if isinstance(flow_json, dict) else None
    if incoming_jt:
        workflow_def["journey_title"] = incoming_jt

    workflow_def["steps"] = _flatten_steps_for_compat(list(workflow_def.get("phases") or []))
    return workflow_def


def append_or_create_draft(
    journey_id: UUID,
    project_id: UUID | None,
    flow_json: dict | None = None,
    step_obj: dict | None = None,
    insert_index: int | None = None,
    flow_metadata: dict | None = None,
    version_id: UUID | None = None,
    is_draft: bool = False,
    version_tag: str | None = None,
) -> None:
    """Append or merge a step into the latest JourneyDraft for the given journey_id.

    If `step_obj` is provided, it will be inserted/merged into the latest draft's
    `flow_json['steps']` at the 1-based `insert_index` (if provided) or appended.
    Otherwise, if `flow_json` is provided, a new draft is created with that flow.
    """
    try:
        # sanitize incoming step_obj and flow_json to avoid malformed strings
        def _sanitize_string(s: str) -> str:
            if not isinstance(s, str):
                return s
            # replace escaped-quote sequences like \" with plain "
            s = s.replace('\\"', '"')
            # remove non-printable control characters except common whitespace
            s = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", s)
            # normalize CRLF and trim
            s = s.replace('\r\n', '\n').replace('\r', '\n')
            return s.strip()

        def _sanitize_flow_data(obj):
            if obj is None:
                return obj
            if isinstance(obj, str):
                return _sanitize_string(obj)
            if isinstance(obj, dict):
                out = {}
                for k, v in obj.items():
                    # normalize agent_matches to a JSON string containing a single object
                    if k == "agent_matches":
                        try:
                            if isinstance(v, list) and len(v) > 0:
                                out[k] = json.dumps(_sanitize_flow_data(v[0]), ensure_ascii=False)
                            elif isinstance(v, dict):
                                out[k] = json.dumps(_sanitize_flow_data(v), ensure_ascii=False)
                            else:
                                out[k] = _sanitize_flow_data(v)
                        except Exception:
                            out[k] = ""
                    else:
                        out[k] = _sanitize_flow_data(v)
                return out
            if isinstance(obj, list):
                return [_sanitize_flow_data(x) for x in obj]
            return obj

        if step_obj is not None:
            step_obj = _sanitize_flow_data(step_obj)
            try:
                # normalize and validate using Pydantic StepModel
                from app.helpers.step_models import normalize_step_dict

                step_obj = normalize_step_dict(step_obj)
            except Exception:
                pass
        if flow_json is not None:
            flow_json = _sanitize_flow_data(flow_json)

        # helper to detect placeholder step names like "Step 1"
        def _is_placeholder_name(n: str) -> bool:
            if not n:
                return True
            try:
                ns = str(n).strip()
                if not ns:
                    return True
                # exact 'Step' patterns
                if re.match(r'^Step\s*\d+\s*$', ns, flags=re.IGNORECASE):
                    return True
                return False
            except Exception:
                return False

        # If caller provided an explicit flow_json (legacy), merge descriptions
        # from the latest draft (if any) to avoid losing stepDescription values
        if step_obj is None and flow_json is not None:
            with Session(engine) as session:
                # try to fetch latest existing draft for this journey
                try:
                    _jid = UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id
                except Exception:
                    _jid = journey_id

                stmt = (
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == _jid)
                    .order_by(
                        desc(JourneyDraft.updated_at),
                        desc(JourneyDraft.draft_id),
                    )
                )
                res = session.exec(stmt)
                existing = res.first()

                merged_flow = copy.deepcopy(flow_json)
                try:
                    prev_steps = []
                    if existing and existing.flow_json:
                        prev = existing.flow_json
                        if isinstance(prev, str):
                            try:
                                prev = json.loads(prev)
                            except Exception:
                                prev = {"steps": []}
                        prev_steps = list(prev.get("steps", []) or [])

                    prev_map = {}
                    for es in prev_steps:
                        try:
                            key = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            prev_map[int(key)] = es
                        except Exception:
                            continue

                    new_steps = list(merged_flow.get("steps", []) or [])
                    for ns in new_steps:
                        try:
                            key = ns.get("stepIndex") if ns.get("stepIndex") is not None else ns.get("order")
                            if key is None:
                                continue
                            ik = int(key)
                            # preserve non-empty stepDescription from previous
                            if (not ns.get("stepDescription") or str(ns.get("stepDescription")).strip() == "") and prev_map.get(ik):
                                prev_desc = prev_map[ik].get("stepDescription")
                                if prev_desc and str(prev_desc).strip() != "":
                                    ns["stepDescription"] = prev_desc
                            # preserve meaningful stepName (avoid placeholder like "Step 1")
                            try:
                                incoming_name = (ns.get("stepName") or "").strip()
                                prev_name = prev_map.get(ik, {}).get("stepName") if prev_map.get(ik) else None
                                if (_is_placeholder_name(incoming_name) and prev_name and not _is_placeholder_name(prev_name)):
                                    ns["stepName"] = prev_name
                                    # also preserve full name/id if present
                                    if prev_map[ik].get("step_full_name") and not ns.get("step_full_name"):
                                        ns["step_full_name"] = prev_map[ik].get("step_full_name")
                                    if prev_map[ik].get("step_id") and not ns.get("step_id"):
                                        ns["step_id"] = prev_map[ik].get("step_id")
                            except Exception:
                                pass
                        except Exception:
                            continue

                    merged_flow["steps"] = new_steps
                except Exception:
                    logger.debug("Failed to merge step descriptions from existing draft", exc_info=True)

                try:
                    # convert merged flow into workflow-definition for consistent storage
                    try:
                        merged_to_store = convert_flow_to_workflow_definition(merged_flow)
                    except Exception:
                        merged_to_store = merged_flow
                except Exception:
                    merged_to_store = merged_flow

                # Demote current latest draft and compute next draft_number
                try:
                    prev_latest = session.exec(
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == journey_id)
                        .where(JourneyDraft.is_latest == True)
                        .with_for_update()
                    ).first()
                    if prev_latest:
                        prev_latest.is_latest = False
                        session.add(prev_latest)
                except Exception:
                    logger.debug("Failed to demote previous latest draft", exc_info=True)

                try:
                    next_draft_number = (
                        session.exec(
                            select(func.max(JourneyDraft.draft_number))
                            .where(JourneyDraft.journey_id == journey_id)
                        ).one() or 0
                    ) + 1
                except Exception:
                    next_draft_number = 1

                new_draft = JourneyDraft(
                    journey_id=journey_id,
                    project_id=project_id,
                    flow_json=merged_to_store,
                    flow_metadata=flow_metadata if flow_metadata is not None else {},
                    draft_number=next_draft_number,
                    is_latest=True,
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=datetime.now(timezone.utc),
                    version_id=version_id,
                    is_draft=is_draft,
                    version_tag=version_tag,
                )
                try:
                    _dump = json.dumps(merged_to_store, ensure_ascii=False)
                except Exception:
                    try:
                        _dump = str(merged_to_store)
                    except Exception:
                        _dump = "<unserializable>"
                logger.debug("Persisting merged flow draft for journey %s: %s", journey_id, _dump)
                session.add(new_draft)
                session.commit()
                return UUID(str(journey_id)), {
                    "type": "system_generated",
                    "metadata": {
                        "event": "journey_created",
                        "journey_id": str(journey_id),
                        "message": "Journey updated (merged flow) and event available",
                    },
                }

        # If a single step_obj is supplied, merge into latest draft
        with Session(engine) as session:
            # Normalize journey_id to UUID for reliable comparisons
            try:
                _jid = UUID(str(journey_id))
            except Exception:
                _jid = journey_id

            stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == _jid)
                .order_by(
                    desc(JourneyDraft.updated_at),
                    desc(JourneyDraft.draft_id),
                )
            )
            result = session.exec(stmt)
            draft = result.first()

            # Debug incoming step index if provided
            try:
                incoming_idx = None
                if step_obj is not None:
                    incoming_idx = step_obj.get('stepIndex') or step_obj.get('order')
            except Exception:
                logger.exception("append_or_create_draft: failed to read incoming step index")
            now = datetime.now(timezone.utc)

            if draft:
                flow = draft.flow_json or {}
                if isinstance(flow, str):
                    try:
                        flow = json.loads(flow)
                    except Exception:
                        flow = {"steps": []}

                steps = list(flow.get("steps", []) or [])
                # Determine target index (0-based) from 1-based insert_index
                target_idx = None
                if insert_index is not None:
                    try:
                        target_idx = max(0, int(insert_index) - 1)
                    except Exception:
                        target_idx = None

                # Try to match existing step by numeric stepIndex/order
                matched = None
                # Log existing steps for diagnostics
                try:
                    existing_steps_summary = [
                        {"id": es.get("id"), "stepIndex": es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order"), "stepName": es.get("stepName")} for es in steps
                    ]
                    logger.debug(
                        "append_or_create_draft incoming_idx=%s insert_index=%s existing_steps=%s",
                        incoming_idx,
                        insert_index,
                        existing_steps_summary,
                    )
                except Exception:
                    logger.debug("append_or_create_draft: failed to summarize existing steps", exc_info=True)

                if step_obj is not None:
                    try:
                        incoming_numeric = int(step_obj.get("stepIndex", step_obj.get("order", -1)))
                    except Exception:
                        incoming_numeric = None

                    for es in steps:
                        try:
                            es_index = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            if es_index is None:
                                continue
                            if incoming_numeric is not None and int(es_index) == int(incoming_numeric):
                                # Safety: do not overwrite an existing step with an incoming step that lacks a stepName
                                incoming_name = (step_obj.get("stepName") or "").strip()
                                if not incoming_name:
                                    logger.debug(
                                        "Skipping merge for stepIndex=%s because incoming stepName is empty; will append/insert instead",
                                        incoming_numeric,
                                    )
                                    matched = None
                                    break
                                matched = es
                                break
                        except Exception:
                            continue

                if matched:
                    # Only merge/replace if incoming step has meaningful content.
                    incoming_has_content = False
                    try:
                        if step_obj is not None:
                            name = (step_obj.get("stepName") or "").strip()
                            step_desc = (step_obj.get("stepDescription") or "").strip()
                            am = step_obj.get("agent_matches")
                            if name or step_desc or (am is not None and am != "" and am != [] and am != {}):
                                incoming_has_content = True
                    except Exception:
                        incoming_has_content = True

                    if not incoming_has_content:
                        # Skip merging to avoid overwriting richer existing step with an empty payload
                        logger.debug(
                            "Skipping replacement of existing step id=%s stepIndex=%s because incoming step has no content",
                            matched.get("id"),
                            matched.get("stepIndex") if matched.get("stepIndex") is not None else matched.get("order"),
                        )
                        matched = None

                if matched:
                    # Preserve internal id if present
                    preserved_id = matched.get("id")
                    merged = {**matched, **(step_obj or {})}
                    if preserved_id:
                        merged["id"] = preserved_id
                    merged.setdefault("updated_at", now.isoformat())
                    # Replace matched step
                    for i, es in enumerate(steps):
                        if es is matched:
                            steps[i] = merged
                            break
                else:
                    # Insert at target position if provided, otherwise append
                    if target_idx is None or target_idx >= len(steps):
                        steps.append(step_obj)
                    else:
                        steps.insert(target_idx, step_obj)
                # Deepcopy flow to avoid accidental mutation of previous draft objects
                flow_out = copy.deepcopy(flow)
                # preserve non-empty stepDescription values from previous flow when possible
                try:
                    prev_steps = list(flow.get("steps", []) or [])
                    prev_map = {}
                    for es in prev_steps:
                        try:
                            key = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            prev_map[int(key)] = es
                        except Exception:
                            continue

                    # ensure steps is a fresh list
                    new_steps = []
                    for ns in steps:
                        try:
                            key = ns.get("stepIndex") if ns.get("stepIndex") is not None else ns.get("order")
                            if key is None:
                                new_steps.append(ns)
                                continue
                            ik = int(key)
                            if (not ns.get("stepDescription") or str(ns.get("stepDescription")).strip() == "") and prev_map.get(ik):
                                prev_desc = prev_map[ik].get("stepDescription")
                                if prev_desc and str(prev_desc).strip() != "":
                                    ns["stepDescription"] = prev_desc
                            # preserve meaningful stepName (avoid placeholder like "Step 1")
                            try:
                                incoming_name = (ns.get("stepName") or "").strip()
                                prev_name = prev_map.get(ik, {}).get("stepName") if prev_map.get(ik) else None
                                if (_is_placeholder_name(incoming_name) and prev_name and not _is_placeholder_name(prev_name)):
                                    ns["stepName"] = prev_name
                                    if prev_map[ik].get("step_full_name") and not ns.get("step_full_name"):
                                        ns["step_full_name"] = prev_map[ik].get("step_full_name")
                                    if prev_map[ik].get("step_id") and not ns.get("step_id"):
                                        ns["step_id"] = prev_map[ik].get("step_id")
                            except Exception:
                                pass
                        except Exception:
                            pass
                        new_steps.append(ns)

                    flow_out["steps"] = new_steps
                except Exception:
                    flow_out["steps"] = steps

                try:
                    try:
                        flow_out_to_store = convert_flow_to_workflow_definition(flow_out)
                    except Exception:
                        flow_out_to_store = flow_out
                except Exception:
                    flow_out_to_store = flow_out

                try:
                    prev_latest = session.exec(
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == _jid)
                        .where(JourneyDraft.is_latest == True)
                        .with_for_update()
                    ).first()
                    if prev_latest:
                        prev_latest.is_latest = False
                        session.add(prev_latest)
                except Exception:
                    logger.debug("Failed to demote previous latest draft", exc_info=True)

                try:
                    next_draft_number = (
                        session.exec(
                            select(func.max(JourneyDraft.draft_number))
                            .where(JourneyDraft.journey_id == _jid)
                        ).one() or 0
                    ) + 1
                except Exception:
                    next_draft_number = 1

                new_draft = JourneyDraft(
                    journey_id=UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id,
                    project_id=project_id,
                    flow_json=flow_out_to_store,
                    flow_metadata=flow_metadata if flow_metadata is not None else {},
                    draft_number=next_draft_number,
                    is_latest=True,
                    version=1,
                    status="ACTIVE",
                    is_auto_save=True,
                    updated_at=now,
                    version_id=version_id,
                    is_draft=is_draft,
                    version_tag=version_tag,
                )
                try:
                    _dump = json.dumps(flow_out_to_store, ensure_ascii=False)
                except Exception:
                    try:
                        _dump = str(flow_out_to_store)
                    except Exception:
                        _dump = "<unserializable>"
                logger.debug("Persisting updated draft for journey %s: %s", journey_id, _dump)
                session.add(new_draft)
                session.commit()
                return UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id, {
                    "type": "system_generated",
                    "metadata": {
                        "event": "journey_created",
                        "journey_id": str(journey_id),
                        "message": "Journey draft updated and event available",
                    },
                }

            # No existing draft: create a new draft with the supplied step
            new_flow = {"steps": [step_obj]} if step_obj is not None else (flow_json or {"steps": []})
            # If there is no draft but a previous draft exists historically, prefer its meaningful stepName
            if step_obj is not None:
                try:
                    # attempt to find any previous draft for this journey to recover meaningful names
                    prev_stmt = (
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == _jid)
                        .order_by(
                            desc(JourneyDraft.updated_at),
                            desc(JourneyDraft.draft_id),
                        )
                    )
                    prev = session.exec(prev_stmt).first()
                    if prev and getattr(prev, "flow_json", None):
                        prev_flow = prev.flow_json
                        if isinstance(prev_flow, str):
                            try:
                                prev_flow = json.loads(prev_flow)
                            except Exception:
                                prev_flow = {"steps": []}

                        prev_steps = list(prev_flow.get("steps", []) or [])
                        prev_map = {}
                        for es in prev_steps:
                            try:
                                key = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                                prev_map[int(key)] = es
                            except Exception:
                                continue

                        try:
                            incoming_key = step_obj.get("stepIndex") if step_obj.get("stepIndex") is not None else step_obj.get("order")
                            if incoming_key is not None:
                                ik = int(incoming_key)
                                prev_entry = prev_map.get(ik)
                                if prev_entry:
                                    prev_name = prev_entry.get("stepName")
                                    incoming_name = (step_obj.get("stepName") or "").strip()
                                    if (_is_placeholder_name(incoming_name) and prev_name and not _is_placeholder_name(prev_name)):
                                        step_obj["stepName"] = prev_name
                                        if prev_entry.get("step_full_name") and not step_obj.get("step_full_name"):
                                            step_obj["step_full_name"] = prev_entry.get("step_full_name")
                                        if prev_entry.get("step_id") and not step_obj.get("step_id"):
                                            step_obj["step_id"] = prev_entry.get("step_id")
                        except Exception:
                            pass
                except Exception:
                    logger.debug("No previous draft found or failed to recover previous step names", exc_info=True)
            try:
                try:
                    new_flow_to_store = convert_flow_to_workflow_definition(new_flow)
                except Exception:
                    new_flow_to_store = new_flow
            except Exception:
                new_flow_to_store = new_flow

            new_draft = JourneyDraft(
                journey_id=UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id,
                project_id=project_id,
                flow_json=new_flow_to_store,
                flow_metadata=flow_metadata if flow_metadata is not None else {},
                draft_number=1,
                is_latest=True,
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=now,
                version_id=version_id,
                is_draft=is_draft,
                version_tag=version_tag,
            )
            try:
                _dump = json.dumps(new_flow_to_store, ensure_ascii=False)
            except Exception:
                try:
                    _dump = str(new_flow_to_store)
                except Exception:
                    _dump = "<unserializable>"
                logger.debug("Persisting initial draft for journey %s: %s", journey_id, _dump)
                session.add(new_draft)
                session.commit()
                return UUID(str(journey_id)) if not isinstance(journey_id, UUID) else journey_id, {
                    "type": "system_generated",
                    "metadata": {
                        "event": "journey_created",
                        "journey_id": str(journey_id),
                        "message": "Initial journey draft created and event available",
                    },
                }
    except Exception as e:
        logger.error("Failed to append/create draft for journey %s: %s", journey_id, e, exc_info=True)
        raise


def format_flow_changes_plain_english(existing_flow: dict | None, incoming_flow: dict | None) -> list[str]:
    """Generate a plain-English list of changes between existing and incoming flows.

    Rules:
    - Match steps by `id` when present, otherwise by numeric `stepIndex`/`order`.
    - Classify operations into: Add, Delete, Edit, Reorder.
        - Phase/subphase labels in output prefer human-readable *_title/title/name fields
            (e.g., `phaseTitle`, `phase_name`, `phase.phaseName`, `subPhaseTitle`, `subphaseTitle`, `subPhase.subPhaseName`).
    - Numeric-only and id-like phase/subphase values are not used as display labels.
    - If no title-like label is available, fall back to "Unspecified Phase" / "Unspecified Subphase".

    Returns a list of strings like:
        - Add step "{Step Name}" at {Step Number} position in phase "{Phase Title}" / subphase "{Subphase Title}" with description as {Step Description}
        - Delete step "{Step Name}" at {Step Number} in phase "{Phase Title}" / subphase "{Subphase Title}"
        - Edit step "{Step Name}" at {Step Number} in phase "{Phase Title}" / subphase "{Subphase Title}": changed description from "..." to "..."
        - Reorder step "{Step Name}" from {OldPos} to {NewPos} in phase "{Phase Title}" / subphase "{Subphase Title}"
    """
    def _flow_steps(flow: dict | None) -> list[dict]:
        """Return a de-duplicated flat view of a hierarchical canvas flow.

        Template drafts persist activities under ``phases[].subPhases[].steps``.
        The draft PUT sent by the canvas also contains a top-level ``steps``
        index.  Comparing only that index made every existing template activity
        look newly added, because the persisted draft often has no top-level
        list.  Include both representations and de-duplicate their overlap.
        """
        if not isinstance(flow, dict):
            return []

        candidates: list[dict] = []
        candidates.extend(
            step for step in (flow.get("steps") or []) if isinstance(step, dict)
        )
        for phase in flow.get("phases") or []:
            if not isinstance(phase, dict):
                continue
            for subphase in phase.get("subPhases") or []:
                if not isinstance(subphase, dict):
                    continue
                for step in subphase.get("steps") or []:
                    if not isinstance(step, dict):
                        continue
                    # Preserve the hierarchy location for newly-created steps
                    # whose compact draft representation has no explicit ids.
                    candidates.append(
                        {
                            **step,
                            "phaseId": step.get("phaseId") or phase.get("id"),
                            "subPhaseId": step.get("subPhaseId") or subphase.get("id"),
                        }
                    )

        result: list[dict] = []
        seen: set[str] = set()
        for step in candidates:
            step_id = str(step.get("id") or "").strip()
            if step_id:
                key = f"id:{step_id}"
            else:
                # A canvas draft includes a newly added step twice: first in
                # the flat ``steps`` index (where ``order`` is global), then
                # under ``phases[].subPhases[].steps`` (where it is local to
                # the subphase).  They are one activity even though those two
                # positions differ.  Do not use order in this fallback key;
                # candidates are collected from the flat index first, so its
                # global position remains the one used in the IH prompt.
                key = "new:{subphase}:{title}:{description}".format(
                    subphase=step.get("subPhaseId") or "",
                    title=step.get("stepName") or step.get("title") or "",
                    description=(
                        step.get("stepDescription")
                        or step.get("description")
                        or step.get("step_description")
                        or ""
                    ),
                )
            if key in seen:
                continue
            seen.add(key)
            result.append(step)
        return result

    existing_steps = _flow_steps(existing_flow)
    incoming_steps = _flow_steps(incoming_flow)

    def step_name(s: dict | None) -> str:
        if not isinstance(s, dict):
            return ""
        return str(s.get("stepName") or s.get("title") or s.get("Step Name") or "").strip()

    def step_desc(s: dict | None) -> str:
        if not isinstance(s, dict):
            return ""
        return str(s.get("stepDescription") or s.get("description") or s.get("step_description") or "").strip()

    def step_pos(s: dict | None) -> str:
        if not isinstance(s, dict):
            return ""
        pos = s.get("stepIndex") if s.get("stepIndex") is not None else s.get("order")
        return str(pos) if pos is not None else "?"

    def _clean_title(v) -> str:
        """Return human-readable title text and ignore numeric/id-like values."""
        if v is None:
            return ""
        text = str(v).strip()
        if not text:
            return ""
        # Skip pure numeric values like "1" or "2.0".
        if re.fullmatch(r"\d+(?:\.\d+)?", text):
            return ""
        # Skip UUID-like identifiers.
        if re.fullmatch(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}", text):
            return ""
        return text

    def step_phase(s: dict | None) -> str:
        if not isinstance(s, dict):
            return ""
        phase = s.get("phase")
        if isinstance(phase, dict):
            phase_name = _clean_title(phase.get("phaseName") or phase.get("title") or phase.get("name"))
            if phase_name:
                return phase_name
        if isinstance(phase, str):
            phase_name = _clean_title(phase)
            if phase_name:
                return phase_name
        phase_name = _clean_title(s.get("phaseTitle") or s.get("phase_name") or s.get("phaseName"))
        if phase_name:
            return phase_name
        return ""

    def step_subphase(s: dict | None) -> str:
        if not isinstance(s, dict):
            return ""
        subphase_obj = s.get("subPhase") or s.get("subphase")
        if isinstance(subphase_obj, dict):
            subphase_name = _clean_title(
                subphase_obj.get("title")
                or subphase_obj.get("name")
                or subphase_obj.get("subPhaseName")
            )
            if subphase_name:
                return subphase_name
        if isinstance(subphase_obj, str):
            subphase_name = _clean_title(subphase_obj)
            if subphase_name:
                return subphase_name

        subphase_name = _clean_title(
            s.get("subPhaseTitle")
            or s.get("sub_phase_title")
            or s.get("subPhaseName")
            or s.get("subphaseTitle")
            or s.get("subphase_name")
        )
        if subphase_name:
            return subphase_name
        return ""

    def _build_phase_subphase_lookup(
        flow: dict | None,
    ) -> tuple[dict[str, tuple[str, str]], dict[int, tuple[str, str]], dict[str, tuple[str, str]]]:
        by_id: dict[str, tuple[str, str]] = {}
        by_index: dict[int, tuple[str, str]] = {}
        by_subphase_id: dict[str, tuple[str, str]] = {}
        if not isinstance(flow, dict):
            return by_id, by_index, by_subphase_id

        raw_phases = [p for p in list(flow.get("phases") or []) if isinstance(p, dict)]
        for phase in raw_phases:
            phase_name = (
                _clean_title(
                    phase.get("title")
                    or phase.get("phaseTitle")
                    or phase.get("phaseName")
                )
                or "Unspecified Phase"
            )

            subphases = [sp for sp in list(phase.get("subPhases") or []) if isinstance(sp, dict)]
            if not subphases:
                fallback_steps = [s for s in list(phase.get("steps") or []) if isinstance(s, dict)]
                subphases = [{"title": "Unspecified Subphase", "steps": fallback_steps}]

            for subphase in subphases:
                subphase_name = (
                    _clean_title(
                        subphase.get("title")
                        or subphase.get("subPhaseTitle")
                        or subphase.get("name")
                        or subphase.get("subPhaseName")
                    )
                    or "Unspecified Subphase"
                )

                # Map subphase.id → (phase_name, subphase_name) so steps that only
                # carry a subPhaseId field (e.g. sanitized newly-added steps) can be
                # resolved without relying on the collision-prone order-index lookup.
                sp_id = subphase.get("id")
                if sp_id and str(sp_id).strip():
                    by_subphase_id[str(sp_id)] = (phase_name, subphase_name)

                for step in [s for s in list(subphase.get("steps") or []) if isinstance(s, dict)]:
                    sid = step.get("id")
                    if sid is not None and str(sid).strip():
                        by_id[str(sid)] = (phase_name, subphase_name)
                    try:
                        idx = int(
                            step.get("stepIndex")
                            if step.get("stepIndex") is not None
                            else step.get("order")
                        )
                        by_index[idx] = (phase_name, subphase_name)
                    except Exception:
                        pass

        return by_id, by_index, by_subphase_id

    existing_phase_by_id, existing_phase_by_index, existing_phase_by_subphase_id = _build_phase_subphase_lookup(existing_flow)
    incoming_phase_by_id, incoming_phase_by_index, incoming_phase_by_subphase_id = _build_phase_subphase_lookup(incoming_flow)

    def _lookup_phase_subphase(
        s: dict | None,
        by_id: dict[str, tuple[str, str]],
        by_index: dict[int, tuple[str, str]],
        by_subphase_id: dict[str, tuple[str, str]] | None = None,
    ) -> tuple[str, str]:
        if not isinstance(s, dict):
            return "", ""

        # Primary: match by step id
        sid = s.get("id")
        if sid is not None and str(sid).strip():
            found = by_id.get(str(sid))
            if found:
                return found

        # Secondary: match by subPhaseId — reliable for sanitized new steps that carry
        # only {title, description, phaseId, subPhaseId, order} without a step id.
        # This avoids the collision-prone order-index lookup when multiple subphases
        # each start their local order at 1.
        if by_subphase_id:
            sp_id = s.get("subPhaseId") or s.get("subphase_id") or s.get("sub_phase_id")
            if sp_id and str(sp_id).strip():
                found = by_subphase_id.get(str(sp_id))
                if found:
                    return found

        # Fallback: order/stepIndex index (may collide when local vs global order differ)
        try:
            idx = int(s.get("stepIndex") if s.get("stepIndex") is not None else s.get("order"))
        except Exception:
            idx = None
        if idx is not None:
            found = by_index.get(idx)
            if found:
                return found

        return "", ""

    def step_location(s: dict | None, fallback: dict | None = None) -> str:
        phase = step_phase(s)
        subphase = step_subphase(s)

        if not phase or not subphase:
            lookup_phase, lookup_subphase = _lookup_phase_subphase(
                s,
                incoming_phase_by_id,
                incoming_phase_by_index,
                incoming_phase_by_subphase_id,
            )
            if not phase:
                phase = lookup_phase
            if not subphase:
                subphase = lookup_subphase

        if (not phase or not subphase) and fallback is not None:
            fallback_lookup_phase, fallback_lookup_subphase = _lookup_phase_subphase(
                fallback,
                existing_phase_by_id,
                existing_phase_by_index,
                existing_phase_by_subphase_id,
            )
            if not phase:
                phase = fallback_lookup_phase
            if not subphase:
                subphase = fallback_lookup_subphase

        if not phase and fallback is not None:
            phase = step_phase(fallback)
        if not subphase and fallback is not None:
            subphase = step_subphase(fallback)

        phase = phase or "Unspecified Phase"
        subphase = subphase or "Unspecified Subphase"
        return f' in phase "{phase}" / subphase "{subphase}"'

    # Index existing and incoming by id where available
    existing_by_id: dict[str, dict] = {}
    incoming_by_id: dict[str, dict] = {}
    existing_by_index: dict[int, dict] = {}
    incoming_by_index: dict[int, dict] = {}

    for s in existing_steps:
        if not isinstance(s, dict):
            continue
        sid = s.get("id")
        if sid:
            existing_by_id[str(sid)] = s
        try:
            idx = int(s.get("stepIndex") if s.get("stepIndex") is not None else s.get("order"))
            existing_by_index[idx] = s
        except Exception:
            pass

    for s in incoming_steps:
        if not isinstance(s, dict):
            continue
        sid = s.get("id")
        if sid:
            incoming_by_id[str(sid)] = s
        try:
            idx = int(s.get("stepIndex") if s.get("stepIndex") is not None else s.get("order"))
            incoming_by_index[idx] = s
        except Exception:
            pass

    changes: list[str] = []

    matched_existing_keys: set[str] = set()
    matched_incoming_keys: set[str] = set()

    # 1) Match by id
    for sid, ins in incoming_by_id.items():
        ex = existing_by_id.get(sid)
        if ex:
            matched_existing_keys.add(sid)
            matched_incoming_keys.add(sid)
            # check edits
            edits: list[str] = []
            name_ex = step_name(ex)
            name_in = step_name(ins)
            if name_ex != name_in:
                edits.append(f"changed name from \"{name_ex}\" to \"{name_in}\"")

            desc_ex = step_desc(ex)
            desc_in = step_desc(ins)
            if desc_ex != desc_in:
                edits.append(f"changed description from \"{desc_ex}\" to \"{desc_in}\"")

            # position/reorder
            try:
                pos_ex = int(ex.get("stepIndex") if ex.get("stepIndex") is not None else ex.get("order"))
            except Exception:
                pos_ex = None
            try:
                pos_in = int(ins.get("stepIndex") if ins.get("stepIndex") is not None else ins.get("order"))
            except Exception:
                pos_in = None
            if pos_ex is not None and pos_in is not None and pos_ex != pos_in:
                location = step_location(ins, ex)
                changes.append(f"Reorder step \"{name_in or sid}\" from {pos_ex} to {pos_in}{location}")

            if edits:
                pos = step_pos(ins) or step_pos(ex)
                location = step_location(ins, ex)
                changes.append(f"Edit step \"{name_in or sid}\" at {pos}{location}: {', '.join(edits)}")

    # 2) Match by numeric index for those without ids
    # Look for incoming entries that match existing_by_index
    for idx, ins in incoming_by_index.items():
        # if incoming step has id already handled above, skip
        sid = ins.get("id")
        if sid and str(sid) in matched_incoming_keys:
            continue
        ex = existing_by_index.get(idx)
        if ex:
            # ensure not already matched by id
            ex_id = ex.get("id")
            if ex_id and str(ex_id) in matched_existing_keys:
                continue
            # compare by definition
            name_ex = step_name(ex)
            name_in = step_name(ins)
            desc_ex = step_desc(ex)
            desc_in = step_desc(ins)
            edits: list[str] = []
            if name_ex != name_in:
                edits.append(f"changed name from \"{name_ex}\" to \"{name_in}\"")
            if desc_ex != desc_in:
                edits.append(f"changed description from \"{desc_ex}\" to \"{desc_in}\"")
            if edits:
                location = step_location(ins, ex)
                changes.append(f"Edit step \"{name_in or idx}\" at {idx}{location}: {', '.join(edits)}")
            # mark matched
            if ex.get("id"):
                matched_existing_keys.add(str(ex.get("id")))
            matched_incoming_keys.add(str(ins.get("id")) if ins.get("id") else f"idx:{idx}")

    # 3) Detect Adds: incoming items not matched to existing
    for ins in incoming_steps:
        sid = ins.get("id")
        key = str(sid) if sid else f"idx:{ins.get('stepIndex') or ins.get('order') or id(ins)}"
        if key in matched_incoming_keys:
            continue
        name = step_name(ins) or key
        pos = step_pos(ins)
        desc = step_desc(ins)
        location = step_location(ins)
        if desc:
            changes.append(f"Add step \"{name}\" at {pos} position{location} with description as {desc}")
        else:
            changes.append(f"Add step \"{name}\" at {pos} position{location}")

    # 4) Detect Deletes: existing items not present in incoming
    for ex in existing_steps:
        sid = ex.get("id")
        key = str(sid) if sid else f"idx:{ex.get('stepIndex') or ex.get('order') or id(ex)}"
        # find a matching incoming by id or index
        matched = False
        if sid and str(sid) in incoming_by_id:
            matched = True
        else:
            try:
                idx = int(ex.get("stepIndex") if ex.get("stepIndex") is not None else ex.get("order"))
                if idx in incoming_by_index:
                    matched = True
            except Exception:
                pass
        if matched:
            continue
        name = step_name(ex) or key
        pos = step_pos(ex)
        location = step_location(ex)
        changes.append(f"Delete step \"{name}\" at {pos}{location}")

    return changes
