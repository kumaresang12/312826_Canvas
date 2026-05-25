"""Business logic for Journey operations."""
import logging
import json
from typing import Any
from uuid import UUID
from datetime import datetime, timezone

from sqlmodel import Session, select
from sqlalchemy import desc, func

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.engine import engine
from app.db.models import (
    Journey,
    JourneyDraft,
    JourneyChatSession,
    JourneyStepExecution,
    ChatSession,
    JourneyStepExecution,
    JourneyTemplate,
    JourneyVersion,
    User,
)
from app.helpers.authorization_helpers import (
    get_project_id_linked_to_journey,
    is_user_in_project_team,
)
from app.helpers.journey_helpers import append_or_create_draft
from app.helpers.servicenow_helpers import EXTERNAL_REF_SOURCE_SERVICENOW
from app.models.journey import JourneyTemplateRequest, JourneyStatus, TemplateType

logger = logging.getLogger(__name__)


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
    journey_payload["execution_started_at"] = _to_utc_iso(journey_payload.get("execution_started_at"))
    journey_payload["execution_ended_at"] = _to_utc_iso(journey_payload.get("execution_ended_at"))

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
            step_data["execution_started_at"] = _to_utc_iso(step_data.get("execution_started_at"))
            step_data["execution_ended_at"] = _to_utc_iso(step_data.get("execution_ended_at"))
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
            step_data["execution_started_at"] = _to_utc_iso(step_data.get("execution_started_at"))
            step_data["execution_ended_at"] = _to_utc_iso(step_data.get("execution_ended_at"))
            step_data["updated_at"] = _to_utc_iso(step_data.get("updated_at"))
            step_data["time_elapsed"] = _compute_time_elapsed(
                step_data.get("execution_started_at"),
                step_data.get("execution_ended_at"),
                allow_running=_is_running_step_status(step_data.get("status")),
            )

    return journey_payload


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
            owner_link.project_id
            or owner_chat.project_id
            or journey.project_id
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

    resolved_project_id = team_link.project_id or team_chat.project_id or resolved_project_id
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
                    message="Chat session not found",
                    details=f"chat_id={chat_id}"
                )
            
            # Use provided project_id or fall back to chat session's project_id
            final_project_id = UUID(project_id) if project_id else chat_session.project_id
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
            initial_execution_payload = execution_payload if execution_payload is not None else {}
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
        raise DatabaseError(
            message="Failed to create journey", details=str(e)
        ) from e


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
                step_execution.append({
                    "step_id": step_id,
                    "status": getattr(row, "status", None),
                    "execution_started_at": getattr(row, "execution_started_at", None),
                    "execution_ended_at": getattr(row, "execution_ended_at", None),
                    "updated_at": getattr(row, "updated_at", None),
                })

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
        raise DatabaseError(
            message="Failed to fetch journey", details=str(e)
        ) from e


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

            workflow_id = str(draft.ih_workflow_id).strip() if draft.ih_workflow_id else ""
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
            _, resolved_project_id, _ = _resolve_journey_draft_access_context(
                session,
                journey_uuid,
                tenant_id,
                user_id,
            )

            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(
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

            if resolved_project_id is None:
                raise NotFoundError(
                    message=f"Draft for journey {journey_id} not found",
                    resource="journey_draft",
                )

            append_or_create_draft(
                journey_id=journey_uuid,
                project_id=resolved_project_id,
                flow_json=flow_json,
                flow_metadata=flow_metadata if flow_metadata is not None else existing_flow_metadata,
            )

            session.expire_all()
            session.commit()

            refreshed_statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(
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
) -> tuple[UUID, UUID | None, dict]:
    """Return (chat_id, project_id, current_flow_json) for a journey."""
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            chat_id, project_id, _ = _resolve_journey_draft_access_context(
                session,
                journey_uuid,
                tenant_id,
                user_id,
            )

            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(
                    desc(getattr(JourneyDraft, "updated_at")),
                    desc(JourneyDraft.draft_id),
                )
            )
            result = session.exec(statement)
            draft = result.first()

            current_flow = draft.flow_json if draft and draft.flow_json else {"steps": []}

            return (
                chat_id,
                project_id,
                current_flow,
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


def create_journey_version_for_user(
    journey_id: str,
    tenant_id: str,
    user_id: str,
    draft_id: str | None = None,
) -> dict:
    """Create a JourneyVersion from a draft snapshot."""
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            _get_journey_link_and_chat_session(session, journey_uuid, tenant_id, user_id)

            journey_statement = (
                select(Journey)
                .where(Journey.journey_id == journey_uuid)
                .with_for_update()
            )
            journey_result = session.exec(journey_statement)
            if not journey_result.first():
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
                .order_by(desc(JourneyVersion.version_number))
            )
            latest_version_result = session.exec(latest_version_statement)
            latest_version = latest_version_result.first()

            next_version_number = 1 if not latest_version else latest_version.version_number + 1
            parent_version_id = latest_version.journey_version_id if latest_version else None

            created_by = None
            try:
                user_statement = select(User).where(User.user_id == user_id)
                user_result = session.exec(user_statement)
                if user_result.first():
                    created_by = user_id
            except Exception:
                created_by = None

            journey_version = JourneyVersion(
                journey_id=journey_uuid,
                draft_id=UUID(draft_id),
                version_number=next_version_number,
                snapshot_json=draft.flow_json,
                parent_version_id=parent_version_id,
                created_by=created_by,
            )

            session.add(journey_version)
            session.commit()
            session.refresh(journey_version)

            return {
                **journey_version.model_dump(mode="json"),
                "execution_payload": draft.execution_payload or {},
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
            _get_journey_link_and_chat_session(session, journey_uuid, tenant_id, user_id)

            statement = (
                select(JourneyVersion, JourneyDraft.execution_payload)
                .join(
                    JourneyDraft,
                    JourneyDraft.draft_id == JourneyVersion.draft_id,
                    isouter=True,
                )
                .where(JourneyVersion.journey_id == journey_uuid)
                .order_by(desc(JourneyVersion.version_number))
            )
            result = session.exec(statement)
            versions = result.all()

            return [
                {
                    **version.model_dump(mode="json"),
                    "execution_payload": execution_payload or {},
                }
                for version, execution_payload in versions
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
            _get_journey_link_and_chat_session(session, journey_uuid, tenant_id, user_id)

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

            version, execution_payload = version_row

            return {
                **version.model_dump(mode="json"),
                "execution_payload": execution_payload or {},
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

def create_journey_template_for_user(
    draft_id: str,
    template_title: str,
    template_prompt: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],    
    industry: list[str],
    template_type: str = "journey",
) -> dict:
    """Create a JourneyTemplate from a draft."""
    try:
        with Session(engine) as session:
            draft_uuid = UUID(draft_id)

            draft_statement = (
                select(JourneyDraft)
                .where(JourneyDraft.draft_id == draft_uuid)
            )
            draft_result = session.exec(draft_statement)
            draft = draft_result.first()

            if not draft:
                raise NotFoundError(
                    message=f"Draft {draft_id} not found",
                    resource="journey_draft",
                )

            # Fetch flow_json and execution_payload and insert details in JourneyTemplate model
            template = JourneyTemplate(
                title=template_title,
                template_prompt=template_prompt,
                mode=mode,
                flow_json=draft.flow_json,
                execution_payload=draft.execution_payload,
                role=role,
                buyer_persona=buyer_persona,
                industry=industry,
                template_type=template_type,
            )
            session.add(template)
            session.commit()
            session.refresh(template)

            return {
                "template_id": template.template_id
            }

    except NotFoundError:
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
    template_title: str,
    template_prompt: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],    
    industry: list[str],
    template_type: str = "prompt",
) -> dict:
    """Create a JourneyTemplate from a draft."""
    try:
        with Session(engine) as session:
            template, _, _ = _save_prompt_template(
                session=session,
                template_title=template_title,
                template_prompt=template_prompt,
                mode=mode,
                role=role,
                buyer_persona=buyer_persona,
                industry=industry,
                template_type=template_type,
                allow_update_if_exists=False,
            )
            session.commit()
            session.refresh(template)

            return {
                "template_id": template.template_id
            }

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


