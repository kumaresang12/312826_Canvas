"""Business logic for Journey operations."""

import json
import logging
import threading
from datetime import datetime, timezone
from typing import Any, Callable
from urllib.parse import urljoin
from uuid import UUID, uuid4

import requests

from sqlalchemy import and_, desc, func, or_, update
from sqlmodel import Session, select

from app.api.exceptions import DatabaseError, NotFoundError, ValidationError
from app.core.config import settings
from app.db.engine import engine
from app.db.models import (
    Journey,
    JourneyDraft,
    JourneyChatSession,
    JourneyStepExecution,
    ChatSession,
    ConversationHistory,
    Journey,
    JourneyChatSession,
    JourneyDraft,
    JourneyStepExecution,
    JourneyTemplate,
    JourneyVersion,
    JourneyVersionBranch,
    ConversationHistory,
    Visualization,
    StaticPromptTemplate,
    User,
)
from app.helpers.authorization_helpers import (
    get_project_id_linked_to_journey,
    is_user_in_project_team,
)
from app.helpers.journey_helpers import append_or_create_draft
from app.helpers.servicenow_helpers import EXTERNAL_REF_SOURCE_SERVICENOW
from app.models.journey import JourneyTemplateRequest, JourneyStatus, StaticPromptSeedItem, TemplateType
from app.services.ih_service import get_ih_journey_status, get_ih_step_output
from app.services.visualization_service import VisualizationService
from app.utils.keycloak import exchange_token_for_access

logger = logging.getLogger(__name__)


def apply_my_templates_scope(
    query,
    template_type: str | None,
    creator_id: str | None,
    all_templates_filter,
    creator_filter,
    public_filter,
    published_filter,
    private_filter,
    journey_creator_status_filter,
):
    """Apply listing scope rules by template type and my-templates context.

    Rules:
    - all (no template_type) + template library: prompts + public journeys + requester's private journeys
    - all (no template_type) + my templates: creator-owned rows
    - journey + template library: public + published, pending_removal, or a
      pending/rejected republish that still has a previously approved version
    - journey + my templates: creator-owned rows
    - prompt: no visibility/status restrictions; creator scope applies only when my_templates=true
    """
    if template_type is None:
        if creator_id is not None:
            return query.where(creator_filter)

        return query.where(all_templates_filter)

    if template_type == "journey":
        if creator_id is not None:
            return query.where(creator_filter)

        return query.where(public_filter).where(published_filter)

    if creator_id is not None:
        return query.where(creator_filter)

    return query


def resolve_request_removal_status(
    *,
    current_status: str,
    visibility: str | None,
) -> str:
    """Resolve next status for a creator disable/removal request.

    Rules:
    - pending_removal/disabled are idempotent and returned unchanged.
    - published + private transitions directly to disabled.
    - published + non-private transitions to pending_removal.
    - any other status is invalid for this request path.
    """
    normalized_status = (current_status or "").strip().lower()
    normalized_visibility = (visibility or "").strip().lower()

    if normalized_status in {"pending_removal", "disabled"}:
        return normalized_status

    if normalized_status != "published":
        raise ValueError(normalized_status)

    if normalized_visibility == "private":
        return "disabled"

    return "pending_removal"


def _parse_datetime_value(value: object) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        if text.endswith("Z"):
            text = f"{text[:-1]}+00:00"
        try:
            return datetime.fromisoformat(text)
        except ValueError:
            return None
    return None


def _normalize_to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _to_utc_iso(value: object) -> str | None:
    dt = _parse_datetime_value(value)
    if dt is None:
        return None
    return _normalize_to_utc(dt).isoformat().replace("+00:00", "Z")


def _compute_time_elapsed(
    start_value: object,
    end_value: object,
    *,
    allow_running: bool = False,
) -> int | None:
    start_dt = _parse_datetime_value(start_value)
    end_dt = _parse_datetime_value(end_value)
    if start_dt is None:
        return None
    start_dt = _normalize_to_utc(start_dt)

    if end_dt is None:
        if not allow_running:
            return None
        end_dt = datetime.now(timezone.utc)
    else:
        end_dt = _normalize_to_utc(end_dt)

    elapsed_seconds = (end_dt - start_dt).total_seconds()
    if elapsed_seconds < 0:
        return None

    return int(elapsed_seconds * 1000)


def _is_running_step_status(value: object) -> bool:
    return str(value or "").strip().lower() in {"started", "in_progress"}


def _attach_execution_time_elapsed(journey_payload: dict) -> dict:
    if not isinstance(journey_payload, dict):
        return journey_payload

    journey_payload["created_at"] = _to_utc_iso(journey_payload.get("created_at"))
    journey_payload["updated_at"] = _to_utc_iso(journey_payload.get("updated_at"))
    journey_payload["execution_started_at"] = _to_utc_iso(
        journey_payload.get("execution_started_at")
    )
    journey_payload["execution_ended_at"] = _to_utc_iso(
        journey_payload.get("execution_ended_at")
    )

    journey_payload["time_elapsed"] = _compute_time_elapsed(
        journey_payload.get("execution_started_at"),
        journey_payload.get("execution_ended_at"),
        allow_running=True,
    )

    step_execution = journey_payload.get("step_execution")
    if isinstance(step_execution, dict):
        for step_data in step_execution.values():
            if not isinstance(step_data, dict):
                continue
            step_data["execution_started_at"] = _to_utc_iso(
                step_data.get("execution_started_at")
            )
            step_data["execution_ended_at"] = _to_utc_iso(
                step_data.get("execution_ended_at")
            )
            step_data["updated_at"] = _to_utc_iso(step_data.get("updated_at"))
            step_data["time_elapsed"] = _compute_time_elapsed(
                step_data.get("execution_started_at"),
                step_data.get("execution_ended_at"),
                allow_running=_is_running_step_status(step_data.get("status")),
            )
    elif isinstance(step_execution, list):
        for step_data in step_execution:
            if not isinstance(step_data, dict):
                continue
            step_data["execution_started_at"] = _to_utc_iso(
                step_data.get("execution_started_at")
            )
            step_data["execution_ended_at"] = _to_utc_iso(
                step_data.get("execution_ended_at")
            )
            step_data["updated_at"] = _to_utc_iso(step_data.get("updated_at"))
            step_data["time_elapsed"] = _compute_time_elapsed(
                step_data.get("execution_started_at"),
                step_data.get("execution_ended_at"),
                allow_running=_is_running_step_status(step_data.get("status")),
            )

    return journey_payload


def _apply_step_status_updates_to_hierarchical_steps(
    flow_json: dict[str, Any],
    updates_by_step_id: dict[str, dict[str, Any]],
) -> None:
    """Mirror flat flow_json.steps status updates into phases[].subPhases[].steps[]."""
    if not updates_by_step_id:
        return

    normalized_updates: dict[str, dict[str, Any]] = {}
    for raw_step_id, step_updates in updates_by_step_id.items():
        if not isinstance(step_updates, dict):
            continue
        normalized_step_id = str(raw_step_id or "").strip()
        if not normalized_step_id:
            continue
        normalized_updates[normalized_step_id] = step_updates

    if not normalized_updates:
        return

    def _apply_updates(step_obj: dict[str, Any]) -> None:
        step_identifier_candidates = [
            str(step_obj.get("id") or "").strip(),
            str(step_obj.get("step_id") or "").strip(),
        ]
        for candidate in step_identifier_candidates:
            if not candidate:
                continue
            step_updates = normalized_updates.get(candidate)
            if isinstance(step_updates, dict):
                step_obj.update(step_updates)
                break

    # Traverse the hierarchical graph recursively so status updates are mirrored
    # even when phases/subphases use shape variants.
    nodes_to_visit: list[Any] = [flow_json.get("phases")]
    while nodes_to_visit:
        current = nodes_to_visit.pop()
        if isinstance(current, list):
            nodes_to_visit.extend(current)
            continue
        if not isinstance(current, dict):
            continue

        steps = current.get("steps")
        if isinstance(steps, list):
            for step in steps:
                if isinstance(step, dict):
                    _apply_updates(step)

        sub_phases = current.get("subPhases")
        if isinstance(sub_phases, list):
            nodes_to_visit.extend(sub_phases)
        alt_sub_phases = current.get("sub_phases")
        if isinstance(alt_sub_phases, list):
            nodes_to_visit.extend(alt_sub_phases)


def _resolve_journey_draft_access_context(
    session: Session,
    journey_uuid: UUID,
    tenant_id: str,
    user_id: str,
) -> tuple[UUID, UUID | None, str]:
    """Authorize draft access and return (chat_id, project_id, chat_title)."""
    journey_stmt = (
        select(Journey)
        .where(Journey.journey_id == journey_uuid)
        .where(Journey.tenant_id == tenant_id)
    )
    journey = session.exec(journey_stmt).first()
    if not journey:
        raise NotFoundError(
            message=f"Draft for journey {journey_uuid} not found",
            resource="journey_draft",
        )

    owner_link_stmt = (
        select(JourneyChatSession)
        .where(JourneyChatSession.journey_id == journey_uuid)
        .where(JourneyChatSession.user_id == user_id)
        .where(JourneyChatSession.tenant_id == tenant_id)
        .order_by(desc(JourneyChatSession.created_at))
    )
    owner_link = session.exec(owner_link_stmt).first()
    if owner_link:
        owner_chat_stmt = (
            select(ChatSession)
            .where(ChatSession.chat_id == owner_link.chat_id)
            .where(ChatSession.tenant_id == tenant_id)
        )
        owner_chat = session.exec(owner_chat_stmt).first()
        if not owner_chat:
            raise NotFoundError(
                message=f"Draft for journey {journey_uuid} not found",
                resource="journey_draft",
            )

        resolved_project_id = (
            owner_link.project_id or owner_chat.project_id or journey.project_id
        )
        return owner_link.chat_id, resolved_project_id, owner_chat.title or ""

    resolved_project_id = get_project_id_linked_to_journey(
        session,
        journey_id=journey_uuid,
        tenant_id=tenant_id,
    )
    if resolved_project_id is None:
        raise NotFoundError(
            message=f"Draft for journey {journey_uuid} not found",
            resource="journey_draft",
        )

    if not is_user_in_project_team(
        session,
        user_id=user_id,
        tenant_id=tenant_id,
        project_id=resolved_project_id,
    ):
        raise NotFoundError(
            message=f"Draft for journey {journey_uuid} not found",
            resource="journey_draft",
        )

    team_link_stmt = (
        select(JourneyChatSession)
        .where(JourneyChatSession.journey_id == journey_uuid)
        .where(JourneyChatSession.tenant_id == tenant_id)
        .order_by(desc(JourneyChatSession.created_at))
    )
    team_link = session.exec(team_link_stmt).first()
    if not team_link:
        raise NotFoundError(
            message=f"Draft for journey {journey_uuid} not found",
            resource="journey_draft",
        )

    team_chat_stmt = (
        select(ChatSession)
        .where(ChatSession.chat_id == team_link.chat_id)
        .where(ChatSession.tenant_id == tenant_id)
    )
    team_chat = session.exec(team_chat_stmt).first()
    if not team_chat:
        raise NotFoundError(
            message=f"Draft for journey {journey_uuid} not found",
            resource="journey_draft",
        )

    resolved_project_id = (
        team_link.project_id or team_chat.project_id or resolved_project_id
    )
    return team_link.chat_id, resolved_project_id, team_chat.title or ""


def _get_journey_link_and_chat_session(
    session: Session,
    journey_uuid: UUID,
    tenant_id: str,
    user_id: str,
) -> tuple[JourneyChatSession, ChatSession]:
    link_statement = (
        select(JourneyChatSession)
        .where(JourneyChatSession.journey_id == journey_uuid)
        .where(JourneyChatSession.user_id == user_id)
        .where(JourneyChatSession.tenant_id == tenant_id)
    )
    link_result = session.exec(link_statement)
    journey_link = link_result.first()

    if not journey_link:
        raise NotFoundError(
            message=f"Journey {journey_uuid} not found",
            resource="journey",
        )

    chat_statement = (
        select(ChatSession)
        .where(ChatSession.chat_id == journey_link.chat_id)
        .where(ChatSession.tenant_id == tenant_id)
        .where(ChatSession.user_id == user_id)
    )
    chat_result = session.exec(chat_statement)
    chat_session = chat_result.first()

    if not chat_session:
        raise NotFoundError(
            message=f"Journey {journey_uuid} not found",
            resource="journey",
        )

    return journey_link, chat_session


def create_journey(
    chat_id: str,
    flow_json: dict | None = None,
    execution_payload: dict | None = None,
    project_id: str | None = None,
    tenant_id: str | None = None,
    source_type: str | None = None,
    repo_config: dict | None = None,
    ih_workflow_id: str | None = None,
    external_ref: dict | None = None,
) -> dict:
    """Create a new Journey linked to a ChatSession.

    Creates:
    1. Journey entry
    2. JourneyDraft entry with initial flow_json
    3. JourneyChatSession link between Journey and ChatSession

    Args:
        chat_id: UUID of the chat session
        flow_json: Initial flow JSON for the journey (optional, defaults to {})
        execution_payload: Initial execution payload for the journey (optional, defaults to {})
        project_id: Optional project UUID (inferred from chat session if not provided)
        tenant_id: Tenant identifier (inferred from chat session if not provided)
        source_type: Source type for the journey (e.g., 'gitlab'), optional
        repo_config: Repository configuration as dict with keys like repo_id and ref, optional

    Returns:
        Journey entity as dict

    Raises:
        DatabaseError: If creation fails
    """
    try:
        with Session(engine) as session:
            # Fetch chat session to get user_id and project_id
            chat_statement = select(ChatSession).where(
                ChatSession.chat_id == UUID(chat_id)
            )
            chat_result = session.exec(chat_statement)
            chat_session = chat_result.first()

            if not chat_session:
                raise DatabaseError(
                    message="Chat session not found", details=f"chat_id={chat_id}"
                )

            # Use provided project_id or fall back to chat session's project_id
            final_project_id = (
                UUID(project_id) if project_id else chat_session.project_id
            )
            # Resolve tenant_id from argument or chat session
            resolved_tenant_id = tenant_id or chat_session.tenant_id

            # Create Journey entity
            journey = Journey(
                project_id=final_project_id,
                tenant_id=resolved_tenant_id,
                status="DRAFT",
                source_type=source_type,
                repo_config=repo_config,
                external_ref=external_ref,
                created_at=datetime.now(timezone.utc),
            )

            session.add(journey)
            session.flush()  # Flush to get the journey_id without committing

            # Create JourneyDraft entry
            initial_flow = flow_json if flow_json is not None else {}
            initial_execution_payload = (
                execution_payload if execution_payload is not None else {}
            )
            journey_draft = JourneyDraft(
                journey_id=journey.journey_id,
                project_id=final_project_id,
                flow_json=initial_flow,
                execution_payload=initial_execution_payload,
                flow_metadata={},
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=datetime.now(timezone.utc),
                ih_workflow_id=ih_workflow_id,
            )

            session.add(journey_draft)
            session.flush()

            # Create JourneyChatSession link
            journey_chat_link = JourneyChatSession(
                journey_id=journey.journey_id,
                project_id=final_project_id,
                tenant_id=resolved_tenant_id,
                user_id=chat_session.user_id,
                chat_id=UUID(chat_id),
                status="LINKED",
                created_at=datetime.now(timezone.utc),
            )

            session.add(journey_chat_link)
            session.commit()
            session.refresh(journey)

            return journey.model_dump(mode="json")

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error creating journey for chat_id %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to create journey", details=str(e)) from e


def get_journey_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Retrieve a Journey by ID scoped to tenant/user ownership.

    Validates access by checking that the journey is linked (via JourneyChatSession)
    to a chat session owned by the requesting tenant/user.

    Args:
        journey_id: UUID of the journey
        tenant_id: Tenant identifier from auth context
        user_id: User identifier from auth context

    Returns:
        Journey entity as dict

    Raises:
        NotFoundError: If journey does not exist or requester has no access
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)

            link_statement = (
                select(JourneyChatSession)
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.user_id == user_id)
                .where(JourneyChatSession.tenant_id == tenant_id)
            )
            link_result = session.exec(link_statement)
            journey_link = link_result.first()

            if not journey_link:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            chat_statement = (
                select(ChatSession)
                .where(ChatSession.chat_id == journey_link.chat_id)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
            )
            chat_result = session.exec(chat_statement)
            chat_session = chat_result.first()

            if not chat_session:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            statement = (
                select(Journey)
                .where(Journey.journey_id == journey_uuid)
                .where(Journey.tenant_id == tenant_id)
            )
            result = session.exec(statement)
            journey = result.first()

            if not journey:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            journey_out = journey.model_dump(mode="json")
            if journey_out.get("created_at") is not None:
                journey_out["execution_started_at"] = journey_out.get("created_at")

            step_exec_stmt = (
                select(JourneyStepExecution)
                .where(JourneyStepExecution.journey_id == journey_uuid)
                .order_by(desc(JourneyStepExecution.updated_at))
            )
            step_exec_rows = session.exec(step_exec_stmt).all()

            step_execution: list[dict[str, Any]] = []
            seen_step_ids: set[str] = set()
            for row in step_exec_rows:
                step_id = str(getattr(row, "step_id", "") or "").strip()
                if not step_id or step_id in seen_step_ids:
                    continue
                seen_step_ids.add(step_id)
                step_execution.append(
                    {
                        "step_id": step_id,
                        "status": getattr(row, "status", None),
                        "execution_started_at": getattr(
                            row, "execution_started_at", None
                        ),
                        "execution_ended_at": getattr(row, "execution_ended_at", None),
                        "updated_at": getattr(row, "updated_at", None),
                    }
                )

            journey_out["step_execution"] = step_execution
            return _attach_execution_time_elapsed(journey_out)

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to fetch journey", details=str(e)) from e


def validate_journey_access_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> None:
    """Validate that a tenant/user has access to the given journey.

    Raises:
        NotFoundError: If the journey does not exist or access is not allowed
        DatabaseError: If validation fails unexpectedly
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)

            link_statement = (
                select(JourneyChatSession)
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.user_id == user_id)
                .where(JourneyChatSession.tenant_id == tenant_id)
            )
            journey_link = session.exec(link_statement).first()
            if not journey_link:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            chat_statement = (
                select(ChatSession)
                .where(ChatSession.chat_id == journey_link.chat_id)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
            )
            chat_session = session.exec(chat_statement).first()
            if not chat_session:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            journey_statement = (
                select(Journey.journey_id)
                .where(Journey.journey_id == journey_uuid)
                .where(Journey.tenant_id == tenant_id)
            )
            journey_exists = session.exec(journey_statement).first()
            if not journey_exists:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error validating journey access %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to validate journey access", details=str(e)
        ) from e


def get_active_version_draft_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
    version_id: str | None = None,
    is_draft: bool | None = None,
) -> dict | None:
    """Return the newest matching draft on a version's ancestry.

    The explicitly requested version is used when supplied; otherwise the
    journey's active version is used. Each ``parent_version_id`` is checked
    until a matching row is found or the lineage ends. ``is_draft=None``
    includes both draft and committed rows.
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            _, _, chat_title = _resolve_journey_draft_access_context(
                session,
                journey_uuid,
                tenant_id,
                user_id,
            )

            journey = session.exec(
                select(Journey)
                .where(Journey.journey_id == journey_uuid)
                .where(Journey.tenant_id == tenant_id)
            ).first()
            current_version_id = (
                UUID(version_id)
                if version_id is not None
                else (journey.active_version_id if journey else None)
            )
            template_backing_row = session.exec(
                select(JourneyTemplate)
                .where(JourneyTemplate.new_journey_id == journey_uuid)
                .limit(1)
            ).first()
            is_template_backing_journey = template_backing_row is not None

            # A disabled template deliberately has no *active* published
            # version on Journey.  Its approved pointer remains the stable
            # read-only snapshot so the creator can still inspect it without
            # falling back to an arbitrary latest draft.
            if (
                version_id is None
                and current_version_id is None
                and template_backing_row is not None
                and template_backing_row.status == "disabled"
            ):
                current_version_id = template_backing_row.approved_journey_version_id
            visited: set[UUID] = set()

            while current_version_id is not None:
                if current_version_id in visited:
                    logger.warning(
                        "Cycle detected in journey version ancestry at %s",
                        current_version_id,
                    )
                    return None
                visited.add(current_version_id)

                version = session.exec(
                    select(JourneyVersion)
                    .where(
                        JourneyVersion.journey_version_id == current_version_id
                    )
                    .where(JourneyVersion.journey_id == journey_uuid)
                ).first()
                if version is None:
                    return None

                draft_order = [
                    desc(JourneyDraft.created_at).nulls_last(),
                    desc(JourneyDraft.draft_id),
                ]
                if is_template_backing_journey and is_draft is None:
                    # Template creators keep editing the approved version while
                    # a re-publish is under review. Prefer that version's
                    # editable draft over its committed snapshot on the live
                    # canvas only; normal journeys retain their existing order.
                    draft_order = [
                        desc(JourneyDraft.is_draft),
                        desc(JourneyDraft.is_latest),
                        *draft_order,
                    ]

                draft_statement = (
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == journey_uuid)
                    .where(JourneyDraft.version_id == current_version_id)
                    .order_by(*draft_order)
                )
                if is_draft is not None:
                    draft_statement = draft_statement.where(
                        JourneyDraft.is_draft == is_draft
                    )
                draft = session.exec(draft_statement).first()
                if draft is not None:
                    result = draft.model_dump(mode="json")
                    result["journey_title"] = chat_title
                    return result

                current_version_id = version.parent_version_id

            return None

    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error fetching active-version draft for journey %s "
            "(tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch active-version journey draft",
            details=str(e),
        ) from e


def get_journey_draft_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Retrieve the current draft for a journey scoped to tenant/user ownership.

    Validates access by checking that the journey is linked (via JourneyChatSession)
    to a chat session owned by the requesting tenant/user.

    Args:
        journey_id: UUID of the journey
        tenant_id: Tenant identifier from auth context
        user_id: User identifier from auth context

    Returns:
        JourneyDraft entity as dict

    Raises:
        NotFoundError: If journey draft does not exist or requester has no access
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            _, _, chat_title = _resolve_journey_draft_access_context(
                session,
                journey_uuid,
                tenant_id,
                user_id,
            )

            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(
                    desc(JourneyDraft.is_latest),
                    desc(getattr(JourneyDraft, "updated_at")),
                    desc(JourneyDraft.draft_id),
                )
            )

            result = session.exec(statement)
            draft = result.first()

            if not draft:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            result = draft.model_dump(mode="json")
            result["journey_title"] = chat_title
            return result

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching draft for journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch journey draft", details=str(e)
        ) from e


