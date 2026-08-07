from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Iterable
from uuid import UUID

from sqlalchemy import desc, text as sa_text
from sqlmodel import Session, select

from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory, Journey, JourneyChatSession, JourneyDraft, JourneyCollaborator, Project, ProjectTeamMember, User, Visualization


_STEP_MEMBER_KEYS = ("users", "teamMembers", "team_members", "assignees", "assignee", "members")
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class StepContext:
    step_id: UUID
    tenant_id: str
    journey: Journey
    journey_id: UUID
    project_id: UUID | None
    step_name: str | None = None
    source: str = "unknown"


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


def _get_project_id_from_journey_record(
    db: Session,
    *,
    journey: Journey,
    tenant_id: str,
) -> UUID | None:
    journey_project_id = getattr(journey, "project_id", None)
    if journey_project_id is not None:
        return journey_project_id

    journey_id = getattr(journey, "journey_id", None)
    if journey_id is None:
        return None

    link_stmt = (
        select(JourneyChatSession)
        .where(
            JourneyChatSession.journey_id == journey_id,
            JourneyChatSession.tenant_id == tenant_id,
        )
        .order_by(desc(JourneyChatSession.created_at))
    )
    link = db.exec(link_stmt).first()
    if link is not None and getattr(link, "project_id", None) is not None:
        return getattr(link, "project_id", None)

    if link is not None:
        chat_stmt = select(ChatSession).where(
            ChatSession.chat_id == link.chat_id,
            ChatSession.tenant_id == tenant_id,
        )
        chat = db.exec(chat_stmt).first()
        if chat is not None:
            return getattr(chat, "project_id", None)

    return None


def _find_step_in_drafts(
    db: Session,
    *,
    step_id_text: str,
    tenant_id: str,
) -> tuple[Journey | None, dict[str, Any] | None]:
    """Locate the journey and step object for a given step_id text.

    Uses a DB-side JSONB ``LIKE`` search to find the matching journey first,
    then loads **only that one draft** to extract the step dict.  This avoids
    pulling every tenant draft into Python memory (which would be O(n drafts)
    and could OOM the pod on large tenants).
    """
    try:
        row = db.exec(
            sa_text(
                """
                SELECT jd.journey_id
                FROM journey_draft jd
                JOIN journey j ON jd.journey_id = j.journey_id
                WHERE j.tenant_id  = :tenant_id
                  AND jd.flow_json::text LIKE :step_pattern
                ORDER BY jd.updated_at DESC
                LIMIT 1
                """
            ).bindparams(tenant_id=tenant_id, step_pattern=f"%{step_id_text}%")
        ).first()
    except Exception:
        logger.debug("_find_step_in_drafts: JSONB search failed", exc_info=True)
        return None, None

    if row is None:
        return None, None

    journey_id = row[0]

    journey = db.exec(
        select(Journey).where(
            Journey.journey_id == journey_id,
            Journey.tenant_id == tenant_id,
        )
    ).first()
    if journey is None:
        return None, None

    # Load only the single matching draft to extract the step dict.
    draft = db.exec(
        select(JourneyDraft)
        .where(JourneyDraft.journey_id == journey_id)
        .order_by(desc(JourneyDraft.updated_at))
    ).first()
    if draft is None:
        return journey, None

    for step_obj in _iter_flow_steps(getattr(draft, "flow_json", None)):
        if str(step_obj.get("id") or "").strip() == step_id_text:
            return journey, step_obj

    return journey, None