def _prompt_template_has_changes(
    existing: JourneyTemplate,
    *,
    template_title: str,
    template_prompt: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],
    industry: list[str],
    template_type: str,
) -> bool:
    return any(
        (
            existing.title != template_title,
            existing.template_prompt != template_prompt,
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
    template_title: str,
    template_prompt: str,
    mode: str,
    role: list[str],
    buyer_persona: list[dict[str, Any]],
    industry: list[str],
    template_type: str,
    allow_update_if_exists: bool,
) -> tuple[JourneyTemplate, bool, bool]:
    existing_statement = (
        select(JourneyTemplate)
        .where(JourneyTemplate.template_prompt == template_prompt)
        .where(JourneyTemplate.template_type == template_type)
    )
    existing_result = session.exec(existing_statement)
    existing = existing_result.first()

    if existing:
        if allow_update_if_exists and _prompt_template_has_changes(
            existing,
            template_title=template_title,
            template_prompt=template_prompt,
            mode=mode,
            role=role,
            buyer_persona=buyer_persona,
            industry=industry,
            template_type=template_type,
        ):
            existing.title = template_title
            existing.template_prompt = template_prompt
            existing.mode = mode
            existing.role = role
            existing.buyer_persona = buyer_persona
            existing.industry = industry
            existing.template_type = template_type
            session.add(existing)
            return existing, False, True

        return existing, False, False

    template = JourneyTemplate(
        title=template_title,
        template_prompt=template_prompt,
        mode=mode,
        role=role,
        buyer_persona=buyer_persona,
        industry=industry,
        template_type=template_type,
    )
    session.add(template)
    return template, True, False


def seed_prompt_templates_from_json_content(
    json_content: str,
    source_name: str,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Insert prompt templates from uploaded JSON content."""

    try:
        payload = json.loads(json_content)
    except Exception as e:
        raise DatabaseError(
            message="Failed to load prompt template seed data",
            details=str(e),
        ) from e

    if not isinstance(payload, list):
        raise DatabaseError(
            message="Prompt template seed data must be a JSON array",
            details=f"source={source_name}",
        )

    inserted = 0
    skipped = 0
    skipped_objects: list[dict[str, Any]] = []
    valid_records: list[tuple[int, dict[str, Any], JourneyTemplateRequest]] = []

    try:
        for index, item in enumerate(payload):
            if not isinstance(item, dict):
                skipped += 1
                skipped_objects.append(
                    {
                        "index": index,
                        "object": item,
                        "reason": "Record is not a JSON object",
                    }
                )
                continue

            try:
                validated = JourneyTemplateRequest.model_validate(item)
            except Exception as e:
                skipped += 1
                skipped_objects.append(
                    {
                        "index": index,
                        "object": item,
                        "reason": f"Schema validation failed: {e}",
                    }
                )
                continue

            if validated.template_type != TemplateType.PROMPT:
                skipped += 1
                skipped_objects.append(
                    {
                        "index": index,
                        "object": item,
                        "reason": "template_type must be 'prompt'",
                    }
                )
                continue

            valid_records.append((index, item, validated))

        with Session(engine) as session:
            for index, item, validated in valid_records:
                try:
                    template = JourneyTemplate(
                        title=validated.template_title,
                        template_prompt=validated.template_prompt,
                        mode=validated.mode.value,
                        role=validated.role,
                        buyer_persona=[persona.model_dump() for persona in validated.buyer_persona],
                        industry=validated.industry,
                        template_type=validated.template_type.value,
                    )
                    session.add(template)
                    inserted += 1

                except Exception as e:
                    skipped += 1
                    skipped_objects.append(
                        {
                            "index": index,
                            "object": item,
                            "reason": f"Insert failed: {e}",
                        }
                    )
                    continue

            if dry_run:
                session.rollback()
            else:
                session.commit()

    except NotFoundError:
        raise
    except DatabaseError:
        raise
    except Exception as e:
        logger.error(
            "Error seeding prompt templates from uploaded source %s: %s",
            source_name,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to seed prompt templates",
            details=str(e),
        ) from e

    no_valid_records = inserted == 0 and skipped == len(payload)

    if dry_run:
        message = "Dry run completed. No records were inserted."
    elif no_valid_records:
        message = "No valid prompt templates to insert."
    else:
        message = "Prompt templates inserted successfully."

    return {
        "source_path": source_name,
        "total": len(payload),
        "inserted": inserted,
        "skipped": skipped,
        "skipped_objects": skipped_objects,
        "dry_run": dry_run,
        "message": message,
    }


def get_journey_template_for_user(
    page: int = 1,
    page_size: int = 20,
    template_type: str | None = None,
    role: list[str] | None = None,
    industry: list[str] | None = None,
    buyer_persona_group: str | None = None,
    cxo_level: str | None = None,
    vp_level: str | None = None,
    description: str | None = None,
) -> dict:
    """Retrieve paginated JourneyTemplates with optional filtering.
    
    Args:
        page: 1-based page number (default: 1)
        page_size: Results per page (default: 20, max: 100)
        template_type: Filter by template type ('journey' or 'prompt')
        role: Filter by roles (JSONB array contains)
        industry: Filter by industries (JSONB array contains)
        buyer_persona_group: Strict same-object buyer persona group filter
        cxo_level: Strict same-object buyer persona cxo_level filter
        vp_level: Strict same-object buyer persona vp_level filter
        description: Case-insensitive substring search on template_prompt
    
    Returns:
        Paginated response dict with items, pagination metadata, and applied filters.
    
    Raises:
        DatabaseError: If query execution fails
    """
    try:
        with Session(engine) as session:
            normalized_buyer_persona_group = (
                buyer_persona_group.strip() if buyer_persona_group and buyer_persona_group.strip() else None
            )
            normalized_cxo_level = cxo_level.strip() if cxo_level and cxo_level.strip() else None
            normalized_vp_level = vp_level.strip() if vp_level and vp_level.strip() else None

            # Helper to apply all filters to a query
            def _apply_filters(query):
                if template_type is not None:
                    query = query.where(JourneyTemplate.template_type == template_type)
                if role:
                    query = query.where(JourneyTemplate.role.contains(role))
                if industry:
                    query = query.where(JourneyTemplate.industry.contains(industry))
                if normalized_buyer_persona_group or normalized_cxo_level or normalized_vp_level:
                    strict_persona_filter: dict[str, object] = {}
                    if normalized_buyer_persona_group:
                        strict_persona_filter["group"] = normalized_buyer_persona_group
                    if normalized_cxo_level:
                        strict_persona_filter["cxo_level"] = [normalized_cxo_level]
                    if normalized_vp_level:
                        strict_persona_filter["vp_level"] = [normalized_vp_level]
                    query = query.where(
                        JourneyTemplate.buyer_persona.contains([strict_persona_filter])
                    )
                if description and description.strip():
                    query = query.where(
                        JourneyTemplate.template_prompt.ilike(f"%{description.strip()}%")
                    )
                print("Constructed query with filters:", query)    
                return query
            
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

            items = [
                {
                    "template_id": template.template_id,
                    "title": template.title,
                    "template_prompt": template.template_prompt,
                    "mode": template.mode,
                    "template_type": template.template_type,
                    "role": template.role,
                    "buyer_persona": template.buyer_persona,
                    "industry": template.industry,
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
                "buyer_persona_group": normalized_buyer_persona_group,
                "cxo_level": normalized_cxo_level,
                "vp_level": normalized_vp_level,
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
                "title": template.title,
                "template_prompt": template.template_prompt,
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
            template_statement = (
                select(JourneyTemplate)
                .where(JourneyTemplate.template_id == template_uuid)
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
            _get_journey_link_and_chat_session(session, journey_uuid, tenant_id, user_id)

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
    """Return {incident_id: {journey_id, status, chat_id}} for the latest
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
                )
                .outerjoin(
                    JourneyChatSession,
                    JourneyChatSession.journey_id == Journey.journey_id,
                )
                .where(Journey.tenant_id == tenant_id)
                .where(Journey.status != "ARCHIVED")
                .where(Journey.external_ref["source"].astext == EXTERNAL_REF_SOURCE_SERVICENOW)
                .where(Journey.external_ref["incident_id"].astext.in_(incident_ids))
                .order_by(desc(Journey.created_at))
            )
            rows = session.exec(stmt).all()

            out: dict[str, dict] = {}
            for incident_id, journey_id, status, chat_id, _created_at in rows:
                if incident_id in out:
                    continue
                out[incident_id] = {
                    "journey_id": str(journey_id),
                    "status": status,
                    "chat_id": str(chat_id) if chat_id else None,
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


def get_or_seed_itsm_template() -> dict:
    """Return the latest ITSM JourneyTemplate, seeding the canonical 10-step
    plan (with `{{incident_id}}` placeholders) if none exists.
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
                title=ITSM_TEMPLATE_TITLE,
                template_prompt=(
                    "Remediate ServiceNow incident {{incident_id}} by following "
                    "the standard ITSM 10-step remediation plan."
                ),
                mode="ask",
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

        return {
            "template_id": str(template.template_id),
            "title": template.title,
            "template_prompt": template.template_prompt,
            "mode": template.mode,
            "template_type": template.template_type,
            "flow_json": template.flow_json or {"steps": []},
            "execution_payload": template.execution_payload or {},
        }


def render_itsm_execution_payload(template_payload: dict, incident_id: str) -> dict:
    """Replace `{{incident_id}}` placeholders in a template payload."""
    rendered = json.dumps(template_payload, ensure_ascii=False)
    rendered = rendered.replace("{{incident_id}}", incident_id)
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
    "model": "sonnet-4-5",
    "matches": [
        {
            "phase": "Phase 1: Ticket Discovery",
            "phase_description": "Retrieve and analyze the ITSM incident details from ServiceNow to understand the issue scope.",
            "sub_phase": "ITSM Lookup",
            "sub_phase_description": "Query ServiceNow for incident metadata, priority, and affected systems.",
            "stepNumber": "Step: 1",
            "step_name": "Collect Ticket Details",
            "step_description": "Fetch the ITSM incident details including priority, description, and affected CI from ServiceNow. Produce a structured incident summary with impact assessment and affected components. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": [],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.95,
            "secondaryAgents": [
                {"agentId": "master-005", "score": 0.52},
                {"agentId": "engineer-006", "score": 0.48},
                {"agentId": "engineer-004", "score": 0.45},
            ],
        },
        {
            "phase": "Phase 1: Ticket Discovery",
            "phase_description": "Retrieve and analyze the ITSM incident details from ServiceNow to understand the issue scope.",
            "sub_phase": "ITSM Lookup",
            "sub_phase_description": "Query ServiceNow for incident metadata, priority, and affected systems.",
            "stepNumber": "Step: 2",
            "step_name": "Fetch Ticket History",
            "step_description": "Retrieve the work notes, comments, and resolution history for the incident. Produce a timeline of actions taken and any partial fixes attempted. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 1"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.94,
            "secondaryAgents": [
                {"agentId": "master-005", "score": 0.5},
                {"agentId": "engineer-006", "score": 0.47},
                {"agentId": "engineer-004", "score": 0.44},
            ],
        },
        {
            "phase": "Phase 2: Context & Analysis",
            "phase_description": "Search enterprise knowledge for similar past incidents and gather repository context.",
            "sub_phase": "Similar Ticket Search",
            "sub_phase_description": "Query enterprise memory for historically similar incidents and their resolutions.",
            "stepNumber": "Step: 3",
            "step_name": "Search Enterprise Knowledge",
            "step_description": "Search the enterprise knowledge base for similar past incidents and their resolutions. Produce a ranked list of similar tickets with resolution patterns and fix approaches. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 2"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.96,
            "secondaryAgents": [
                {"agentId": "engineer-006", "score": 0.49},
                {"agentId": "master-005", "score": 0.48},
                {"agentId": "engineer-004", "score": 0.46},
            ],
        },
        {
            "phase": "Phase 2: Context & Analysis",
            "phase_description": "Search enterprise knowledge for similar past incidents and gather repository context.",
            "sub_phase": "Repository Setup",
            "sub_phase_description": "At execution time, the orchestrator pauses and asks the user for the GitHub repository URL, branch, and access token via in-step HITL.",
            "stepNumber": "Step: 4",
            "step_name": "Collect GitHub Repository",
            "step_description": "At execution time, pause and ask the user for the GitHub repository URL, branch, and access token via HITL. Produce a validated repository reference ready for code inspection. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 3"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.88,
            "secondaryAgents": [
                {"agentId": "codebuilder-009", "score": 0.55},
                {"agentId": "engineer-004", "score": 0.5},
                {"agentId": "master-005", "score": 0.45},
            ],
        },
        {
            "phase": "Phase 3: Fix Identification",
            "phase_description": "Analyze similar ticket resolutions and repository code to identify the optimal fix approach.",
            "sub_phase": "Fix Analysis",
            "sub_phase_description": "Synthesize fix patterns from similar resolutions and map them to affected code areas.",
            "stepNumber": "Step: 5",
            "step_name": "Identify Fix Patterns",
            "step_description": "Analyze resolutions from similar tickets to identify recurring fix patterns and approaches. Produce a fix strategy document mapping resolution patterns to affected code areas. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 3"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.93,
            "secondaryAgents": [
                {"agentId": "engineer-004", "score": 0.68},
                {"agentId": "engineer-006", "score": 0.58},
                {"agentId": "master-005", "score": 0.52},
            ],
        },
        {
            "phase": "Phase 3: Fix Identification",
            "phase_description": "Analyze similar ticket resolutions and repository code to identify the optimal fix approach.",
            "sub_phase": "Code Analysis",
            "sub_phase_description": "Inspect the repository source code to understand structure and identify files requiring modification.",
            "stepNumber": "Step: 6",
            "step_name": "Analyze Repository Code",
            "step_description": "Fetch and analyze relevant source files from the GitHub repository to understand code structure. Produce a code analysis report identifying specific files and functions requiring modification. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 4"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.92,
            "secondaryAgents": [
                {"agentId": "reverseeng-013", "score": 0.85},
                {"agentId": "engineer-004", "score": 0.75},
                {"agentId": "codebuilder-009", "score": 0.68},
            ],
        },
        {
            "phase": "Phase 4: Fix Planning & Approval",
            "phase_description": "Generate a detailed fix plan with specific code changes and obtain user confirmation before proceeding.",
            "sub_phase": "Plan Generation",
            "sub_phase_description": "Create a comprehensive fix plan with file-level changes, rollback strategy, and risk assessment.",
            "stepNumber": "Step: 7",
            "step_name": "Generate Fix Plan",
            "step_description": "Generate a detailed fix plan specifying exact file changes, modifications, and rollback strategy. Produce a structured change plan with risk assessment and expected resolution outcome. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 5", "Step: 6"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.94,
            "secondaryAgents": [
                {"agentId": "engineer-004", "score": 0.72},
                {"agentId": "codebuilder-009", "score": 0.65},
                {"agentId": "engineer-006", "score": 0.6},
            ],
        },
        {
            "phase": "Phase 4: Fix Planning & Approval",
            "phase_description": "Generate a detailed fix plan with specific code changes and obtain user confirmation before proceeding.",
            "sub_phase": "User Approval",
            "sub_phase_description": "Present the fix plan to the user and obtain explicit confirmation before executing code changes.",
            "stepNumber": "Step: 8",
            "step_name": "Confirm Fix Execution",
            "step_description": "Present the fix plan summary to the user and request explicit approval to proceed. Produce a confirmation gate ensuring no code changes occur without user consent. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 7"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.9,
            "secondaryAgents": [
                {"agentId": "master-005", "score": 0.58},
                {"agentId": "engineer-004", "score": 0.52},
                {"agentId": "engineer-006", "score": 0.5},
            ],
        },
        {
            "phase": "Phase 5: Code Fix & Deployment",
            "phase_description": "Apply the approved code fix, create a pull request, and update the ITSM ticket with resolution details.",
            "sub_phase": "Code Change",
            "sub_phase_description": "Create a feature branch, apply code modifications, commit changes, and open a pull request.",
            "stepNumber": "Step: 9",
            "step_name": "Apply Code Fix",
            "step_description": "Create a branch, apply the approved code changes, commit with ticket reference, and create a PR. Produce a pull request URL with all changes ready for review and merge. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 8"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.97,
            "secondaryAgents": [
                {"agentId": "codebuilder-009", "score": 0.7},
                {"agentId": "engineer-004", "score": 0.62},
                {"agentId": "master-005", "score": 0.48},
            ],
        },
        {
            "phase": "Phase 5: Code Fix & Deployment",
            "phase_description": "Apply the approved code fix, create a pull request, and update the ITSM ticket with resolution details.",
            "sub_phase": "ITSM Update",
            "sub_phase_description": "Update the ServiceNow incident with resolution notes, PR link, and transition to resolved state.",
            "stepNumber": "Step: 10",
            "step_name": "Update ServiceNow Ticket",
            "step_description": "Update the ServiceNow incident with resolution notes, PR link, and transition to resolved state. Produce a closed-loop confirmation with ticket status updated to resolved. Context: incident={{incident_id}}.",
            "skills": ["itsm-ticket-analysis", "code-fix-planning", "code-fix-execution", "github-integration"],
            "justification": "",
            "dependsOn": ["Step: 9"],
            "isParallelizable": False,
            "primaryAgent": {"agentId": "itsm-orchestrator-001"},
            "primaryScore": 0.96,
            "secondaryAgents": [
                {"agentId": "master-005", "score": 0.55},
                {"agentId": "engineer-006", "score": 0.5},
                {"agentId": "engineer-004", "score": 0.48},
            ],
        },
    ],
}
