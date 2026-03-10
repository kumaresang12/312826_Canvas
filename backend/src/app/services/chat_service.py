import json
import logging
import uuid
from collections.abc import AsyncGenerator
from datetime import datetime, timezone
from uuid import UUID
import re
import httpx
from sqlmodel import Session, desc, select

from app.api.exceptions import DatabaseError
from app.core.config import settings
from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory, Journey, JourneyDraft, Tenant, JourneyChatSession
from app.services.journey_service import create_journey
from app.helpers.utils import _estimate_token_count, determine_message_type, parse_metadata_block
from app.helpers.visualization_helpers import save_visualization_for_step
from app.helpers.streaming_helpers import handle_metadata_chunk, build_step_obj, assign_step_icon
from app.helpers.conversation_helpers import (
    format_conversation_context,
    log_conversation_message,
    update_conversation_system_event,
    tenant_exists,
    create_tenant,
    get_conversation_history,
    get_conversation_history_with_raw_content,
)
from app.helpers.journey_helpers import (
    persist_flow_json_and_emit_event,
    create_journey_from_flow,
    append_or_create_draft,
)
from app.helpers.streaming_event_handlers import handle_stream_event
from app.helpers.response_formatter import stream_formatted_response

logger = logging.getLogger(__name__)

JOURNEY_STATUS_EXECUTION_STARTED = "execution_started"
JOURNEY_STATUS_EXECUTION_COMPLETED = "execution_completed"
JOURNEY_STATUS_EXECUTION_FAILED = "execution_failed"
_VALID_JOURNEY_EXECUTION_STATUSES = {
    JOURNEY_STATUS_EXECUTION_STARTED,
    JOURNEY_STATUS_EXECUTION_COMPLETED,
    JOURNEY_STATUS_EXECUTION_FAILED,
}
_VALID_STEP_EXECUTION_STATUSES = {"started", "completed", "failed"}


def _extract_numeric_step_index(step_identifier: str | int | None) -> int | None:
    if step_identifier is None:
        return None
    if isinstance(step_identifier, int):
        return step_identifier
    try:
        match = re.search(r"(\d+)", str(step_identifier))
        if match:
            return int(match.group(1))
    except Exception:
        return None
    return None


def _coerce_flow_dict(flow: dict | str | None) -> dict:
    if isinstance(flow, dict):
        return flow
    if isinstance(flow, str):
        try:
            parsed = json.loads(flow)
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            return {"steps": []}
    return {"steps": []}


def _extract_step_statuses_from_flow(flow: dict | str | None) -> list[dict]:
    flow_obj = _coerce_flow_dict(flow)
    steps = flow_obj.get("steps") or []
    execution = flow_obj.get("execution") or {}
    step_states = execution.get("stepStates") if isinstance(execution, dict) else {}
    if not isinstance(step_states, dict):
        step_states = {}

    def _status_from_step_states(step_uuid: str | None, step_index: int | None) -> str:
        if step_uuid and step_uuid in step_states and isinstance(step_states.get(step_uuid), dict):
            return str(step_states.get(step_uuid, {}).get("status") or "")

        if step_index is not None:
            for state_val in step_states.values():
                if not isinstance(state_val, dict):
                    continue
                state_index = state_val.get("stepIndex")
                try:
                    if state_index is not None and int(state_index) == int(step_index):
                        return str(state_val.get("status") or "")
                except Exception:
                    continue

        return ""

    out: list[dict] = []
    for step in steps:
        if not isinstance(step, dict):
            continue
        step_uuid = str(step.get("id")) if step.get("id") is not None else None
        step_index = step.get("stepIndex") if step.get("stepIndex") is not None else step.get("order")
        status = str(step.get("status") or "")
        if not status:
            status = _status_from_step_states(step_uuid, step_index)
        out.append(
            {
                "step_uuid": step_uuid,
                "step_id": step.get("step_id") or step.get("Step No."),
                "step_index": step_index,
                "step_name": step.get("stepName") or step.get("Step Name") or step.get("title"),
                "status": status,
            }
        )
    return out


def _resolve_latest_journey_id_for_chat(
    session: Session,
    chat_id: UUID,
    preferred_journey_id: UUID | None = None,
) -> UUID | None:
    if preferred_journey_id:
        return preferred_journey_id

    stmt = (
        select(JourneyChatSession.journey_id)
        .where(JourneyChatSession.chat_id == chat_id)
        .order_by(
            desc(JourneyChatSession.last_activity_at),
            desc(JourneyChatSession.created_at),
            desc(JourneyChatSession.id),
        )
    )
    jid = session.exec(stmt).first()
    if jid is None:
        return None
    try:
        return UUID(str(jid))
    except Exception:
        return None


def _collect_journey_info_for_chat(session: Session, chat_id: UUID) -> dict:
    """Collect latest journey status and per-step statuses for chat hydration."""
    link_stmt = (
        select(JourneyChatSession.journey_id)
        .where(JourneyChatSession.chat_id == chat_id)
        .order_by(
            desc(JourneyChatSession.last_activity_at),
            desc(JourneyChatSession.created_at),
            desc(JourneyChatSession.id),
        )
    )
    journey_rows = session.exec(link_stmt).all()
    journey_ids = [str(jid) for jid in journey_rows if jid is not None]
    unique_journey_ids = list(dict.fromkeys(journey_ids))

    journey_status = None
    step_statuses: list[dict] = []

    latest_journey_id = unique_journey_ids[0] if unique_journey_ids else None
    if latest_journey_id:
        try:
            journey_uuid = UUID(latest_journey_id)
            journey = session.exec(select(Journey).where(Journey.journey_id == journey_uuid)).first()
            if journey:
                journey_status = getattr(journey, "status", None)

            draft_stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .order_by(desc(JourneyDraft.updated_at))
            )
            latest_draft = session.exec(draft_stmt).first()
            if latest_draft:
                step_statuses = _extract_step_statuses_from_flow(latest_draft.flow_json)

            # Backward-compatible fallback for runs completed before step-level
            # status persistence was fully wired.
            if journey_status == JOURNEY_STATUS_EXECUTION_COMPLETED:
                for step_row in step_statuses:
                    status_val = str(step_row.get("status") or "").strip()
                    if not status_val:
                        step_row["status"] = "completed"
        except Exception:
            logger.debug("Failed to collect latest journey status for chat %s", chat_id, exc_info=True)

    return {
        "journey_ids": unique_journey_ids,
        "journey_status": journey_status,
        "journey_step_statuses": step_statuses,
    }