def resolve_step_context(
    db: Session,
    *,
    step_id: UUID | str,
    tenant_id: str,
) -> StepContext | None:
    """Resolve a step's journey/project context with relational-first lookup.

    Lookup order:
    1. Visualization rows for the step (fast relational path)
    2. JourneyCollaborator rows for the step (fast relational path)
    3. JourneyDraft flow_json scan (fallback only)
    """
    step_id_text = str(step_id).strip()
    if not step_id_text:
        return None

    try:
        step_uuid = UUID(step_id_text)
    except ValueError:
        return None

    # Tier 1: look up via visualization table — fastest path.
    # Drop the journey_id IS NOT NULL guard so that viz rows saved without a
    # journey_id (e.g. app-url steps) still short-circuit the expensive draft scan.
    viz_row = db.exec(
        select(Visualization.journey_id, Visualization.message_id)
        .where(Visualization.step_id == step_uuid)
        .order_by(
            desc(Visualization.created_at),
            desc(Visualization.version),
            desc(Visualization.visualization_id),
        )
    ).first()
    if viz_row is not None:
        viz_journey_id, viz_message_id = viz_row

        # Fast path: viz row already carries journey_id.
        if viz_journey_id is None and viz_message_id is not None:
            # Resolve journey via message_id → ConversationHistory → JourneyChatSession.
            try:
                ch = db.exec(
                    select(ConversationHistory.chat_id)
                    .where(ConversationHistory.message_id == viz_message_id)
                ).first()
                if ch is not None:
                    jcs = db.exec(
                        select(JourneyChatSession.journey_id)
                        .where(
                            JourneyChatSession.chat_id == ch,
                            JourneyChatSession.tenant_id == tenant_id,
                        )
                    ).first()
                    if jcs is not None:
                        viz_journey_id = jcs
            except Exception:
                logger.debug("resolve_step_context: message_id journey resolution failed", exc_info=True)

        if viz_journey_id is not None:
            journey = db.exec(
                select(Journey).where(
                    Journey.journey_id == viz_journey_id,
                    Journey.tenant_id == tenant_id,
                )
            ).first()
            if journey is not None:
                project_id = _get_project_id_from_journey_record(
                    db,
                    journey=journey,
                    tenant_id=tenant_id,
                )
                return StepContext(
                    step_id=step_uuid,
                    tenant_id=tenant_id,
                    journey=journey,
                    journey_id=getattr(journey, "journey_id"),
                    project_id=project_id,
                    step_name=None,
                    source="visualization",
                )

        # Tier 1.5: viz row exists but both journey_id and message_id are NULL (legacy rows
        # saved before journey_id was propagated — e.g. app-url steps saved by an older
        # _try_ih_visualization_fallback call).  Avoid loading all flow_json blobs into
        # Python memory by doing a targeted DB-side JSONB text search instead.
        try:
            jsonb_row = db.exec(
                sa_text(
                    """
                    SELECT jd.journey_id
                    FROM journey_draft jd
                    JOIN journey j ON jd.journey_id = j.journey_id
                    WHERE j.tenant_id = :tenant_id
                      AND jd.flow_json::text LIKE :step_pattern
                    ORDER BY jd.updated_at DESC
                    LIMIT 1
                    """
                ).bindparams(tenant_id=tenant_id, step_pattern=f"%{step_id_text}%")
            ).first()
            if jsonb_row is not None:
                viz_journey_id = jsonb_row[0]
        except Exception:
            logger.debug("resolve_step_context: JSONB step search failed", exc_info=True)

        if viz_journey_id is not None:
            journey = db.exec(
                select(Journey).where(
                    Journey.journey_id == viz_journey_id,
                    Journey.tenant_id == tenant_id,
                )
            ).first()
            if journey is not None:
                project_id = _get_project_id_from_journey_record(
                    db,
                    journey=journey,
                    tenant_id=tenant_id,
                )
                return StepContext(
                    step_id=step_uuid,
                    tenant_id=tenant_id,
                    journey=journey,
                    journey_id=getattr(journey, "journey_id"),
                    project_id=project_id,
                    step_name=None,
                    source="visualization",
                )

    collab_row = db.exec(
        select(JourneyCollaborator.journey_id, JourneyCollaborator.project_id)
        .where(
            JourneyCollaborator.step_id == step_uuid,
            JourneyCollaborator.journey_id != None,  # noqa: E711
        )
        .order_by(desc(JourneyCollaborator.invited_at))
    ).first()
    if collab_row is not None:
        collab_journey_id, collab_project_id = collab_row
        journey = db.exec(
            select(Journey).where(
                Journey.journey_id == collab_journey_id,
                Journey.tenant_id == tenant_id,
            )
        ).first()
        if journey is not None:
            project_id = (
                getattr(journey, "project_id", None)
                or collab_project_id
                or _get_project_id_from_journey_record(
                    db,
                    journey=journey,
                    tenant_id=tenant_id,
                )
            )
            return StepContext(
                step_id=step_uuid,
                tenant_id=tenant_id,
                journey=journey,
                journey_id=getattr(journey, "journey_id"),
                project_id=project_id,
                step_name=None,
                source="journey_collaborator",
            )

    journey, step_obj = _find_step_in_drafts(
        db,
        step_id_text=step_id_text,
        tenant_id=tenant_id,
    )
    if journey is None:
        return None

    project_id = _get_project_id_from_journey_record(
        db,
        journey=journey,
        tenant_id=tenant_id,
    )
    step_name = None
    if step_obj is not None:
        step_name = (
            step_obj.get("stepName")
            or step_obj.get("step_name")
            or step_obj.get("title")
            or step_obj.get("name")
        )
        step_name = str(step_name).strip() if step_name else None
    return StepContext(
        step_id=step_uuid,
        tenant_id=tenant_id,
        journey=journey,
        journey_id=getattr(journey, "journey_id"),
        project_id=project_id,
        step_name=step_name,
        source="journey_draft",
    )


