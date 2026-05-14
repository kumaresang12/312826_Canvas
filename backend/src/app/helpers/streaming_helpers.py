import re
import uuid
import json
import os
import random
from pathlib import Path
from typing import Tuple
from uuid import UUID
from app.helpers.step_models import normalize_step_dict

from app.helpers.utils import parse_metadata_block


# Default icon filenames (used as fallback if Icons folder isn't available).
DEFAULT_STEP_ICON_FILENAMES: list[str] = [
    "Icons/agenda.svg",
    "Icons/apps.svg",
    "Icons/book.svg",
    "Icons/brain.svg",
    "Icons/calendar.svg",
    "Icons/choice.svg",
    "Icons/clipboard.svg",
    "Icons/contract.svg",
    "Icons/decrease_bar.svg",
    "Icons/email.svg",
    "Icons/fast time.svg",
    "Icons/folder.svg",
    "Icons/goal.svg",
    "Icons/idea.svg",
    "Icons/increase_bar.svg",
    "Icons/laptop.svg",
    "Icons/link.svg",
    "Icons/medal.svg",
    "Icons/money_bag.svg",
    "Icons/network.svg",
    "Icons/online_shop.svg",
    "Icons/paper_plane.svg",
    "Icons/person.svg",
    "Icons/presentation.svg",
    "Icons/profit.svg",
    "Icons/puzzle.svg",
    "Icons/recruitment.svg",
    "Icons/rocket.svg",
    "Icons/server.svg",
    "Icons/setting.svg",
    "Icons/shield.svg",
    "Icons/shopping_bag.svg",
    "Icons/smartphone.svg",
    "Icons/speedometer.svg",
    "Icons/target.svg",
    "Icons/target_goal.svg",
    "Icons/team.svg",
    "Icons/time _is_money.svg",
    "Icons/Vector.svg",
    "Icons/web.svg",
    "Icons/workflow.svg",
]


def _load_step_icon_filenames() -> list[str]:
    """Attempt to read icon filenames from the frontend Icons folder.

    Falls back to `DEFAULT_STEP_ICON_FILENAMES` if the folder is not present
    or an error occurs.
    """
    try:
        # streaming_helpers.py is at: packages/canvas/backend/src/app/helpers/
        # the web icons live at: packages/canvas/web/public/images/Icons
        icons_dir = Path(__file__).resolve().parents[4] / "web" / "public" / "images" / "Icons"
        if icons_dir.exists() and icons_dir.is_dir():
            files = [f"Icons/{p.name}" for p in icons_dir.iterdir() if p.is_file() and p.suffix.lower() in {".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif"}]
            if files:
                # sort for stable ordering
                return sorted(files)
    except Exception:
        # be resilient — fall back to defaults on any error
        pass
    return DEFAULT_STEP_ICON_FILENAMES.copy()


# List of step icon filenames from the frontend `/images/Icons` folder (or fallback).
STEP_ICON_FILENAMES: list[str] = _load_step_icon_filenames()


def assign_step_icon(step_number: int | None) -> str:
    """
    Deterministically assign an icon filename for a given step number.

    For now this is a simple round-robin over STEP_ICON_FILENAMES so that
    each step in the flow_json has an `icon` field pointing at a filename
    in the frontend `/images` folder. This can later be replaced with
    backend-provided icons from IH when available without changing callers.
    """
    # If there are no available filenames, fall back to the default list
    if not STEP_ICON_FILENAMES:
        return DEFAULT_STEP_ICON_FILENAMES[0] if DEFAULT_STEP_ICON_FILENAMES else "journey-steps.svg"

    # Choose a random icon for each step to provide visual variety.
    try:
        return random.choice(STEP_ICON_FILENAMES)
    except Exception:
        return STEP_ICON_FILENAMES[0]


def handle_metadata_chunk(content: str, in_metadata: bool, metadata_buffer: str) -> Tuple[bool, str, str | None]:
    """Accumulate metadata chunks and extract ConversationTitle when closed.

    Returns tuple (in_metadata, metadata_buffer, title_or_None).
    """
    title = None
    if "<metadata>" in content and not in_metadata:
        in_metadata = True
        metadata_buffer = ""

    if in_metadata:
        metadata_buffer += content

    if "</metadata>" in content and in_metadata:
        in_metadata = False
        parsed = parse_metadata_block(metadata_buffer)
        if parsed and "ConversationTitle" in parsed:
            title = parsed["ConversationTitle"]
        metadata_buffer = ""

    return in_metadata, metadata_buffer, title