def update_journey_execution_status(
    chat_id: UUID,
    status: str,
    journey_id: UUID | None = None,
) -> UUID | None:
    """Persist execution lifecycle status in the `journey` table."""
    if status not in _VALID_JOURNEY_EXECUTION_STATUSES:
        logger.warning("Ignoring invalid journey execution status: %s", status)
        return None

    try:
        with Session(engine) as session:
            target_journey_id = _resolve_latest_journey_id_for_chat(session, chat_id, journey_id)
            if not target_journey_id:
                logger.info("No journey linked to chat %s while setting status=%s", chat_id, status)
                return None

            journey = session.exec(select(Journey).where(Journey.journey_id == target_journey_id)).first()
            if not journey:
                logger.warning("Journey %s not found while setting status=%s", target_journey_id, status)
                return None

            now = datetime.now(timezone.utc)
            journey.status = status
            journey.updated_at = now
            session.add(journey)

            link_stmt = (
                select(JourneyChatSession)
                .where(JourneyChatSession.chat_id == chat_id)
                .where(JourneyChatSession.journey_id == target_journey_id)
            )
            for link in session.exec(link_stmt).all():
                link.last_activity_at = now
                session.add(link)

            session.commit()
            return target_journey_id
    except Exception:
        logger.exception("Failed to update journey execution status for chat %s", chat_id)
        return None


def update_journey_step_status(
    chat_id: UUID,
    step_identifier: str | int | None,
    status: str,
    journey_id: UUID | None = None,
) -> UUID | None:
    """Persist per-step execution status in latest draft flow_json."""
    if status not in _VALID_STEP_EXECUTION_STATUSES:
        logger.warning("Ignoring invalid step status: %s", status)
        return None

    try:
        with Session(engine) as session:
            target_journey_id = _resolve_latest_journey_id_for_chat(session, chat_id, journey_id)
            if not target_journey_id:
                logger.info(
                    "No journey linked to chat %s while setting step status=%s step=%s",
                    chat_id,
                    status,
                    step_identifier,
                )
                return None

            draft_stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == target_journey_id)
                .order_by(desc(JourneyDraft.updated_at))
            )
            draft = session.exec(draft_stmt).first()
            if not draft:
                logger.info("No draft found for journey %s while setting step status", target_journey_id)
                return target_journey_id

            flow = _coerce_flow_dict(draft.flow_json)
            steps = list(flow.get("steps") or [])
            normalized_step_identifier = str(step_identifier).strip() if step_identifier is not None else ""
            numeric_identifier = _extract_numeric_step_index(step_identifier)

            matched_step = None
            for step in steps:
                if not isinstance(step, dict):
                    continue

                step_id_values = [
                    step.get("step_id"),
                    step.get("Step No."),
                    step.get("step_full_name"),
                    step.get("stepName"),
                    step.get("Step Name"),
                ]
                if normalized_step_identifier and any(
                    str(candidate).strip() == normalized_step_identifier
                    for candidate in step_id_values
                    if candidate is not None
                ):
                    matched_step = step
                    break

                if numeric_identifier is not None:
                    existing_index = step.get("stepIndex") if step.get("stepIndex") is not None else step.get("order")
                    try:
                        if existing_index is not None and int(existing_index) == int(numeric_identifier):
                            matched_step = step
                            break
                    except Exception:
                        continue

            if not matched_step:
                logger.info(
                    "Step not found in journey %s draft for step_identifier=%s",
                    target_journey_id,
                    step_identifier,
                )
                return target_journey_id

            now = datetime.now(timezone.utc)
            matched_step["status"] = status
            matched_step["updated_at"] = now.isoformat()

            execution = dict(flow.get("execution") or {})
            step_states = dict(execution.get("stepStates") or {})
            step_uuid = matched_step.get("id")
            if step_uuid:
                step_states[str(step_uuid)] = {
                    "status": status,
                    "updatedAt": now.isoformat(),
                    "stepIndex": matched_step.get("stepIndex") if matched_step.get("stepIndex") is not None else matched_step.get("order"),
                }
            execution["stepStates"] = step_states
            flow_out = dict(flow)
            flow_out["steps"] = [dict(s) if isinstance(s, dict) else s for s in steps]
            flow_out["execution"] = execution

            draft.flow_json = flow_out
            draft.updated_at = now
            session.add(draft)
            session.commit()
            return target_journey_id
    except Exception:
        logger.exception(
            "Failed to update step status for chat=%s step=%s status=%s",
            chat_id,
            step_identifier,
            status,
        )
        return None