def _get_journey_for_step(
    db: Session,
    *,
    step_id_text: str,
    tenant_id: str,
) -> Journey | None:
    journey, _step_obj = _find_step_in_drafts(
        db,
        step_id_text=step_id_text,
        tenant_id=tenant_id,
    )
    return journey


def _extract_project_member_ids(project: Project | None) -> set[str]:
    if project is None:
        return set()

    ids = _extract_user_ids_from_member_payload(getattr(project, "team_members", []) or [])

    owner_user_id = str(getattr(project, "user_id", "") or "").strip()
    if owner_user_id:
        ids.add(owner_user_id)

    creator_user_id = str(getattr(project, "created_by", "") or "").strip()
    if creator_user_id:
        ids.add(creator_user_id)

    return ids


def get_project_id_linked_to_journey(
    db: Session,
    *,
    journey_id: UUID,
    tenant_id: str,
) -> UUID | None:
    """Return the project_id associated with a journey in tenant scope."""
    journey_stmt = select(Journey).where(
        Journey.journey_id == journey_id,
        Journey.tenant_id == tenant_id,
    )
    journey = db.exec(journey_stmt).first()
    if journey is None:
        return None

    return _get_project_id_from_journey_record(
        db,
        journey=journey,
        tenant_id=tenant_id,
    )


def get_project_id_linked_to_step(
    db: Session,
    *,
    step_id: UUID | str,
    tenant_id: str,
) -> UUID | None:
    """Return project_id associated with a step in tenant scope."""
    context = resolve_step_context(
        db,
        step_id=step_id,
        tenant_id=tenant_id,
    )
    return context.project_id if context is not None else None


def get_journey_id_linked_to_step(
    db: Session,
    *,
    step_id: UUID | str,
    tenant_id: str,
) -> UUID | None:
    """Return journey_id associated with a step in tenant scope."""
    context = resolve_step_context(
        db,
        step_id=step_id,
        tenant_id=tenant_id,
    )
    return context.journey_id if context is not None else None


