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
from app.db.models import ChatSession, ConversationHistory, JourneyDraft, Tenant, JourneyChatSession
from app.services.journey_service import create_journey
from app.services.visualization_service import VisualizationService

logger = logging.getLogger(__name__)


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
            
            return chat_session.model_dump(mode="json")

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
    """Return chat sessions filtered by tenant_id and user_id.

    Args:
        tenant_id: Tenant identifier
        user_id: User identifier

    Returns:
        List of chat_session rows as dictionaries
    """
    try:
        with Session(engine) as session:
            # Query for chat sessions
            statement = (
                select(ChatSession)
                .where(ChatSession.tenant_id == tenant_id)
                .where(ChatSession.user_id == user_id)
                .order_by(
                    desc(ChatSession.last_activity_at),
                    desc(ChatSession.created_at)
                )
            )
            result = session.exec(statement)
            chat_sessions = result.all()
            
            return [cs.model_dump(mode="json") for cs in chat_sessions]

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
            
            return chat_session.model_dump(mode="json")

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


def _estimate_token_count(text: str) -> int:
    """Estimate token count using a simple heuristic.

    Approximates tokens as roughly 1 token per 4 characters.

    Args:
        text: The text to count tokens for

    Returns:
        Estimated token count
    """
    # Simple heuristic: approximately 1 token per 4 characters
    return max(1, len(text) // 4)


def determine_message_type(task_name: str | None) -> str:
    """Determine message type based on task_name from stream_end event.

    Args:
        task_name: Task name from the stream_end event

    Returns:
        "chat_message" if task_name is "conversation", "journey_json" if task_name is "journey",
        defaults to "chat_message" if task_name is None or unrecognized
    """
    if task_name == "journey":
        return "journey_json"
    return "chat_message"


def _extract_visualization_content(visualization_output: str) -> dict:
    """Extract HTML and Markdown content from visualization output.
    
    Parses the visualization_output JSON string to extract html_content and md_content.
    If parsing fails or expected keys are missing, falls back to treating the entire
    output as HTML content (for legacy payloads).
    
    Args:
        visualization_output: JSON string containing visualization data with html_content and md_content,
                             or raw HTML string for legacy payloads
        
    Returns:
        Dictionary with keys:
            - html_output: Extracted HTML content or raw output on parse failure
            - md_output: Extracted Markdown content or None
            
    Example:
        New format: {"html_content": "...", "md_content": "..."}
        Legacy format (raw HTML): falls back to html_output = visualization_output
    """
    html_output = None
    md_output = None
    
    try:
        if isinstance(visualization_output, str):
            viz_data = json.loads(visualization_output)
            if isinstance(viz_data, dict):
                html_output = viz_data.get("html_content")
                md_output = viz_data.get("md_content")
                
                # If neither key exists, fall back to treating entire output as HTML
                if html_output is None and md_output is None:
                    logger.info(
                        "No html_content or md_content found in parsed JSON; "
                        "falling back to treating entire output as HTML (legacy payload)"
                    )
                    html_output = visualization_output
            else:
                # Parsed JSON but not a dict; treat entire output as HTML fallback
                logger.info(
                    "Parsed JSON is not a dict; falling back to treating entire output as HTML"
                )
                html_output = visualization_output
    except (json.JSONDecodeError, TypeError) as e:
        # JSON parse failed; fall back to treating entire output as HTML (legacy payload)
        logger.info(
            "Failed to parse visualization_output as JSON: %s. "
            "Falling back to treating entire output as HTML (legacy payload).",
            e
        )
        html_output = visualization_output
    
    return {
        "html_output": html_output,
        "md_output": md_output
    }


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
        agent_metadata = match.get("agentMetadata", {})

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
        journey_dict = create_journey(
            chat_id=str(chat_id),
            flow_json=modified_flow,
            project_id=str(project_id) if project_id else None,
        )
        return UUID(journey_dict["journey_id"])
    except Exception as e:
        logger.error(
            "Failed to create journey for chat %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise


def get_journey_for_chat(chat_id: UUID) -> tuple[UUID | None, dict | None]:
    """Return (journey_id, flow) for a journey linked to the given chat, or (None, None).

    This performs a read-only lookup and will not create any new journey.
    """
    try:
        with Session(engine) as session:
            stmt = select(JourneyChatSession).where(JourneyChatSession.chat_id == UUID(str(chat_id)))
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


def format_conversation_context(
    message: str,
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
) -> list[dict]:
    """Build Integration Hub message context from stored conversation history.

    Retrieves full chat history for the provided chat session and tenant, keeps only
    supported roles (``user`` and ``assistant``), and maps each record to the payload
    shape expected by Integration Hub: ``{"role": ..., "content": ...}``.
    For each historical record, ``raw_content`` is preferred when available,
    otherwise ``content`` is used.

    The current user message is appended only when it is not already the final
    user entry in history, preventing duplicate consecutive user prompts.

    Args:
        message: Current user prompt to include in context.
        chat_id: Chat session UUID.
        tenant_id: Tenant identifier.
        user_id: User identifier from auth context (JWT).

    Returns:
        Ordered list of message dictionaries with ``role`` and ``content`` keys.
    """
    # Retrieve conversation history
    history = get_conversation_history_with_raw_content(
        str(chat_id),
        tenant_id,
        user_id=user_id,
    )
    
    # Build messages array with full conversation history, normalizing role
    messages = []
    for msg in history:
        role = msg["role"].lower()
        if role not in ("user", "assistant"):
            continue  # skip invalid roles
        messages.append({
            "role": role,
            "content": msg["raw_content"] or msg["content"]
        })

    # Add the current user message only if it's not already the last message in history
    if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != message:
        messages.append({
            "role": "user",
            "content": message
        })
    
    return messages


def update_user_message_with_ih_payload(
    user_message_id: str,
    payload: dict,
) -> None:
    """Update a user's conversation_history record with the IH payload in system_event.
    
    Args:
        user_message_id: UUID of the user's message to update
        payload: Integration Hub request payload to store
    """
    try:
        with Session(engine) as session:
            statement = select(ConversationHistory).where(
                ConversationHistory.message_id == UUID(user_message_id)
            )
            result = session.exec(statement)
            conversation_record = result.first()
            
            if conversation_record:
                conversation_record.system_event = payload
                session.add(conversation_record)
                session.commit()
                logger.info(
                    "Updated user message %s with IH payload in system_event",
                    user_message_id,
                )
            else:
                logger.warning(
                    "User message %s not found for IH payload update",
                    user_message_id,
                )
    except Exception as e:
        logger.error(
            "Failed to update user message with IH payload: %s",
            e,
            exc_info=True,
        )


def update_journey_message_with_system_event(
    journey_message_id: str,
    system_event: dict,
) -> None:
    """Update a journey message's conversation_history record with system_event data.
    
    Args:
        journey_message_id: UUID of the journey message to update
        system_event: System event data containing journey creation details
    """
    try:
        with Session(engine) as session:
            statement = select(ConversationHistory).where(
                ConversationHistory.message_id == UUID(journey_message_id)
            )
            result = session.exec(statement)
            conversation_record = result.first()
            
            if conversation_record:
                conversation_record.system_event = system_event
                session.add(conversation_record)
                session.commit()
                logger.info(
                    "Updated journey message %s with system_event data",
                    journey_message_id,
                )
            else:
                logger.warning(
                    "Journey message %s not found for system_event update",
                    journey_message_id,
                )
    except Exception as e:
        logger.error(
            "Failed to update journey message with system_event: %s",
            e,
            exc_info=True,
        )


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

    # Build messages array using format_conversation_context
    messages = format_conversation_context(message, chat_id, tenant_id, user_id)
    
    # Build the request payload
    payload = {
        "messages": messages,
        "stream": True,
        "agentic_mode": True,
    }

    if documents:
        payload["documents"] = documents

    logger.info("\n\nPayload: %s\n\n", payload)

    # Update the user's conversation_history record with the IH payload in system_event
    if user_message_id:
        update_user_message_with_ih_payload(user_message_id, payload)

    headers = {
        "accept": "application/json",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }

    # Construct URL properly, removing trailing slash from base URL if present
    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/chat/completions/stream"

    logger.info("Streaming chat completion from IH: %s", url)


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

    try:
        async with httpx.AsyncClient(timeout=300.0) as client:
            async with client.stream(
                "POST", url, json=payload, headers=headers
            ) as response:
                response.raise_for_status()

                async for line in response.aiter_lines():
                    if line.startswith("data: "):
                        data_str = line[6:]
                        # Parse the JSON
                        try:
                            event_data = json.loads(data_str)
                        except Exception:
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
                                    logger.info(f"Extracted and updated journey title: {journey_title}")
                                metadata_buffer = ""
                        
                        if data_str == "[DONE]":
                            yield "data: [DONE]\n\n"
                            break

                        try:
                            event_data = json.loads(data_str)
                            event_type = event_data.get("type")
                            # Log every event type and its data
                            logger.info(
                                f"[IH STREAM EVENT] type={event_type} data={data_str}"
                            )
                            if event_type == "journey_run_started":
                                stream_start_event = {"type": "stream_start"}
                                yield f"data: {json.dumps(stream_start_event)}\n\n"
                                content = event_data.get("message")
                                stream_content_event = {
                                    "type": "content",
                                    "content": f"{content}.\n\nPlease switch to the Preview tab to review the output of each step. \n\n",
                                }
                                yield f"data: {json.dumps(stream_content_event)}\n\n"

                                journey_run_started_event = {
                                    "type": "system_generated",
                                    "metadata": {
                                        "event": "journey_run_started",
                                        "message": "Journey run has started",
                                    },
                                }
                                yield f"data: {json.dumps(journey_run_started_event)}\n\n"
                                continue

                            # Handle incremental journey building events
                            if event_type == "journey_building_context":
                                try:
                                    current_step = int(event_data.get("current_step", 0))
                                except Exception:
                                    logger.warning("Invalid current_step in journey_building_context: %s", event_data.get("current_step"))
                                    continue

                                step_name = event_data.get("step_name") or ""

                                # Build step object compatible with our flow_json format
                                step_obj = {
                                    "id": str(uuid.uuid4()),
                                    "phaseId": None,
                                    "parentStepId": None,
                                    "order": current_step,
                                    "stepIndex": current_step,
                                    "phaseTitle": None,
                                    "phaseDescription": None,
                                    "stepNo": f"{current_step}",
                                    "step_id": f"Step {current_step}",
                                    "stepName": step_name,
                                    "stepDescription": None,
                                    "stepPre-Requisite": None,
                                    "count": None,
                                    "status": "",
                                    "stepType": "independent",
                                    "layout": {"rowIndex": current_step},
                                    "agent": {"name": "", "model": model_used or "", "type": ""},
                                    "users": [],
                                    "documents": [],
                                }

                                if current_step == 1:
                                    try:
                                        found_jid, found_flow = get_journey_for_chat(chat_id)
                                        if found_jid:
                                            # Update existing journey draft at step 1 (index 0)
                                            append_step_to_journey_draft_ex(
                                                journey_id=found_jid,
                                                project_id=project_id,
                                                step_obj=step_obj,
                                                create_if_missing=True,
                                                insert_index=1,
                                            )
                                            journey_building_journey_id = found_jid
                                            journey_building_flow = found_flow or {"steps": []}
                                            # Keep in-memory flow in sync (best-effort)
                                            steps = journey_building_flow.setdefault("steps", [])
                                            if len(steps) >= 1:
                                                steps[0] = step_obj
                                            else:
                                                steps.insert(0, step_obj)

                                            updated_event = {
                                                "type": "system_generated",
                                                "metadata": {
                                                    "event": "journey_created",
                                                    "journey_id": str(journey_building_journey_id),
                                                    "current_step": current_step,
                                                    "step": step_obj,
                                                    "flow": journey_building_flow,
                                                },
                                            }
                                            yield f"data: {json.dumps(updated_event)}\n\n"
                                        else:
                                            # No existing journey; create as before
                                            created = create_journey(
                                                chat_id=str(chat_id),
                                                flow_json={"steps": [step_obj]},
                                                project_id=str(project_id) if project_id else None,
                                            )
                                            journey_building_journey_id = UUID(created["journey_id"])
                                            journey_building_flow = {"steps": [step_obj]}

                                            created_event = {
                                                "type": "system_generated",
                                                "metadata": {
                                                    "event": "journey_created",
                                                    "journey_id": str(journey_building_journey_id),
                                                    "current_step": current_step,
                                                    "step": step_obj,
                                                    "flow": journey_building_flow,
                                                },
                                            }
                                            yield f"data: {json.dumps(created_event)}\n\n"
                                    except Exception as e:
                                        logger.error("Failed to create/update journey for incremental build: %s", e, exc_info=True)
                                else:
                                    if journey_building_journey_id:
                                        try:
                                            append_step_to_journey_draft_ex(
                                                journey_id=journey_building_journey_id,
                                                project_id=project_id,
                                                step_obj=step_obj,
                                                create_if_missing=False,
                                                insert_index=current_step,
                                            )
                                            # keep in-memory flow updated
                                            if journey_building_flow is None:
                                                journey_building_flow = {"steps": [step_obj]}
                                            else:
                                                journey_building_flow.setdefault("steps", []).append(step_obj)

                                            appended_event = {
                                                "type": "system_generated",
                                                "metadata": {
                                                    "event": "journey_created",
                                                    "journey_id": str(journey_building_journey_id),
                                                    "current_step": current_step,
                                                    "step": step_obj,
                                                    "flow": journey_building_flow,
                                                },
                                            }
                                            yield f"data: {json.dumps(appended_event)}\n\n"
                                        except Exception as e:
                                            logger.error("Failed to append step to journey draft: %s", e, exc_info=True)
                                    else:
                                        try:
                                            found_jid, found_flow = get_journey_for_chat(chat_id)
                                            if found_jid:
                                                journey_building_journey_id = found_jid
                                                journey_building_flow = found_flow or {"steps": []}
                                                try:
                                                    append_step_to_journey_draft_ex(
                                                        journey_id=journey_building_journey_id,
                                                        project_id=project_id,
                                                        step_obj=step_obj,
                                                        create_if_missing=False,
                                                        insert_index=current_step,
                                                    )
                                                    journey_building_flow.setdefault("steps", []).append(step_obj)
                                                    appended_event = {
                                                        "type": "system_generated",
                                                        "metadata": {
                                                            "event": "journey_created",
                                                            "journey_id": str(journey_building_journey_id),
                                                            "current_step": current_step,
                                                            "step": step_obj,
                                                            "flow": journey_building_flow,
                                                        },
                                                    }
                                                    yield f"data: {json.dumps(appended_event)}\n\n"
                                                except Exception as e:
                                                    logger.error("Failed to append step to found journey draft: %s", e, exc_info=True)
                                            else:
                                                logger.warning(
                                                    "Received journey_building_context for step %s but no existing draft found for chat %s; skipping creation per policy",
                                                    current_step,
                                                    chat_id,
                                                )
                                        except Exception as e:
                                            logger.error("Error looking up journey for chat %s: %s", chat_id, e, exc_info=True)

                                    continue
                            
                            if journey_run_completed_flag:
                                if event_type == "content":
                                    content = event_data.get("content")
                                    stream_content_event = {
                                        "type": "content",
                                        "content": f"{content}\n\n",
                                    }
                                    yield f"data: {json.dumps(stream_content_event)}\n\n"
                                    stream_content_end = {"type": "stream_end"}
                                    yield f"data: {json.dumps(stream_content_end)}\n\n"
                                    yield "data: [DONE]\n\n"
                                    continue

                            if event_type == "journey_run_completed":
                                journey_run_completed_flag = True
                                content = event_data.get("message")
                                stream_content_event = {
                                    "type": "content",
                                    "content": f"{content}\n\n",
                                }
                                yield f"data: {json.dumps(stream_content_event)}\n\n"

                                journey_run_completed_event = {
                                    "type": "system_generated",
                                    "metadata": {
                                        "event": "journey_run_completed",
                                        "message": "Journey run has completed",
                                    },
                                }
                                yield f"data: {json.dumps(journey_run_completed_event)}\n\n"
                                continue

                            # Check for step completion events and save visualization
                            if (
                                event_type
                                and event_type.startswith("Step:")
                                and event_type.endswith("_completed")
                                and "output" in event_data
                            ):
                                visualization_output = event_data["output"]
                                if visualization_output and isinstance(visualization_output, str):
                                    message_id = log_conversation_message(
                                        chat_id=chat_id,
                                        project_id=project_id,
                                        tenant_id=tenant_id,
                                        user_id=user_id,
                                        message=visualization_output,
                                        raw_message=json.dumps(event_data),
                                        role="Assistant",
                                        message_type="visualization",
                                        model_used=model_used,
                                        minio_bucket_name=minio_bucket_name,
                                        document_path=document_path,
                                    )
                                    
                                    # Extract html_output and md_output from visualization_output
                                    extracted_content = _extract_visualization_content(visualization_output)
                                    html_output = extracted_content["html_output"]
                                    md_output = extracted_content["md_output"]
                                    
                                    logger.info(
                                        f"[VIS DEBUG] Extracted content - has_html={html_output is not None}, has_md={md_output is not None}"
                                    )
                                    
                                    # Save visualization
                                    journey = None
                                    flow_json = None
                                    step_uuid = None
                                    uuid_step = None
                                    visualization_saved = False  # Track if at least one visualization was successfully stored

                                    try:
                                        journey_id_val = None
                                        with Session(engine) as session:
                                            statement = (
                                                select(JourneyDraft)
                                                .where(
                                                    JourneyDraft.project_id
                                                    == project_id
                                                )
                                                .order_by(desc(JourneyDraft.updated_at))
                                            )
                                            journey = session.exec(statement).first()

                                            if journey:
                                                journey_id_val = getattr(
                                                    journey, "journey_id", None
                                                )
                                                # Get flow_json safely
                                                flow_json = getattr(
                                                    journey, "flow_json", None
                                                )
                                                if flow_json is None:
                                                    flow_json = getattr(
                                                        journey, "flow", None
                                                    )

                                                logger.info(
                                                    f"[VIS DEBUG] flow_json type={type(flow_json)} value={str(flow_json)[:500]}"
                                                )

                                                # If flow_json is a string, try to parse it
                                                if isinstance(flow_json, str):
                                                    import json as _json

                                                    try:
                                                        flow_json = _json.loads(
                                                            flow_json
                                                        )
                                                        logger.info(
                                                            "[VIS DEBUG] flow_json successfully parsed from string."
                                                        )
                                                    except Exception as e:
                                                        logger.error(
                                                            f"[VIS DEBUG] Failed to parse flow_json string: {e}"
                                                        )
                                                        flow_json = None

                                                event_step_id = event_data.get(
                                                    "step_id"
                                                )
                                                logger.info(
                                                    f"[VIS DEBUG] event_step_id={event_step_id}"
                                                )

                                                # Find matching step UUID
                                                if (
                                                    flow_json
                                                    and event_step_id
                                                    and isinstance(flow_json, dict)
                                                ):
                                                    steps = flow_json.get("steps", [])

                                                    logger.info(
                                                        f"[VIS DEBUG] total_steps={len(steps)}"
                                                    )
                                                    logger.info(
                                                        f"[VIS DEBUG] steps dump: {[{k: v for k, v in step_obj.items()} for step_obj in steps]}"
                                                    )

                                                    for idx, step_obj in enumerate(
                                                        steps
                                                    ):
                                                        logger.info(
                                                            f"[VIS DEBUG] step[{idx}] keys: {list(step_obj.keys())}, values: {step_obj}"
                                                        )
                                                        step_id_val = step_obj.get(
                                                            "step_id"
                                                        )

                                                        logger.debug(
                                                            f"[VIS DEBUG] comparing step_id={step_id_val} "
                                                            f"with event_step_id={event_step_id}"
                                                        )

                                                        if str(step_id_val) == str(
                                                            event_step_id
                                                        ):
                                                            step_uuid = step_obj.get(
                                                                "id"
                                                            )
                                                            logger.info(
                                                                f"[VIS DEBUG] matched step_uuid={step_uuid}"
                                                            )
                                                            break

                                                    if not step_uuid:
                                                        logger.warning(
                                                            f"[VIS DEBUG] No matching step found for event_step_id={event_step_id}"
                                                        )

                                        # Safe UUID conversion
                                        if step_uuid:
                                            try:
                                                uuid_step = uuid.UUID(
                                                    str(step_uuid).strip()
                                                )
                                            except (ValueError, TypeError) as e:
                                                logger.error(
                                                    f"[VIS DEBUG] Invalid step_uuid={step_uuid}, error={e}"
                                                )
                                                uuid_step = None
                                        else:
                                            logger.warning(
                                                f"[VIS DEBUG] step_uuid is None for event_step_id={event_data.get('step_id')}"
                                            )

                                        # Always validate message_id too
                                        try:
                                            message_uuid = uuid.UUID(str(message_id))
                                        except (ValueError, TypeError) as e:
                                            logger.error(
                                                f"[VIS DEBUG] Invalid message_id={message_id}, error={e}"
                                            )
                                            raise

                                        # Open a new session for VisualizationService
                                        with Session(engine) as vis_session:
                                            vis_service = VisualizationService(
                                                vis_session
                                            )

                                            if uuid_step is not None:
                                                if html_output:
                                                    vis_service.store_visual_output(
                                                        message_id=message_uuid,
                                                        visualization_type="html",
                                                        visualization_output=html_output,
                                                        raw_output=event_data,
                                                        step_id=uuid_step,
                                                        journey_id=journey_id_val,
                                                    )
                                                    visualization_saved = True
                                                    logger.info(
                                                        f"[VIS DEBUG] Saved HTML visualization | message_id={message_uuid}, "
                                                        f"step_uuid={uuid_step}, journey_id={journey_id_val}"
                                                    )
                                                
                                                if md_output:
                                                    vis_service.store_visual_output(
                                                        message_id=message_uuid,
                                                        visualization_type="markdown",
                                                        visualization_output=md_output,
                                                        raw_output=event_data,
                                                        step_id=uuid_step,
                                                        journey_id=journey_id_val,
                                                    )
                                                    visualization_saved = True
                                                    logger.info(
                                                        f"[VIS DEBUG] Saved Markdown visualization | message_id={message_uuid}, "
                                                        f"step_uuid={uuid_step}, journey_id={journey_id_val}"
                                                    )
                                                
                                                if not visualization_saved:
                                                    logger.warning(
                                                        f"[VIS DEBUG] Visualization not saved: no valid html_output or md_output extracted "
                                                        f"(html_output={html_output is not None}, md_output={md_output is not None})"
                                                    )
                                            else:
                                                logger.warning(
                                                    f"[VIS DEBUG] Visualization not saved: step_id is None (event_data={event_data})"
                                                )

                                        visualization_event = {
                                            "type": "system_generated",
                                            "metadata": {
                                                "event": f"{event_type}",
                                                "step_id": str(uuid_step)
                                                if uuid_step
                                                else None,
                                                "message": (
                                                    f"{event_type} visualization saved successfully"
                                                    if visualization_saved
                                                    else (
                                                        f"{event_type} visualization received but not saved: no valid html/markdown content extracted"
                                                        if uuid_step
                                                        else f"{event_type} visualization received but not saved due to missing step_id"
                                                    )
                                                ),
                                            },
                                        }
                                        yield f"data: {json.dumps(visualization_event)}\n\n"

                                    except Exception as e:
                                        logger.error(
                                            f"Failed to save visualization: {e}",
                                            exc_info=True,
                                        )

                            # Handle stream_start event
                            if event_type == "stream_start":
                                yield f"data: {json.dumps({'type': 'stream_start'})}\n\n"
                                # Extract model if available
                                if "model" in event_data:
                                    model_used = event_data["model"]
                                continue

                            # Handle stream_end event
                            if event_type == "stream_end":
                                # Process accumulated responses before yielding stream_end
                                journey_id, journey_message_id = await handleIHResponse(
                                    chatResponse=chatResponse,
                                    journeyJson=journeyJson,
                                    raw_journeyJson=raw_journeyJson,
                                    chat_id=chat_id,
                                    project_id=project_id,
                                    tenant_id=tenant_id,
                                    user_id=user_id,
                                    model_used=model_used,
                                    journey_created_event_received=journey_created_event_received,
                                    minio_bucket_name=minio_bucket_name,
                                    document_path=document_path,
                                )

                                # If journey was created, yield system_generated event and update journey message
                                if journey_id:
                                    system_event = {
                                        "type": "system_generated",
                                        "metadata": {
                                            "event": "journey_created",
                                            "journey_id": str(journey_id),
                                            "message": "Journey created successfully and event sent to browser",
                                        },
                                    }
                                    
                                    # Update the journey message with system_event data
                                    if journey_message_id:
                                        update_journey_message_with_system_event(
                                            journey_message_id,
                                            system_event,
                                        )
                                    
                                    yield f"data: {json.dumps(system_event)}\n\n"
                                    logger.info(
                                        "Yielded journey_created system event: journey_id=%s",
                                        journey_id,
                                    )

                                # Yield stream_end event
                                yield f"data: {json.dumps({'type': 'stream_end'})}\n\n"
                                continue

                            # Process chat completion chunks with content and journey mode markers
                            if event_data.get("object") == "chat.completion.chunk" and event_data.get("choices"):
                                delta = event_data["choices"][0].get("delta", {})

                                # Extract content from delta
                                content = delta.get("content")
                                raw_journeyJson += content if content else ""
                                if content:
                                    # Check for journey mode markers
                                    if content == journey_offset_marker:
                                        is_journey_mode = True
                                        journeyJson += content
                                        logger.debug(
                                            "Journey mode started with marker: %s",
                                            journey_offset_marker,
                                        )
                                        continue

                                    if is_journey_mode:
                                        journeyJson += content
                                        if content == "-->":
                                            is_journey_mode = False
                                            logger.debug(
                                                "Journey mode ended with marker: -->"
                                            )
                                        continue
                                    else:
                                        # Regular chat content - yield to frontend
                                        chatResponse += content
                                        yield f"data: {json.dumps({'type': 'content', 'content': content})}\n\n"

                                # Track model if not yet set
                                if "model" in event_data and not model_used:
                                    model_used = event_data["model"]

                            # Handle journey_created event - set flag and skip
                            elif event_type == "journey_created":
                                journey_created_event_received = True
                                logger.debug("Received journey_created event")
                                continue

                            # Skip other event types (agentic_metadata, etc.)
                            elif event_type == "agentic_metadata":
                                continue

                        except json.JSONDecodeError as e:
                            logger.warning("Failed to parse stream event: %s", e)
                            continue

    except httpx.HTTPError as e:
        logger.error("Error streaming from Integration Hub: %s", e)
        raise
                        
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
                
                logger.info(
                    "Updated chat_session title: chat_id=%s, title=%s",
                    chat_id,
                    title,
                )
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
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    model_used: str | None,
    journey_created_event_received: bool = False,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
) -> tuple[UUID | None, str | None]:
    """Handle the accumulated response from Integration Hub.

    This function processes the chat response and journey JSON,
    logs them to conversation history, and creates journey if applicable.

    Args:
        chatResponse: Accumulated chat message content
        journeyJson: Accumulated journey JSON content (including markers)
        chat_id: UUID of the chat session
        project_id: UUID of the project (optional, can be None)
        tenant_id: Tenant identifier
        user_id: User identifier from auth context (JWT)
        model_used: Model used for the response

    Returns:
        Tuple of (journey_id, journey_message_id) if a journey was created, (None, None) otherwise
    """
    logger.info(
        "Handling IH response: chat_id=%s, chatResponse_length=%d, journeyJson_length=%d, journey_created_event_received=%s",
        chat_id,
        len(chatResponse),
        len(journeyJson),
        journey_created_event_received,
    )

    journey_id = None
    journey_message_id = None

    # Process chatResponse - trim out ```json...``` blocks
    if chatResponse:
        remaining_content = chatResponse


        # Pattern to match ```json...``` blocks
        pattern = r"```json\s*.*?\s*```"
        remaining_content = re.sub(
            pattern, "", remaining_content, flags=re.DOTALL
        ).strip()

        # Log remaining content if any
        if remaining_content:
            token_count = _estimate_token_count(remaining_content)
            log_conversation_message(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                message=remaining_content,
                raw_message=raw_journeyJson,
                role="Assistant",
                message_type="chat_message",
                model_used=model_used,
                token_count=token_count,
                minio_bucket_name=minio_bucket_name,
                document_path=document_path,
            )
            logger.info(
                "Logged chat response: chat_id=%s, length=%d",
                chat_id,
                len(remaining_content),
            )

    # Process journeyJson - extract and save journey only if journey_created event was received
    if journey_created_event_received and journeyJson:
        # Extract JSON content between ```json and ```

        json_pattern = r"```json\s*(.+?)\s*```"
        json_match = re.search(json_pattern, journeyJson, re.DOTALL)

        if json_match:
            extracted_json = json_match.group(1).strip()

            # Log the journey JSON to conversation history and capture message_id
            token_count = _estimate_token_count(extracted_json)
            journey_message_id = log_conversation_message(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                message=extracted_json,
                raw_message=raw_journeyJson,
                role="Assistant",
                message_type="journey_json",
                model_used=model_used,
                token_count=token_count,
                minio_bucket_name=minio_bucket_name,
                document_path=document_path,
            )
            logger.info(
                "Logged journey JSON: chat_id=%s, message_id=%s, length=%d",
                chat_id,
                journey_message_id,
                len(extracted_json),
            )

            # Modify and save journey
            try:
                journey_id = modify_and_save_journey(extracted_json, chat_id, project_id)
                logger.info(
                    "Journey created: journey_id=%s, chat_id=%s",
                    journey_id,
                    chat_id,
                )
            except Exception as e:
                logger.error(
                    "Failed to create journey from JSON: %s",
                    e,
                    exc_info=True,
                )

    return journey_id, journey_message_id


def tenant_exists(tenant_id: str) -> bool:
    """Check if a tenant exists in the tenant table.

    Args:
        tenant_id: Tenant identifier

    Returns:
        True if tenant exists, False otherwise

    Raises:
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            statement = select(Tenant).where(Tenant.tenant_id == tenant_id)
            result = session.exec(statement)
            return result.first() is not None

    except Exception as e:
        logger.error(
            "Error checking tenant existence for tenant %s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to check tenant existence", details=str(e)
        ) from e


def create_tenant(
    tenant_id: str, name: str | None = None, region: str | None = None
) -> None:
    """Create a new tenant in the tenant table.

    Args:
        tenant_id: Tenant identifier
        name: Tenant name (optional)
        region: Tenant region (optional)

    Raises:
        DatabaseError: If insert fails
    """
    try:
        with Session(engine) as session:
            tenant = Tenant(
                tenant_id=tenant_id,
                name=name,
                region=region,
            )
            session.add(tenant)
            session.commit()
            
            logger.info(
                "Created tenant: tenant_id=%s, name=%s, region=%s",
                tenant_id,
                name,
                region,
            )

    except Exception as e:
        logger.error(
            "Error creating tenant %s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to create tenant", details=str(e)) from e


def log_conversation_message(
    chat_id: UUID,
    project_id: UUID | None,
    tenant_id: str,
    user_id: str,
    message: str,
    raw_message: str,
    role: str,
    message_type: str = "chat_message",
    model_used: str | None = None,
    token_count: int | None = None,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
) -> str:
    """Log a message to the conversation_history table.

    Ensures tenant exists before logging. If tenant doesn't exist, creates it with name and region as null.

    Args:
        chat_id: UUID of the chat session
        project_id: UUID of the project (optional, can be None)
        tenant_id: Tenant identifier
        user_id: User identifier from auth context (JWT)
        message: Message content
        role: Role of the message sender (e.g., "User", "Assistant")
        message_type: Type of message ("chat_message" or "journey_json")
        model_used: Model used to generate the response (optional, for assistant messages)
        token_count: Number of tokens in the message (optional)

    Returns:
        The message_id of the logged message

    Raises:
        DatabaseError: If the insert fails
    """
    # Ensure tenant exists, create if necessary
    if not tenant_exists(tenant_id):
        create_tenant(tenant_id=tenant_id, name=tenant_id)

    try:
        with Session(engine) as session:
            if not user_id:
                raise DatabaseError(
                    message="User ID is required to log conversation history",
                    details=f"chat_id={chat_id}"
                )
            
            conversation_message = ConversationHistory(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                role=role,
                content=message,
                raw_content=raw_message,
                type=message_type,
                model_used=model_used,
                token_count=token_count,
                minio_bucket_name=minio_bucket_name,
                document_path=document_path,
                created_at=datetime.now(timezone.utc),
            )
            
            session.add(conversation_message)
            session.commit()
            session.refresh(conversation_message)
            
            logger.info(
                "Logged message to conversation_history: message_id=%s, chat_id=%s, project_id=%s, type=%s",
                conversation_message.message_id,
                chat_id,
                project_id,
                message_type,
            )
            return str(conversation_message.message_id)

    except Exception as e:
        logger.error(
            "Error logging message to conversation_history for chat %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to log conversation message", details=str(e)
        ) from e


def get_conversation_history(
    chat_id: str,
    tenant_id: str,
    user_id: str | None = None,
) -> list[dict]:
    """Retrieve conversation history for a given chat session (without raw_content).

    Args:
        chat_id: UUID of the chat session
        tenant_id: Tenant identifier
        user_id: Optional user identifier for ownership scoping

    Returns:
        List of conversation messages ordered by created_at (raw_content excluded)

    Raises:
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
            )

            # Only filter by user_id when it's explicitly provided.
            if user_id is not None:
                stmt = stmt.where(ConversationHistory.user_id == user_id)

            stmt = stmt.order_by(getattr(ConversationHistory, "created_at"))

            result = session.exec(stmt)
            messages = result.all()
            
            # Convert to dict and exclude raw_content
            return [
                {
                    **msg.model_dump(mode="json"),
                    "raw_content": None
                }
                for msg in messages
            ]

    except Exception as e:
        logger.error(
            "Error retrieving conversation history for chat %s and tenant %s: %s",
            chat_id,
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve conversation history", details=str(e)
        ) from e


def get_conversation_history_with_raw_content(
    chat_id: str,
    tenant_id: str,
    user_id: str,
) -> list[dict]:
    """Retrieve conversation history for a given chat session (with raw_content).

    Args:
        chat_id: UUID of the chat session
        tenant_id: Tenant identifier
        user_id: User identifier from auth context (JWT)

    Returns:
        List of conversation messages ordered by created_at (including raw_content)

    Raises:
        DatabaseError: If query fails
    """
    try:
        with Session(engine) as session:
            statement = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == UUID(chat_id))
                .where(ConversationHistory.tenant_id == tenant_id)
                .where(ConversationHistory.user_id == user_id)
                .order_by(getattr(ConversationHistory, "created_at"))
            )
            result = session.exec(statement)
            messages = result.all()
            
            return [msg.model_dump(mode="json") for msg in messages]

    except Exception as e:
        logger.error(
            "Error retrieving conversation history with raw content for chat %s and tenant %s: %s",
            chat_id,
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve conversation history with raw content", details=str(e)
        ) from e