def create_chat_session(
    tenant_id: str,
    user_id: str,
    status: str = "Active",
    memory_id: str | None = None,
    project_id: str | None = None,
) -> dict:
    """Create a new chat_session DB row and return the inserted record as dict.

    Inserts:
      chat_id (uuid), project_id (nullable), tenant_id, user_id, status, memory_id, created_at, last_activity_at
    """
    # Ensure tenant exists, create if necessary
    if not tenant_exists(tenant_id):
        create_tenant(tenant_id=tenant_id, name=tenant_id)
    
    try:
        with Session(engine) as session:
            # Create new chat session
            chat_session = ChatSession(
                tenant_id=tenant_id,
                user_id=user_id,
                title="",
                status=status,
                memory_id=UUID(memory_id) if memory_id else None,
                project_id=UUID(project_id) if project_id else None,
                created_at=datetime.now(timezone.utc),
                last_activity_at=datetime.now(timezone.utc),
            )
            
            session.add(chat_session)
            session.commit()
            session.refresh(chat_session)
            
            return chat_session.model_dump(mode="json")

    except Exception as e:
        logger.error(
            "Error creating chat_session for tenant %s and user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create chat_session", details=str(e)
        ) from e


def update_chat_session(
    chat_id: str,
    project_id: str | None = None,
    memory_id: str | None = None,
    status: str | None = None,
) -> dict:
    """Update an existing chat_session with specified fields.

    Only updates fields that are provided (not None). If no fields are provided,
    still updates last_activity_at to mark session as active.

    Args:
        chat_id: UUID of the chat session to update
        project_id: Optional project UUID to set
        memory_id: Optional memory UUID to set
        status: Optional status to set

    Returns:
        The updated chat_session as dict

    Raises:
        DatabaseError: If update fails or chat_session not found
    """
    try:
        with Session(engine) as session:
            # Query for the chat session
            statement = select(ChatSession).where(
                ChatSession.chat_id == UUID(chat_id)
            )
            result = session.exec(statement)
            chat_session = result.first()
            
            if not chat_session:
                raise DatabaseError(
                    message="Chat session not found",
                    details=f"chat_id={chat_id}",
                )
            
            # Update fields if provided
            if status is not None:
                chat_session.status = status
            
            if memory_id is not None:
                chat_session.memory_id = UUID(memory_id)
            
            if project_id is not None:
                chat_session.project_id = UUID(project_id)
            
            # Always update last_activity_at
            chat_session.last_activity_at = datetime.now(timezone.utc)
            
            session.add(chat_session)
            session.commit()
            session.refresh(chat_session)

            row = chat_session.model_dump(mode="json")
            row.update(_collect_journey_info_for_chat(session, chat_session.chat_id))
            return row

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error updating chat_session %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to update chat_session", details=str(e)
        ) from e


def list_chat_sessions_for_user(tenant_id: str, user_id: str) -> list[dict]:
    """Return chat sessions filtered by tenant_id and user_id, with journey_ids per chat.

    When a chat is linked to multiple journeys, journey_ids contains all in
    deterministic order: last_activity_at desc, then created_at desc, then id desc.
    This implementation intentionally fetches chats first and resolves journey links
    per chat to avoid non-deterministic row selection from multi-row joins.
    """
    try:
        with Session(engine) as session:
            chat_stmt = (
                select(ChatSession)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
                .order_by(
                    desc(ChatSession.last_activity_at),
                    desc(ChatSession.created_at),
                )
            )
            chats = session.exec(chat_stmt).all()

            out: list[dict] = []
            for chat_session in chats:
                row = chat_session.model_dump(mode="json")
                row.update(_collect_journey_info_for_chat(session, chat_session.chat_id))
                out.append(row)

            return out

    except Exception as e:
        logger.error(
            "Error listing chat sessions for tenant %s user %s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to list chat sessions", details=str(e)
        ) from e