def is_user_journey_owner(
    db: Session,
    *,
    user_id: str,
    tenant_id: str,
    journey_id: UUID | None,
) -> bool:
    """Return True when the user owns the journey via a standard or shared JourneyChatSession.

    ``collab-chat`` sessions are explicitly excluded: when a collaborator accepts
    an invite, ``_ensure_collab_chat_session`` inserts a ``JourneyChatSession``
    row with ``type = 'collab-chat'``.  Without the type filter that row would
    match and incorrectly elevate the collaborator to journey owner.
    """
    if journey_id is None:
        return False

    owner_link_stmt = (
        select(JourneyChatSession)
        .join(ChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
        .where(
            JourneyChatSession.journey_id == journey_id,
            JourneyChatSession.tenant_id == tenant_id,
            JourneyChatSession.user_id == user_id,
            ChatSession.type.in_(["standard-chat", "shared"]),
            ChatSession.is_deleted == False,  # noqa: E712
        )
    )
    return db.exec(owner_link_stmt).first() is not None


def is_user_in_project_team(
    db: Session,
    *,
    user_id: str,
    tenant_id: str,
    project_id: UUID | None,
) -> bool:
    """Return True if the given user belongs to the project's team."""
    if project_id is None:
        return False

    project_stmt = select(Project).where(
        Project.project_id == project_id,
        Project.tenant_id == tenant_id,
        Project.is_deleted == False,  # noqa: E712
    )
    project = db.exec(project_stmt).first()
    if project is None:
        return False

    member_ids = _extract_project_member_ids(project)

    team_member_stmt = select(ProjectTeamMember).where(
        ProjectTeamMember.project_id == project_id,
        ProjectTeamMember.tenant_id == tenant_id,
    )
    team_member_rows = db.exec(team_member_stmt).all()
    member_ids.update(
        str(getattr(row, "user_id", "") or "").strip()
        for row in team_member_rows
        if str(getattr(row, "user_id", "") or "").strip()
    )

    return user_id in member_ids


def get_step_name_from_draft(
    db: Session,
    *,
    step_id: UUID | str,
    tenant_id: str,
) -> str | None:
    """Return the display name of a step from its journey draft flow_json, or None."""
    context = resolve_step_context(
        db,
        step_id=step_id,
        tenant_id=tenant_id,
    )
    if context is None:
        return None
    if context.step_name:
        return context.step_name

    draft = db.exec(
        select(JourneyDraft)
        .where(JourneyDraft.journey_id == context.journey_id)
        .order_by(desc(JourneyDraft.updated_at))
    ).first()
    if draft is None:
        return None

    for step_obj in _iter_flow_steps(getattr(draft, "flow_json", None)):
        if str(step_obj.get("id") or "").strip() != str(context.step_id):
            continue
        name = (
            step_obj.get("stepName")
            or step_obj.get("step_name")
            or step_obj.get("title")
            or step_obj.get("name")
        )
        return str(name).strip() if name else None
    return None


def get_step_collaborators(
    db: Session,
    *,
    step_id: UUID | str,
) -> list[dict]:
    """Return all JourneyCollaborator rows for a step with user names resolved.

    Each entry: {user_id, user_name, collab_status}
    """
    step_id_str = str(step_id).strip()
    if not step_id_str:
        return []

    try:
        step_uuid = UUID(step_id_str)
    except ValueError:
        return []

    rows = db.exec(
        select(JourneyCollaborator).where(JourneyCollaborator.step_id == step_uuid)
    ).all()

    if not rows:
        return []

    # Bulk-resolve display names from the User table.
    user_ids = list({r.user_id for r in rows})
    user_name_map: dict[str, str] = {}
    if user_ids:
        user_rows = db.exec(
            select(User).where(User.user_id.in_(user_ids))  # type: ignore[attr-defined]
        ).all()
        for u in user_rows:
            uid = str(u.user_id)
            name = (
                u.display_name
                or u.name
                or u.preferred_username
                or u.email
                or uid
            )
            user_name_map[uid] = name

    return [
        {
            "collab_id": str(r.id),
            "user_id": str(r.user_id),
            "user_name": user_name_map.get(str(r.user_id), str(r.user_id)),
            "collab_status": r.collab_status,
        }
        for r in rows
    ]


def get_uninvited_project_members(
    db: Session,
    *,
    step_id: UUID | str,
    tenant_id: str,
    invited_user_ids: set[str],
    project_id: UUID | None = None,
) -> list[dict]:
    """Return project team members for the step's project who are not already collaborators.

    Each entry: {user_id, user_name, collab_status: 'uninvited'}
    """
    if project_id is None:
        project_id = get_project_id_linked_to_step(
            db,
            step_id=step_id,
            tenant_id=tenant_id,
        )
    if project_id is None:
        return []

    project_stmt = select(Project).where(
        Project.project_id == project_id,
        Project.tenant_id == tenant_id,
        Project.is_deleted == False,  # noqa: E712
    )
    project = db.exec(project_stmt).first()
    if project is None:
        return []

    # Collect all project member IDs from JSONB team_members + dedicated table
    member_ids = _extract_project_member_ids(project)

    team_member_stmt = select(ProjectTeamMember).where(
        ProjectTeamMember.project_id == project_id,
        ProjectTeamMember.tenant_id == tenant_id,
    )
    team_member_rows = db.exec(team_member_stmt).all()
    member_ids.update(
        str(getattr(row, "user_id", "") or "").strip()
        for row in team_member_rows
        if str(getattr(row, "user_id", "") or "").strip()
    )

    uninvited_ids = [uid for uid in member_ids if uid and uid not in invited_user_ids]
    if not uninvited_ids:
        return []

    user_name_map: dict[str, str] = {}
    user_rows = db.exec(
        select(User).where(User.user_id.in_(uninvited_ids))  # type: ignore[attr-defined]
    ).all()
    for u in user_rows:
        uid = str(u.user_id)
        name = (
            u.display_name
            or u.name
            or u.preferred_username
            or u.email
            or uid
        )
        user_name_map[uid] = name

    return [
        {
            "user_id": uid,
            "user_name": user_name_map.get(uid, uid),
            "collab_status": "uninvited",
        }
        for uid in uninvited_ids
    ]


def evaluate_step_edit_permission(
    *,
    step_id: UUID | str,
    user_id: str,
    tenant_id: str,
    db_session: Session | None = None,
    journey_id: UUID | None = None,
    project_id: UUID | None = None,
) -> tuple[bool, str | None]:
    """Evaluate edit permission using journey chat-session project membership rules.

    Returns:
        (can_edit, reason)
        - When can_edit is True, reason is None.
        - When can_edit is False, reason is a machine-friendly string.
    """
    if not user_id or not tenant_id:
        return False, "User identity could not be validated from the request token."

    step_id_text = str(step_id).strip()
    if not step_id_text:
        return False, "The provided step ID is invalid."

    owns_session = db_session is None
    db = db_session or Session(engine)

    try:
        context = None
        if journey_id is None or project_id is None:
            context = resolve_step_context(
                db,
                step_id=step_id_text,
                tenant_id=tenant_id,
            )
        if journey_id is None and context is not None:
            journey_id = context.journey_id
        if project_id is None and context is not None:
            project_id = context.project_id

        if journey_id is None:
            return False, "The requested step was not found in your tenant context."

        is_owner = is_user_journey_owner(
            db,
            user_id=user_id,
            tenant_id=tenant_id,
            journey_id=journey_id,
        )

        if project_id is None and not is_owner:
            return False, "Editing is disabled because this chat session is not linked to a project."

        if not is_owner and not is_user_in_project_team(
            db,
            user_id=user_id,
            tenant_id=tenant_id,
            project_id=project_id,
        ):
            return False, "Editing is not allowed because you are not a member of this project team."

        return True, None
    finally:
        if owns_session:
            db.close()


def resolve_visualization_read_access(
    db: Session,
    *,
    journey_id: UUID,
    step_id: UUID,
    tenant_id: str,
    user_id: str,
) -> None:
    """Enforce read access for a step visualization.

    Access is granted when ANY of the following conditions is true (evaluated in order):

    1. **Journey owner** — the requester has a ``standard-chat`` or ``shared`` JourneyChatSession
       for this journey.  ``collab-chat`` sessions are explicitly excluded so that
       accepted collaborators cannot be mistaken for the owner.

    2. **Accepted collaborator** — the requester has a JourneyCollaborator row for
       this journey + step with ``collab_status = 'accepted'``.

    Raises PermissionError when none of the conditions are met.
    To add a new access condition, append an early-return branch before the final raise.
    """
    # Condition 1: journey owner via a standard or recipient-owned shared session.
    # Filter by user_id directly so the query checks existence rather than
    # selecting an arbitrary row and comparing — avoids false denials when
    # multiple owner sessions exist for the same journey.
    owner_exists = db.exec(
        select(JourneyChatSession.user_id)
        .join(ChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
        .where(
            JourneyChatSession.journey_id == journey_id,
            JourneyChatSession.tenant_id == tenant_id,
            JourneyChatSession.user_id == user_id,
            ChatSession.type.in_(["standard-chat", "shared"]),
            ChatSession.is_deleted == False,  # noqa: E712
        )
        .limit(1)
    ).first()

    if owner_exists is not None:
        return  # access granted — journey owner

    # Condition 2: accepted collaborator for this specific step.
    accepted_collab = db.exec(
        select(JourneyCollaborator)
        .where(
            JourneyCollaborator.journey_id == journey_id,
            JourneyCollaborator.step_id == step_id,
            JourneyCollaborator.user_id == user_id,
            JourneyCollaborator.collab_status == "accepted",
        )
        .limit(1)
    ).first()

    if accepted_collab is not None:
        return  # access granted — accepted collaborator

    # No condition matched.
    raise PermissionError(
        "Access denied: you are not the journey owner and do not have an accepted "
        "collaborator invite for this step."
    )