async def backfill_pending_step_outputs_for_draft_response(
    *,
    journey_id: str,
    tenant_id: str,
    user_id: str,
    access_token: str,
    draft: dict[str, Any],
) -> dict[str, Any]:
    """Backfill pending-step outputs from IH and persist status updates before draft response."""
    flow_json = draft.get("flow_json")
    if not isinstance(flow_json, dict):
        logger.info(
            "Skipping pending-step backfill for journey=%s because flow_json is missing or invalid",
            journey_id,
        )
        return draft

    steps = flow_json.get("steps")
    if not isinstance(steps, list):
        logger.info(
            "Skipping pending-step backfill for journey=%s because flow_json.steps is missing or invalid",
            journey_id,
        )
        return draft

    eligible_statuses = {"pending", "started"}
    pending_steps: list[dict[str, Any]] = []
    for step in steps:
        if not isinstance(step, dict):
            continue
        if str(step.get("status") or "").strip().lower() not in eligible_statuses:
            continue
        if not str(step.get("step_id") or "").strip():
            continue
        if not str(step.get("id") or "").strip():
            continue
        pending_steps.append(step)

    if not pending_steps:
        logger.info(
            "Skipping pending-step backfill for journey=%s because there are no pending/started steps with valid identifiers",
            journey_id,
        )
        return draft

    draft_was_updated = False
    backfilled_count = 0
    completed_step_count = 0
    journey_uuid = UUID(journey_id)
    steps_to_mark_completed: list[dict[str, Any]] = []
    steps_missing_visualization: list[tuple[dict[str, Any], UUID, str]] = []

    # ── Phase 1: read-only DB pass — check existing visualizations.
    # Session is closed before any IH network calls to avoid holding a
    # connection across async I/O.
    with Session(engine) as db_session:
        viz_service = VisualizationService(db_session)

        for step in pending_steps:
            step_id = str(step.get("step_id") or "").strip()
            step_uuid_raw = str(step.get("id") or "").strip()
            try:
                step_uuid = UUID(step_uuid_raw)
            except ValueError:
                logger.debug(
                    "Skipping pending step with invalid UUID id=%s", step_uuid_raw
                )
                continue

            existing_visualization = viz_service.get_latest_visualization_by_step_id(
                step_uuid
            )
            if existing_visualization:
                steps_to_mark_completed.append(step)
                continue

            steps_missing_visualization.append((step, step_uuid, step_id))
    # DB session is now closed — safe to await network calls below.

    # ── Phase 2: IH network calls (no DB session open).
    if steps_missing_visualization:
        # Prefer the workflow_id already present in the draft payload so that
        # project-team/shared users (who may not own a JourneyChatSession row)
        # can still trigger backfill. Fall back to get_workflowid_for_journey()
        # for drafts that don't carry ih_workflow_id inline.
        workflow_id = str(draft.get("ih_workflow_id") or "").strip()
        if not workflow_id:
            try:
                workflow_id, _ = get_workflowid_for_journey(
                    journey_id=journey_id,
                    tenant_id=tenant_id,
                    user_id=user_id,
                )
            except NotFoundError:
                logger.info(
                    "Skipping IH fetch for journey=%s because no IH workflow_id was found",
                    journey_id,
                )
                workflow_id = ""

        ih_access_token = ""
        if workflow_id:
            try:
                ih_access_token = await exchange_token_for_access(
                    access_token,
                    audience=settings.ih_audience,
                )
            except Exception:
                logger.warning(
                    "Token exchange failed while checking pending outputs for journey=%s",
                    journey_id,
                    exc_info=True,
                )

        ih_fetch_allowed = False
        if ih_access_token:
            try:
                ih_status_data = await get_ih_journey_status(
                    workflow_id=workflow_id,
                    ih_access_token=ih_access_token,
                    tenant_id=settings.ih_tenant_id,
                )
                ih_journey_status = (
                    str((ih_status_data or {}).get("status") or "").strip().lower()
                )
                fetch_allowed_statuses = {
                    "execution_started",
                    "started",
                    "running",
                    "execution_completed",
                    "completed",
                    "complete",
                    "success",
                    "execution_failed",
                    "failed",
                }
                ih_fetch_allowed = ih_journey_status in fetch_allowed_statuses
                if not ih_fetch_allowed:
                    logger.info(
                        "Skipping IH step-output fetch for journey=%s because IH journey status is not in allowed execution states (status=%s)",
                        journey_id,
                        ih_journey_status or "unknown",
                    )
            except Exception:
                logger.info(
                    "Could not fetch IH journey status for journey=%s while checking pending outputs",
                    journey_id,
                    exc_info=True,
                )

        # Collect IH outputs before opening any DB session.
        ih_outputs: list[tuple[dict[str, Any], UUID, str, dict[str, Any]]] = []
        if ih_fetch_allowed and ih_access_token:
            for step, step_uuid, step_id in steps_missing_visualization:
                try:
                    step_data = await get_ih_step_output(
                        workflow_id=workflow_id,
                        step_id=step_id,
                        ih_access_token=ih_access_token,
                        tenant_id=settings.ih_tenant_id,
                    )
                except Exception as exc:
                    logger.debug(
                        "IH output check failed for pending step_id=%s journey=%s status=%s",
                        step_id,
                        journey_id,
                        getattr(exc, "status_code", None),
                    )
                    continue

                output_text = (
                    step_data.get("output") if isinstance(step_data, dict) else None
                )
                if not output_text:
                    continue

                raw_output = {
                    "step_id": step_id,
                    "status": step_data.get("status")
                    if isinstance(step_data, dict)
                    else None,
                    "output": output_text,
                    "error": step_data.get("error")
                    if isinstance(step_data, dict)
                    else None,
                    "duration_ms": step_data.get("duration_ms")
                    if isinstance(step_data, dict)
                    else None,
                    "agent_used": step_data.get("agent_used")
                    if isinstance(step_data, dict)
                    else None,
                    "started_at": step_data.get("started_at")
                    if isinstance(step_data, dict)
                    else None,
                    "completed_at": step_data.get("completed_at")
                    if isinstance(step_data, dict)
                    else None,
                }
                ih_outputs.append((step, step_uuid, step_id, raw_output))
    else:
        ih_outputs = []

    # ── Phase 3: single write session — persist visualizations and batch-upsert
    # JourneyStepExecution rows. No IH calls happen inside this block.
    if steps_to_mark_completed or ih_outputs:
        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()

        with Session(engine) as db_session:
            viz_service = VisualizationService(db_session)

            # Persist any new visualizations fetched from IH.
            for step, step_uuid, _step_id, raw_output in ih_outputs:
                output_text = raw_output.get("output") or ""
                viz_service.store_visual_output(
                    step_id=step_uuid,
                    visualization_output=output_text,
                    journey_id=journey_uuid,
                    raw_output=raw_output,
                    visualization_type="markdown",
                )
                backfilled_count += 1
                steps_to_mark_completed.append(step)

            status_updates_by_step_id: dict[str, dict[str, Any]] = {}
            step_exec_uuids: list[UUID] = []
            for step_row in steps_to_mark_completed:
                step_row["status"] = "completed"
                step_row["updated_at"] = now_iso
                step_row_id = str(step_row.get("id") or "").strip()
                if step_row_id:
                    status_updates_by_step_id[step_row_id] = {
                        "status": "completed",
                        "updated_at": now_iso,
                    }
                    try:
                        step_exec_uuids.append(UUID(step_row_id))
                    except ValueError:
                        pass

            # Batch-upsert JourneyStepExecution rows in the same session to
            # avoid N separate DB transactions (one per record_step_execution call).
            if step_exec_uuids:
                existing_rows: dict[UUID, JourneyStepExecution] = {}
                try:
                    rows = db_session.exec(
                        select(JourneyStepExecution)
                        .where(JourneyStepExecution.journey_id == journey_uuid)
                        .where(JourneyStepExecution.step_id.in_(step_exec_uuids))
                    ).all()
                    existing_rows = {row.step_id: row for row in rows}
                except Exception:
                    logger.warning(
                        "Could not load existing step execution rows for journey=%s; will insert fresh",
                        journey_id,
                        exc_info=True,
                    )

                for step_uuid_to_upsert in step_exec_uuids:
                    try:
                        existing = existing_rows.get(step_uuid_to_upsert)
                        if existing is not None:
                            existing.status = "completed"
                            if existing.execution_ended_at is None:
                                existing.execution_ended_at = now_dt
                            existing.updated_at = now_dt
                            db_session.add(existing)
                        else:
                            db_session.add(
                                JourneyStepExecution(
                                    journey_id=journey_uuid,
                                    step_id=step_uuid_to_upsert,
                                    status="completed",
                                    execution_ended_at=now_dt,
                                    updated_at=now_dt,
                                )
                            )
                    except Exception:
                        logger.warning(
                            "Failed to upsert step execution for step=%s journey=%s",
                            step_uuid_to_upsert,
                            journey_id,
                            exc_info=True,
                        )

                try:
                    db_session.commit()
                except Exception:
                    logger.warning(
                        "Failed to commit step execution upserts for journey=%s",
                        journey_id,
                        exc_info=True,
                    )

        _apply_step_status_updates_to_hierarchical_steps(
            flow_json,
            status_updates_by_step_id,
        )
        completed_step_count = len(steps_to_mark_completed)
        draft_was_updated = True

    if not draft_was_updated:
        logger.info(
            "Pending step IH backfill made no updates for journey=%s: pending_checked=%d, visualizations_backfilled=%d, steps_marked_completed=%d",
            journey_id,
            len(pending_steps),
            backfilled_count,
            completed_step_count,
        )
        return draft

    flow_json["steps"] = steps
    draft["flow_json"] = flow_json

    try:
        updated_draft = update_journey_draft_for_user(
            journey_id=journey_id,
            tenant_id=tenant_id,
            user_id=user_id,
            flow_json=flow_json,
            flow_metadata=draft.get("flow_metadata")
            if isinstance(draft.get("flow_metadata"), dict)
            else None,
        )
        if isinstance(updated_draft, dict):
            updated_draft["journey_title"] = draft.get("journey_title")
            draft = updated_draft
    except Exception:
        logger.exception(
            "Failed to persist draft step status updates for journey=%s", journey_id
        )

    logger.info(
        "Pending step IH backfill completed for journey=%s: pending_checked=%d, visualizations_backfilled=%d, steps_marked_completed=%d",
        journey_id,
        len(pending_steps),
        backfilled_count,
        completed_step_count,
    )
    return draft


def get_workflowid_for_journey(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> tuple[str, dict[str, Any]]:
    """Retrieve the latest ih_workflow_id and flow_json for a journey."""
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)

            link_statement = (
                select(JourneyChatSession)
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.user_id == user_id)
                .where(JourneyChatSession.tenant_id == tenant_id)
            )

            link_result = session.exec(link_statement)
            journey_link = link_result.first()
            if not journey_link:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            # Fetch the latest draft that has an IH workflow assigned.
            draft_statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .where(JourneyDraft.ih_workflow_id.isnot(None))
                .order_by(desc(JourneyDraft.updated_at))
                .limit(1)
            )
            draft = session.exec(draft_statement).first()

            if not draft:
                raise NotFoundError(
                    message=f"Journey {journey_id} does not have an associated IH workflow. "
                    "The journey must be executed via the AI assistant first.",
                    resource="journey_draft",
                )

            workflow_id = (
                str(draft.ih_workflow_id).strip() if draft.ih_workflow_id else ""
            )
            if not workflow_id:
                raise NotFoundError(
                    message=f"Journey {journey_id} does not have an associated IH workflow. "
                    "The journey must be executed via the AI assistant first.",
                    resource="journey_draft",
                )

            return workflow_id, draft.flow_json or {}

    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error fetching workflow ID for journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch workflow ID for journey", details=str(e)
        ) from e


def update_journey_draft_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
    flow_json: dict,
    flow_metadata: dict | None = None,
) -> dict:
    """Update the latest draft for a journey scoped to tenant/user ownership.

    Args:
        journey_id: UUID of the journey
        tenant_id: Tenant identifier from auth context
        user_id: User identifier from auth context
        flow_json: Updated flow JSON for the draft
        flow_metadata: Optional updated flow metadata

    Returns:
        Updated JourneyDraft entity as dict

    Raises:
        NotFoundError: If journey draft does not exist or requester has no access
        DatabaseError: If update fails
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            chat_id, resolved_project_id, _ = _resolve_journey_draft_access_context(
                session,
                journey_uuid,
                tenant_id,
                user_id,
            )

            # AC5: Project Owner may view all journeys, but draft edits are
            # allowed only when the user is Journey Owner.
            owner_link_stmt = (
                select(JourneyChatSession)
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.chat_id == chat_id)
                .where(JourneyChatSession.user_id == user_id)
                .where(JourneyChatSession.tenant_id == tenant_id)
            )
            is_journey_owner = session.exec(owner_link_stmt).first() is not None
            if not is_journey_owner:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(
                    desc(JourneyDraft.is_latest),
                    desc(getattr(JourneyDraft, "updated_at")),
                    desc(JourneyDraft.draft_id),
                )
            )
            result = session.exec(statement)
            draft = result.first()

            if not draft:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            existing_flow_metadata = draft.flow_metadata or {}

            # Some legacy/shared journeys can have missing project_id on the
            # access-link path even though a valid draft exists. Fall back to
            # the existing draft's project_id instead of failing with NotFound.
            effective_project_id = resolved_project_id or draft.project_id

            append_or_create_draft(
                journey_id=journey_uuid,
                project_id=effective_project_id,
                flow_json=flow_json,
                flow_metadata=flow_metadata
                if flow_metadata is not None
                else existing_flow_metadata,
            )

            session.expire_all()
            session.commit()

            refreshed_statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(
                    desc(JourneyDraft.is_latest),
                    desc(getattr(JourneyDraft, "updated_at")),
                    desc(JourneyDraft.draft_id),
                )
            )
            refreshed_result = session.exec(refreshed_statement)
            refreshed_draft = refreshed_result.first()

            if not refreshed_draft:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            if flow_metadata is not None:
                refreshed_draft.flow_metadata = flow_metadata
                refreshed_draft.updated_at = datetime.now(timezone.utc)
                session.add(refreshed_draft)
                session.commit()
                session.refresh(refreshed_draft)

            return refreshed_draft.model_dump(mode="json")

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error updating draft for journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update journey draft", details=str(e)
        ) from e


def get_journey_draft_context_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> tuple[UUID, UUID | None, dict, UUID | None, dict]:
    """Return chat/project/current-flow/active-version/execution-payload context for draft updates."""
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            chat_id, project_id, _ = _resolve_journey_draft_access_context(
                session,
                journey_uuid,
                tenant_id,
                user_id,
            )

            journey = session.exec(
                select(Journey)
                .where(Journey.journey_id == journey_uuid)
                .where(Journey.tenant_id == tenant_id)
            ).first()
            active_version_id = journey.active_version_id if journey else None
            is_template_backing_journey = session.exec(
                select(JourneyTemplate.template_id)
                .where(JourneyTemplate.new_journey_id == journey_uuid)
                .limit(1)
            ).first() is not None

            # Match GET /draft semantics: when a version is active, use the
            # newest draft on that version's ancestry as the IH diff baseline.
            draft = None
            current_version_id = active_version_id
            visited: set[UUID] = set()
            while current_version_id is not None:
                if current_version_id in visited:
                    logger.warning(
                        "Cycle detected in journey version ancestry at %s",
                        current_version_id,
                    )
                    break
                visited.add(current_version_id)

                version = session.exec(
                    select(JourneyVersion)
                    .where(
                        JourneyVersion.journey_version_id == current_version_id
                    )
                    .where(JourneyVersion.journey_id == journey_uuid)
                ).first()
                if version is None:
                    break

                draft_order = [
                    desc(JourneyDraft.created_at).nulls_last(),
                    desc(JourneyDraft.draft_id),
                ]
                if is_template_backing_journey:
                    # Keep template PUT reconciliation on the same editable
                    # draft selected by the live template canvas. Do not alter
                    # the established normal-journey ordering.
                    draft_order = [
                        desc(JourneyDraft.is_draft),
                        desc(JourneyDraft.is_latest),
                        *draft_order,
                    ]

                draft = session.exec(
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == journey_uuid)
                    .where(JourneyDraft.version_id == current_version_id)
                    .order_by(*draft_order)
                ).first()
                if draft is not None:
                    break
                current_version_id = version.parent_version_id

            # Preserve the existing OC/general fallback when no active-version
            # lineage draft is available.
            if draft is None:
                draft = session.exec(
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == journey_uuid)
                    .order_by(
                        desc(JourneyDraft.is_latest),
                        desc(getattr(JourneyDraft, "updated_at")),
                        desc(JourneyDraft.draft_id),
                    )
                ).first()

            current_flow = (
                draft.flow_json if draft and draft.flow_json else {"steps": []}
            )
            current_execution_payload = (
                draft.execution_payload if draft and draft.execution_payload else {}
            )

            return (
                chat_id,
                project_id,
                current_flow,
                active_version_id,
                current_execution_payload,
            )

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error building draft context for journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to build journey draft context", details=str(e)
        ) from e


def _promote_baseline_messages_to_version(
    session: Session,
    *,
    chat_id: UUID,
    version_id: UUID,
    version_tag: str,
    anchor_msg_seq: int,
) -> None:
    """Attach OC baseline messages through the anchor to the first version."""
    if anchor_msg_seq <= 0:
        return

    session.exec(
        update(ConversationHistory)
        .where(ConversationHistory.chat_id == chat_id)
        .where(ConversationHistory.version_id == None)  # noqa: E711
        .where(ConversationHistory.is_deleted == False)  # noqa: E712
        .where(ConversationHistory.msg_seq <= anchor_msg_seq)
        .values(
            version_id=version_id,
            is_draft=False,
            version_tag=version_tag,
        )
    )


def _resolve_version_parent(
    session: Session,
    *,
    journey_id: UUID,
    requested_source_version_id: str | None,
    active_version_id: UUID | None,
) -> tuple[UUID | None, JourneyVersion | None]:
    """Resolve and validate an explicit or active parent journey version."""
    source_version_id = (
        UUID(requested_source_version_id)
        if requested_source_version_id
        else active_version_id
    )
    if source_version_id is None:
        return None, None

    source_version = session.get(JourneyVersion, source_version_id)
    if source_version is None or source_version.journey_id != journey_id:
        raise NotFoundError(
            message=f"Source version {source_version_id} not found",
            resource="journey_version",
        )
    return source_version_id, source_version


def create_journey_version_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
    draft_id: str | None = None,
    label: str | None = None,
    source_version_id: str | None = None,
    before_commit: Callable[[Session, JourneyVersion], None] | None = None,
    activate_version: bool = True,
    promote_draft_and_history: bool = True,
    bootstrap_summary: bool = True,
) -> dict:
    """Create a JourneyVersion from a draft snapshot.

    If ``source_version_id`` is provided, the version is branched from that
    version. Otherwise the journey's active version is used; when no active
    version exists, the new version is branched from OC. ``before_commit`` is
    an optional caller hook for changes that must commit atomically with the
    new version.

    Normal journeys use the default activation and promotion behavior. Template
    review requests pass ``False`` for these flags so their snapshot remains
    pending until an approver promotes it.
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            journey_link, chat_session = _get_journey_link_and_chat_session(
                session, journey_uuid, tenant_id, user_id
            )
            chat_id = chat_session.chat_id

            journey_statement = (
                select(Journey)
                .where(Journey.journey_id == journey_uuid)
                .with_for_update()
            )
            journey_result = session.exec(journey_statement)
            journey_row = journey_result.first()
            if not journey_row:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            if draft_id:
                draft_statement = (
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == journey_uuid)
                    .where(JourneyDraft.draft_id == UUID(draft_id))
                )
            else:
                draft_statement = (
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == journey_uuid)
                    .order_by(
                        desc(JourneyDraft.is_latest),
                        desc(getattr(JourneyDraft, "updated_at")),
                        desc(JourneyDraft.draft_id),
                    )
                )

            draft_result = session.exec(draft_statement)
            draft = draft_result.first()

            if not draft:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            latest_version_statement = (
                select(JourneyVersion)
                .where(JourneyVersion.journey_id == journey_uuid)
                .order_by(desc(JourneyVersion.version_seq))
            )
            latest_version_result = session.exec(latest_version_statement)
            latest_version = latest_version_result.first()

            next_version_seq = 1 if not latest_version else latest_version.version_seq + 1

            # Resolve parent: an explicit source takes precedence; otherwise
            # branch from the journey's currently active version.
            source_uuid, source_version = _resolve_version_parent(
                session,
                journey_id=journey_uuid,
                requested_source_version_id=source_version_id,
                active_version_id=journey_row.active_version_id,
            )
            parent_version_id = source_uuid  # None means branched from OC

            created_by = None
            try:
                user_statement = select(User).where(User.user_id == user_id)
                user_result = session.exec(user_statement)
                if user_result.first():
                    created_by = user_id
            except Exception:
                created_by = None

            # Resolve anchor: MAX(msg_seq) in the chat at publish time
            anchor_row = session.exec(
                select(ConversationHistory.message_id, ConversationHistory.msg_seq)
                .where(ConversationHistory.chat_id == chat_id)
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .order_by(desc(ConversationHistory.msg_seq))
                .limit(1)
            ).first()
            anchor_msg_seq = (anchor_row.msg_seq if anchor_row and anchor_row.msg_seq is not None else 0)
            anchor_message_id = anchor_row.message_id if anchor_row else None

            journey_version = JourneyVersion(
                journey_id=journey_uuid,
                draft_id=UUID(draft_id) if draft_id else draft.draft_id,
                version_seq=next_version_seq,
                snapshot_json=draft.flow_json,
                execution_payload=draft.execution_payload or {},
                anchor_msg_seq=anchor_msg_seq,
                anchor_message_id=anchor_message_id,
                parent_version_id=parent_version_id,
                created_by=created_by,
                tenant_id=tenant_id,
                label=label,
            )

            session.add(journey_version)
            session.flush()  # ensure journey_version_id is available

            if promote_draft_and_history:
                # The selected OC/orphan draft is now the committed snapshot for
                # this version. Subsequent edits create separate version-draft rows.
                draft.version_id = journey_version.journey_version_id
                draft.is_draft = False
                draft.version_tag = f"v{next_version_seq}"
                session.add(draft)

                if latest_version is None:
                    _promote_baseline_messages_to_version(
                        session,
                        chat_id=chat_id,
                        version_id=journey_version.journey_version_id,
                        version_tag=f"v{next_version_seq}",
                        anchor_msg_seq=anchor_msg_seq,
                    )
                elif source_uuid is not None:
                    from app.services.journey_version_service import (
                        _promote_version_draft_rows,
                    )

                    _promote_version_draft_rows(
                        session,
                        journey_id=journey_uuid,
                        source_version_id=source_uuid,
                        destination_version_id=journey_version.journey_version_id,
                        destination_version_tag=f"v{next_version_seq}",
                    )

            # Insert JourneyVersionBranch — always, even when source is OC (source fields = null)
            branch = JourneyVersionBranch(
                journey_id=journey_uuid,
                chat_id=chat_id,
                source_version_id=source_uuid,
                source_version_seq=source_version.version_seq if source_version else None,
                source_version_label=source_version.label if source_version else None,
                destination_version_id=journey_version.journey_version_id,
                destination_version_seq=next_version_seq,
                destination_version_label=label,
            )
            session.add(branch)

            if activate_version:
                # Set the newly created version as the journey's active version.
                journey_row.active_version_id = journey_version.journey_version_id
                journey_row.active_version_label = journey_version.label
                session.add(journey_row)

            if before_commit is not None:
                before_commit(session, journey_version)

            session.commit()
            session.refresh(journey_version)

            if bootstrap_summary:
                try:
                    from app.services.journey_version_service import _bootstrap_version_summary
                    parent_tag = (
                        f"v{source_version.version_seq}"
                        if source_version is not None
                        else None
                    )
                    _bootstrap_version_summary(
                        chat_id=chat_id,
                        tenant_id=tenant_id,
                        user_id=user_id,
                        new_version_id=journey_version.journey_version_id,
                        new_version_tag=f"v{next_version_seq}",
                        parent_version_id=source_uuid,
                        parent_version_tag=parent_tag,
                        anchor_msg_seq=anchor_msg_seq,
                    )
                except Exception as _bs_exc:
                    logger.warning(
                        "Bootstrap summary failed for new version (non-fatal): %s", _bs_exc
                    )

            return {
                **journey_version.model_dump(mode="json"),
                "execution_payload": journey_version.execution_payload or {},
                "chat_id": str(chat_id),
            }

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error creating journey version for %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create journey version", details=str(e)
        ) from e


def list_journey_versions_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
) -> list[dict]:
    """List JourneyVersions for a journey scoped to tenant/user ownership."""
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            _get_journey_link_and_chat_session(
                session, journey_uuid, tenant_id, user_id
            )
            journey = session.get(Journey, journey_uuid)
            active_version_id = journey.active_version_id if journey else None

            statement = (
                select(JourneyVersion, JourneyDraft.execution_payload)
                .join(
                    JourneyDraft,
                    JourneyDraft.draft_id == JourneyVersion.draft_id,
                    isouter=True,
                )
                .where(JourneyVersion.journey_id == journey_uuid)
                .order_by(desc(JourneyVersion.version_seq))
            )
            template = session.exec(
                select(JourneyTemplate).where(
                    JourneyTemplate.new_journey_id == journey_uuid,
                    JourneyTemplate.is_archived == False,  # noqa: E712
                )
            ).first()
            if template is not None and template.pending_journey_version_id is not None:
                # A pending template-review snapshot is intentionally not a
                # user-visible template version until approval promotes it.
                statement = statement.where(
                    JourneyVersion.journey_version_id
                    != template.pending_journey_version_id
                )
            result = session.exec(statement)
            versions = result.all()

            return [
                {
                    **version.model_dump(mode="json"),
                    "execution_payload": version.execution_payload
                                         or execution_payload_from_draft
                                         or {},
                    "active_version_id": active_version_id,
                }
                for version, execution_payload_from_draft in versions
            ]

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error listing journey versions for %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to list journey versions", details=str(e)
        ) from e