def get_chat_session_by_id(chat_id: str, tenant_id: str, user_id: str) -> dict | None:
    """Retrieve a single chat_session by chat_id, tenant_id, and user_id.

    Args:
        chat_id: Chat session identifier
        tenant_id: Tenant identifier
        user_id: User identifier

    Returns:
        Chat_session dictionary if found, None otherwise

    Raises:
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            # Query for specific chat session
            statement = (
                select(ChatSession)
                .where(ChatSession.chat_id == UUID(chat_id))
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
            )
            result = session.exec(statement)
            chat_session = result.first()
            
            if not chat_session:
                return None

            row = chat_session.model_dump(mode="json")
            row.update(_collect_journey_info_for_chat(session, chat_session.chat_id))
            return row

    except Exception as e:
        logger.error(
            "Error retrieving chat_session %s for tenant %s and user %s: %s",
            chat_id,
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve chat_session", details=str(e)
        ) from e


def get_messages_for_chat(chat_id: str, tenant_id: str, user_id: str | None = None, raw: bool = False) -> list[dict]:
    """Return conversation messages for a chat session.

    Args:
        chat_id: Chat session UUID as string
        tenant_id: Tenant identifier
        user_id: Optional user_id to filter messages
        raw: If True return raw content payloads, otherwise return sanitized view

    Returns:
        List of conversation message dicts
    """
    try:
        if raw:
            return get_conversation_history_with_raw_content(chat_id, tenant_id, user_id)
        return get_conversation_history(chat_id, tenant_id, user_id)
    except Exception as e:
        logger.error("Error getting messages for chat %s tenant %s: %s", chat_id, tenant_id, e, exc_info=True)
        raise


def _transform_workflow_to_target_format(workflow_data: dict) -> dict:
    """Transform workflow data from incoming format to target format.

    Converts the incoming format with 'matches' array (agent assignments)
    to the target format with 'steps' array (structured step information).

    Args:
        workflow_data: The incoming workflow data dictionary with 'matches'

    Returns:
        Transformed workflow data with 'steps' array in target format
    """
    steps = []
    matches = workflow_data.get("matches", [])

    for match in matches:
        # Extract step number from "Step: X" format
        step_number_str = match.get("stepNumber", "")
        # Parse the step number by extracting the number after "Step: "
        step_num = None
        if step_number_str.startswith("Step: "):
            try:
                step_num = int(step_number_str.split(": ")[1])
            except (IndexError, ValueError):
                logger.warning("Failed to parse step number: %s", step_number_str)
                continue

        if step_num is None:
            logger.warning("Invalid step number found: %s", step_number_str)
            continue

        # Extract agent information from metadata
        # Support both old format (agentMetadata) and new format (primaryAgent)
        agent_metadata = match.get("agentMetadata") or match.get("primaryAgent") or {}

        # Extract model from various possible locations
        model = (
            agent_metadata.get("litellmModelName")
            or agent_metadata.get("model")
            or workflow_data.get("model")
            or ""
        )

        # Build step object in target format
        step = {
            "id": str(uuid.uuid4()),
            "phaseId": None,
            "parentStepId": None,
            "order": step_num,
            "phase":{
                "phaseNum": None,
                "phaseName": None,
            },
            "stepIndex": step_num,
            "phaseTitle": None,
            "phaseDescription": None,
            "stepNo": f"{step_num}",
            "step_id": f"{step_number_str}",
            "stepName": match.get("stepName", ""),
            "stepDescription": match.get("stepDescription", ""),
            "stepPre-Requisite": None,
            "count": None,
            "status": "",
            "stepType": "independent",
            "layout": {
                "rowIndex": step_num,
            },
            "agent": {
                "name": agent_metadata.get("agentName", ""),
                "model": model,
                "type": agent_metadata.get("agentType", ""),
            },
            "users": [],
            "documents": [],
            # icon filename from frontend `/images` folder
            "icon": assign_step_icon(step_num),
        }
        steps.append(step)

    # Return transformed workflow with steps array
    return {
        "steps": steps,
        "strategy": workflow_data.get("strategy"),
        "model": workflow_data.get("model"),
    }


def modify_and_save_journey(workflow_json: str, chat_id: UUID, project_id: UUID | None) -> UUID:
    """
    Parse and persist a journey from workflow JSON.

    Transforms the incoming workflow format (with agent matches) to the target
    journey format (with structured steps) before persisting.
    
    Args:
        workflow_json: JSON string containing the workflow data
        chat_id: UUID of the chat session to link the journey to
        project_id: UUID of the project (optional, can be None)
    
    Returns:
        The created journey_id
    """
    try:
        workflow_data = json.loads(workflow_json) if workflow_json else {}
    except json.JSONDecodeError as e:
        logger.error("Invalid workflow JSON for chat %s: %s", chat_id, e)
        raise DatabaseError(message="Invalid workflow JSON", details=str(e)) from e

    # Transform workflow data from incoming format to target format
    modified_flow = _transform_workflow_to_target_format(workflow_data)

    try:
        # Delegate creation/upsert of flow_json to common helper
        jid, _sys_event = persist_flow_json_and_emit_event(
            chat_id=chat_id,
            project_id=project_id,
            flow_json=modified_flow,
        )
        return UUID(str(jid))
    except Exception as e:
        logger.error(
            "Failed to create journey for chat %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise

def _build_execution_payload_from_draft(chat_id: UUID, workflow_event: dict | None) -> dict:
    """Build an EXECUTION_PAYLOAD containing a `matches` array gathered from the
    latest journey draft's `agent_matches` fields. Falls back to the original
    `workflow_event["matches"]` if no draft data is available.
    """
    matches = []
    try:
        jid, flow = get_journey_for_chat(chat_id)
        if flow and isinstance(flow, dict):
            steps = flow.get("steps") or []
            for s in steps:
                am = s.get("agent_matches")
                if not am:
                    continue
                # agent_matches may already be a JSON string or a dict/list
                if isinstance(am, str):
                    try:
                        parsed = json.loads(am)
                    except Exception:
                        # keep raw string if parsing fails
                        parsed = am
                else:
                    parsed = am

                matches.append(parsed)

    except Exception:
        logger.debug("Failed to build execution payload from draft", exc_info=True)

    # Fallback to workflow_event.matches if we couldn't extract any
    if not matches and workflow_event and isinstance(workflow_event, dict):
        fe = workflow_event.get("matches")
        if fe:
            matches = fe

    return {"matches": matches}


def get_journey_for_chat(chat_id: UUID) -> tuple[UUID | None, dict | None]:
    """Return (journey_id, flow) for a journey linked to the given chat, or (None, None).

    This performs a read-only lookup and will not create any new journey.
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(JourneyChatSession)
                .where(JourneyChatSession.chat_id == UUID(str(chat_id)))
                .order_by(
                    desc(JourneyChatSession.last_activity_at),
                    desc(JourneyChatSession.created_at),
                    desc(JourneyChatSession.id),
                )
            )
            res = session.exec(stmt)
            link = res.first()

            if not link:
                return None, None

            jid = getattr(link, "journey_id", None)
            if not jid:
                return None, None

            draft_stmt = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == jid)
                .order_by(desc(JourneyDraft.updated_at))
            )
            draft = session.exec(draft_stmt).first()
            flow = draft.flow_json if draft and draft.flow_json else {"steps": []}
            try:
                return UUID(str(jid)), flow
            except Exception:
                return None, flow
    except Exception:
        logger.debug("Could not lookup journey for chat %s", chat_id, exc_info=True)
        return None, None


