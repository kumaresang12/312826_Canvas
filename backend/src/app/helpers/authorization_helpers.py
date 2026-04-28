from __future__ import annotations

from typing import Any, Iterable
from uuid import UUID

from sqlalchemy import desc
from sqlmodel import Session, select

from app.db.engine import engine
from app.db.models import Journey, JourneyChatSession, JourneyDraft, Project


_STEP_MEMBER_KEYS = ("users", "teamMembers", "team_members", "assignees", "assignee", "members")


def _iter_flow_steps(flow_json: dict | None) -> Iterable[dict[str, Any]]:
    if not isinstance(flow_json, dict):
        return []

    steps = [step for step in list(flow_json.get("steps") or []) if isinstance(step, dict)]
    if steps:
        return steps

    nested: list[dict[str, Any]] = []
    for phase in list(flow_json.get("phases") or []):
        if not isinstance(phase, dict):
            continue
        for subphase in list(phase.get("subPhases") or []):
            if not isinstance(subphase, dict):
                continue
            for step in list(subphase.get("steps") or []):
                if isinstance(step, dict):
                    nested.append(step)
    return nested


def _extract_user_ids_from_member_payload(member_payload: Any) -> set[str]:
    out: set[str] = set()

    def _consume_item(item: Any) -> None:
        if item is None:
            return
        if isinstance(item, str):
            trimmed = item.strip()
            if trimmed:
                out.add(trimmed)
            return
        if isinstance(item, dict):
            for key in ("id", "user_id", "userId", "sub"):
                value = item.get(key)
                if value is None:
                    continue
                text = str(value).strip()
                if text:
                    out.add(text)

    if isinstance(member_payload, list):
        for entry in member_payload:
            _consume_item(entry)
    else:
        _consume_item(member_payload)

    return out


def _collect_step_member_user_ids(step_obj: dict[str, Any]) -> set[str]:
    ids: set[str] = set()
    for key in _STEP_MEMBER_KEYS:
        ids.update(_extract_user_ids_from_member_payload(step_obj.get(key)))
    return ids


def _is_journey_owner(
    db: Session,
    *,
    journey_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
) -> bool:
    link_stmt = select(JourneyChatSession).where(
        JourneyChatSession.journey_id == journey_id,
        JourneyChatSession.tenant_id == tenant_id,
        JourneyChatSession.user_id == user_id,
    )
    if db.exec(link_stmt).first() is not None:
        return True

    if project_id is None:
        return False

    project_stmt = select(Project).where(
        Project.project_id == project_id,
        Project.tenant_id == tenant_id,
    )
    project = db.exec(project_stmt).first()
    if project is None:
        return False

    if getattr(project, "user_id", None) == user_id:
        return True
    if getattr(project, "created_by", None) == user_id:
        return True
    return False


def is_step_editor(
    *,
    step_id: UUID | str,
    user_id: str,
    tenant_id: str,
    db_session: Session | None = None,
) -> bool:
    """Return True if user can edit a step output.

    Authorization rules for Day-1:
    - User is explicitly assigned on the step (`users`/assignee style fields), OR
    - User owns the journey context (JourneyChatSession owner or Project owner/creator).
    """
    if not user_id or not tenant_id:
        return False

    step_id_text = str(step_id).strip()
    if not step_id_text:
        return False

    owns_session = db_session is None
    db = db_session or Session(engine)

    try:
        draft_stmt = (
            select(JourneyDraft, Journey)
            .join(Journey, JourneyDraft.journey_id == Journey.journey_id)
            .where(Journey.tenant_id == tenant_id)
            .order_by(desc(JourneyDraft.updated_at))
        )
        rows = db.exec(draft_stmt).all()

        for draft, journey in rows:
            flow_json = getattr(draft, "flow_json", None)
            for step_obj in _iter_flow_steps(flow_json):
                if str(step_obj.get("id") or "").strip() != step_id_text:
                    continue

                assigned_users = _collect_step_member_user_ids(step_obj)
                if user_id in assigned_users:
                    return True

                return _is_journey_owner(
                    db,
                    journey_id=getattr(journey, "journey_id"),
                    project_id=getattr(journey, "project_id", None),
                    tenant_id=tenant_id,
                    user_id=user_id,
                )

        return False
    finally:
        if owns_session:
            db.close()