def get_journey_version_for_user(
    journey_id: str,
    journey_version_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Retrieve a specific JourneyVersion for a journey scoped to tenant/user."""
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            version_uuid = UUID(journey_version_id)
            _get_journey_link_and_chat_session(
                session, journey_uuid, tenant_id, user_id
            )

            statement = (
                select(JourneyVersion, JourneyDraft.execution_payload)
                .join(
                    JourneyDraft,
                    JourneyDraft.draft_id == JourneyVersion.draft_id,
                    isouter=True,
                )
                .where(JourneyVersion.journey_id == journey_uuid)
                .where(JourneyVersion.journey_version_id == version_uuid)
            )
            result = session.exec(statement)
            version_row = result.first()

            if not version_row:
                raise NotFoundError(
                    message=f"Journey version {journey_version_id} not found",
                    resource="journey_version",
                )

            version, execution_payload_from_draft = version_row

            # Fetch journey's active_version_id so callers know which version is active
            journey = session.get(Journey, journey_uuid)
            active_version_id = journey.active_version_id if journey else None

            return {
                **version.model_dump(mode="json"),
                "execution_payload": version.execution_payload
                                     or execution_payload_from_draft
                                     or {},
                "active_version_id": active_version_id,
            }
    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching journey version %s for journey %s (tenant=%s, user=%s): %s",
            journey_version_id,
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch journey version", details=str(e)
        ) from e


# Fields on a step object that carry runtime execution state and must be
# stripped when a journey is captured as a reusable template (AC6 / AC8).
# The template records configuration only — not what happened when the
# journey was executed.
_STEP_RUNTIME_FIELDS: frozenset[str] = frozenset(
    {
        # Execution lifecycle fields
        "output",
        "step_output",
        "execution_result",
        "result",
        "error",
        "error_message",
        "started_at",
        "ended_at",
        "completed_at",
        "execution_started_at",
        "execution_ended_at",
        "time_elapsed",
        # User / team assignment fields (AC12)
        "users",
        "assignees",
        "assigned_user_id",
        "assigned_users",
    }
)

# Step status is reset to "pending" so the template represents a fresh,
# unexecuted journey ready to be run again from scratch.
_STEP_RESET_STATUS = "pending"
_STEP_RESET_DEFINITION_STATUS = "defined"


def _strip_runtime_fields_from_step(step: dict[str, Any]) -> dict[str, Any]:
    """Return a copy of *step* with runtime execution state removed."""
    cleaned = {k: v for k, v in step.items() if k not in _STEP_RUNTIME_FIELDS}
    cleaned["status"] = _STEP_RESET_STATUS
    # Preserve definitionStatus if the step already has configuration;
    # otherwise default to "defined" so the template doesn't show "draft".
    if "definitionStatus" in cleaned:
        cleaned["definitionStatus"] = _STEP_RESET_DEFINITION_STATUS
    if isinstance(cleaned.get("subSteps"), list):
        cleaned["subSteps"] = [
            _strip_runtime_fields_from_step(child)
            for child in cleaned["subSteps"]
            if isinstance(child, dict)
        ]
    return cleaned


def _strip_runtime_fields_from_flow_json(
    flow_json: dict[str, Any] | None,
    *,
    remap_ids: bool = True,
) -> dict[str, Any]:
    """Return a deep-cleaned copy of *flow_json* ready for template storage.

    Per AC6 / AC8:
    - Execution outputs, history and runtime state are removed from every step.
    - User assignments are removed from steps.
    - The top-level journey execution block is cleared.
    - Step status is reset to 'pending' so using the template starts fresh.
    - IDs are regenerated only when creating a template copy.  State
      comparisons must preserve IDs, otherwise two identical flows appear
      different on every comparison.
    """
    if not isinstance(flow_json, dict):
        return {}

    import copy

    cleaned = copy.deepcopy(flow_json)

    # Strip top-level execution history / journey-level runtime fields.
    for top_key in ("execution", "execution_history", "step_states", "stepStates"):
        cleaned.pop(top_key, None)

    # Strip flat steps array.
    if isinstance(cleaned.get("steps"), list):
        cleaned["steps"] = [
            _strip_runtime_fields_from_step(s)
            for s in cleaned["steps"]
            if isinstance(s, dict)
        ]

    # Strip nested phases → subPhases → steps.
    if isinstance(cleaned.get("phases"), list):
        for phase in cleaned["phases"]:
            if not isinstance(phase, dict):
                continue
            phase.pop("status", None)
            for sub_phase in phase.get("subPhases", []):
                if not isinstance(sub_phase, dict):
                    continue
                sub_phase.pop("status", None)
                if isinstance(sub_phase.get("steps"), list):
                    sub_phase["steps"] = [
                        _strip_runtime_fields_from_step(s)
                        for s in sub_phase["steps"]
                        if isinstance(s, dict)
                    ]

    return _remap_template_flow_ids(cleaned) if remap_ids else cleaned


def _remap_template_flow_ids(flow_json: dict[str, Any]) -> dict[str, Any]:
    """Normalize a template clone's IDs and repair all internal references.

    Match the normal journey flow contract: phase and subphase identifiers are
    deterministic (``phase-N`` / ``subphase-N-M``), while every step receives
    a new UUID.  The fresh step UUIDs isolate template worklist/runtime data
    from the source journey; the deterministic container IDs keep the cloned
    document in the same format produced from an IH execution payload.
    """
    id_map: dict[str, str] = {}

    def remapped_id(value: Any) -> str:
        old_id = str(value)
        return id_map.setdefault(old_id, str(uuid4()))

    def register_step(step: dict[str, Any]) -> None:
        if step.get("id") is not None:
            remapped_id(step["id"])
        for child in step.get("subSteps", []):
            if isinstance(child, dict):
                register_step(child)

    # First pass: collect every node identity.  Normal journey creation uses
    # deterministic phase/subphase identifiers, so do the same for templates.
    # Flat ``steps`` and nested steps deliberately share a map so mirrored step
    # representations stay aligned.
    for phase_index, phase in enumerate(flow_json.get("phases", []), start=1):
        if not isinstance(phase, dict):
            continue
        if phase.get("id") is not None:
            id_map[str(phase["id"])] = f"phase-{phase_index}"
        for sub_phase_index, sub_phase in enumerate(
            phase.get("subPhases", []), start=1
        ):
            if not isinstance(sub_phase, dict):
                continue
            if sub_phase.get("id") is not None:
                id_map[str(sub_phase["id"])] = (
                    f"subphase-{phase_index}-{sub_phase_index}"
                )
            for step in sub_phase.get("steps", []):
                if isinstance(step, dict):
                    register_step(step)
    for step in flow_json.get("steps", []):
        if isinstance(step, dict):
            register_step(step)

    reference_keys = {
        "phaseId", "subPhaseId", "parentPhaseId", "parentStepId", "mapStepId",
    }

    def replace_references(value: Any) -> None:
        if isinstance(value, list):
            for item in value:
                replace_references(item)
            return
        if not isinstance(value, dict):
            return

        if value.get("id") is not None and str(value["id"]) in id_map:
            value["id"] = id_map[str(value["id"])]
        for key in reference_keys:
            if value.get(key) is not None and str(value[key]) in id_map:
                value[key] = id_map[str(value[key])]
        if isinstance(value.get("dependsOn"), list):
            value["dependsOn"] = [
                id_map.get(str(dependency), dependency)
                for dependency in value["dependsOn"]
            ]
        for nested in value.values():
            replace_references(nested)

    replace_references(flow_json)

    # Edges are topology records, not workflow identities. Generate fresh edge
    # IDs while keeping their already-remapped source/target references.
    if isinstance(flow_json.get("edges"), list):
        for edge in flow_json["edges"]:
            if isinstance(edge, dict):
                if edge.get("source") is not None:
                    edge["source"] = id_map.get(
                        str(edge["source"]), edge["source"]
                    )
                if edge.get("target") is not None:
                    edge["target"] = id_map.get(
                        str(edge["target"]), edge["target"]
                    )
                edge["id"] = f"e-{uuid4()}"

    return flow_json



def create_journey_template_for_user(
    draft_id: str,
    template_name: str,
    template_description: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],
    industry: list[str],
    tags: list[str],
    ticket_type: list[str] | None = None,
    tower: list[str] | None = None,
    sub_type: list[str] | None = None,
    tech_cluster: list[str] | None = None,
    compliance: list[str] | None = None,
    environment: list[str] | None = None,
    support_tier: list[str] | None = None,
    criticality: list[str] | None = None,
    geography: list[str] | None = None,
    autonomy_gate: list[str] | None = None,
    template_type: str = "journey",
    visibility: str = "private",
    status: str = "published",
    creator_id: str | None = None,
    creator_name: str | None = None,
    approver_id: str | None = None,
    approver_name: str | None = None,
    source_journey_version_id: str | UUID | None = None,
    source_flow_json: dict | None = None,
    source_execution_payload: dict | None = None,
) -> dict:
    """Create a JourneyTemplate from a selected source version or draft.

    ``draft_id`` establishes the source journey and maintains compatibility
    with existing callers.  When a version snapshot is supplied, its flow and
    execution payload are authoritative; the mutable latest source draft must
    not leak into a template created from an older selected version.
    """
    try:
        with Session(engine) as session:
            draft_uuid = UUID(draft_id)

            draft = session.exec(
                select(JourneyDraft).where(JourneyDraft.draft_id == draft_uuid)
            ).first()

            if not draft:
                raise NotFoundError(
                    message=f"Draft {draft_id} not found",
                    resource="journey_draft",
                )

            source_journey_id = draft.journey_id
            resolved_source_version_id = (
                UUID(str(source_journey_version_id))
                if source_journey_version_id is not None
                else None
            )
            resolved_flow_json = (
                source_flow_json
                if isinstance(source_flow_json, dict)
                else (draft.flow_json or {})
            )
            resolved_execution_payload = (
                source_execution_payload
                if isinstance(source_execution_payload, dict)
                else (draft.execution_payload or {})
            )

            # Fetch the journey record unconditionally so it is always available
            # for the return value (project_id) regardless of visibility.
            journey_record = session.exec(
                select(Journey).where(Journey.journey_id == source_journey_id)
            ).first()

            # The same journey may only be submitted as a template once.
            # Copy the journey first if a second template is needed.
            existing = session.exec(
                select(JourneyTemplate).where(
                    JourneyTemplate.source_journey_id == source_journey_id
                )
            ).first()
            if existing:
                raise ValidationError(
                    message=(
                        "A template for this journey already exists. "
                        "Copy the journey to submit it as a separate new template."
                    ),
                    details={
                        "existing_template_id": str(existing.template_id),
                        "existing_template_name": existing.template_name,
                        "source_journey_id": str(source_journey_id),
                    },
                )

            # Public templates require the journey to be approved or all activities
            # to be in a terminal/approved state.
            if visibility == "public":
                # Primary gate: journey-level approval status.
                # When "Plan Approved" fires, journey.status is set to APPROVED (or an
                # execution status), while individual steps remain "pending" because
                # they haven't run yet. Using the journey-level status avoids a false
                # rejection for approved-but-unexecuted journeys.
                _JOURNEY_APPROVED_STATUSES = {
                    "APPROVED",
                    "execution_started",
                    "execution_completed",
                    "execution_failed",
                }
                journey_status_value = (
                    str(journey_record.status or "").strip() if journey_record else ""
                )
                journey_is_approved = journey_status_value in _JOURNEY_APPROVED_STATUSES

                if not journey_is_approved:
                    # Fallback: per-step status check for journeys that have not yet
                    # received a journey-level approval (e.g. manually-built flows).
                    # AC5: every activity must be in Approved for Execution or Completed.
                    steps = resolved_flow_json.get("steps", [])
                    allowed_statuses = {"approved_for_execution", "completed"}
                    non_compliant: list[dict] = []
                    for step in steps:
                        if not isinstance(step, dict):
                            continue
                        step_status = str(step.get("status") or "").strip().lower()
                        if step_status not in allowed_statuses:
                            non_compliant.append(
                                {
                                    "activity": (
                                        step.get("title")
                                        or step.get("stepName")
                                        or str(step.get("id") or "unknown")
                                    ),
                                    "current_status": step_status or "not set",
                                    "required_statuses": [
                                        "approved_for_execution",
                                        "completed",
                                    ],
                                }
                            )
                    if non_compliant:
                        count = len(non_compliant)
                        raise ValidationError(
                            message=(
                                f"{count} activit{'y' if count == 1 else 'ies'} must be in "
                                "Approved for Execution or Completed status before submitting "
                                "as a public template."
                            ),
                            details=non_compliant,
                        )

            template = JourneyTemplate(
                template_name=template_name,
                template_description=template_description,
                mode=mode,
                flow_json=_strip_runtime_fields_from_flow_json(resolved_flow_json),
                execution_payload=resolved_execution_payload,
                role=[],
                buyer_persona=[],
                industry=[],
                tags=tags,
                ticket_type=ticket_type if ticket_type else None,
                tower=tower if tower else None,
                sub_type=sub_type if sub_type else None,
                tech_cluster=tech_cluster if tech_cluster else None,
                compliance=compliance if compliance else None,
                environment=environment if environment else None,
                support_tier=support_tier if support_tier else None,
                criticality=criticality if criticality else None,
                geography=geography if geography else None,
                autonomy_gate=autonomy_gate if autonomy_gate else None,
                template_type=template_type,
                visibility=visibility,
                status=status,
                source_journey_id=source_journey_id,
                source_journey_version_id=resolved_source_version_id,
                creator_id=creator_id,
                creator_name=creator_name,
                approver_id=approver_id,
                approver_name=approver_name,
            )
            session.add(template)
            session.commit()
            session.refresh(template)

            return {
                "template_id": template.template_id,
                "journey_id": str(source_journey_id),
                "project_id": str(journey_record.project_id)
                if journey_record and journey_record.project_id
                else None,
                "project_name": template.template_name,
                "source_type": (
                    journey_record.source_type if journey_record else "User-created"
                ) or "User-created",
                "source_journey_version_id": str(resolved_source_version_id)
                if resolved_source_version_id
                else None,
                "execution_payload": template.execution_payload or {},
                "flow_json": template.flow_json or {},
            }

    except (NotFoundError, ValidationError):
        raise

    except Exception as e:
        logger.error(
            "Error creating journey template from draft %s: %s",
            draft_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create journey template", details=str(e)
        ) from e


def create_prompt_template_for_user(
    template_name: str,
    template_description: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],
    industry: list[str],
    template_type: str = "prompt",
    creator_id: str | None = None,
    creator_name: str | None = None,
) -> dict:
    """Create a JourneyTemplate from a draft."""
    try:
        with Session(engine) as session:
            template, _, _ = _save_prompt_template(
                session=session,
                template_name=template_name,
                template_description=template_description,
                mode=mode,
                role=[],
                buyer_persona=[],
                industry=[],
                template_type=template_type,
                allow_update_if_exists=False,
                creator_id=creator_id,
                creator_name=creator_name,
            )
            session.commit()
            session.refresh(template)

            return {"template_id": template.template_id}

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error creating journey template from draft: %s",
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create prompt template", details=str(e)
        ) from e


# ---------------------------------------------------------------------------
# Template-based journey creation (mirrors the ServiceNow remediation flow)
# ---------------------------------------------------------------------------


def build_ih_phases_from_flow_json(flow_json: dict | None) -> list[dict]:
    """Convert an authored ``flow_json`` into the IH ``POST /v1/journeys`` payload.

    The IH create-journey endpoint expects a flat ``phases`` array where each item
    is a *step* carrying its phase / sub-phase labels (the same shape as
    ``execution_payload.matches``). This builder walks the nested
    ``phases -> subPhases -> steps`` tree — the authoritative representation that
    includes manually-added sub-activities — so IH performs a faithful copy rather
    than a rebuild that can drop steps without agent matches.

    Returns an ordered list of match-style dicts. Steps added via the canvas "+"
    control (which have no agent/skills yet) are still included with empty
    ``primaryAgent`` / ``skills`` so they survive the copy.
    """
    if not isinstance(flow_json, dict):
        return []

    phases = flow_json.get("phases")
    if not isinstance(phases, list) or not phases:
        return []

    def _phase_index(phase: dict, fallback: int) -> int:
        for key in ("phaseIndex", "order"):
            value = phase.get(key)
            if isinstance(value, int):
                return value
            if isinstance(value, str) and value.strip().isdigit():
                return int(value.strip())
        return fallback

    # First pass: assign a global 1-based step number to every step id so that
    # dependsOn references can be translated to the "Step: N" labels IH expects.
    step_number_by_id: dict[str, int] = {}
    global_index = 0
    ordered_phases = sorted(
        [p for p in phases if isinstance(p, dict)],
        key=lambda p: _phase_index(p, 0),
    )
    for phase in ordered_phases:
        subphases = phase.get("subPhases")
        if not isinstance(subphases, list):
            continue
        ordered_subphases = sorted(
            [sp for sp in subphases if isinstance(sp, dict)],
            key=lambda sp: sp.get("order") if isinstance(sp.get("order"), int) else 0,
        )
        for subphase in ordered_subphases:
            steps = subphase.get("steps")
            if not isinstance(steps, list):
                continue
            for step in steps:
                if not isinstance(step, dict):
                    continue
                global_index += 1
                sid = step.get("id")
                if sid is not None:
                    step_number_by_id[str(sid)] = global_index

    def _translate_depends_on(depends_on: object) -> list[str]:
        if not isinstance(depends_on, list):
            return []
        translated: list[str] = []
        for dep in depends_on:
            if dep is None:
                continue
            dep_text = str(dep)
            mapped = step_number_by_id.get(dep_text)
            translated.append(f"Step: {mapped}" if mapped is not None else dep_text)
        return translated

    # Second pass: emit the flat match items.
    result: list[dict] = []
    global_index = 0
    for phase_position, phase in enumerate(ordered_phases, start=1):
        phase_index = _phase_index(phase, phase_position)
        phase_title = str(phase.get("title") or f"Phase {phase_index}").strip()
        phase_label = f"Phase {phase_index}: {phase_title}"
        phase_description = str(phase.get("description") or "").strip()

        subphases = phase.get("subPhases")
        if not isinstance(subphases, list):
            continue
        ordered_subphases = sorted(
            [sp for sp in subphases if isinstance(sp, dict)],
            key=lambda sp: sp.get("order") if isinstance(sp.get("order"), int) else 0,
        )
        for subphase in ordered_subphases:
            subphase_title = str(subphase.get("title") or "").strip()
            subphase_description = str(subphase.get("description") or "").strip()
            steps = subphase.get("steps")
            if not isinstance(steps, list):
                continue
            for step in steps:
                if not isinstance(step, dict):
                    continue
                global_index += 1
                step_name = str(
                    step.get("stepName")
                    or step.get("step_name")
                    or step.get("title")
                    or f"Step {global_index}"
                ).strip()
                step_description = str(
                    step.get("step_description")
                    or step.get("stepDescription")
                    or step.get("description")
                    or ""
                ).strip()
                primary_agent = step.get("primaryAgent")
                if not isinstance(primary_agent, dict):
                    primary_agent = {"agentId": ""}
                secondary_agents = step.get("secondaryAgents")
                if not isinstance(secondary_agents, list):
                    secondary_agents = []
                skills = step.get("skills")
                if not isinstance(skills, list):
                    skills = []
                tool_metadata = step.get("toolMetadata")
                if not isinstance(tool_metadata, dict):
                    tool_metadata = {}

                result.append(
                    {
                        "phase": phase_label,
                        "phase_description": phase_description,
                        "sub_phase": subphase_title,
                        "sub_phase_description": subphase_description,
                        "step_name": step_name,
                        "step_description": step_description,
                        "stepNumber": f"Step: {global_index}",
                        "dependsOn": _translate_depends_on(step.get("dependsOn")),
                        "primaryAgent": primary_agent,
                        "primaryScore": step.get("primaryScore") or 0,
                        "secondaryAgents": secondary_agents,
                        "skills": skills,
                        "isParallelizable": bool(step.get("isParallelizable") or False),
                        "justification": str(step.get("justification") or ""),
                        "toolMetadata": tool_metadata,
                    }
                )

    return result


# Tag stored in chat_session.created_from and Journey.external_ref.source
# to identify rows that originate from a template save action.
CHAT_CREATED_FROM_TEMPLATE_SAVE = "journey_template_save"
EXTERNAL_REF_SOURCE_TEMPLATE = "journey_template"

# message_type used when logging the IH context message for template journeys.
TEMPLATE_CONTEXT_MESSAGE_TYPE = "template_context"


def build_template_journey_message(
    template_name: str,
    template_id: str,
    execution_payload: dict,
    flow_json: dict,
    project_context: dict | None,
) -> str:
    """Assemble the IH-bound user message for a template-based journey.

    Format mirrors ``build_remediate_message`` in servicenow_service:

        <!-- PROJECT_CONTEXT -->
        <project-context json>
        <!-- PROJECT_CONTEXT_END -->
        <!-- EXECUTION_PAYLOAD ```json
        <execution-payload json>
        ``` -->
        <!-- JOURNEY_TEMPLATE ```json
        <stripped flow json>
        ``` -->
        Please create a journey from template: <template_name>

    The ``JOURNEY_TEMPLATE`` block is the marker IH uses to identify this
    request as originating from a saved journey template (requirement R8/R9).
    """
    project_context_obj: dict = {
        "type": EXTERNAL_REF_SOURCE_TEMPLATE,
        "template_id": template_id,
        **(project_context or {}),
    }
    payload_json = json.dumps(execution_payload or {}, ensure_ascii=False)
    flow_json_str = json.dumps(flow_json or {}, ensure_ascii=False)

    return (
        "<!-- PROJECT_CONTEXT -->\n"
        f"{json.dumps(project_context_obj, ensure_ascii=False)}\n"
        "<!-- PROJECT_CONTEXT_END -->\n"
        f"<!-- EXECUTION_PAYLOAD ```json\n{payload_json}\n``` -->\n"
        f"<!-- JOURNEY_TEMPLATE ```json\n{flow_json_str}\n``` -->\n"
        f"Please create a journey from template: {template_name}"
    )


def prepare_template_journey(
    template_id: str,
    template_name: str,
    project_id: str | UUID | None,
    execution_payload: dict,
    flow_json: dict,
    tenant_id: str,
    user_id: str,
    approver_id: str | None = None,
    worklist_task_id: str | None = None,
) -> dict:
    """Create a chat session and prepare the IH message for a template-based journey.

    Returns a dict with keys: message, chat_id, project_id, external_ref, chat_title.
    Mirrors ``prepare_remediation`` in servicenow_service.
    """
    # Imported here to avoid circular imports (chat_service ↔ journey_service).
    from app.services.chat_service import create_chat_session, update_chat_session_title
    from app.services.project_service_new import get_project_context_for_ih

    resolved_project_id: UUID | None = None
    if project_id:
        resolved_project_id = (
            project_id if isinstance(project_id, UUID) else UUID(str(project_id))
        )

    # Creator session — type="template-noedit" so the FE renders read-only template preview mode.
    chat_session = create_chat_session(
        tenant_id=tenant_id,
        user_id=user_id,
        project_id=resolved_project_id,
        created_from=CHAT_CREATED_FROM_TEMPLATE_SAVE,
        session_type="template-noedit",
    )
    chat_id = chat_session["chat_id"]

    chat_title = f"Journey from template: {template_name}"
    try:
        update_chat_session_title(str(chat_id), chat_title)
    except Exception:
        logger.exception(
            "Failed to set chat title for template journey chat=%s template=%s",
            chat_id,
            template_id,
        )

    # Approver session — type="template-noedit" so the FE renders read-only view.
    approver_chat_id: UUID | None = None
    if approver_id:
        try:
            approver_session = create_chat_session(
                tenant_id=tenant_id,
                user_id=approver_id,
                project_id=resolved_project_id,
                created_from=CHAT_CREATED_FROM_TEMPLATE_SAVE,
                session_type="template-noedit",
            )
            approver_chat_id = approver_session["chat_id"]
            try:
                update_chat_session_title(str(approver_chat_id), chat_title)
            except Exception:
                logger.exception(
                    "Failed to set chat title for approver template chat=%s template=%s",
                    approver_chat_id,
                    template_id,
                )
        except Exception:
            logger.exception(
                "Failed to create approver chat session for template=%s approver=%s",
                template_id,
                approver_id,
            )

    project_context: dict | None = None
    if resolved_project_id:
        try:
            project_context = get_project_context_for_ih(
                project_id=resolved_project_id,
                tenant_id=tenant_id,
            )
        except Exception:
            logger.warning(
                "Could not fetch project context for template=%s project=%s; proceeding without it",
                template_id,
                resolved_project_id,
            )

    message = build_template_journey_message(
        template_name=template_name,
        template_id=template_id,
        execution_payload=execution_payload,
        flow_json=flow_json,
        project_context=project_context,
    )

    external_ref: dict = {
        "source": EXTERNAL_REF_SOURCE_TEMPLATE,
        "template_id": template_id,
    }

    return {
        "message": message,
        "chat_id": chat_id,
        "approver_chat_id": approver_chat_id,
        "worklist_task_id": worklist_task_id,
        "project_id": resolved_project_id,
        "external_ref": external_ref,
        "chat_title": chat_title,
    }


def create_template_journey_from_ih(
    *,
    template_id: str,
    template_name: str,
    project_id: str | UUID | None,
    flow_json: dict,
    execution_payload: dict,
    ih_workflow_id: str,
    tenant_id: str,
    user_id: str,
    access_token: str,
    approver_id: str | None = None,
    creator_id: str | None = None,
    creator_name: str | None = None,
    project_name: str = "",
    worklist_task_id: str | None = None,
    source_type: str = "User-created",
) -> dict:
    """Persist a template-based journey created via IH ``POST /v1/journeys``.

    Replaces the chat-completion stream path: the journey workflow already exists
    in IH (``ih_workflow_id``) as a faithful copy of the authored ``flow_json``.
    This creates the local rows (chat session(s), Journey, JourneyDraft, links),
    writes the same IH state rows to ``conversation_history`` as the stream path,
    records the version snapshot on the template, marks the journey ``no_execute``,
    and fires the creator/approver notifications.

    Returns a dict with keys: ``chat_id``, ``approver_chat_id``, ``journey_id``.
    """
    from app.services.chat_service import create_chat_session, update_chat_session_title

    resolved_project_id: UUID | None = None
    if project_id:
        resolved_project_id = (
            project_id if isinstance(project_id, UUID) else UUID(str(project_id))
        )

    # Creator session — type="template-noedit" renders the read-only preview.
    chat_session = create_chat_session(
        tenant_id=tenant_id,
        user_id=user_id,
        project_id=resolved_project_id,
        created_from=CHAT_CREATED_FROM_TEMPLATE_SAVE,
        session_type="template-noedit",
    )
    chat_id = chat_session["chat_id"]

    chat_title = f"Journey from template: {template_name}"
    try:
        update_chat_session_title(str(chat_id), chat_title)
    except Exception:
        logger.exception(
            "Failed to set chat title for template journey chat=%s template=%s",
            chat_id,
            template_id,
        )

    # Approver session (public templates) — also read-only preview.
    approver_chat_id: UUID | None = None
    if approver_id:
        try:
            approver_session = create_chat_session(
                tenant_id=tenant_id,
                user_id=approver_id,
                project_id=resolved_project_id,
                created_from=CHAT_CREATED_FROM_TEMPLATE_SAVE,
                session_type="template-noedit",
            )
            approver_chat_id = approver_session["chat_id"]
            try:
                update_chat_session_title(str(approver_chat_id), chat_title)
            except Exception:
                logger.exception(
                    "Failed to set chat title for approver template chat=%s template=%s",
                    approver_chat_id,
                    template_id,
                )
        except Exception:
            logger.exception(
                "Failed to create approver chat session for template=%s approver=%s",
                template_id,
                approver_id,
            )

    external_ref = {
        "source": EXTERNAL_REF_SOURCE_TEMPLATE,
        "template_id": template_id,
    }

    # Create the local Journey + JourneyDraft + JourneyChatSession link, storing
    # the authored flow_json verbatim and the IH workflow id.
    journey_dict = create_journey(
        chat_id=str(chat_id),
        flow_json=flow_json,
        execution_payload=execution_payload,
        project_id=str(resolved_project_id) if resolved_project_id else None,
        tenant_id=tenant_id,
        # ``source_type`` is a user-facing provenance label.  Preserve the
        # authored journey's source (for example, ``User-created``); the
        # template-copy provenance remains in ``external_ref.source``.
        source_type=source_type or "User-created",
        repo_config=None,
        ih_workflow_id=ih_workflow_id,
        external_ref=external_ref,
    )
    new_journey_id = UUID(str(journey_dict["journey_id"]))

    # Preserve the IH replay state that the chat-completion stream would have
    # written.  The preview has no stream response, so construct the equivalent
    # rows directly from the workflow returned by IH and the authored payload.
    try:
        _log_template_journey_history(
            chat_id=chat_id,
            project_id=resolved_project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            template_name=template_name,
            ih_workflow_id=ih_workflow_id,
            flow_json=flow_json,
            execution_payload=execution_payload,
        )
    except Exception:
        logger.exception(
            "Failed to persist IH conversation history for template=%s chat=%s",
            template_id,
            chat_id,
        )

    # The approver gets the same initial preview history in their own chat.
    if approver_chat_id is not None and approver_id:
        try:
            _log_template_journey_history(
                chat_id=approver_chat_id,
                project_id=resolved_project_id,
                tenant_id=tenant_id,
                user_id=approver_id,
                template_name=template_name,
                ih_workflow_id=ih_workflow_id,
                flow_json=flow_json,
                execution_payload=execution_payload,
            )
        except Exception:
            logger.exception(
                "Failed to persist IH conversation history for approver template=%s chat=%s",
                template_id,
                approver_chat_id,
            )

    # The approval task is created before IH because it needs the template id.
    # Once the true copy exists, it must point at that copy—not the source journey.
    if worklist_task_id:
        try:
            _update_worklist_task_template_journey(
                worklist_task_id,
                new_journey_id,
            )
        except Exception:
            logger.exception(
                "Failed to update worklist task=%s journey_id", worklist_task_id
            )

    # Track the new journey on the template + snapshot a JourneyVersion.
    try:
        _update_template_new_journey_id(template_id, new_journey_id)
    except Exception:
        logger.exception(
            "Failed to update new_journey_id on template=%s", template_id
        )

    # Template journeys are previews/snapshots — never executed.
    try:
        _set_journey_no_execute(new_journey_id)
    except Exception:
        logger.exception("Failed to set no_execute on journey=%s", new_journey_id)

    # Link the approver chat to the new journey and update the worklist task.
    if approver_chat_id is not None:
        try:
            _link_chat_to_journey(approver_chat_id, new_journey_id)
        except Exception:
            logger.exception(
                "Failed to link approver chat=%s to journey=%s",
                approver_chat_id,
                new_journey_id,
            )
    if worklist_task_id and approver_chat_id is not None:
        try:
            _update_worklist_task_template_journey(
                worklist_task_id,
                new_journey_id,
                str(approver_chat_id),
            )
        except Exception:
            logger.exception(
                "Failed to update worklist task=%s chat_id", worklist_task_id
            )

    # Notify creator (submission) and approver (approval request).
    if creator_id:
        try:
            from app.helpers.notification_helper import fire_template_submitted

            fire_template_submitted(
                tenant_id=tenant_id,
                template_id=template_id,
                template_name=template_name,
                creator_id=creator_id,
                access_token=access_token,
            )
        except Exception:
            logger.exception(
                "Failed to send template_submitted notification for template=%s",
                template_id,
            )

    if approver_id and creator_id:
        try:
            from app.helpers.notification_helper import (
                fire_template_approval_requested,
            )

            fire_template_approval_requested(
                tenant_id=tenant_id,
                template_id=template_id,
                template_name=template_name,
                approver_id=approver_id,
                creator_id=creator_id,
                creator_name=creator_name or creator_id,
                project_id=str(resolved_project_id) if resolved_project_id else "",
                project_name=project_name,
                task_id=worklist_task_id,
                access_token=access_token,
            )
        except Exception:
            logger.exception(
                "Failed to send approval notification for template=%s",
                template_id,
            )

    # Keep EM in sync for private templates created via the IH-direct save flow.
    # This is non-fatal and internally no-ops for non-private/non-published templates.
    _publish_private_template_to_em_nonfatal(
        template_id=template_id,
        access_token=access_token,
    )

    return {
        "chat_id": chat_id,
        "approver_chat_id": approver_chat_id,
        "journey_id": str(new_journey_id),
    }


def _log_template_journey_history(
    *,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    template_name: str,
    ih_workflow_id: str,
    flow_json: dict,
    execution_payload: dict,
) -> None:
    """Seed template chat history before writing the IH replay-state rows."""
    from app.helpers.conversation_helpers import log_conversation_message

    workflow_raw = f"<!-- workflow_id: `{ih_workflow_id}` -->"
    payload_json = json.dumps(execution_payload or {}, ensure_ascii=False, indent=2)
    execution_payload_raw = f"<!-- EXECUTION_PAYLOAD ```json\n{payload_json}\n``` -->"

    matches = execution_payload.get("matches") if isinstance(execution_payload, dict) else None
    if not isinstance(matches, list):
        matches = build_ih_phases_from_flow_json(flow_json)

    welcome_plan = []
    for match in matches:
        if not isinstance(match, dict):
            continue
        depends_on = match.get("dependsOn")
        welcome_plan.append(
            {
                "Step No.": match.get("stepNumber") or "",
                "Phase": match.get("phase") or "",
                "PhaseDescription": match.get("phase_description") or "",
                "SubPhase": match.get("sub_phase") or "",
                "SubPhaseDescription": match.get("sub_phase_description") or "",
                "Step Name": match.get("step_name") or "",
                "Description": match.get("step_description") or "",
                "Pre-Requisite": depends_on if depends_on else None,
                "Execution_Mode": match.get("execution_mode") or "agent",
                "Tool_Chain": match.get("tool_chain")
                if isinstance(match.get("tool_chain"), list)
                else [],
            }
        )

    welcome_message = (
        f'Welcome! You are exploring "{template_name}"\n\n'
        f"```json\n{json.dumps(welcome_plan, ensure_ascii=False, indent=2)}\n```"
    )
    # This must be the first row for a freshly-created template chat so its
    # replay begins with the same welcome/flat-plan shape as a normal journey.
    log_conversation_message(
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        message=welcome_message,
        raw_message=welcome_message,
        role="assistant",
        message_type="chat_message",
    )

    log_conversation_message(
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        message=ih_workflow_id,
        raw_message=workflow_raw,
        role="system",
        message_type="workflow_id",
    )
    log_conversation_message(
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        message=payload_json,
        raw_message=execution_payload_raw,
        role="system",
        message_type="execution_payload",
    )
    log_conversation_message(
        chat_id=chat_id,
        project_id=project_id,
        tenant_id=tenant_id,
        user_id=user_id,
        # Mirror the normal IH stream: ``journey_json`` is the execution
        # payload marker, not the nested Canvas phases document.
        message=execution_payload_raw,
        raw_message=execution_payload_raw,
        role="assistant",
        message_type="journey_json",
    )


def _get_journey_id_for_chat(chat_id: UUID) -> UUID | None:
    """Return the journey_id linked to *chat_id* via JourneyChatSession, or None."""
    try:
        with Session(engine) as session:
            return session.exec(
                select(JourneyChatSession.journey_id)
                .where(JourneyChatSession.chat_id == chat_id)
                .limit(1)
            ).first()
    except Exception:
        logger.debug("Could not resolve journey_id for chat %s", chat_id, exc_info=True)
        return None


def _update_template_new_journey_id(template_id: str, new_journey_id: UUID) -> None:
    """Persist *new_journey_id* onto the JourneyTemplate row identified by *template_id*.

    The backing journey's initial V1 is created through the normal journey
    versioning service.  That keeps its JourneyDraft, ConversationHistory,
    JourneyVersionBranch, and Journey.active_version_id synchronized instead
    of manually inserting only a JourneyVersion row.
    """
    try:
        template_uuid = UUID(template_id)
    except (ValueError, AttributeError):
        logger.warning(
            "Invalid template_id %r; cannot update new_journey_id", template_id
        )
        return

    try:
        with Session(engine) as session:
            tmpl = session.get(JourneyTemplate, template_uuid)
            if tmpl is None:
                logger.warning(
                    "JourneyTemplate %s not found; cannot update new_journey_id",
                    template_id,
                )
                return

            journey = session.get(Journey, new_journey_id)
            if journey is None or not tmpl.creator_id:
                logger.warning(
                    "Cannot initialize template journey version template=%s journey=%s",
                    template_id,
                    new_journey_id,
                )
                return

            creator_id = tmpl.creator_id
            tenant_id = journey.tenant_id
            template_visibility = str(tmpl.visibility or "").strip().lower()
            publish_immediately = (
                template_visibility == "private"
                and str(tmpl.status or "").strip().lower() == "published"
            )

        def _attach_initial_template_version(
            version_session: Session,
            journey_version: JourneyVersion,
        ) -> None:
            template_row = version_session.get(JourneyTemplate, template_uuid)
            if template_row is None:
                raise NotFoundError(
                    message=f"Journey template {template_id} not found",
                    resource="journey_template",
                )

            # Keep the backing journey link atomic with the V1 snapshot and
            # template version pointers. A failed version creation must not
            # leave a template pointing at a partially initialized journey.
            template_row.new_journey_id = new_journey_id
            if publish_immediately:
                template_row.approved_journey_version_id = journey_version.journey_version_id
                template_row.pending_journey_version_id = None
                template_row.version = journey_version.version_seq
            else:
                # V1 is the creator's temporary editing baseline until the
                # first approval. It is not public because the approved pointer
                # remains null and the version list filters pending snapshots.
                draft_row = version_session.get(JourneyDraft, journey_version.draft_id)
                if draft_row is not None:
                    draft_row.version_id = journey_version.journey_version_id
                    draft_row.is_draft = True
                    draft_row.version_tag = f"v{journey_version.version_seq}-draft"
                    version_session.add(draft_row)
                template_row.pending_journey_version_id = journey_version.journey_version_id
            version_session.add(template_row)

        # The history rows are already seeded before this helper is called.
        # Private templates promote V1 immediately. Public templates keep V1
        # as a pending review snapshot while using it as the creator's editing
        # baseline until the first approval.
        version = create_journey_version_for_user(
            journey_id=str(new_journey_id),
            tenant_id=tenant_id,
            user_id=creator_id,
            label="V1",
            before_commit=_attach_initial_template_version,
            activate_version=True,
            promote_draft_and_history=publish_immediately,
            bootstrap_summary=publish_immediately,
        )
        version_id = UUID(str(version["journey_version_id"]))

        logger.info(
            "Initialized template backing journey V1 template=%s journey=%s version=%s visibility=%s",
            template_id,
            new_journey_id,
            version_id,
            template_visibility,
        )
    except Exception:
        logger.exception(
            "Error updating new_journey_id on JourneyTemplate %s", template_id
        )


def _set_journey_no_execute(journey_id: UUID) -> None:
    """Mark a journey as no_execute=True so it cannot be executed."""
    try:
        with Session(engine) as session:
            journey = session.exec(
                select(Journey).where(Journey.journey_id == journey_id)
            ).first()
            if journey is None:
                logger.warning("Journey %s not found; cannot set no_execute", journey_id)
                return
            journey.no_execute = True
            session.add(journey)
            session.commit()
            logger.info("Set no_execute=True on journey %s", journey_id)
    except Exception:
        logger.exception("Failed to set no_execute on journey %s", journey_id)


def _link_chat_to_journey(chat_id: UUID, journey_id: UUID) -> None:
    """Create a JourneyChatSession link between an existing chat session and a journey."""
    try:
        with Session(engine) as session:
            existing = session.exec(
                select(JourneyChatSession).where(
                    JourneyChatSession.chat_id == chat_id,
                    JourneyChatSession.journey_id == journey_id,
                )
            ).first()
            if existing:
                return
            chat_session = session.exec(
                select(ChatSession).where(ChatSession.chat_id == chat_id)
            ).first()
            if chat_session is None:
                logger.warning("Chat session %s not found; cannot link to journey", chat_id)
                return
            link = JourneyChatSession(
                chat_id=chat_id,
                journey_id=journey_id,
                user_id=chat_session.user_id,
                project_id=chat_session.project_id,
                tenant_id=chat_session.tenant_id,
                status="LINKED",
                created_at=datetime.now(timezone.utc),
            )
            session.add(link)
            session.commit()
            logger.info("Linked approver chat=%s to journey=%s", chat_id, journey_id)
    except Exception:
        logger.exception("Failed to link chat=%s to journey=%s", chat_id, journey_id)


def _update_worklist_task_template_journey(
    task_id: str,
    journey_id: UUID,
    chat_id: str | None = None,
) -> None:
    """Point a template approval task at its copied journey and optional chat."""
    try:
        from app.db.models import WorklistTask
        from uuid import UUID as _UUID
        with Session(engine) as session:
            task = session.get(WorklistTask, _UUID(task_id))
            if task is None or task.is_deleted:
                logger.warning("Worklist task %s not found or deleted", task_id)
                return
            task.journey_id = journey_id
            if chat_id is not None:
                task.chat_id = chat_id
            session.add(task)
            session.commit()
        logger.info(
            "Updated worklist task %s journey_id=%s chat_id=%s",
            task_id,
            journey_id,
            chat_id,
        )
    except Exception:
        logger.exception("Failed to update worklist task %s", task_id)


def _hide_template_chat_messages(chat_id: UUID) -> None:
    """Soft-delete chat_message rows for *chat_id* after the IH background stream.

    Only chat_message rows are removed — journey_json rows are left untouched
    so the canvas can replay the journey_created system_event when the creator
    navigates to the template chat session.
    """
    try:
        with Session(engine) as session:
            session.exec(
                update(ConversationHistory)
                .where(ConversationHistory.chat_id == chat_id)
                .where(ConversationHistory.type == "chat_message")
                .values(is_deleted=True)
            )
            session.commit()
            logger.info(
                "Soft-deleted chat_message rows in template chat=%s", chat_id
            )
    except Exception:
        logger.exception(
            "Failed to soft-delete chat messages for template chat=%s", chat_id
        )


async def run_template_journey_background(
    *,
    message: str,
    access_token: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    external_ref: dict,
    chat_title: str | None = None,
    approver_chat_id: UUID | None = None,
    worklist_task_id: str | None = None,
    approver_id: str | None = None,
    creator_id: str | None = None,
    creator_name: str | None = None,
    project_name: str = "",
    template_name: str = "",
) -> None:
    """Run the template-based journey IH stream as a detached background task.

    Consumes the SSE stream silently — IH creates the journey via
    ``system_generated`` events handled inside ``stream_and_log_chat_completion``.
    After the stream finishes, the newly created journey_id is written back to
    the JourneyTemplate row so the template tracks which journey instance was
    created from it.
    Mirrors ``run_remediation_background`` in servicenow_service.
    """
    import asyncio

    from app.helpers.conversation_helpers import log_conversation_message
    from app.services.chat_service import stream_and_log_chat_completion

    chat_id_uuid = chat_id if isinstance(chat_id, UUID) else UUID(str(chat_id))
    template_id_str = external_ref.get("template_id", "")

    try:
        log_conversation_message(
            chat_id=chat_id_uuid,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            message=message,
            raw_message=message,
            role="User",
            message_type=TEMPLATE_CONTEXT_MESSAGE_TYPE,
        )
    except Exception:
        logger.exception(
            "Failed to log template context message for chat=%s", chat_id_uuid
        )

    try:
        async for _ in stream_and_log_chat_completion(
            message=message,
            access_token=access_token,
            chat_id=chat_id_uuid,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
        ):
            pass  # Consume stream; IH creates the journey via system_generated events
    except Exception:
        logger.exception(
            "Template journey background stream failed for chat=%s template=%s",
            chat_id_uuid,
            template_id_str,
        )

    # Mark all messages in this chat as template_context so they are hidden from
    # the creator when they navigate to the template chat session.
    await asyncio.to_thread(_hide_template_chat_messages, chat_id_uuid)

    # After the stream completes, resolve the newly created journey_id from the
    # JourneyChatSession link and persist it back onto the JourneyTemplate row.
    if template_id_str:
        try:
            new_journey_id = await asyncio.to_thread(
                _get_journey_id_for_chat, chat_id_uuid
            )
            if new_journey_id is not None:
                await asyncio.to_thread(
                    _update_template_new_journey_id,
                    template_id_str,
                    new_journey_id,
                )
                # Mark the new journey as no_execute=True so it is never run.
                await asyncio.to_thread(_set_journey_no_execute, new_journey_id)

                # Private templates bypass admin approval; when they are saved as
                # published, sync to EM immediately from this save/template flow.
                await asyncio.to_thread(
                    _publish_private_template_to_em_nonfatal,
                    template_id=template_id_str,
                    access_token=access_token,
                )

                # Notify creator that the template was submitted successfully.
                if creator_id:
                    try:
                        from app.helpers.notification_helper import fire_template_submitted
                        fire_template_submitted(
                            tenant_id=tenant_id,
                            template_id=template_id_str,
                            template_name=template_name,
                            creator_id=creator_id,
                            access_token=access_token,
                        )
                    except Exception:
                        logger.exception(
                            "Failed to send template_submitted notification for template=%s",
                            template_id_str,
                        )
                # Link the approver chat session to the new journey.
                if approver_chat_id is not None:
                    await asyncio.to_thread(
                        _link_chat_to_journey, approver_chat_id, new_journey_id
                    )
                    # Update the worklist task with the approver's chat_id.
                    if worklist_task_id:
                        await asyncio.to_thread(
                            _update_worklist_task_template_journey,
                            worklist_task_id,
                            new_journey_id,
                            str(approver_chat_id),
                        )
                    # Notify approver regardless of whether worklist task exists.
                    if approver_id and creator_id:
                        try:
                            from app.helpers.notification_helper import (
                                fire_template_approval_requested,
                            )
                            fire_template_approval_requested(
                                tenant_id=tenant_id,
                                template_id=template_id_str,
                                template_name=template_name,
                                approver_id=approver_id,
                                creator_id=creator_id,
                                creator_name=creator_name or creator_id,
                                project_id=str(project_id) if project_id else "",
                                project_name=project_name,
                                task_id=worklist_task_id,
                                access_token=access_token,
                            )
                        except Exception:
                            logger.exception(
                                "Failed to send approval notification for template=%s",
                                template_id_str,
                            )
            else:
                logger.warning(
                    "No journey found for chat=%s; skipping template new_journey_id update for template=%s",
                    chat_id_uuid,
                    template_id_str,
                )
        except Exception:
            logger.exception(
                "Failed to update new_journey_id on template=%s", template_id_str
            )


def _prompt_template_has_changes(
    existing: JourneyTemplate,
    *,
    template_name: str,
    template_description: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],
    industry: list[str],
    template_type: str,
) -> bool:
    return any(
        (
            existing.template_name != template_name,
            existing.template_description != template_description,
            existing.mode != mode,
            existing.role != role,
            existing.buyer_persona != buyer_persona,
            existing.industry != industry,
            existing.template_type != template_type,
        )
    )


def _save_prompt_template(
    *,
    session: Session,
    template_name: str,
    template_description: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],
    industry: list[str],
    template_type: str,
    allow_update_if_exists: bool,
    creator_id: str | None = None,
    creator_name: str | None = None,
) -> tuple[JourneyTemplate, bool, bool]:
    existing_statement = (
        select(JourneyTemplate)
        .where(JourneyTemplate.template_description == template_description)
        .where(JourneyTemplate.template_type == template_type)
    )
    existing_result = session.exec(existing_statement)
    existing = existing_result.first()

    if existing:
        if allow_update_if_exists and _prompt_template_has_changes(
            existing,
            template_name=template_name,
            template_description=template_description,
            mode=mode,
            role=role,
            buyer_persona=buyer_persona,
            industry=industry,
            template_type=template_type,
        ):
            existing.template_name = template_name
            existing.template_description = template_description
            existing.mode = mode
            existing.role = role
            existing.buyer_persona = buyer_persona
            existing.industry = industry
            existing.template_type = template_type
            session.add(existing)
            return existing, False, True

        return existing, False, False

    template = JourneyTemplate(
        template_name=template_name,
        template_description=template_description,
        mode=mode,
        role=role,
        buyer_persona=buyer_persona,
        industry=industry,
        template_type=template_type,
        creator_id=creator_id,
        creator_name=creator_name,
    )
    session.add(template)
    return template, True, False


# def seed_prompt_templates_from_json_content(
#     json_content: str,
#     source_name: str,
#     dry_run: bool = False,
# ) -> dict[str, Any]:
#     """Insert prompt templates from uploaded JSON content."""

#     try:
#         payload = json.loads(json_content)
#     except Exception as e:
#         raise DatabaseError(
#             message="Failed to load prompt template seed data",
#             details=str(e),
#         ) from e

#     if not isinstance(payload, list):
#         raise DatabaseError(
#             message="Prompt template seed data must be a JSON array",
#             details=f"source={source_name}",
#         )

#     inserted = 0
#     skipped = 0
#     skipped_objects: list[dict[str, Any]] = []
#     valid_records: list[tuple[int, dict[str, Any], JourneyTemplateRequest]] = []

#     try:
#         for index, item in enumerate(payload):
#             if not isinstance(item, dict):
#                 skipped += 1
#                 skipped_objects.append(
#                     {
#                         "index": index,
#                         "object": item,
#                         "reason": "Record is not a JSON object",
#                     }
#                 )
#                 continue

#             try:
#                 validated = JourneyTemplateRequest.model_validate(item)
#             except Exception as e:
#                 skipped += 1
#                 skipped_objects.append(
#                     {
#                         "index": index,
#                         "object": item,
#                         "reason": f"Schema validation failed: {e}",
#                     }
#                 )
#                 continue

#             if validated.template_type != TemplateType.PROMPT:
#                 skipped += 1
#                 skipped_objects.append(
#                     {
#                         "index": index,
#                         "object": item,
#                         "reason": "template_type must be 'prompt'",
#                     }
#                 )
#                 continue

#             valid_records.append((index, item, validated))

#         with Session(engine) as session:
#             for index, item, validated in valid_records:
#                 try:
#                     template = JourneyTemplate(
#                         template_name=validated.template_name,
#                         template_description=validated.template_description,
#                         mode=validated.mode.value,
#                         role=validated.role,
#                         buyer_persona=[
#                             persona.model_dump() for persona in validated.buyer_persona
#                         ],
#                         industry=validated.industry,
#                         template_type=validated.template_type.value,
#                     )
#                     session.add(template)
#                     inserted += 1

#                 except Exception as e:
#                     skipped += 1
#                     skipped_objects.append(
#                         {
#                             "index": index,
#                             "object": item,
#                             "reason": f"Insert failed: {e}",
#                         }
#                     )
#                     continue

#             if dry_run:
#                 session.rollback()
#             else:
#                 session.commit()

#     except NotFoundError:
#         raise
#     except DatabaseError:
#         raise
#     except Exception as e:
#         logger.error(
#             "Error seeding prompt templates from uploaded source %s: %s",
#             source_name,
#             e,
#             exc_info=True,
#         )
#         raise DatabaseError(
#             message="Failed to seed prompt templates",
#             details=str(e),
#         ) from e

#     no_valid_records = inserted == 0 and skipped == len(payload)

#     if dry_run:
#         message = "Dry run completed. No records were inserted."
#     elif no_valid_records:
#         message = "No valid prompt templates to insert."
#     else:
#         message = "Prompt templates inserted successfully."

#     return {
#         "source_path": source_name,
#         "total": len(payload),
#         "inserted": inserted,
#         "skipped": skipped,
#         "skipped_objects": skipped_objects,
#         "dry_run": dry_run,
#         "message": message,
#     }


def seed_static_prompts(
    records: list[dict[str, Any]],
    dry_run: bool = False,
) -> dict[str, Any]:
    """Insert static prompt templates. Existing (prompt_key, language) rows are skipped."""

    if not isinstance(records, list):
        raise DatabaseError(
            message="Static prompt seed data must be a JSON array",
            details="payload is not a list",
        )

    inserted = 0
    skipped = 0
    skipped_objects: list[dict[str, Any]] = []
    valid_records: list[tuple[int, StaticPromptSeedItem]] = []
    seen_keys: set[tuple[str, str]] = set()

    for index, item in enumerate(records):
        if not isinstance(item, dict):
            skipped += 1
            skipped_objects.append({"index": index, "reason": "Record is not a JSON object"})
            continue

        try:
            validated = StaticPromptSeedItem.model_validate(item)
        except Exception as e:
            skipped += 1
            skipped_objects.append({"index": index, "reason": f"Schema validation failed: {e}"})
            continue

        key = (validated.prompt_key, validated.language)
        if key in seen_keys:
            skipped += 1
            skipped_objects.append(
                {
                    "index": index,
                    "reason": f"Duplicate prompt_key+language in payload: {key[0]}/{key[1]}",
                }
            )
            continue
        seen_keys.add(key)

        valid_records.append((index, validated))

    try:
        with Session(engine) as session:
            for index, validated in valid_records:
                existing = session.exec(
                    select(StaticPromptTemplate).where(
                        StaticPromptTemplate.prompt_key == validated.prompt_key,
                        StaticPromptTemplate.language == validated.language,
                    )
                ).first()

                if existing is not None:
                    skipped += 1
                    skipped_objects.append(
                        {
                            "index": index,
                            "reason": (
                                f"Prompt already exists for prompt_key="
                                f"'{validated.prompt_key}' language='{validated.language}'"
                            ),
                        }
                    )
                    continue

                template = StaticPromptTemplate(
                    prompt_key=validated.prompt_key,
                    template_title=validated.template_title,
                    template_description=validated.template_description,
                    template_prompt=validated.template_prompt,
                    mode=validated.mode.value,
                    role=validated.role,
                    buyer_persona=[persona.model_dump() for persona in validated.buyer_persona],
                    industry=validated.industry,
                    language=validated.language,
                )
                session.add(template)
                inserted += 1

            if dry_run:
                session.rollback()
            else:
                session.commit()

    except Exception as e:
        logger.error("Error seeding static prompt templates: %s", e, exc_info=True)
        raise DatabaseError(
            message="Failed to seed static prompt templates",
            details=str(e),
        ) from e

    if dry_run:
        message = "Dry run completed. No records were inserted."
    elif inserted == 0:
        message = "No new static prompt templates were inserted."
    else:
        message = "Static prompt templates inserted successfully."

    return {
        "total": len(records),
        "inserted": inserted,
        "updated": 0,
        "skipped": skipped,
        "skipped_objects": skipped_objects,
        "dry_run": dry_run,
        "message": message,
    }


def get_static_prompts(
    page: int = 1,
    page_size: int = 20,
    language: str | None = None,
    mode: str | None = None,
    role: list[str] | None = None,
    industry: list[str] | None = None,
    buyer_persona_group: list[str] | None = None,
    cxo_level: list[str] | None = None,
    vp_level: list[str] | None = None,
    search: str | None = None,
) -> dict[str, Any]:
    """Retrieve paginated static prompt templates with optional filtering."""

    try:
        with Session(engine) as session:

            def _normalize_values(values: list[str] | None) -> list[str]:
                if not values:
                    return []
                normalized: list[str] = []
                for value in values:
                    trimmed = value.strip()
                    if trimmed and trimmed not in normalized:
                        normalized.append(trimmed)
                return normalized

            normalized_buyer_persona_groups = _normalize_values(buyer_persona_group)
            normalized_cxo_levels = _normalize_values(cxo_level)
            normalized_vp_levels = _normalize_values(vp_level)

            def _apply_filters(query):
                if language:
                    query = query.where(StaticPromptTemplate.language == language)
                if mode:
                    query = query.where(StaticPromptTemplate.mode == mode)
                if role:
                    query = query.where(StaticPromptTemplate.role.contains(role))
                if industry:
                    query = query.where(StaticPromptTemplate.industry.contains(industry))

                if (
                    normalized_buyer_persona_groups
                    or normalized_cxo_levels
                    or normalized_vp_levels
                ):
                    persona_conditions = []

                    if (
                        normalized_buyer_persona_groups
                        and not normalized_cxo_levels
                        and not normalized_vp_levels
                    ):
                        for group_name in normalized_buyer_persona_groups:
                            persona_conditions.append(
                                StaticPromptTemplate.buyer_persona.contains(
                                    [{"group": group_name}]
                                )
                            )

                    if normalized_buyer_persona_groups and normalized_cxo_levels:
                        for group_name in normalized_buyer_persona_groups:
                            for cxo_value in normalized_cxo_levels:
                                persona_conditions.append(
                                    StaticPromptTemplate.buyer_persona.contains(
                                        [{"group": group_name, "cxo_level": [cxo_value]}]
                                    )
                                )
                    elif normalized_cxo_levels:
                        for cxo_value in normalized_cxo_levels:
                            persona_conditions.append(
                                StaticPromptTemplate.buyer_persona.contains(
                                    [{"cxo_level": [cxo_value]}]
                                )
                            )

                    if normalized_buyer_persona_groups and normalized_vp_levels:
                        for group_name in normalized_buyer_persona_groups:
                            for vp_value in normalized_vp_levels:
                                persona_conditions.append(
                                    StaticPromptTemplate.buyer_persona.contains(
                                        [{"group": group_name, "vp_level": [vp_value]}]
                                    )
                                )
                    elif normalized_vp_levels:
                        for vp_value in normalized_vp_levels:
                            persona_conditions.append(
                                StaticPromptTemplate.buyer_persona.contains(
                                    [{"vp_level": [vp_value]}]
                                )
                            )

                    if persona_conditions:
                        query = query.where(or_(*persona_conditions))

                if search and search.strip():
                    trimmed_search = search.strip()
                    query = query.where(
                        or_(
                            StaticPromptTemplate.template_title.ilike(f"%{trimmed_search}%"),
                            StaticPromptTemplate.template_description.ilike(
                                f"%{trimmed_search}%"
                            ),
                            StaticPromptTemplate.template_prompt.ilike(f"%{trimmed_search}%"),
                        )
                    )

                return query

            total_statement = select(func.count()).select_from(StaticPromptTemplate)
            total_statement = _apply_filters(total_statement)
            total = session.exec(total_statement).one()

            offset = (page - 1) * page_size
            prompt_statement = (
                select(StaticPromptTemplate)
                .order_by(
                    desc(StaticPromptTemplate.updated_at),
                    desc(StaticPromptTemplate.prompt_template_id),
                )
                .offset(offset)
                .limit(page_size)
            )
            prompt_statement = _apply_filters(prompt_statement)
            prompts = session.exec(prompt_statement).all()

            items = [
                {
                    "prompt_template_id": prompt.prompt_template_id,
                    "prompt_key": prompt.prompt_key,
                    "template_title": prompt.template_title,
                    "template_description": prompt.template_description,
                    "template_prompt": prompt.template_prompt,
                    "mode": prompt.mode,
                    "role": prompt.role,
                    "buyer_persona": prompt.buyer_persona,
                    "industry": prompt.industry,
                    "language": prompt.language,
                    "created_at": prompt.created_at,
                    "updated_at": prompt.updated_at,
                }
                for prompt in prompts
            ]

            total_pages = (total + page_size - 1) // page_size if total else 0

            return {
                "items": items,
                "page": page,
                "page_size": page_size,
                "total": total,
                "total_pages": total_pages,
                "applied_filters": {
                    "language": language,
                    "mode": mode,
                    "role": role,
                    "industry": industry,
                    "buyer_persona_group": normalized_buyer_persona_groups,
                    "cxo_level": normalized_cxo_levels,
                    "vp_level": normalized_vp_levels,
                    "search": search,
                },
            }

    except Exception as e:
        logger.error("Error retrieving static prompt templates: %s", e, exc_info=True)
        raise DatabaseError(
            message="Failed to retrieve static prompt templates",
            details=str(e),
        ) from e


def get_journey_template_for_user(
    page: int = 1,
    page_size: int = 20,
    template_type: str | None = None,
    role: list[str] | None = None,
    industry: list[str] | None = None,
    buyer_persona_group: list[str] | None = None,
    cxo_level: list[str] | None = None,
    vp_level: list[str] | None = None,
    description: str | None = None,
    creator_id: str | None = None,
    requester_user_id: str | None = None,
    tenant_id: str | None = None,
) -> dict:
    """Retrieve paginated JourneyTemplates with optional filtering.

    Args:
        page: 1-based page number (default: 1)
        page_size: Results per page (default: 20, max: 100)
        template_type: Filter by template type ('journey' or 'prompt')
        role: Filter by roles (JSONB array contains)
        industry: Filter by industries (JSONB array contains)
        buyer_persona_group: Buyer persona group filter (OR within the category)
        cxo_level: Buyer persona cxo_level filter (OR within the category)
        vp_level: Buyer persona vp_level filter (OR within the category)
        description: Case-insensitive substring search on template_description
        requester_user_id: Authenticated JWT user id used to resolve role-specific chat_id
        tenant_id: Authenticated tenant used to scope the chat-session lookup

    Returns:
        Paginated response dict with items, pagination metadata, and applied filters.

    Raises:
        DatabaseError: If query execution fails
    """
    try:
        with Session(engine) as session:

            def _normalize_values(values: list[str] | None) -> list[str]:
                if not values:
                    return []

                normalized: list[str] = []
                for value in values:
                    trimmed = value.strip()
                    if trimmed and trimmed not in normalized:
                        normalized.append(trimmed)
                return normalized

            normalized_buyer_persona_groups = _normalize_values(buyer_persona_group)
            normalized_cxo_levels = _normalize_values(cxo_level)
            normalized_vp_levels = _normalize_values(vp_level)

            # Helper to apply all filters to a query
            def _apply_filters(query):
                query = query.where(JourneyTemplate.is_archived == False)
                if template_type is not None:
                    query = query.where(JourneyTemplate.template_type == template_type)
                if role:
                    query = query.where(JourneyTemplate.role.contains(role))
                if industry:
                    query = query.where(JourneyTemplate.industry.contains(industry))
                if (
                    normalized_buyer_persona_groups
                    or normalized_cxo_levels
                    or normalized_vp_levels
                ):
                    persona_conditions = []

                    if (
                        normalized_buyer_persona_groups
                        and not normalized_cxo_levels
                        and not normalized_vp_levels
                    ):
                        for group_name in normalized_buyer_persona_groups:
                            persona_conditions.append(
                                JourneyTemplate.buyer_persona.contains(
                                    [{"group": group_name}]
                                )
                            )

                    if normalized_buyer_persona_groups and normalized_cxo_levels:
                        for group_name in normalized_buyer_persona_groups:
                            for cxo_value in normalized_cxo_levels:
                                persona_conditions.append(
                                    JourneyTemplate.buyer_persona.contains(
                                        [
                                            {
                                                "group": group_name,
                                                "cxo_level": [cxo_value],
                                            }
                                        ]
                                    )
                                )
                    elif normalized_cxo_levels:
                        for cxo_value in normalized_cxo_levels:
                            persona_conditions.append(
                                JourneyTemplate.buyer_persona.contains(
                                    [{"cxo_level": [cxo_value]}]
                                )
                            )

                    if normalized_buyer_persona_groups and normalized_vp_levels:
                        for group_name in normalized_buyer_persona_groups:
                            for vp_value in normalized_vp_levels:
                                persona_conditions.append(
                                    JourneyTemplate.buyer_persona.contains(
                                        [{"group": group_name, "vp_level": [vp_value]}]
                                    )
                                )
                    elif normalized_vp_levels:
                        for vp_value in normalized_vp_levels:
                            persona_conditions.append(
                                JourneyTemplate.buyer_persona.contains(
                                    [{"vp_level": [vp_value]}]
                                )
                            )

                    if persona_conditions:
                        query = query.where(or_(*persona_conditions))
                if description and description.strip():
                    query = query.where(
                        JourneyTemplate.template_description.ilike(
                            f"%{description.strip()}%"
                        )
                    )
                
                return apply_my_templates_scope(
                    query,
                    template_type,
                    creator_id,
                    or_(
                        JourneyTemplate.template_type == "prompt",
                        and_(
                            JourneyTemplate.template_type == "journey",
                            JourneyTemplate.visibility == "public",
                        ),
                        and_(
                            JourneyTemplate.template_type == "journey",
                            JourneyTemplate.visibility == "private",
                            JourneyTemplate.creator_id == requester_user_id,
                        ),
                    ),
                    JourneyTemplate.creator_id == creator_id,
                    JourneyTemplate.visibility != "private",
                    or_(
                        JourneyTemplate.status.in_(["published", "pending_removal"]),
                        and_(
                            JourneyTemplate.status.in_(["pending_approval", "rejected"]),
                            JourneyTemplate.approved_journey_version_id.is_not(None),
                        ),
                    ),
                    JourneyTemplate.visibility == "private",
                    JourneyTemplate.status.in_(["published", "pending_approval"]),
                )

            # Count total matching records
            total_statement = select(func.count()).select_from(JourneyTemplate)
            total_statement = _apply_filters(total_statement)
            total = session.exec(total_statement).one()

            # Fetch paginated results with stable ordering
            offset = (page - 1) * page_size
            template_statement = (
                select(JourneyTemplate)
                .order_by(
                    desc(JourneyTemplate.created_at),
                    desc(JourneyTemplate.template_id),
                )
                .offset(offset)
                .limit(page_size)
            )
            template_statement = _apply_filters(template_statement)
            template_result = session.exec(template_statement)
            templates = template_result.all()

            # Resolve the linked preview chat for the authenticated requester.
            # Template Library is a shared-view surface. Only the creator is
            # given a linked chat here; approvers resolve review and removal
            # tasks through Worklist, while their library view remains
            # read-only like every other shared viewer.
            new_journey_ids = [
                t.new_journey_id for t in templates if t.new_journey_id is not None
            ]
            source_journey_ids = [
                t.source_journey_id for t in templates if t.source_journey_id is not None
            ]
            all_journey_ids = list(
                set([str(j) for j in new_journey_ids] + [str(j) for j in source_journey_ids])
            )

            # The template itself does not own provenance.  Its copied journey
            # preserves the authored journey's source type, so use that for the
            # card and fall back to the source journey for older copies.
            journey_source_type_map: dict[str, str] = {}
            if all_journey_ids:
                journey_source_rows = session.exec(
                    select(Journey.journey_id, Journey.source_type).where(
                        Journey.journey_id.in_(all_journey_ids)
                    )
                ).all()
                journey_source_type_map = {
                    str(journey_id): str(source_type).strip()
                    for journey_id, source_type in journey_source_rows
                    if source_type is not None and str(source_type).strip()
                }

            requester_user = str(requester_user_id) if requester_user_id else None

            requested_role_user_ids: set[str] = set()
            selected_user_by_template_id: dict[str, str] = {}
            for template in templates:
                creator_user = (
                    str(template.creator_id).strip()
                    if template.creator_id is not None
                    else None
                )

                if requester_user and requester_user == creator_user:
                    selected_user_by_template_id[str(template.template_id)] = requester_user
                    requested_role_user_ids.add(requester_user)

            journey_user_chat_map: dict[tuple[str, str], str] = {}
            if all_journey_ids and requested_role_user_ids:
                chat_rows = session.exec(
                    select(
                        JourneyChatSession.journey_id,
                        JourneyChatSession.user_id,
                        JourneyChatSession.chat_id,
                    )
                    .where(JourneyChatSession.journey_id.in_(all_journey_ids))
                    .where(JourneyChatSession.user_id.in_(list(requested_role_user_ids)))
                    .where(JourneyChatSession.tenant_id == tenant_id)
                    .order_by(desc(JourneyChatSession.created_at))
                ).all()

                for row in chat_rows:
                    key = (str(row[0]), str(row[1]))
                    if key not in journey_user_chat_map:
                        journey_user_chat_map[key] = str(row[2])

            items = [
                {
                    "template_id": template.template_id,
                    "template_name": template.template_name,
                    "template_description": template.template_description,
                    "mode": template.mode,
                    "template_type": template.template_type,
                    "role": template.role,
                    "buyer_persona": template.buyer_persona,
                    "industry": template.industry,
                    "tags": template.tags,
                    "visibility": template.visibility,
                    "status": template.status,
                    "version": template.version,
                    "creator_id": template.creator_id,
                    "creator_name": template.creator_name,
                    "approver_id": template.approver_id,
                    "approver_name": template.approver_name,
                    "created_at": template.created_at,
                    "approver_comments": template.approver_comments,
                    "approved_journey_version_id": str(template.approved_journey_version_id) if template.approved_journey_version_id else None,
                    "pending_journey_version_id": str(template.pending_journey_version_id) if template.pending_journey_version_id else None,
                    "source_journey_id": template.source_journey_id,
                    "new_journey_id": template.new_journey_id,
                    "source_type": journey_source_type_map.get(
                        str(template.new_journey_id or template.source_journey_id),
                        "User-created",
                    ),
                    "em_template_id": template.em_template_id,
                    "em_version_no": template.em_version_no,
                    "chat_id": (
                        journey_user_chat_map.get(
                            (
                                str(template.new_journey_id),
                                selected_user_by_template_id.get(str(template.template_id), ""),
                            )
                        )
                        if template.new_journey_id
                        and selected_user_by_template_id.get(str(template.template_id))
                        else None
                    ),
                    "source_chat_id": (
                        journey_user_chat_map.get(
                            (
                                str(template.source_journey_id),
                                selected_user_by_template_id.get(str(template.template_id), ""),
                            )
                        )
                        if template.source_journey_id
                        and selected_user_by_template_id.get(str(template.template_id))
                        else None
                    ),
                }
                for template in templates
            ]

            total_pages = (total + page_size - 1) // page_size if total else 0
            return {
                "items": items,
                "page": page,
                "page_size": page_size,
                "template_type": template_type,
                "role": role,
                "industry": industry,
                "buyer_persona_group": normalized_buyer_persona_groups,
                "cxo_level": normalized_cxo_levels,
                "vp_level": normalized_vp_levels,
                "description": description,
                "total": total,
                "total_pages": total_pages,
            }

    except Exception as e:
        logger.error(
            "Error fetching journey template: %s",
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch journey template", details=str(e)
        ) from e


def get_journey_template_details(
    template_id: str,
) -> dict:
    """Retrieve a JourneyTemplate by ID."""
    try:
        with Session(engine) as session:
            template_uuid = UUID(template_id)
            template_statement = (
                select(JourneyTemplate)
                .where(JourneyTemplate.template_id == template_uuid)
                .where(JourneyTemplate.template_type == "journey")
            )
            template_result = session.exec(template_statement)
            template = template_result.first()

            if not template:
                raise NotFoundError(
                    message=f"Journey template {template_id} not found",
                    resource="journey_template",
                )

            return {
                "template_id": template.template_id,
                "template_name": template.template_name,
                "template_description": template.template_description,
                "mode": template.mode,
                "template_type": template.template_type,
                "flow_json": template.flow_json or {"steps": []},
                "execution_payload": template.execution_payload or {},
            }

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching journey template %s: %s",
            template_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch journey template", details=str(e)
        ) from e


def delete_template(
    template_id: str,
) -> None:
    """Delete a JourneyTemplate by ID."""
    try:
        with Session(engine) as session:
            template_uuid = UUID(template_id)
            template_statement = select(JourneyTemplate).where(
                JourneyTemplate.template_id == template_uuid
            )
            template_result = session.exec(template_statement)
            template = template_result.first()

            if not template:
                raise NotFoundError(
                    message=f"Journey template {template_id} not found",
                    resource="journey_template",
                )

            session.delete(template)
            session.commit()

    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error deleting journey template %s: %s",
            template_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to delete journey template", details=str(e)
        ) from e


# ---------------------------------------------------------------------------
# Admin flow — publish-for-review / cancel / approve / deny
# ---------------------------------------------------------------------------

def _get_template_for_admin_action(
    session,
    template_id: str,
) -> "JourneyTemplate":
    """Fetch a non-archived journey template or raise NotFoundError."""
    tmpl = session.exec(
        select(JourneyTemplate).where(
            JourneyTemplate.template_id == UUID(template_id),
            JourneyTemplate.is_archived == False,
        )
    ).first()
    if not tmpl:
        raise NotFoundError(
            message=f"Journey template {template_id} not found",
            resource="journey_template",
        )
    return tmpl


def _set_template_backing_journey_active_version(
    session: Session,
    template: JourneyTemplate,
    version_id: UUID | None,
) -> None:
    """Synchronize a template backing journey's published-version pointer.

    ``JourneyTemplate.approved_journey_version_id`` remains the durable record
    of the last approved template snapshot.  ``Journey.active_version_id`` is
    intentionally more specific: it represents the version currently active
    in the published template lifecycle.  A disabled template therefore has
    no active backing-journey version, while re-enabling it restores the
    approved snapshot.
    """
    if template.new_journey_id is None:
        return

    backing_journey = session.get(Journey, template.new_journey_id)
    if backing_journey is None:
        logger.warning(
            "Template %s has no backing journey %s while updating active version",
            template.template_id,
            template.new_journey_id,
        )
        return

    if version_id is None:
        backing_journey.active_version_id = None
        backing_journey.active_version_label = None
    else:
        journey_version = session.get(JourneyVersion, version_id)
        if (
            journey_version is None
            or journey_version.journey_id != backing_journey.journey_id
        ):
            raise ValidationError(
                message="Approved template version does not belong to its backing journey",
                details={
                    "template_id": str(template.template_id),
                    "version_id": str(version_id),
                },
            )
        backing_journey.active_version_id = journey_version.journey_version_id
        backing_journey.active_version_label = (
            journey_version.label or f"V{journey_version.version_seq}"
        )

    session.add(backing_journey)


def has_unsubmitted_template_journey_changes(
    session: Session,
    template: JourneyTemplate,
) -> bool:
    """Return whether the backing journey differs from the last submitted template.

    ``JourneyTemplate.flow_json`` and ``execution_payload`` are updated whenever
    a template is submitted for review.  They are therefore the persisted
    baseline for both published and rejected templates; no additional version
    column is necessary.
    """
    if not template.new_journey_id:
        return False

    backing_journey = session.get(Journey, template.new_journey_id)
    active_version_id = (
        backing_journey.active_version_id if backing_journey is not None else None
    )

    # A template being re-published must be compared from the creator's live
    # version draft.  A backing journey can also retain a committed snapshot
    # for that version, so a generic "latest draft" query can accidentally
    # select the old committed V1 row after a refresh.
    latest_draft = None
    if active_version_id is not None:
        latest_draft = session.exec(
            select(JourneyDraft)
            .where(JourneyDraft.journey_id == template.new_journey_id)
            .where(JourneyDraft.version_id == active_version_id)
            .where(JourneyDraft.is_draft == True)  # noqa: E712
            .order_by(desc(JourneyDraft.updated_at), desc(JourneyDraft.draft_id))
        ).first()

    if latest_draft is None:
        latest_draft = session.exec(
            select(JourneyDraft)
            .where(JourneyDraft.journey_id == template.new_journey_id)
            .order_by(desc(JourneyDraft.updated_at), desc(JourneyDraft.draft_id))
        ).first()
    if latest_draft is None:
        return False

    def _canonical_state(flow_json: Any, execution_payload: Any) -> str:
        return json.dumps(
            {
                # Ignore execution/runtime-only flow changes when deciding
                # whether the author changed the reviewable journey content.
                "flow_json": _strip_runtime_fields_from_flow_json(
                    flow_json if isinstance(flow_json, dict) else {},
                    remap_ids=False,
                ),
                "execution_payload": (
                    execution_payload if isinstance(execution_payload, dict) else {}
                ),
            },
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )

    return _canonical_state(
        latest_draft.flow_json,
        latest_draft.execution_payload,
    ) != _canonical_state(template.flow_json, template.execution_payload)


def publish_template_for_review(
    *,
    template_id: str,
    caller_id: str,
    tenant_id: str,
    approver_id: str | None = None,
    approver_name: str | None = None,
    access_token: str | None = None,
) -> dict:
    """Publish an existing template for admin review (PV-04 / PV-05).

    Delegates JourneyVersion creation to create_journey_version_for_user,
    sets pending_journey_version_id, transitions status to pending_approval,
    creates a template-noedit chat session for the approver, and raises a
    worklist task + notification.

    Allowed when:
    - visibility == public
    - status in (published, rejected)       ← published = previously approved
    - pending_journey_version_id is null    ← no review already in flight
    - new_journey_id is set                 ← backing journey must exist
    """
    from app.services.chat_service import create_chat_session

    try:
        # Phase 1: validate guards and resolve context
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)

            # --- Guard: must be the creator ---
            if tmpl.creator_id and tmpl.creator_id != caller_id:
                raise ValidationError(
                    message="Only the template creator can publish for review",
                    details={},
                )

            # --- Guard: visibility must be public ---
            if tmpl.visibility != "public":
                raise ValidationError(
                    message="Only public templates can be published for review",
                    details={"visibility": tmpl.visibility},
                )

            # --- Guard: only an already-reviewed template may be submitted
            # again.  A published template is being re-reviewed after edits;
            # a rejected template is being resubmitted after remediation.
            if tmpl.status not in {"published", "rejected"}:
                raise ValidationError(
                    message=(
                        f"Cannot publish for review: template status is '{tmpl.status}'. "
                        "Must be 'published' or 'rejected'."
                    ),
                    details={"current_status": tmpl.status},
                )

            # --- Guard: no review already in flight ---
            if tmpl.pending_journey_version_id is not None:
                raise ValidationError(
                    message="A review is already in progress. Cancel the existing review before submitting a new one.",
                    details={"pending_journey_version_id": str(tmpl.pending_journey_version_id)},
                )

            # --- Guard: backing journey must exist ---
            if not tmpl.new_journey_id:
                raise ValidationError(
                    message="Template backing journey is not yet ready. Please try again shortly.",
                    details={},
                )

            backing_journey_id = tmpl.new_journey_id

            # --- Resolve approver (use override if provided, else keep existing) ---
            resolved_approver_id = approver_id or tmpl.approver_id
            resolved_approver_name = approver_name or tmpl.approver_name

            if not resolved_approver_id:
                raise ValidationError(
                    message="approver_id is required to publish for review",
                    details={},
                )

            if not has_unsubmitted_template_journey_changes(session, tmpl):
                raise ValidationError(
                    message=(
                        "No journey changes have been made since the previous "
                        "template submission. Edit the journey before re-publishing."
                    ),
                    details={"template_id": template_id},
                )

            backing_journey = session.get(Journey, backing_journey_id)
            active_version_id = (
                backing_journey.active_version_id
                if backing_journey is not None
                else None
            )
            submitted_draft = None
            if active_version_id is not None:
                submitted_draft = session.exec(
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == backing_journey_id)
                    .where(JourneyDraft.version_id == active_version_id)
                    .where(JourneyDraft.is_draft == True)  # noqa: E712
                    .order_by(desc(JourneyDraft.updated_at), desc(JourneyDraft.draft_id))
                ).first()

            if submitted_draft is None:
                submitted_draft = session.exec(
                    select(JourneyDraft)
                    .where(JourneyDraft.journey_id == backing_journey_id)
                    .order_by(desc(JourneyDraft.updated_at), desc(JourneyDraft.draft_id))
                ).first()

            if submitted_draft is None:
                raise NotFoundError(
                    message=f"Draft for journey {backing_journey_id} not found",
                    resource="journey_draft",
                )
            submitted_draft_id = str(submitted_draft.draft_id)

        # Phase 2: create the version and update its template pointer in the
        # same transaction.  A failed template update must not leave an orphan
        # version as the backing journey's active version.
        def _attach_pending_template_version(
            version_session: Session,
            journey_version: JourneyVersion,
        ) -> None:
            template_row = _get_template_for_admin_action(version_session, template_id)
            template_row.flow_json = journey_version.snapshot_json or {"steps": []}
            template_row.execution_payload = journey_version.execution_payload or {}
            template_row.pending_journey_version_id = journey_version.journey_version_id
            template_row.status = "pending_approval"
            if approver_id:
                template_row.approver_id = approver_id
            if approver_name:
                template_row.approver_name = approver_name
            version_session.add(template_row)

        version_result = create_journey_version_for_user(
            journey_id=str(backing_journey_id),
            tenant_id=tenant_id,
            user_id=caller_id,
            draft_id=submitted_draft_id,
            before_commit=_attach_pending_template_version,
            activate_version=False,
            promote_draft_and_history=False,
            bootstrap_summary=False,
        )
        version_id = UUID(str(version_result["journey_version_id"]))

        # Phase 3: read committed template metadata for the worklist and
        # notification.  The template mutation was committed with the version.
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)
            tmpl_template_name = tmpl.template_name
            tmpl_creator_name = tmpl.creator_name

        # --- Gap 2: reuse existing approver chat session; only create if none exists ---
        _admin_chat_id: str | None = None
        try:
            with Session(engine) as _s:
                existing_link = _s.exec(
                    select(JourneyChatSession).where(
                        JourneyChatSession.journey_id == backing_journey_id,
                        JourneyChatSession.user_id == resolved_approver_id,
                    )
                ).first()

            if existing_link is not None:
                _admin_chat_id = str(existing_link.chat_id)
                logger.info(
                    "Reusing existing approver chat session %s for template %s",
                    _admin_chat_id, template_id,
                )
            else:
                admin_chat = create_chat_session(
                    tenant_id=tenant_id,
                    user_id=resolved_approver_id,
                    project_id=None,
                    created_from="template_review",
                )
                _admin_chat_id = str(admin_chat["chat_id"])

                with Session(engine) as _s:
                    _cs = _s.exec(
                        select(ChatSession).where(
                            ChatSession.chat_id == UUID(_admin_chat_id)
                        )
                    ).first()
                    if _cs is not None:
                        _cs.type = "template-noedit"
                        _s.add(_cs)

                    _link = JourneyChatSession(
                        journey_id=backing_journey_id,
                        tenant_id=tenant_id,
                        user_id=resolved_approver_id,
                        chat_id=UUID(_admin_chat_id),
                        status="Active",
                    )
                    _s.add(_link)
                    _s.commit()
        except Exception:
            logger.exception(
                "Failed to resolve/create admin review chat session for template %s", template_id
            )

        # --- Worklist task + notification ---
        worklist_task_id: str | None = None
        try:
            from app.services.worklist_service import create_template_approval_worklist_task
            from app.helpers.notification_helper import fire_template_approval_requested

            journey_id_for_task = str(backing_journey_id)
            worklist_task = create_template_approval_worklist_task(
                tenant_id=tenant_id,
                template_id=template_id,
                template_name=tmpl_template_name,
                approver_id=resolved_approver_id,
                journey_id=journey_id_for_task,
                project_id="",
                project_name=tmpl_template_name,
                message=(
                    f"{tmpl_creator_name or caller_id} submitted this template for public "
                    "visibility approval."
                ),
            )
            worklist_task_id = str(worklist_task.task_id)
            fire_template_approval_requested(
                tenant_id=tenant_id,
                template_id=template_id,
                template_name=tmpl_template_name,
                approver_id=resolved_approver_id,
                creator_id=caller_id,
                creator_name=tmpl_creator_name or caller_id,
                project_id="",
                project_name=tmpl_template_name,
                task_id=worklist_task_id,
                access_token=access_token,
            )
        except Exception:
            logger.exception(
                "Failed to create worklist task / notification for template %s re-review",
                template_id,
            )

        return {
            "template_id": template_id,
            "status": "pending_approval",
            "pending_journey_version_id": str(version_id),
            "worklist_task_id": worklist_task_id,
        }

    except (NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error(
            "Error publishing template %s for review: %s", template_id, e, exc_info=True
        )
        raise DatabaseError(
            message="Failed to publish template for review", details=str(e)
        ) from e


def cancel_template_review(
    *,
    template_id: str,
    caller_id: str,
    tenant_id: str,
) -> dict:
    """Creator withdraws an in-flight template review request.

    Supported transitions:
    - ``pending_removal → published`` for a removal request.
    - ``pending_approval → rejected`` when a previously rejected template was
      re-submitted for review.

    A first-ever pending submission remains a discard-only flow; it must not be
    converted into a rejected template merely by calling this endpoint.
    """
    try:
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)

            # --- Guard: must be the creator ---
            if tmpl.creator_id and tmpl.creator_id != caller_id:
                raise ValidationError(
                    message="Only the template creator can withdraw a review request",
                    details={},
                )

            previous_status = tmpl.status
            task_category: str
            restored_status: str

            if previous_status == "pending_removal":
                tmpl.status = "published"
                task_category = "template_removal"
                restored_status = "published"
            elif (
                previous_status == "pending_approval"
                and bool((tmpl.approver_comments or "").strip())
            ):
                # The rejection comment is retained when a rejected template is
                # re-submitted. This covers both initial templates and prior
                # published versions that were later rejected, while still
                # distinguishing an initial pending submission (which uses
                # /discard) because a rejection reason is required.
                _delete_pending_template_version(session, tmpl)
                tmpl.status = "rejected"
                task_category = "template_approval"
                restored_status = "rejected"
            elif (
                previous_status == "pending_approval"
                and tmpl.approved_journey_version_id is not None
            ):
                # A previously publicly-approved template re-submitted for review.
                # approved_journey_version_id is only set by approve_template,
                # making it the reliable indicator that this template was already
                # approved at least once. Restore to published rather than deleting.
                _delete_pending_template_version(session, tmpl)
                tmpl.status = "published"
                task_category = "template_approval"
                restored_status = "published"
            else:
                raise ValidationError(
                    message=(
                        f"Cannot withdraw: template status is '{previous_status}'. "
                        "Only a pending removal request or a rejected template "
                        "re-submission can be withdrawn by the creator."
                    ),
                    details={"current_status": previous_status},
                )

            session.add(tmpl)
            session.commit()
            session.refresh(tmpl)
            resolved_template_id = str(tmpl.template_id)

        # Close the matching in-flight worklist task.
        try:
            from app.services.worklist_service import close_template_approval_task
            close_template_approval_task(
                template_id=template_id,
                task_category=task_category,
            )
        except Exception:
            logger.warning(
                "Failed to close %s worklist task for template %s",
                task_category,
                template_id,
                exc_info=True,
            )

        return {
            "template_id": resolved_template_id,
            "status": restored_status,
        }

    except (NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error("Error cancelling review for template %s: %s", template_id, e, exc_info=True)
        raise DatabaseError(
            message="Failed to cancel template review", details=str(e)
        ) from e


def discard_template(
    *,
    template_id: str,
    caller_id: str,
    tenant_id: str,
) -> None:
    """Discard a pending_approval template (PV-discard).

    Cancels the in-flight review and removes an unapproved template together
    with its isolated backing journey.  The backing journey owns the template
    V1 snapshot, template-only chats, and version branches, so deleting just
    its JourneyVersion would leave dangling/invalid active-version references.
    The source journey (and its versions) is never touched.

    Only the template creator can discard.
    """
    try:
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)

            if tmpl.creator_id and tmpl.creator_id != caller_id:
                raise ValidationError(
                    message="Only the template creator can discard a template",
                    details={},
                )

            if tmpl.status != "pending_approval":
                raise ValidationError(
                    message=f"Only pending_approval templates can be discarded (current status: '{tmpl.status}')",
                    details={"current_status": tmpl.status},
                )

            # A template with an approved snapshot is a re-publish request;
            # that lifecycle retains its backing journey and is handled by
            # cancel_template_review instead.  Discard is only for a template
            # that has never been approved.
            if tmpl.approved_journey_version_id is not None:
                raise ValidationError(
                    message=(
                        "An already-approved template cannot be discarded; "
                        "withdraw its pending review instead."
                    ),
                    details={"template_id": str(tmpl.template_id)},
                )

            backing_journey = None
            if tmpl.new_journey_id is not None:
                backing_journey = session.get(Journey, tmpl.new_journey_id)

            if backing_journey is not None:
                backing_journey_id = backing_journey.journey_id
                template_chat_ids = list(
                    session.exec(
                        select(JourneyChatSession.chat_id).where(
                            JourneyChatSession.journey_id == backing_journey_id
                        )
                    ).all()
                )

                # Hide the template-only conversations and their messages.
                # They are retained as soft-deleted audit data, while their
                # journey links are removed before deleting the backing journey.
                if template_chat_ids:
                    now = datetime.now(timezone.utc)
                    session.exec(
                        update(ConversationHistory)
                        .where(ConversationHistory.chat_id.in_(template_chat_ids))
                        .values(is_deleted=True)
                    )
                    session.exec(
                        update(ChatSession)
                        .where(ChatSession.chat_id.in_(template_chat_ids))
                        .values(is_deleted=True, deleted_at=now)
                    )

                journey_links = list(
                    session.exec(
                        select(JourneyChatSession).where(
                            JourneyChatSession.journey_id == backing_journey_id
                        )
                    ).all()
                )
                version_branches = list(
                    session.exec(
                        select(JourneyVersionBranch).where(
                            JourneyVersionBranch.journey_id == backing_journey_id
                        )
                    ).all()
                )
                versions = list(
                    session.exec(
                        select(JourneyVersion)
                        .where(JourneyVersion.journey_id == backing_journey_id)
                        .order_by(desc(JourneyVersion.version_seq))
                    ).all()
                )
                drafts = list(
                    session.exec(
                        select(JourneyDraft).where(
                            JourneyDraft.journey_id == backing_journey_id
                        )
                    ).all()
                )
                visualizations = list(
                    session.exec(
                        select(Visualization).where(
                            Visualization.journey_id == backing_journey_id
                        )
                    ).all()
                )

                # Remove the template first: it holds the pending-version FK.
                session.delete(tmpl)
                session.flush()

                for branch in version_branches:
                    session.delete(branch)
                for link in journey_links:
                    session.delete(link)
                for visualization in visualizations:
                    session.delete(visualization)

                # JourneyVersion.draft_id is RESTRICT, so remove versions
                # before their drafts.  Clear the active pointer explicitly
                # for ORM/database compatibility before removing V1.
                backing_journey.active_version_id = None
                backing_journey.active_version_label = None
                session.add(backing_journey)
                session.flush()
                for version in versions:
                    session.delete(version)
                    # Versions can reference their predecessor via
                    # parent_version_id, so remove newest-to-oldest.
                    session.flush()
                for draft in drafts:
                    session.delete(draft)
                session.delete(backing_journey)
            else:
                # Defensive fallback for legacy rows created before backing
                # journeys existed.
                session.delete(tmpl)

            session.commit()

    except (NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error(
            "Error discarding template %s: %s", template_id, e, exc_info=True
        )
        raise DatabaseError(
            message="Failed to discard template", details=str(e)
        ) from e

    # Soft-delete worklist tasks outside main tx — non-fatal.
    try:
        from app.services.worklist_service import soft_delete_template_approval_tasks
        soft_delete_template_approval_tasks(
            tenant_id=tenant_id,
            template_id=template_id,
        )
    except Exception:
        logger.exception(
            "Failed to soft-delete worklist tasks on discard for template %s", template_id
        )


def _stream_em_indexing_status(stream_url: str, template_id: str, em_token: str | None = None) -> None:
    """Monitor EM SSE stream for indexing completion (non-blocking, runs in background)."""
    try:
        headers = {
            "Accept": "text/event-stream",
        }
        if em_token:
            headers["Authorization"] = f"Bearer {em_token}"
        
        with requests.get(stream_url, headers=headers, stream=True, timeout=320) as response:
            response.raise_for_status()
            
            for line in response.iter_lines():
                if not line:
                    continue
                
                line = line.decode("utf-8") if isinstance(line, bytes) else line
                
                # Parse SSE format: "event: done" or "event: timeout" or "data: {...}"
                if line.startswith("event:"):
                    event = line.split(":", 1)[1].strip()
                    
                    if event == "done":
                        logger.info(
                            "EM indexing completed: template=%s",
                            template_id,
                        )
                        break
                    elif event == "timeout":
                        logger.warning(
                            "EM indexing timeout: template=%s",
                            template_id,
                        )
                        break
                
                elif line.startswith("data:"):
                    try:
                        data_str = line.split(":", 1)[1].strip()
                        data = json.loads(data_str)
                        status = data.get("indexing_status")
                        if status:
                            logger.debug(
                                "EM indexing status: template=%s status=%s",
                                template_id, status,
                            )
                    except json.JSONDecodeError:
                        pass
    
    except Exception as e:
        logger.exception(
            "Error streaming EM status for template %s: %s", template_id, e
        )


def _publish_private_template_to_em_nonfatal(
    *,
    template_id: str,
    access_token: str | None,
) -> None:
    """Publish private+published templates to EM from save/template flow.

    This is used for private templates that do not go through admin approval.
    It is intentionally non-fatal and logs failures without interrupting caller flow.
    """
    if not settings.em_api_url:
        logger.info(
            "EM API not configured (em_api_url missing). Skipping private template EM sync for template=%s",
            template_id,
        )
        return

    try:
        template_uuid = UUID(template_id)
    except (TypeError, ValueError):
        logger.warning("Invalid template_id for EM private publish: %r", template_id)
        return

    try:
        with Session(engine) as session:
            tmpl = session.exec(
                select(JourneyTemplate).where(JourneyTemplate.template_id == template_uuid)
            ).first()

        if tmpl is None:
            logger.warning(
                "Skipping private template EM sync: template not found template=%s",
                template_id,
            )
            return

        if str(tmpl.visibility or "").strip().lower() != "private":
            logger.debug(
                "Skipping private template EM sync: visibility=%s template=%s",
                tmpl.visibility,
                template_id,
            )
            return

        if str(tmpl.status or "").strip().lower() != "published":
            logger.debug(
                "Skipping private template EM sync: status=%s template=%s",
                tmpl.status,
                template_id,
            )
            return

        if not tmpl.new_journey_id:
            logger.warning(
                "Skipping private template EM sync: new_journey_id missing template=%s",
                template_id,
            )
            return

        version_id = tmpl.approved_journey_version_id or tmpl.pending_journey_version_id
        if not version_id:
            logger.warning(
                "Skipping private template EM sync: no approved/pending journey version found template=%s",
                template_id,
            )
            return

        em_token: str | None = None
        if access_token and settings.keycloak_client_secret:
            try:
                token_endpoint = (
                    f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}"
                    "/protocol/openid-connect/token"
                )
                obo_resp = requests.post(
                    token_endpoint,
                    headers={"Content-Type": "application/x-www-form-urlencoded"},
                    data={
                        "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
                        "client_id": settings.keycloak_client_id,
                        "client_secret": settings.keycloak_client_secret,
                        "subject_token": access_token,
                        "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
                        "scope": "openid roles",
                        "audience": settings.em_audience or "enterprise-memory-backend-core",
                    },
                    timeout=15,
                )
                if obo_resp.ok:
                    em_token = obo_resp.json().get("access_token")
                else:
                    logger.warning(
                        "OBO token exchange for private template EM sync failed: %s %s",
                        obo_resp.status_code,
                        obo_resp.text,
                    )
            except Exception:
                logger.exception(
                    "OBO token exchange error for private template EM sync template=%s",
                    template_id,
                )

        em_tags: dict = {}
        _ITSM_FIELDS = [
            "ticket_type",
            "tower",
            "sub_type",
            "tech_cluster",
            "compliance",
            "environment",
            "support_tier",
            "criticality",
            "geography",
            "autonomy_gate",
        ]
        for field in _ITSM_FIELDS:
            val = getattr(tmpl, field, None)
            em_tags[field] = val if val else ["none"]

        effective_em_template_id = tmpl.em_template_id or "None"

        em_payload = {
            "template": {
                "template_id": str(tmpl.template_id),
                "template_name": tmpl.template_name,
                "template_description": tmpl.template_description,
                "execution_payload": tmpl.execution_payload or {},
                "tags": em_tags,
                "visibility": tmpl.visibility,
                "status": tmpl.status,
                "version": tmpl.version,
                "source_journey_id": str(tmpl.source_journey_id) if tmpl.source_journey_id else None,
                "is_archived": str(bool(tmpl.is_archived)).lower(),
                "approved_journey_version_id": str(version_id),
                "pending_journey_version_id": "None",
                "em_template_id": effective_em_template_id,
            },
            "published_by": tmpl.creator_id,
            "changelog": "",
        }

        headers = {"Content-Type": "application/json"}
        if em_token:
            headers["Authorization"] = f"Bearer {em_token}"

        logger.info(
            "EM publish payload for template=%s: %s",
            template_id,
            em_payload,
        )

        response = requests.post(
            f"{settings.em_api_cognee_url}/v1/templates/publish",
            json=em_payload,
            headers=headers,
            timeout=30,
        )
        if not response.ok:
            logger.error(
                "EM publish failed for template=%s status=%s body=%s",
                template_id,
                response.status_code,
                response.text,
            )
        response.raise_for_status()

        em_response = response.json()
        returned_em_id = em_response.get("em_template_id")
        stream_url = em_response.get("stream_url")

        if returned_em_id and not tmpl.em_template_id:
            with Session(engine) as session:
                tmpl_to_update = session.get(JourneyTemplate, template_uuid)
                if tmpl_to_update:
                    tmpl_to_update.em_template_id = returned_em_id
                    session.add(tmpl_to_update)
                    session.commit()

        logger.info(
            "EM template published: template=%s em_template_id=%s",
            template_id,
            returned_em_id or tmpl.em_template_id,
        )

        if stream_url:
            normalized_stream_url = stream_url
            if isinstance(stream_url, str) and stream_url.startswith("/"):
                relative = stream_url.lstrip("/")
                if relative.startswith("api/"):
                    relative = relative[len("api/"):]
                normalized_stream_url = urljoin(
                    f"{settings.em_api_cognee_url.rstrip('/')}/",
                    relative,
                )
            logger.info(
                "Starting EM indexing stream: template=%s stream_url=%s",
                template_id,
                normalized_stream_url,
            )
            stream_thread = threading.Thread(
                target=_stream_em_indexing_status,
                args=(normalized_stream_url, template_id, em_token),
                daemon=True,
            )
            stream_thread.start()

    except requests.RequestException as e:
        logger.exception(
            "Failed to sync private template %s to EM: %s", template_id, e
        )
    except Exception as e:
        logger.exception(
            "Unexpected error during private template EM sync for template %s: %s",
            template_id,
            e,
        )


def _delete_pending_template_version(
    session: Session,
    template: JourneyTemplate,
) -> None:
    """Remove a temporary review snapshot without touching the active draft.

    Pending template versions are review artifacts only. They deliberately do
    not promote conversation rows or advance the backing journey, so rejecting
    or withdrawing one is safe: remove its branch/version and retain the
    creator's draft on the previously approved version.
    """
    pending_version_id = template.pending_journey_version_id
    if pending_version_id is None:
        return

    branches = list(
        session.exec(
            select(JourneyVersionBranch).where(
                JourneyVersionBranch.destination_version_id == pending_version_id
            )
        ).all()
    )
    for branch in branches:
        session.delete(branch)
    session.flush()

    pending_version = session.get(JourneyVersion, pending_version_id)
    if pending_version is not None:
        # First-time public submission has no approved version to fall back to.
        # Its temporary V1 is used only as the creator's editing baseline. On
        # rejection/withdrawal, restore the backing journey and draft/history
        # rows to their pre-version state before deleting that V1 snapshot.
        if template.approved_journey_version_id is None:
            backing_journey = session.get(Journey, pending_version.journey_id)
            if (
                backing_journey is not None
                and backing_journey.active_version_id == pending_version_id
            ):
                backing_journey.active_version_id = None
                backing_journey.active_version_label = None
                session.add(backing_journey)

            session.exec(
                update(JourneyDraft)
                .where(JourneyDraft.journey_id == pending_version.journey_id)
                .where(JourneyDraft.version_id == pending_version_id)
                .values(version_id=None, is_draft=False, version_tag=None)
            )
            session.exec(
                update(ConversationHistory)
                .where(ConversationHistory.version_id == pending_version_id)
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .values(version_id=None, is_draft=False, version_tag=None)
            )
        session.delete(pending_version)
    template.pending_journey_version_id = None


def _promote_pending_template_version(
    session: Session,
    template: JourneyTemplate,
) -> JourneyVersion | None:
    """Promote the submitted review snapshot after approval.

    The version was created on submit only to freeze the approver's review
    content. This is the single place where it becomes official: draft and
    chat rows are promoted and the backing journey starts pointing at it.
    """
    pending_version_id = template.pending_journey_version_id
    if pending_version_id is None:
        return None

    pending_version = session.get(JourneyVersion, pending_version_id)
    if pending_version is None:
        raise NotFoundError(
            message=f"Pending version {pending_version_id} not found",
            resource="journey_version",
        )

    backing_journey = session.exec(
        select(Journey)
        .where(Journey.journey_id == pending_version.journey_id)
        .with_for_update()
    ).first()
    if backing_journey is None:
        raise NotFoundError(
            message=f"Backing journey {pending_version.journey_id} not found",
            resource="journey",
        )

    draft = (
        session.get(JourneyDraft, pending_version.draft_id)
        if pending_version.draft_id is not None
        else None
    )
    if draft is None:
        raise NotFoundError(
            message=f"Draft for pending version {pending_version_id} not found",
            resource="journey_draft",
        )

    branch = session.exec(
        select(JourneyVersionBranch).where(
            JourneyVersionBranch.destination_version_id == pending_version_id
        )
    ).first()
    if branch is None:
        raise NotFoundError(
            message=f"Branch for pending version {pending_version_id} not found",
            resource="journey_version_branch",
        )

    version_tag = f"v{pending_version.version_seq}"
    pending_version.label = f"V{pending_version.version_seq}"
    draft.version_id = pending_version.journey_version_id
    draft.is_draft = False
    draft.version_tag = version_tag
    session.add(draft)

    if pending_version.parent_version_id is None:
        _promote_baseline_messages_to_version(
            session,
            chat_id=branch.chat_id,
            version_id=pending_version.journey_version_id,
            version_tag=version_tag,
            anchor_msg_seq=pending_version.anchor_msg_seq or 0,
        )
    else:
        from app.services.journey_version_service import _promote_version_draft_rows

        _promote_version_draft_rows(
            session,
            journey_id=pending_version.journey_id,
            source_version_id=pending_version.parent_version_id,
            destination_version_id=pending_version.journey_version_id,
            destination_version_tag=version_tag,
        )

    branch.destination_version_label = pending_version.label
    session.add(branch)

    backing_journey.active_version_id = pending_version.journey_version_id
    backing_journey.active_version_label = pending_version.label
    session.add(backing_journey)
    session.add(pending_version)
    return pending_version


def approve_template(
    *,
    template_id: str,
    approver_id: str,
    approver_name: str,
    tenant_id: str,
    comment: str | None = None,
    access_token: str | None = None,
) -> dict:
    """Admin approves / enables a template based on its current status.

    Status transitions:
      pending_approval → published   (standard approval)
      pending_removal  → disabled    (approver confirms removal request)
      published        → disabled    (approver disables directly)
      disabled         → published   (approver re-enables)
    """
    _APPROVABLE_STATUSES = {"pending_approval", "pending_removal", "published", "disabled"}

    try:
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)

            # --- Guard: must be the assigned approver (if one is set) ---
            if tmpl.approver_id and tmpl.approver_id != approver_id:
                raise ValidationError(
                    message="Only the assigned approver can approve this template",
                    details={},
                )

            if tmpl.status not in _APPROVABLE_STATUSES:
                raise ValidationError(
                    message=(
                        f"Cannot approve template: current status is '{tmpl.status}'. "
                        f"Allowed statuses: {sorted(_APPROVABLE_STATUSES)}"
                    ),
                    details={"current_status": tmpl.status},
                )

            prev_status = tmpl.status

            if tmpl.status == "pending_approval":
                if tmpl.pending_journey_version_id:
                    pending_version = _promote_pending_template_version(session, tmpl)
                    tmpl.approved_journey_version_id = pending_version.journey_version_id
                    # The template-card version is a separate, denormalized
                    # display value. Keep it aligned with the JourneyVersion
                    # that has just been approved, rather than advancing it
                    # when a review is merely submitted.
                    tmpl.version = pending_version.version_seq
                    # Keep the denormalized template fields aligned with the
                    # version that has just become public.
                    tmpl.flow_json = pending_version.snapshot_json or {"steps": []}
                    tmpl.execution_payload = pending_version.execution_payload or {}
                tmpl.pending_journey_version_id = None
                tmpl.status = "published"
            elif tmpl.status == "pending_removal":
                tmpl.status = "disabled"
                _set_template_backing_journey_active_version(session, tmpl, None)
            elif tmpl.status == "published":
                tmpl.status = "disabled"
                _set_template_backing_journey_active_version(session, tmpl, None)
            elif tmpl.status == "disabled":
                tmpl.status = "published"
                _set_template_backing_journey_active_version(
                    session,
                    tmpl,
                    tmpl.approved_journey_version_id,
                )

            tmpl.approver_comments = comment or None

            creator_id = tmpl.creator_id
            template_name = tmpl.template_name
            template_visibility = tmpl.visibility
            em_template_id = tmpl.em_template_id
            approved_jv_id = tmpl.approved_journey_version_id
            new_journey_id = tmpl.new_journey_id
            new_status = tmpl.status

            session.add(tmpl)
            session.commit()
            session.refresh(tmpl)

        # --- Close worklist task (non-fatal) ---
        try:
            from app.services.worklist_service import close_template_approval_task

            close_template_approval_task(
                tenant_id=tenant_id,
                template_id=template_id,
                approver_id=approver_id,
                task_category=(
                    "template_removal"
                    if prev_status in ("pending_removal", "published", "disabled")
                    else "template_approval"
                ),
            )
        except Exception:
            logger.exception(
                "Failed to close worklist task on approval for template %s", template_id
            )

        # --- EM sync (non-fatal) — publish template to Enterprise Memory ---
        # Only publish to EM when transitioning from pending_approval → published.
        # Other transitions that land on "published" (e.g. disabled → published re-enable)
        # should not trigger a new EM publish.
        if new_status == "published" and prev_status == "pending_approval":
            if not new_journey_id:
                logger.warning(
                    "Skipping EM sync for template=%s: new_journey_id is not set "
                    "(background task may not have completed yet)",
                    template_id,
                )
            elif not approved_jv_id:
                logger.warning(
                    "Skipping EM sync for template=%s: approved_journey_version_id is not set",
                    template_id,
                )
        if new_status == "published" and prev_status == "pending_approval" and new_journey_id and approved_jv_id:
            try:
                if settings.em_api_url:
                    # Obtain an EM-scoped token via OBO (token exchange) using the
                    # approver's access token. Falls back to unauthenticated if
                    # Keycloak is not configured.
                    em_token: str | None = None
                    if access_token and settings.keycloak_client_secret:
                        try:
                            token_endpoint = (
                                f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}"
                                "/protocol/openid-connect/token"
                            )
                            obo_resp = requests.post(
                                token_endpoint,
                                headers={"Content-Type": "application/x-www-form-urlencoded"},
                                data={
                                    "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
                                    "client_id": settings.keycloak_client_id,
                                    "client_secret": settings.keycloak_client_secret,
                                    "subject_token": access_token,
                                    "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
                                    "scope": "openid roles",
                                    "audience": settings.em_audience or "enterprise-memory-backend-core",
                                },
                                timeout=15,
                            )
                            if obo_resp.ok:
                                em_token = obo_resp.json().get("access_token")
                            else:
                                logger.warning(
                                    "OBO token exchange for EM failed: %s %s",
                                    obo_resp.status_code,
                                    obo_resp.text,
                                )
                        except Exception:
                            logger.exception("OBO token exchange error for EM sync template=%s", template_id)

                    # Build request payload per EM API schema.
                    # EM expects `tags` as a structured dict (not a list).
                    # When the ITSM filter fields are available on the template,
                    # they are nested inside `tags` as per the EM schema.
                    em_tags: dict = {}
                    _ITSM_FIELDS = [
                        "ticket_type", "tower", "sub_type", "tech_cluster",
                        "compliance", "environment", "support_tier",
                        "criticality", "geography", "autonomy_gate",
                    ]
                    for field in _ITSM_FIELDS:
                        val = getattr(tmpl, field, None)
                        em_tags[field] = val if val else ["none"]

                    effective_em_template_id = em_template_id or "None"

                    em_payload = {
                        "template": {
                            "template_id": str(template_id),
                            "template_name": tmpl.template_name,
                            "template_description": tmpl.template_description,
                            "execution_payload": tmpl.execution_payload or {},
                            "tags": em_tags,
                            "visibility": tmpl.visibility,
                            "status": tmpl.status,
                            "version": tmpl.version,
                            "source_journey_id": str(tmpl.source_journey_id) if tmpl.source_journey_id else None,
                            # EM expects lowercase string booleans and string "None" values for these fields.
                            "is_archived": str(bool(tmpl.is_archived)).lower(),
                            "approved_journey_version_id": str(approved_jv_id) if approved_jv_id else None,
                            "pending_journey_version_id": "None",
                            "em_template_id": effective_em_template_id,
                        },
                        "published_by": creator_id,
                        "changelog": "",
                    }

                    headers = {"Content-Type": "application/json"}
                    if em_token:
                        headers["Authorization"] = f"Bearer {em_token}"

                    logger.info(
                        "EM publish payload for template=%s: %s",
                        template_id,
                        em_payload,
                    )
                    response = requests.post(
                        f"{settings.em_api_cognee_url}/v1/templates/publish",
                        json=em_payload,
                        headers=headers,
                        timeout=30,
                    )
                    if not response.ok:
                        logger.error(
                            "EM publish failed for template=%s status=%s body=%s",
                            template_id,
                            response.status_code,
                            response.text,
                        )
                    response.raise_for_status()

                    # Extract response data
                    em_response = response.json()
                    returned_em_id = em_response.get("em_template_id")
                    stream_url = em_response.get("stream_url")
                    returned_em_version = em_response.get("version")
                    logger.info(
                        "EM publish version=%s for template=%s",
                        returned_em_version,
                        template_id,
                    )

                    # Update em_template_id and em_version_no on publish
                    if returned_em_id and not em_template_id:
                        with Session(engine) as session:
                            tmpl_to_update = session.get(JourneyTemplate, template_id)
                            if tmpl_to_update:
                                tmpl_to_update.em_template_id = returned_em_id
                                if returned_em_version is not None:
                                    tmpl_to_update.em_version_no = returned_em_version
                                session.add(tmpl_to_update)
                                session.commit()
                    elif returned_em_version is not None:
                        with Session(engine) as session:
                            tmpl_to_update = session.get(JourneyTemplate, template_id)
                            if tmpl_to_update:
                                tmpl_to_update.em_version_no = returned_em_version
                                session.add(tmpl_to_update)
                                session.commit()

                    logger.info(
                        "EM template published: template=%s em_template_id=%s",
                        template_id,
                        returned_em_id or em_template_id,
                    )
                    logger.info("stream_url=%s", stream_url)

                    # Stream SSE status in background thread (non-blocking) if stream_url provided
                    if stream_url:
                        normalized_stream_url = stream_url
                        if isinstance(stream_url, str) and stream_url.startswith("/"):
                            normalized_stream_url = urljoin(
                                f"{settings.em_api_cognee_url.rstrip('/').removesuffix('/api')}/",
                                stream_url.lstrip("/")
                            )
                        logger.info(
                            "Starting EM indexing stream: template=%s stream_url=%s",
                            template_id,
                            normalized_stream_url,
                        )
                        stream_thread = threading.Thread(
                            target=_stream_em_indexing_status,
                            args=(normalized_stream_url, template_id, em_token),
                            daemon=True,
                        )
                        stream_thread.start()
                else:
                    logger.info(
                        "EM API not configured (em_api_cognee_url missing). "
                        "Skipping EM sync for template=%s",
                        template_id,
                    )
            except requests.RequestException as e:
                logger.exception(
                    "Failed to sync template %s to EM: %s", template_id, e
                )
            except Exception as e:
                logger.exception(
                    "Unexpected error during EM sync for template %s: %s", template_id, e
                )

        # --- EM sync (non-fatal) — disable template in Enterprise Memory ---
        if new_status == "disabled" and prev_status in ("pending_removal", "published"):
            # For private templates, EM may not have returned/persisted em_template_id
            # if publish timed out. Fall back to template_id to still attempt disable.
            em_target_id = em_template_id or (
                template_id if template_visibility == "private" else None
            )
            if em_target_id and settings.em_api_url:
                try:
                    em_disable_token: str | None = None
                    if access_token and settings.keycloak_client_secret:
                        try:
                            token_endpoint = (
                                f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}"
                                "/protocol/openid-connect/token"
                            )
                            obo_resp = requests.post(
                                token_endpoint,
                                headers={"Content-Type": "application/x-www-form-urlencoded"},
                                data={
                                    "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
                                    "client_id": settings.keycloak_client_id,
                                    "client_secret": settings.keycloak_client_secret,
                                    "subject_token": access_token,
                                    "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
                                    "scope": "openid roles",
                                    "audience": settings.em_audience or "enterprise-memory-backend-core",
                                },
                                timeout=15,
                            )
                            if obo_resp.ok:
                                em_disable_token = obo_resp.json().get("access_token")
                            else:
                                logger.warning(
                                    "OBO token exchange for EM disable failed: %s %s",
                                    obo_resp.status_code,
                                    obo_resp.text,
                                )
                        except Exception:
                            logger.exception(
                                "OBO token exchange error for EM disable template=%s", template_id
                            )

                    em_disable_headers = {}
                    if em_disable_token:
                        em_disable_headers["Authorization"] = f"Bearer {em_disable_token}"

                    em_disable_response = requests.patch(
                        f"{settings.em_api_cognee_url}/v1/templates/{em_target_id}/disable",
                        headers=em_disable_headers,
                        timeout=30,
                    )
                    if not em_disable_response.ok:
                        logger.error(
                            "EM disable failed for template=%s em_target_id=%s status=%s body=%s",
                            template_id,
                            em_target_id,
                            em_disable_response.status_code,
                            em_disable_response.text,
                        )
                    else:
                        logger.info(
                            "EM template disabled: template=%s em_target_id=%s",
                            template_id,
                            em_target_id,
                        )
                except requests.RequestException as e:
                    logger.exception(
                        "Failed to call EM disable for template %s: %s", template_id, e
                    )
                except Exception as e:
                    logger.exception(
                        "Unexpected error during EM disable for template %s: %s", template_id, e
                    )
            else:
                logger.info(
                    "Skipping EM disable for template=%s: em_template_id=%s em_api_url=%s",
                    template_id,
                    em_template_id,
                    bool(settings.em_api_url),
                )

        # --- EM sync (non-fatal) — re-enable template in Enterprise Memory ---
        if new_status == "published" and prev_status == "disabled":
            # Private template fallback mirrors disable behavior.
            em_target_id = em_template_id or (
                template_id if template_visibility == "private" else None
            )
            if em_target_id and settings.em_api_url:
                try:
                    em_enable_token: str | None = None
                    if access_token and settings.keycloak_client_secret:
                        try:
                            token_endpoint = (
                                f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}"
                                "/protocol/openid-connect/token"
                            )
                            obo_resp = requests.post(
                                token_endpoint,
                                headers={"Content-Type": "application/x-www-form-urlencoded"},
                                data={
                                    "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
                                    "client_id": settings.keycloak_client_id,
                                    "client_secret": settings.keycloak_client_secret,
                                    "subject_token": access_token,
                                    "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
                                    "scope": "openid roles",
                                    "audience": settings.em_audience or "enterprise-memory-backend-core",
                                },
                                timeout=15,
                            )
                            if obo_resp.ok:
                                em_enable_token = obo_resp.json().get("access_token")
                            else:
                                logger.warning(
                                    "OBO token exchange for EM enable failed: %s %s",
                                    obo_resp.status_code,
                                    obo_resp.text,
                                )
                        except Exception:
                            logger.exception(
                                "OBO token exchange error for EM enable template=%s", template_id
                            )

                    em_enable_headers = {}
                    if em_enable_token:
                        em_enable_headers["Authorization"] = f"Bearer {em_enable_token}"

                    em_enable_response = requests.patch(
                        f"{settings.em_api_cognee_url}/v1/templates/{em_target_id}/disable",
                        headers=em_enable_headers,
                        timeout=30,
                    )
                    if not em_enable_response.ok:
                        logger.error(
                            "EM re-enabled failed for template=%s em_target_id=%s status=%s body=%s",
                            template_id,
                            em_target_id,
                            em_enable_response.status_code,
                            em_enable_response.text,
                        )
                    else:
                        logger.info(
                            "EM template re-enabled: template=%s em_target_id=%s",
                            template_id,
                            em_target_id,
                        )
                except requests.RequestException as e:
                    logger.exception(
                        "Failed to call EM re-enabled for template %s: %s", template_id, e
                    )
                except Exception as e:
                    logger.exception(
                        "Unexpected error during EM re-enabled for template %s: %s", template_id, e
                    )
            else:
                logger.info(
                    "Skipping EM re-enabled for template=%s: em_template_id=%s em_api_url=%s",
                    template_id,
                    em_template_id,
                    bool(settings.em_api_url),
                )

        # --- Notify creator (non-fatal) ---
        if creator_id:
            try:
                if new_status == "published" and prev_status == "pending_approval":
                    from app.helpers.notification_helper import fire_template_approved
                    fire_template_approved(
                        tenant_id=tenant_id,
                        template_id=template_id,
                        template_name=template_name,
                        creator_id=creator_id,
                        approver_id=approver_id,
                        approver_name=approver_name,
                        access_token=access_token,
                    )
                elif new_status == "published" and prev_status == "disabled":
                    from app.helpers.notification_helper import fire_template_reenabled
                    fire_template_reenabled(
                        tenant_id=tenant_id,
                        template_id=template_id,
                        template_name=template_name,
                        creator_id=creator_id,
                        approver_id=approver_id,
                        approver_name=approver_name,
                        access_token=access_token,
                    )
                elif new_status == "disabled":
                    from app.helpers.notification_helper import fire_template_disabled
                    fire_template_disabled(
                        tenant_id=tenant_id,
                        template_id=template_id,
                        template_name=template_name,
                        creator_id=creator_id,
                        approver_id=approver_id,
                        approver_name=approver_name,
                        reason=comment or "",
                        access_token=access_token,
                    )
            except Exception:
                logger.exception(
                    "Failed to send notification for template %s (prev=%s, new=%s)",
                    template_id, prev_status, new_status,
                )

        return {
            "template_id": template_id,
            "status": new_status,
            "approved_journey_version_id": str(approved_jv_id) if approved_jv_id else None,
            "pending_journey_version_id": None,
            **({"approver_comments": comment} if comment else {}),
        }

    except (NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error(
            "Error approving template %s: %s", template_id, e, exc_info=True
        )
        raise DatabaseError(
            message="Failed to approve template", details=str(e)
        ) from e


def deny_template(
    *,
    template_id: str,
    approver_id: str,
    approver_name: str,
    comment: str,
    tenant_id: str,
    access_token: str | None = None,
) -> dict:
    """Admin denies a pending template request.

    Status transitions:
      pending_approval → rejected    (approver rejects initial submission)
      pending_removal  → published   (approver rejects removal request; template stays live)
    """
    _DENIABLE_STATUSES = {"pending_approval", "pending_removal"}

    try:
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)

            # --- Guard: must be the assigned approver ---
            if tmpl.approver_id and tmpl.approver_id != approver_id:
                raise ValidationError(
                    message="Only the assigned approver can deny this template",
                    details={},
                )

            if tmpl.status not in _DENIABLE_STATUSES:
                raise ValidationError(
                    message=(
                        f"Cannot deny template: current status is '{tmpl.status}'. "
                        f"Allowed statuses: {sorted(_DENIABLE_STATUSES)}"
                    ),
                    details={"current_status": tmpl.status},
                )

            prev_status = tmpl.status

            if tmpl.status == "pending_approval":
                _delete_pending_template_version(session, tmpl)
                tmpl.status = "rejected"
            elif tmpl.status == "pending_removal":
                tmpl.status = "published"

            tmpl.approver_comments = comment

            creator_id = tmpl.creator_id
            template_name = tmpl.template_name
            new_status = tmpl.status
            approved_jv_id = tmpl.approved_journey_version_id

            session.add(tmpl)
            session.commit()
            session.refresh(tmpl)

        # --- Close worklist task (non-fatal) ---
        try:
            from app.services.worklist_service import close_template_approval_task

            close_template_approval_task(
                tenant_id=tenant_id,
                template_id=template_id,
                approver_id=approver_id,
                task_category=(
                    "template_removal"
                    if prev_status == "pending_removal"
                    else "template_approval"
                ),
            )
        except Exception:
            logger.exception(
                "Failed to close worklist task on denial for template %s", template_id
            )

        # --- Notify creator (non-fatal) ---
        if creator_id:
            try:
                if prev_status == "pending_approval":
                    from app.helpers.notification_helper import fire_template_rejected
                    fire_template_rejected(
                        tenant_id=tenant_id,
                        template_id=template_id,
                        template_name=template_name,
                        creator_id=creator_id,
                        approver_id=approver_id,
                        approver_name=approver_name,
                        comment=comment,
                        access_token=access_token,
                    )
                else:
                    from app.helpers.notification_helper import fire_template_removal_denied
                    fire_template_removal_denied(
                        tenant_id=tenant_id,
                        template_id=template_id,
                        template_name=template_name,
                        creator_id=creator_id,
                        approver_id=approver_id,
                        approver_name=approver_name,
                        comment=comment,
                        access_token=access_token,
                    )
            except Exception:
                logger.exception(
                    "Failed to send denial notification for template %s", template_id
                )

        return {
            "template_id": template_id,
            "status": new_status,
            "approved_journey_version_id": str(approved_jv_id) if approved_jv_id else None,
            "pending_journey_version_id": None,
        }

    except (NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error(
            "Error denying template %s: %s", template_id, e, exc_info=True
        )
        raise DatabaseError(
            message="Failed to deny template", details=str(e)
        ) from e


def disable_template(
    *,
    template_id: str,
    approver_id: str,
    approver_name: str,
    reason: str,
    tenant_id: str,
    access_token: str | None = None,
) -> dict:
    """Admin disables a template that is pending removal (status: pending_removal).

    Sets status = 'disabled', stores mandatory reason as approver_comments,
    soft-deletes any open worklist tasks, and notifies the creator.
    """
    try:
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)

            # --- Guard: must be in pending_removal state ---
            if tmpl.status != "pending_removal":
                raise ValidationError(
                    message=(
                        f"Template cannot be disabled: current status is '{tmpl.status}'. "
                        "Creator must first request removal (status: pending_removal)."
                    ),
                    details={"current_status": tmpl.status},
                )

            tmpl.status = "disabled"
            tmpl.approver_comments = reason
            _set_template_backing_journey_active_version(session, tmpl, None)

            creator_id = tmpl.creator_id
            template_name = tmpl.template_name
            approved_journey_version_id = tmpl.approved_journey_version_id

            session.add(tmpl)
            session.commit()
            session.refresh(tmpl)

        # --- Close worklist task (non-fatal) ---
        try:
            from app.services.worklist_service import close_template_approval_task

            close_template_approval_task(
                tenant_id=tenant_id,
                template_id=template_id,
                approver_id=approver_id,
                task_category="template_removal",
            )
        except Exception:
            logger.exception(
                "Failed to close worklist task on disable for template %s", template_id
            )

        # --- Notify creator (non-fatal) ---
        if creator_id:
            try:
                from app.helpers.notification_helper import fire_template_disabled

                fire_template_disabled(
                    tenant_id=tenant_id,
                    template_id=template_id,
                    template_name=template_name,
                    creator_id=creator_id,
                    approver_id=approver_id,
                    approver_name=approver_name,
                    reason=reason,
                    access_token=access_token,
                )
            except Exception:
                logger.exception(
                    "Failed to send disable notification for template %s", template_id
                )

        return {
            "template_id": template_id,
            "status": "disabled",
            "approver_comments": reason,
            "approved_journey_version_id": (
                str(approved_journey_version_id)
                if approved_journey_version_id is not None
                else None
            ),
            "pending_journey_version_id": None,
        }

    except (NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error(
            "Error disabling template %s: %s", template_id, e, exc_info=True
        )
        raise DatabaseError(
            message="Failed to disable template", details=str(e)
        ) from e


def request_removal(
    *,
    template_id: str,
    caller_id: str,
    caller_name: str,
    tenant_id: str,
    comment: str | None = None,
    access_token: str | None = None,
) -> dict:
    """Creator requests disable/removal of a published template.

    Only the template creator can call this.

    Idempotency behavior:
    - If status is already ``pending_removal`` or ``disabled``, return current status.
        - Otherwise, template must be in ``published`` and transitions are:
            - private -> ``disabled``
            - non-private -> ``pending_removal``

    Creates a worklist task for the approver and notifies them.
    """
    try:
        with Session(engine) as session:
            tmpl = _get_template_for_admin_action(session, template_id)

            if tmpl.creator_id and tmpl.creator_id != caller_id:
                raise ValidationError(
                    message="Only the template creator can request removal",
                    details={},
                )

            try:
                next_status = resolve_request_removal_status(
                    current_status=tmpl.status,
                    visibility=tmpl.visibility,
                )
            except ValueError:
                raise ValidationError(
                    message=(
                        f"Cannot request removal: template status is '{tmpl.status}'. "
                        "Must be 'published'."
                    ),
                    details={"current_status": tmpl.status},
                )

            if tmpl.status == next_status:
                return {"template_id": template_id, "status": tmpl.status}

            prev_status = tmpl.status
            tmpl.status = next_status
            tmpl.creator_comments = comment or None
            if next_status == "disabled":
                _set_template_backing_journey_active_version(session, tmpl, None)
            session.add(tmpl)
            session.commit()
            session.refresh(tmpl)

            resolved_approver_id = tmpl.approver_id
            template_name = tmpl.template_name
            new_journey_id = tmpl.new_journey_id
            result_status = tmpl.status
            em_template_id = tmpl.em_template_id

    except (NotFoundError, ValidationError):
        raise
    except Exception as e:
        logger.error(
            "Error requesting removal for template %s: %s", template_id, e, exc_info=True
        )
        raise DatabaseError(
            message="Failed to request template removal", details=str(e)
        ) from e

    if result_status != "pending_removal":
        # Private templates transition directly to disabled. Mirror the existing
        # non-fatal EM disable call used in admin approve/disable flow.
        if result_status == "disabled":
            em_target_id = em_template_id or template_id
            if em_target_id and settings.em_api_url:
                try:
                    em_disable_token: str | None = None
                    if access_token and settings.keycloak_client_secret:
                        try:
                            token_endpoint = (
                                f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}"
                                "/protocol/openid-connect/token"
                            )
                            obo_resp = requests.post(
                                token_endpoint,
                                headers={"Content-Type": "application/x-www-form-urlencoded"},
                                data={
                                    "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
                                    "client_id": settings.keycloak_client_id,
                                    "client_secret": settings.keycloak_client_secret,
                                    "subject_token": access_token,
                                    "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
                                    "scope": "openid roles",
                                    "audience": settings.em_audience or "enterprise-memory-backend-core",
                                },
                                timeout=15,
                            )
                            if obo_resp.ok:
                                em_disable_token = obo_resp.json().get("access_token")
                            else:
                                logger.warning(
                                    "OBO token exchange for private disable EM sync failed: %s %s",
                                    obo_resp.status_code,
                                    obo_resp.text,
                                )
                        except Exception:
                            logger.exception(
                                "OBO token exchange error for private disable EM sync template=%s",
                                template_id,
                            )

                    em_disable_headers = {}
                    if em_disable_token:
                        em_disable_headers["Authorization"] = f"Bearer {em_disable_token}"

                    em_disable_response = requests.patch(
                        f"{settings.em_api_cognee_url}/v1/templates/{em_target_id}/disable",
                        headers=em_disable_headers,
                        timeout=30,
                    )
                    if not em_disable_response.ok:
                        logger.error(
                            "EM disable failed for private template=%s em_target_id=%s status=%s body=%s",
                            template_id,
                            em_target_id,
                            em_disable_response.status_code,
                            em_disable_response.text,
                        )
                    else:
                        logger.info(
                            "EM private template disabled: template=%s em_target_id=%s",
                            template_id,
                            em_target_id,
                        )
                except requests.RequestException as e:
                    logger.exception(
                        "Failed to call EM disable for private template %s: %s",
                        template_id,
                        e,
                    )
                except Exception as e:
                    logger.exception(
                        "Unexpected error during EM disable for private template %s: %s",
                        template_id,
                        e,
                    )
            else:
                logger.info(
                    "Skipping EM disable for private template=%s: em_template_id=%s em_api_url=%s",
                    template_id,
                    em_template_id,
                    bool(settings.em_api_url),
                )

        return {"template_id": template_id, "status": result_status}

    # --- Worklist task for approver (non-fatal) ---
    worklist_task_id: str | None = None
    if resolved_approver_id:
        try:
            from app.services.worklist_service import create_template_approval_worklist_task

            worklist_task = create_template_approval_worklist_task(
                tenant_id=tenant_id,
                template_id=template_id,
                template_name=template_name,
                approver_id=resolved_approver_id,
                journey_id=str(new_journey_id) if new_journey_id else "",
                project_id="",
                project_name=template_name,
                task_category="template_removal",
                message=(
                    f"{caller_name or caller_id} requested removal of this template "
                    "from the public library."
                ),
            )
            worklist_task_id = str(worklist_task.task_id)
        except Exception:
            logger.exception(
                "Failed to create worklist task for removal request on template %s", template_id
            )

        # --- Notify approver (non-fatal) ---
        try:
            from app.helpers.notification_helper import fire_template_removal_requested

            fire_template_removal_requested(
                tenant_id=tenant_id,
                template_id=template_id,
                template_name=template_name,
                approver_id=resolved_approver_id,
                creator_id=caller_id,
                creator_name=caller_name or caller_id,
                task_id=worklist_task_id or "",
                access_token=access_token,
            )
        except Exception:
            logger.exception(
                "Failed to send removal request notification for template %s", template_id
            )

    # --- Notify creator (confirmation) (non-fatal) — AC7 ---
    try:
        from app.helpers.notification_helper import fire_template_removal_submitted

        fire_template_removal_submitted(
            tenant_id=tenant_id,
            template_id=template_id,
            template_name=template_name,
            creator_id=caller_id,
            access_token=access_token,
        )
    except Exception:
        logger.exception(
            "Failed to send removal submitted confirmation for template %s", template_id
        )

    return {"template_id": template_id, "status": "pending_removal"}


def get_chat_session_type_for_journey(
    *,
    journey_id: str,
    user_id: str,
    tenant_id: str,
) -> tuple[str | None, str | None]:
    """Return a user's tenant-scoped chat for a given journey.

    Returns (None, None) when no session exists for this user + journey.
    """
    try:
        journey_uuid = UUID(journey_id)
        with Session(engine) as session:
            row = session.exec(
                select(ChatSession.type, ChatSession.chat_id)
                .join(
                    JourneyChatSession,
                    JourneyChatSession.chat_id == ChatSession.chat_id,
                )
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.user_id == user_id)
                .where(JourneyChatSession.tenant_id == tenant_id)
                .where(ChatSession.tenant_id == tenant_id)
                .order_by(desc(JourneyChatSession.created_at))
                .limit(1)
            ).first()
            if row is None:
                return (None, None)
            session_type, chat_id = row
            return (session_type, str(chat_id) if chat_id else None)
    except Exception as e:
        logger.error(
            "Error fetching chat session type for journey %s user %s: %s",
            journey_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch chat session type", details=str(e)
        ) from e


def update_journey_status(
    journey_id: str,
    tenant_id: str,
    user_id: str,
    new_status: JourneyStatus,
) -> dict:
    """Update the status of a Journey."""
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            _get_journey_link_and_chat_session(
                session, journey_uuid, tenant_id, user_id
            )

            journey_statement = (
                select(Journey)
                .where(Journey.journey_id == journey_uuid)
                .where(Journey.tenant_id == tenant_id)
                .with_for_update()
            )
            journey_result = session.exec(journey_statement)
            journey = journey_result.first()

            if not journey:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )
            journey.status = new_status
            session.add(journey)
            session.commit()
            session.refresh(journey)
            return {
                "journey_id": str(journey.journey_id),
                "status": str(journey.status),
            }
    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error updating status for journey %s (tenant=%s, user=%s): %s",
            journey_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update journey status", details=str(e)
        ) from e


# ServiceNow / external_ref helpers --------------------------------------------

ITSM_TEMPLATE_TITLE = "ITSM Remediation"


def find_latest_journeys_for_incidents(
    tenant_id: str,
    incident_ids: list[str],
) -> dict[str, dict]:
    """Return {incident_id: {journey_id, status, chat_id, created_by,
    created_by_first_name, created_by_last_name}} for the latest
    non-ARCHIVED ServiceNow-sourced journey per incident.
    """
    if not incident_ids:
        return {}

    try:
        with Session(engine) as session:
            stmt = (
                select(
                    Journey.external_ref["incident_id"].astext.label("incident_id"),
                    Journey.journey_id,
                    Journey.status,
                    JourneyChatSession.chat_id,
                    Journey.created_at,
                    JourneyChatSession.user_id.label("created_by"),
                    User.given_name.label("created_by_first_name"),
                    User.family_name.label("created_by_last_name"),
                )
                .outerjoin(
                    JourneyChatSession,
                    JourneyChatSession.journey_id == Journey.journey_id,
                )
                .outerjoin(
                    User,
                    (User.user_id == JourneyChatSession.user_id)
                    & (User.tenant_id == tenant_id),
                )
                .where(Journey.tenant_id == tenant_id)
                .where(Journey.status != "ARCHIVED")
                .where(Journey.external_ref["source"].astext == EXTERNAL_REF_SOURCE_SERVICENOW)
                .where(Journey.external_ref["incident_id"].astext.in_(incident_ids))
                .order_by(desc(Journey.created_at))
            )
            rows = session.exec(stmt).all()

            out: dict[str, dict] = {}
            for (
                incident_id,
                journey_id,
                status,
                chat_id,
                _created_at,
                created_by,
                created_by_first_name,
                created_by_last_name,
            ) in rows:
                if incident_id in out:
                    continue
                out[incident_id] = {
                    "journey_id": str(journey_id),
                    "status": status,
                    "chat_id": str(chat_id) if chat_id else None,
                    "created_by": created_by,
                    "created_by_first_name": created_by_first_name,
                    "created_by_last_name": created_by_last_name,
                }
            return out
    except Exception as e:
        logger.error(
            "find_latest_journeys_for_incidents failed for tenant=%s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        return {}


_ITSM_TEMPLATE_PROMPT = (
    "Remediate ServiceNow incident {{incident_id}} by following "
    "the standard ITSM 7-step remediation plan."
)


def get_or_seed_itsm_template() -> dict:
    """Return the latest ITSM JourneyTemplate, creating or updating it so that
    ``execution_payload`` always reflects ``_ITSM_DEFAULT_EXECUTION_PAYLOAD``.
    """
    with Session(engine) as session:
        stmt = (
            select(JourneyTemplate)
            .where(JourneyTemplate.template_type == "itsm")
            .order_by(desc(JourneyTemplate.created_at))
        )
        template = session.exec(stmt).first()

        if template is None:
            template = JourneyTemplate(
                template_name=ITSM_TEMPLATE_TITLE,
                template_description=_ITSM_TEMPLATE_PROMPT,
                mode="itsm",
                flow_json={"steps": []},
                execution_payload=_ITSM_DEFAULT_EXECUTION_PAYLOAD,
                role=[],
                buyer_persona=[],
                industry=[],
                template_type="itsm",
                created_at=datetime.now(timezone.utc),
            )
            session.add(template)
            session.commit()
            session.refresh(template)
            logger.info("Seeded default ITSM journey template %s", template.template_id)
        else:
            # Always sync execution_payload so restarts pick up template changes.
            template.execution_payload = _ITSM_DEFAULT_EXECUTION_PAYLOAD
            template.template_description = _ITSM_TEMPLATE_PROMPT
            template.mode = "itsm"
            session.add(template)
            session.commit()
            session.refresh(template)

        return {
            "template_id": str(template.template_id),
            "template_name": template.template_name,
            "template_description": template.template_description,
            "mode": template.mode,
            "template_type": template.template_type,
            "flow_json": template.flow_json or {"steps": []},
            "execution_payload": template.execution_payload or {},
        }


def render_itsm_execution_payload(
    template_payload: dict,
    incident_id: str,
    github_url: str = "",
    github_branch: str = "",
) -> dict:
    """Replace {{incident_id}}, {{github_url}}, {{github_branch}} placeholders."""
    rendered = json.dumps(template_payload, ensure_ascii=False)
    rendered = rendered.replace("{{incident_id}}", incident_id)
    rendered = rendered.replace("{{github_url}}", github_url)
    rendered = rendered.replace("{{github_branch}}", github_branch)
    try:
        return json.loads(rendered)
    except json.JSONDecodeError:
        logger.warning("render_itsm_execution_payload: substitution broke JSON; returning raw template")
        return template_payload


# Per-step execution audit -----------------------------------------------------

_VALID_STEP_EXECUTION_STATUSES = {
    "pending",
    "started",
    "completed",
    "failed",
    "skipped",
    "hitl_awaiting",
    "hitl_submitted",
}


def _deep_merge(base: dict, patch: dict) -> dict:
    """Recursive merge: scalars/lists in patch overwrite, dicts merge in-place."""
    out = dict(base or {})
    for key, value in (patch or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = _deep_merge(out[key], value)
        else:
            out[key] = value
    return out


def record_step_execution(
    journey_id: UUID,
    step_uuid: UUID,
    status: str,
    started_at: datetime | None = None,
    ended_at: datetime | None = None,
    metadata_patch: dict | None = None,
) -> UUID | None:
    """Upsert one journey_step_execution row per (journey_id, step_uuid).

    `metadata_patch` is deep-merged into the existing `step_metadata` so prior
    event context (e.g. `_hitl` block) survives subsequent status transitions.
    Returns the row id, or None when the input is invalid.
    """
    if status not in _VALID_STEP_EXECUTION_STATUSES:
        logger.warning("record_step_execution: invalid status %s; ignoring", status)
        return None

    now = datetime.now(timezone.utc)
    try:
        with Session(engine) as session:
            existing = session.exec(
                select(JourneyStepExecution)
                .where(JourneyStepExecution.journey_id == journey_id)
                .where(JourneyStepExecution.step_id == step_uuid)
            ).first()

            if existing is None:
                row = JourneyStepExecution(
                    journey_id=journey_id,
                    step_id=step_uuid,
                    status=status,
                    execution_started_at=started_at,
                    execution_ended_at=ended_at,
                    step_metadata=metadata_patch or None,
                    updated_at=now,
                )
                session.add(row)
                session.commit()
                session.refresh(row)
                return row.id

            existing.status = status
            if started_at is not None and existing.execution_started_at is None:
                existing.execution_started_at = started_at
            if ended_at is not None:
                existing.execution_ended_at = ended_at
            if metadata_patch:
                existing.step_metadata = _deep_merge(existing.step_metadata or {}, metadata_patch)
            existing.updated_at = now
            session.add(existing)
            session.commit()
            return existing.id
    except Exception as e:
        logger.error(
            "record_step_execution failed for journey=%s step=%s: %s",
            journey_id, step_uuid, e, exc_info=True,
        )
        return None


def record_hitl_response_by_request_id(
    request_id: str,
    response_payload: dict,
) -> UUID | None:
    """Find the journey_step_execution row whose step_metadata._hitl.request_id
    matches `request_id` and merge the submitted response into its `_hitl` block.
    Returns the row id, or None when no matching row exists.
    """
    if not request_id:
        return None
    try:
        with Session(engine) as session:
            stmt = select(JourneyStepExecution).where(
                JourneyStepExecution.step_metadata["_hitl"]["request_id"].astext == request_id
            )
            row = session.exec(stmt).first()
            if row is None:
                logger.info("record_hitl_response_by_request_id: no row for request_id=%s", request_id)
                return None
            now = datetime.now(timezone.utc)
            patch = {
                "_hitl": {
                    "state": "submitted",
                    "response": response_payload,
                    "responded": True,
                    "responded_at": now.isoformat(),
                }
            }
            row.status = "hitl_submitted"
            row.step_metadata = _deep_merge(row.step_metadata or {}, patch)
            row.updated_at = now
            session.add(row)
            session.commit()
            return row.id
    except Exception as e:
        logger.error(
            "record_hitl_response_by_request_id failed for request_id=%s: %s",
            request_id, e, exc_info=True,
        )
        return None


_ITSM_DEFAULT_EXECUTION_PAYLOAD: dict = {
    "strategy": "single-shot-llm-matching",
    "model": "bedrock-claude-sonnet-4-5",
    "matches": [
        {
            "phase": "Phase 1: Ticket Discovery",
            "phase_description": "Retrieve the ITSM incident details and full prior history from ServiceNow in a single consolidated fetch.",
            "sub_phase": "ITSM Lookup & History",
            "sub_phase_description": "Query ServiceNow for incident metadata, priority, affected systems, work notes, and prior comments together.",
            "stepNumber": "Step: 1",
            "step_name": "Collect Ticket Details & History",
            "step_description": "Fetch the ITSM incident details and the full work notes, comments, and resolution history from ServiceNow in a single consolidated call. Produce a structured incident summary with impact, affected components, and a timeline of prior actions and partial fixes. Context: incident={{incident_id}}. Repository: {{github_url}} | Branch: {{github_branch}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.95,
            "secondaryAgents": [
                {"agentId": "analyst-003", "score": 0.68},
                {"agentId": "master-005", "score": 0.52},
                {"agentId": "engineer-004", "score": 0.45},
            ],
        },
        {
            "phase": "Phase 2: Fix Identification",
            "phase_description": "Identify the fix approach by analysing similar prior tickets and the affected repository.",
            "sub_phase": "Fix Analysis",
            "sub_phase_description": "Synthesize fix patterns from similar resolved tickets and map them to affected code areas.",
            "stepNumber": "Step: 2",
            "step_name": "Identify Fix Patterns",
            "step_description": "Analyze resolutions from similar prior tickets to identify recurring fix patterns and approaches. Produce a fix strategy document mapping resolution patterns to the affected code areas. Context: incident={{incident_id}}. Repository: {{github_url}} | Branch: {{github_branch}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.93,
            "secondaryAgents": [
                {"agentId": "engineer-004", "score": 0.72},
                {"agentId": "analyst-003", "score": 0.58},
                {"agentId": "engineer-006", "score": 0.54},
            ],
        },
        {
            "phase": "Phase 2: Fix Identification",
            "phase_description": "Identify the fix approach by analysing similar prior tickets and the affected repository.",
            "sub_phase": "Plan Generation",
            "sub_phase_description": "Inspect the GitHub repository at the supplied URL and branch and produce a detailed fix plan with file-level changes.",
            "stepNumber": "Step: 3",
            "step_name": "Analyze Repository & Generate Fix Plan",
            "step_description": "Fetch the GitHub repository at the supplied URL and branch and analyze the relevant source files. Produce a detailed fix plan specifying exact file changes, risk assessment, and rollback strategy. Context: incident={{incident_id}}. Repository: {{github_url}} | Branch: {{github_branch}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.96,
            "secondaryAgents": [
                {"agentId": "reverseeng-013", "score": 0.85},
                {"agentId": "engineer-004", "score": 0.78},
                {"agentId": "codebuilder-009", "score": 0.65},
            ],
        },
        {
            "phase": "Phase 3: Fix Approval",
            "phase_description": "Present the proposed fix plan and obtain explicit user confirmation before any code change.",
            "sub_phase": "User Approval",
            "sub_phase_description": "Present the fix plan to the user and obtain explicit confirmation before executing code changes.",
            "stepNumber": "Step: 4",
            "step_name": "Confirm Fix Execution",
            "step_description": "Present the fix plan summary to the user and request explicit approval to proceed. Produce a confirmation gate ensuring no code changes occur without user consent. Context: incident={{incident_id}}. Repository: {{github_url}} | Branch: {{github_branch}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.88,
            "secondaryAgents": [
                {"agentId": "master-005", "score": 0.75},
                {"agentId": "analyst-003", "score": 0.70},
                {"agentId": "engineer-006", "score": 0.62},
            ],
        },
        {
            "phase": "Phase 4: Fix Deployment",
            "phase_description": "Apply the approved fix on a feature branch via pull request and resolve the ITSM ticket.",
            "sub_phase": "Code Change",
            "sub_phase_description": "Create a feature branch, apply code modifications, commit changes, and open a pull request.",
            "stepNumber": "Step: 5",
            "step_name": "Implement Fix",
            "step_description": "Create a branch, apply the approved code changes, commit with ticket reference, and open a pull request. Produce a pull request URL with all changes ready for review and merge. Context: incident={{incident_id}}. Repository: {{github_url}} | Branch: {{github_branch}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.97,
            "secondaryAgents": [
                {"agentId": "engineer-004", "score": 0.76},
                {"agentId": "codebuilder-009", "score": 0.68},
                {"agentId": "architect-002", "score": 0.48},
            ],
        },
        {
            "phase": "Phase 4: Fix Deployment",
            "phase_description": "Apply the approved fix on a feature branch via pull request and resolve the ITSM ticket.",
            "sub_phase": "ITSM Resolution",
            "sub_phase_description": "Confirm with the user, then update the ServiceNow incident with resolution details and transition it to resolved.",
            "stepNumber": "Step: 6",
            "step_name": "Resolve Ticket",
            "step_description": "Confirm with the user and update the ServiceNow incident with resolution notes and the PR link, then transition it to resolved state. Produce a closed-loop confirmation that the incident is now resolved. Context: incident={{incident_id}}. Repository: {{github_url}} | Branch: {{github_branch}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.94,
            "secondaryAgents": [
                {"agentId": "master-005", "score": 0.72},
                {"agentId": "analyst-003", "score": 0.68},
                {"agentId": "engineer-006", "score": 0.55},
            ],
        },
        {
            "phase": "Phase 5: Closure & Reporting",
            "phase_description": "Compile a consolidated resolution summary across all prior steps for audit and stakeholder communication.",
            "sub_phase": "Final Summary",
            "sub_phase_description": "Synthesize incident, fix plan, PR, and ticket-resolution outputs into a single closure report.",
            "stepNumber": "Step: 7",
            "step_name": "Summarize Resolution",
            "step_description": "Synthesize the incident details, fix plan, pull request reference, and ServiceNow resolution into a single end-to-end resolution summary. Produce a stakeholder-ready closure report consolidating all prior step outputs for audit. Context: incident={{incident_id}}. Repository: {{github_url}} | Branch: {{github_branch}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.90,
            "secondaryAgents": [
                {"agentId": "analyst-003", "score": 0.82},
                {"agentId": "master-005", "score": 0.76},
                {"agentId": "architect-002", "score": 0.58},
            ],
        },
    ],
}