def append_step_to_journey_draft_ex(journey_id: UUID, project_id: UUID | None, step_obj: dict, create_if_missing: bool = True, insert_index: int | None = None) -> None:
    """Append a step to a journey draft with optional creation when missing.

    If create_if_missing is False and no draft exists, the function will log and return.
    """
    try:
        with Session(engine) as session:
            statement = (
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_id)
                .order_by(desc(JourneyDraft.updated_at))
            )
            result = session.exec(statement)
            draft = result.first()
            # ensure the incoming step has an updated_at timestamp
            now_ts = datetime.now(timezone.utc).isoformat()
            if step_obj is None:
                step_obj = {}
            step_obj.setdefault("updated_at", now_ts)

            if draft:
                flow = draft.flow_json or {}
                steps = list(flow.get("steps", []) or [])

                # Normalize insert_index
                if insert_index is not None:
                    try:
                        target_idx = max(0, int(insert_index) - 1)
                    except Exception:
                        target_idx = None
                else:
                    target_idx = None

                # Try to find existing step with matching numeric stepIndex/order
                matched = None
                if target_idx is not None and insert_index is not None:
                    for es in steps:
                        try:
                            es_index = es.get("stepIndex") if es.get("stepIndex") is not None else es.get("order")
                            if es_index is not None and int(es_index) == int(insert_index):
                                matched = es
                                break
                        except Exception:
                            continue

                if matched:
                    # Preserve internal id if present
                    preserved_id = matched.get("id")
                    merged = {**matched, **step_obj}
                    if preserved_id:
                        merged["id"] = preserved_id
                    merged.setdefault("updated_at", now_ts)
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

                # Create a new dict for flow to ensure change detection
                flow_out = dict(flow)
                flow_out["steps"] = steps
                draft.flow_json = flow_out
                draft.updated_at = datetime.now(timezone.utc)
                session.add(draft)
                session.commit()
                return

            if not create_if_missing:
                logger.warning(
                    "No existing draft for journey %s and create_if_missing=False; skipping append",
                    journey_id,
                )
                return

            new_draft = JourneyDraft(
                journey_id=journey_id,
                project_id=project_id,
                flow_json={"steps": [step_obj]},
                flow_metadata={},
                version=1,
                status="ACTIVE",
                is_auto_save=True,
                updated_at=datetime.now(timezone.utc),
            )
            session.add(new_draft)
            session.commit()
    except Exception as e:
        logger.error("Failed to append step to journey draft (ex): %s", e, exc_info=True)
        raise

def _buffer_or_forward_handler_sse(sse_event: str, stream_state: dict) -> str | None:
    """Process handler-emitted SSE and preserve real-time content streaming.

    Content is forwarded immediately for UX responsiveness, while a separate
    buffer is maintained for end-of-stream dedupe/persistence decisions.
    """
    if not isinstance(sse_event, str):
        return sse_event

    if not sse_event.startswith("data: "):
        return sse_event

    payload = sse_event[6:].strip()

    # Defer finalization markers until post-format processing completes.
    if payload == "[DONE]":
        stream_state["stream_ended"] = False
        return None

    try:
        event_obj = json.loads(payload)
    except Exception:
        return sse_event

    if not isinstance(event_obj, dict):
        return sse_event

    event_type = event_obj.get("type")
    if event_type == "content":
        content = event_obj.get("content")
        if isinstance(content, str) and content:
            stripped = content.lstrip()
            if stripped.startswith("<field "):
                # Hidden field payloads are not user-visible assistant prose.
                return sse_event
            stream_state["handler_content_buffer"] = stream_state.get("handler_content_buffer", "") + content
            stream_state["live_content_emitted"] = True
        return sse_event

    if event_type == "stream_end":
        stream_state["stream_ended"] = False
        return None

    return sse_event


def _normalize_for_dedupe(text: str) -> str:
    if not text:
        return ""
    return " ".join(text.split()).strip().lower()


def _is_duplicate_content(a: str, b: str) -> bool:
    na = _normalize_for_dedupe(a)
    nb = _normalize_for_dedupe(b)

    if not na or not nb:
        return False
    if na == nb:
        return True

    longer, shorter = (na, nb) if len(na) >= len(nb) else (nb, na)
    return len(shorter) >= 40 and shorter in longer


def _persist_formatted_assistant_message(
    *,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    model_used: str | None,
    formatted_content: str,
    raw_message: str,
    minio_bucket_name: str | None,
    document_path: str | None,
    workflow_event: dict | None,
) -> str | None:
    """Persist the final formatted assistant message to conversation history."""
    if not formatted_content or not formatted_content.strip():
        return None

    try:
        content_to_log = formatted_content
        if workflow_event and isinstance(workflow_event, dict):
            try:
                payload = _build_execution_payload_from_draft(chat_id, workflow_event)
                payload_str = json.dumps(payload, ensure_ascii=False, indent=2)
                content_to_log = (
                    f"{formatted_content}\n\n<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
                )
            except Exception:
                content_to_log = formatted_content

        token_count = _estimate_token_count(content_to_log)
        msg_id = log_conversation_message(
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            message=content_to_log,
            raw_message=raw_message,
            role="Assistant",
            message_type="chat_message",
            model_used=model_used,
            token_count=token_count,
            minio_bucket_name=minio_bucket_name,
            document_path=document_path,
        )

        if workflow_event and msg_id:
            try:
                update_conversation_system_event(msg_id, {"workflow_step_generation_complete": workflow_event})
            except Exception:
                logger.exception("Failed to attach workflow_event to assistant message")

        return msg_id
    except Exception:
        logger.exception("Failed to persist formatted assistant message")
        return None