def build_step_obj(current_step: int, step_name: str, model_used: str | None, event_payload: dict | None = None) -> dict:
    """Build a step object compatible with flow_json format.

    If `event_payload` (IH journey_building_context) is provided, extract additional
    details such as `step_full_name`, `step_description`, `phase_num`, `phase_name`,
    and `agent_matches` into the returned step object.
    """
    step = {
        "id": str(uuid.uuid4()),
        "phaseId": None,
        "parentStepId": None,
        "order": current_step,
        "stepIndex": current_step,
        "phaseTitle": None,
        "phaseDescription": None,
        "subPhaseDescription": None,
        "stepNo": f"{current_step}",
        "step_id": f"Step {current_step}",
        "stepName": step_name,
        "step_full_name": None,
        "stepDescription": None,
        "stepPre-Requisite": None,
        "count": None,
        "status": "",
        "stepType": "independent",
        "layout": {"rowIndex": current_step},
        "agent": {"name": "", "model": model_used or "", "type": ""},
        "users": [],
        "documents": [],
        # include raw agent_matches for later processing
        # NOTE: stored as a JSON string containing a single object (first match)
        "agent_matches": "",
        # phase details
        "phase": {"phaseNum": None, "phaseName": None},
        # icon filename from frontend `/images` folder (e.g. "compass.svg")
        "icon": assign_step_icon(current_step),
    }

    if not event_payload:
        # normalize via Pydantic for consistent shape
        try:
            return normalize_step_dict(step)
        except Exception:
            return step

    # extract fields safely
    try:
        if "step_full_name" in event_payload:
            step["step_full_name"] = event_payload.get("step_full_name")
        if "step_description" in event_payload:
            step["stepDescription"] = event_payload.get("step_description")
        # Backwards-compatible keys from IH example
        if "step_full_name" not in event_payload and event_payload.get("step_full_name") is None:
            # also try `stepFullName` or `step_fullname`
            step["step_full_name"] = event_payload.get("stepFullName") or event_payload.get("step_fullname")

        # phase information
        phase_num = event_payload.get("phase_num") or event_payload.get("phaseNumber")
        phase_name = event_payload.get("phase_name") or event_payload.get("phaseName")
        if phase_num is not None:
            step["phase"]["phaseNum"] = phase_num
            # deterministic phaseId
            try:
                step["phaseId"] = f"phase-{int(phase_num)}"
            except Exception:
                step["phaseId"] = str(phase_num)
        if phase_name:
            step["phase"]["phaseName"] = phase_name
            step["phaseTitle"] = phase_name

        # phase and subphase descriptions
        phase_description = event_payload.get("phase_description") or event_payload.get("phaseDescription") or event_payload.get("PhaseDescription")
        if phase_description:
            step["phaseDescription"] = phase_description

        sub_phase_description = event_payload.get("sub_phase_description") or event_payload.get("subPhaseDescription") or event_payload.get("SubPhaseDescription")
        if sub_phase_description:
            step["subPhaseDescription"] = sub_phase_description

        # agent matches
        agent_matches = event_payload.get("agent_matches") or event_payload.get("agentMatches")
        if agent_matches and isinstance(agent_matches, list):
            # store only the first match as a JSON string to simplify downstream handling
            try:
                first = agent_matches[0]
                step["agent_matches"] = json.dumps(first, ensure_ascii=False)
            except Exception:
                step["agent_matches"] = ""

            # pick best match for `agent` field if available
            try:
                agent_meta = first.get("agentMetadata") or first.get("agent_metadata") or first.get("agent_metadata")
            except Exception:
                agent_meta = None

            if isinstance(agent_meta, dict):
                step["agent"]["name"] = agent_meta.get("agentName") or agent_meta.get("agent_name") or agent_meta.get("name") or ""
                step["agent"]["type"] = agent_meta.get("agentType") or agent_meta.get("agent_type") or agent_meta.get("type") or ""
                # provider or model hints
                step["agent"]["model"] = agent_meta.get("litellmModelName") or agent_meta.get("model") or step["agent"]["model"]

        # Titles/descriptions fallbacks
        if not step.get("stepDescription"):
            step["stepDescription"] = event_payload.get("step_description") or event_payload.get("description") or event_payload.get("stepDescription")
    except Exception:
        # be resilient — do not fail building step if payload shape is unexpected
        pass

    # Normalize through Pydantic to ensure consistent shape (agent_matches stringified etc.)
    try:
        return normalize_step_dict(step)
    except Exception:
        return step
    