async def stream_and_log_chat_completion(
    message: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    documents: list[dict] | None = None,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
    user_message_id: str | None = None,
) -> AsyncGenerator[str, None]:
    """Stream chat completions from Integration Hub and log the response.

    This function:
    1. Formats the user message with conversation history context
    2. Streams the response from Integration Hub
    3. Separates chat content from journey JSON based on <!-- --> markers
    4. Yields only relevant events to frontend
    5. Handles the complete response after streaming ends

    Args:
        message: User message to send to Integration Hub
        chat_id: UUID of the chat session
        project_id: UUID of the project (optional, can be None)
        tenant_id: Tenant identifier
        user_id: User identifier from auth context (JWT)
        documents: Optional list of document references (e.g. ingestion IDs) to include in the payload for document-aware completions.
        minio_bucket_name: Optional name of the MinIO bucket where documents are stored.
        document_path: Optional path to the document within the MinIO bucket.
        user_message_id: Optional message_id of the user's message to update with IH payload

    Yields:
        Formatted SSE events for frontend consumption

    Raises:
        httpx.HTTPError: If the request to Integration Hub fails
    """

    
    # If documents are provided but no message, use a default prompt
    if documents and not message.strip():
        message = "Here is the document for reference."

    # Build messages array from conversation history with robust fallbacks.
    messages = []

    # 1) Prefer raw history (keeps assistant's raw responses intact)
    try:
        history_records = get_conversation_history_with_raw_content(str(chat_id), tenant_id, user_id=None)
        if history_records:
            for msg in history_records:
                role = (msg.get("role") or "").lower()
                if role not in ("user", "assistant"):
                    continue
                content = msg.get("raw_content") or msg.get("content") or ""
                messages.append({"role": role, "content": content})
    except Exception as e:
        logger.debug("get_conversation_history_with_raw_content failed: %s", e)

    # 2) If no messages from raw history, try formatted helper which also appends current message
    if not messages:
        try:
            messages = format_conversation_context(message, chat_id, tenant_id, user_id)
        except Exception as e:
            logger.debug("format_conversation_context failed: %s", e)
            messages = []

    # 3) As a further fallback, try the non-raw history fetch
    if not messages:
        try:
            simple_history = get_conversation_history(str(chat_id), tenant_id, user_id=None)
            if simple_history:
                for msg in simple_history:
                    role = (msg.get("role") or "").lower()
                    if role not in ("user", "assistant"):
                        continue
                    content = msg.get("raw_content") or msg.get("content") or ""
                    messages.append({"role": role, "content": content})
        except Exception as e:
            logger.debug("get_conversation_history failed: %s", e)

    # Ensure we always include the current user message as the last entry
    if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != message:
        messages.append({"role": "user", "content": message})
    
    # Build the request payload 
    payload = {
        "messages": messages,
        "stream": True,
        "agentic_mode": True,
        "journey_builder_mode": "conversational",
    }

    if documents:
        payload["documents"] = documents

    logger.info("\n\nPayload: %s\n\n", payload)

    # Update the user's conversation_history record with the IH payload in system_event
    if user_message_id:
        update_conversation_system_event(user_message_id, payload)

    headers = {
        "accept": "application/json",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }
    
    if settings.ih_api_key:
        headers["x-api-key"] = settings.ih_api_key

    # Construct URL properly, removing trailing slash from base URL if present
    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/chat/completions/stream"

    # Emit a stream start event immediately so frontend knows streaming began
    # ensure _stream_state exists before we try to use it
    _stream_state = {}
    # try:
    #     yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
    #     _stream_state["stream_started"] = True
    # except Exception:
    #     # non-fatal if client disconnects immediately
    #     logger.debug("Failed to yield initial stream_start event")


    # Accumulate responses separately
    chatResponse = ""
    raw_journeyJson = ""
    journeyJson = ""
    model_used = None

    # State tracking
    is_journey_mode = False
    journey_offset_marker = "<!-- "
    journey_created_event_received = False

    # For journey title extraction
    metadata_buffer = ""
    in_metadata = False
    journey_title = None
    journey_run_completed_flag=False
    # Journey-building incremental state (for journey_building_context events)
    journey_building_journey_id: UUID | None = None
    journey_building_flow: dict | None = None

    # central state dict passed to streaming handlers
    _stream_state: dict = {
        "chatResponse": chatResponse,
        "raw_journeyJson": raw_journeyJson,
        "journeyJson": journeyJson,
        "model_used": model_used,
        "is_journey_mode": is_journey_mode,
        "journey_offset_marker": journey_offset_marker,
        "journey_created_event_received": journey_created_event_received,
        "metadata_buffer": metadata_buffer,
        "in_metadata": in_metadata,
        "journey_title": journey_title,
        "journey_run_completed_flag": journey_run_completed_flag,
        "journey_building_journey_id": journey_building_journey_id,
        "journey_building_flow": journey_building_flow,
        "handler_content_buffer": "",
        "live_content_emitted": False,
        "stream_started": False,
        "needs_handleIH": False,
        "ih_handled": False,
    }

    # Emit a stream start event immediately so frontend knows streaming began
    try:
        yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
        _stream_state["stream_started"] = True
    except Exception:
        # non-fatal if client disconnects immediately
        logger.debug("Failed to yield initial stream_start event")

    # context with callbacks and dynamic values for handlers
    _stream_context: dict = {
        "chat_id": chat_id,
        "project_id": project_id,
        "tenant_id": tenant_id,
        "user_id": user_id,
        "model_used": None,
        "minio_bucket_name": minio_bucket_name,
        "document_path": document_path,
        "append_or_create_draft": append_or_create_draft,
        "create_journey": create_journey,
        "get_journey_for_chat": get_journey_for_chat,
        "update_journey_execution_status": update_journey_execution_status,
        "update_journey_step_status": update_journey_step_status,
        "log_conversation_message": log_conversation_message,
        "save_visualization_for_step": save_visualization_for_step,
        "build_step_obj": build_step_obj,
        "update_chat_session_title": update_chat_session_title,
        "prefer_agentic_metadata": True,
    }

    try:
        async with httpx.AsyncClient(timeout=300.0) as client:
            async with client.stream(
                "POST", url, json=payload, headers=headers
            ) as response:
                response.raise_for_status()

                async for line in response.aiter_lines():
                    if line.startswith("data: "):
                        data_str = line[6:]

                        if data_str == "[DONE]":
                            # Defer stream finalization until post-format handling runs.
                            _stream_state["needs_handleIH"] = True
                            _stream_state["stream_ended"] = False
                            break

                        # Parse the JSON
                        # event stream logger
                        
                        try:
                            event_data = json.loads(data_str)
                            logger.info(f"\n\n[IH STREAM EVENT]: {event_data}")
                        except Exception:
                            # Some backends can emit plain-text chunks as SSE data.
                            plain_chunk = data_str.strip()
                            if plain_chunk:
                                if not plain_chunk.lstrip().startswith("<field "):
                                    _stream_state["chatResponse"] = _stream_state.get("chatResponse", "") + plain_chunk
                                    _stream_state["handler_content_buffer"] = _stream_state.get("handler_content_buffer", "") + plain_chunk
                                    _stream_state["live_content_emitted"] = True
                                yield "data: " + json.dumps({"type": "content", "content": plain_chunk}) + "\n\n"
                            continue

                        if isinstance(event_data, str):
                            plain_chunk = event_data.strip()
                            if plain_chunk:
                                if not plain_chunk.lstrip().startswith("<field "):
                                    _stream_state["chatResponse"] = _stream_state.get("chatResponse", "") + plain_chunk
                                    _stream_state["handler_content_buffer"] = _stream_state.get("handler_content_buffer", "") + plain_chunk
                                    _stream_state["live_content_emitted"] = True
                                yield "data: " + json.dumps({"type": "content", "content": plain_chunk}) + "\n\n"
                            continue

                        # Only process if this is a chat completion chunk with content
                        delta = None
                        if event_data.get("object") == "chat.completion.chunk" and event_data.get("choices"):
                            delta = event_data["choices"][0].get("delta", {})
                        content = delta.get("content") if delta else None

                        if content:
                            # Start buffering if <metadata> appears
                            if "<metadata>" in content:
                                in_metadata = True
                                metadata_buffer = ""  # reset buffer

                            if in_metadata:
                                metadata_buffer += content

                            # Stop buffering and extract if </metadata> appears
                            if "</metadata>" in content and in_metadata:
                                in_metadata = False
                                # Now extract ConversationTitle
                                match = re.search(r'name="ConversationTitle"[^>]*value="([^"]+?)"', metadata_buffer, re.DOTALL)
                                if match:
                                    journey_title = match.group(1)
                                    update_chat_session_title(str(chat_id), journey_title)
                                metadata_buffer = ""
                        
                        try:
                            event_type = event_data.get("type")
                            # update dynamic context
                            _stream_context["model_used"] = model_used
                            # Give handlers first chance to handle the event
                            try:
                                sse_events, _stream_state = handle_stream_event(event_type, event_data, _stream_state, _stream_context)
                                if sse_events:
                                    for _ev in sse_events:
                                        forwarded_event = _buffer_or_forward_handler_sse(_ev, _stream_state)
                                        if forwarded_event:
                                            yield forwarded_event

                                # handlers now own event processing; skip legacy handling
                                continue
                            except Exception:
                                logger.exception("stream event handler error")
                                continue
                            

                        except json.JSONDecodeError as e:
                            logger.warning("Failed to parse stream event: %s", e)
                            continue

    except httpx.HTTPError as e:
        logger.error("Error streaming from Integration Hub: %s", e)
        raise
    finally:
        try:
            if not _stream_state.get("ih_handled"):
                try:
                    journey_id, journey_message_id, raw_content = await handleIHResponse(
                        chatResponse=_stream_state.get("chatResponse", ""),
                        journeyJson=_stream_state.get("journeyJson", ""),
                        raw_journeyJson=_stream_state.get("raw_journeyJson", ""),
                        handler_content_fallback=_stream_state.get("handler_content_buffer", ""),
                        chat_id=chat_id,
                        project_id=project_id,
                        tenant_id=tenant_id,
                        user_id=user_id,
                        model_used=_stream_state.get("model_used"),
                        journey_created_event_received=_stream_state.get("journey_created_event_received", False),
                        journey_persisted=_stream_state.get("journey_persisted", False),
                        minio_bucket_name=minio_bucket_name,
                        document_path=document_path,
                        workflow_event=_stream_state.get("workflow_step_generation_complete"),
                    )

                    if raw_content:
                        content_length = len(raw_content)
                        content_preview = raw_content[:1000]
                        logger.debug(
                            "[IH ACCUMULATED CONTENT]: length=%d, preview=%r",
                            content_length,
                            content_preview,
                        )
                        formatted_chunks: list[str] = []
                        async for chunk in stream_formatted_response(raw_content):
                            formatted_chunks.append(chunk)

                        formatted_text = "".join(formatted_chunks)
                        should_emit_formatted = True
                        if _stream_state.get("live_content_emitted"):
                            should_emit_formatted = not _is_duplicate_content(
                                formatted_text,
                                _stream_state.get("handler_content_buffer", ""),
                            )

                        if should_emit_formatted:
                            for chunk in formatted_chunks:
                                yield "data: " + json.dumps({"type": "content", "content": chunk}) + "\n\n"

                        _persist_formatted_assistant_message(
                            chat_id=chat_id,
                            project_id=project_id,
                            tenant_id=tenant_id,
                            user_id=user_id,
                            model_used=_stream_state.get("model_used"),
                            formatted_content=formatted_text or raw_content,
                            raw_message=_stream_state.get("raw_journeyJson", ""),
                            minio_bucket_name=minio_bucket_name,
                            document_path=document_path,
                            workflow_event=_stream_state.get("workflow_step_generation_complete"),
                        )
                    # If a journey was created, emit a system event to the client
                    if journey_id:
                        system_event = {
                            "type": "system_generated",
                            "metadata": {
                                "event": "journey_created",
                                "journey_id": str(journey_id),
                                "message": "Journey created successfully and event sent to browser",
                            },
                        }
                        try:
                            yield "data: " + json.dumps(system_event) + "\n\n"
                        except Exception:
                            logger.exception("Failed to yield post-stream journey_created event")

                except Exception:
                    logger.exception("Error processing IH response after stream end")
                finally:
                    _stream_state["ih_handled"] = True

        except Exception:
            logger.debug("Failed to run post-stream IH processing")

        # ensure stream_end and final [DONE] are emitted if handlers didn't
        try:
            if not _stream_state.get("stream_ended"):
                yield "data: " + json.dumps({"type": "stream_end"}) + "\n\n"
                yield "data: [DONE]\n\n"
                _stream_state["stream_ended"] = True
        except Exception:
            logger.debug("Failed to yield final stream_end/[DONE]")
                        
def update_chat_session_title(chat_id: str, title: str):
    """Update the title of a chat session.
    
    Args:
        chat_id: UUID of the chat session
        title: New title to set
    """
    try:
        with Session(engine) as session:
            # Query for the chat session
            statement = select(ChatSession).where(
                ChatSession.chat_id == UUID(chat_id)
            )
            result = session.exec(statement)
            chat_session = result.first()
            
            if chat_session:
                chat_session.title = title
                session.add(chat_session)
                session.commit()
                
            else:
                logger.warning(
                    "Chat session not found for title update: chat_id=%s",
                    chat_id,
                )
    except Exception as e:
        logger.error(
            "Failed to update chat_session title for %s: %s",
            chat_id,
            e,
            exc_info=True,
        )


async def handleIHResponse(
    chatResponse: str,
    journeyJson: str,
    raw_journeyJson: str,
    handler_content_fallback: str,
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    model_used: str | None,
    journey_created_event_received: bool = False,
    journey_persisted: bool = False,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
    workflow_event: dict | None = None,
) -> tuple[UUID | None, str | None, str | None]:
    """Handle the accumulated response from Integration Hub.

    This function processes the chat response and journey JSON,
    prepares raw content for formatting, and creates journey if applicable.

    Args:
        chatResponse: Accumulated chat message content
        journeyJson: Accumulated journey JSON content (including markers)
        chat_id: UUID of the chat session
        project_id: UUID of the project (optional, can be None)
        tenant_id: Tenant identifier
        user_id: User identifier from auth context (JWT)
        model_used: Model used for the response

    Returns:
        Tuple of (journey_id, journey_message_id, raw_content)
    """
    journey_id = None
    journey_message_id = None
    raw_content: str | None = None

    # Process chatResponse - trim out ```json...``` blocks
    if chatResponse:
        remaining_content = chatResponse

        # Remove all ```json...``` blocks using string operations
        while True:
            start = remaining_content.find("```json")
            if start == -1:
                break
            end = remaining_content.find("```", start + 7)
            if end == -1:
                remaining_content = remaining_content[:start]
                break
            remaining_content = remaining_content[:start] + remaining_content[end + 3:]
        remaining_content = remaining_content.strip()

        # Strip EXECUTION_PAYLOAD comment blocks
        while True:
            start = remaining_content.find("<!-- EXECUTION_PAYLOAD")
            if start == -1:
                break
            end = remaining_content.find("-->", start)
            if end == -1:
                remaining_content = remaining_content[:start]
                break
            actual_start = start
            while actual_start > 0 and remaining_content[actual_start - 1] in " \t\r\n":
                actual_start -= 1
            remaining_content = remaining_content[:actual_start] + remaining_content[end + 3:]
        remaining_content = remaining_content.strip()

        # Keep raw content for downstream formatting and persistence.
        if remaining_content:
            raw_content = remaining_content

    if not raw_content and handler_content_fallback and handler_content_fallback.strip():
        raw_content = handler_content_fallback.strip()

    # Process journeyJson - extract and save journey only if journey_created event was received
    # and the journey hasn't already been persisted by `agentic_metadata`.
    if journey_created_event_received and journeyJson and not journey_persisted:
        # Extract JSON content between ```json and ```
        extracted_json = None
        json_start = journeyJson.find("```json")
        if json_start != -1:
            content_start = json_start + 7
            if content_start < len(journeyJson) and journeyJson[content_start] in ("\n", "\r"):
                content_start += 1
            json_end = journeyJson.find("```", content_start)
            if json_end != -1:
                extracted_json = journeyJson[content_start:json_end].strip()

        if extracted_json:

            # Log the journey JSON to conversation history and capture message_id
            try:
                journey_content_to_log = extracted_json
                if workflow_event and isinstance(workflow_event, dict):
                    try:
                        payload = _build_execution_payload_from_draft(chat_id, workflow_event)
                        payload_str = json.dumps(payload, ensure_ascii=False, indent=2)
                        journey_content_to_log = (
                            f"{extracted_json}\n\n<!-- EXECUTION_PAYLOAD ```json\n{payload_str}\n``` -->"
                        )
                    except Exception:
                        journey_content_to_log = extracted_json

                token_count = _estimate_token_count(journey_content_to_log)
                journey_message_id = log_conversation_message(
                    chat_id=chat_id,
                    project_id=project_id,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    message=journey_content_to_log,
                    raw_message=raw_journeyJson,
                    role="Assistant",
                    message_type="journey_json",
                    model_used=model_used,
                    token_count=token_count,
                    minio_bucket_name=minio_bucket_name,
                    document_path=document_path,
                )

                # attach workflow event to journey message if available
                if workflow_event and journey_message_id:
                    try:
                        update_conversation_system_event(journey_message_id, {"workflow_step_generation_complete": workflow_event})
                    except Exception:
                        logger.exception("Failed to attach workflow_event to journey message")
            except Exception:
                logger.exception("Failed to log journey JSON message")

            # Modify and save journey (skip if already persisted)
            try:
                journey_id = modify_and_save_journey(extracted_json, chat_id, project_id)
            except Exception as e:
                logger.error(
                    "Failed to create journey from JSON: %s",
                    e,
                    exc_info=True,
                )
        elif journey_created_event_received and journeyJson and journey_persisted:
            logger.debug("Skipping modify_and_save_journey because journey_persisted flag is set")

    return journey_id, journey_message_id, raw_content


