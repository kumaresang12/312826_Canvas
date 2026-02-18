import contextlib
import json
import logging
import uuid
from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
from uuid import UUID
import re
import httpx
from psycopg.rows import dict_row
from sqlmodel import Session, desc, select

from app.api.exceptions import DatabaseError
from app.core.config import settings
from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory, JourneyDraft
from app.db.postgres import get_connection
from app.models.chat import IntegrationHubResponse
from app.services.journey_service import create_journey
from app.services.visualization_service import VisualizationService

logger = logging.getLogger(__name__)


def mock_integration_hub_call(
    _tenant_id: str,
    _user_id: str,
    _context: str,
    _journey_id: str,
    _access_token: str,
) -> IntegrationHubResponse:
    """Mock function to simulate Integration Hub API call.

    This function simulates a POST request to:
    integrationHub/v1/afal/chat/sessions

    Args:
        _tenant_id: Tenant identifier (unused in mock)
        _user_id: User identifier (unused in mock)
        _context: Chat context (unused in mock)
        _journey_id: Journey identifier (unused in mock)
        _access_token: JWT access token for authentication (unused in mock)

    Returns:
        IntegrationHubResponse with generated session_id, status, and expiration

    Note:
        This is a mock implementation. Replace with actual HTTP request
        when Integration Hub endpoint is configured.
    """
    # Generate a mock session_id
    session_id = str(uuid.uuid4())

    # Mock response
    return IntegrationHubResponse(
        session_id=session_id,
        status="active",
        expires_at=datetime.now(UTC) + timedelta(hours=24),
    )


def create_chat_session(
    project_id: str,
    tenant_id: str,
    user_id: str,
    status: str = "Active",
    memory_id: str | None = None,
) -> dict:
    """Create a new chat_session DB row and return the inserted record as dict.

    Inserts:
      chat_id (uuid), project_id (uuid), tenant_id, user_id, status, memory_id, created_at, last_activity_at
    """
    chat_id = str(uuid.uuid4())
    title = ""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                INSERT INTO chat_session (
                    chat_id, project_id, tenant_id, user_id, title, status, memory_id, created_at, last_activity_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, now(), now())
                RETURNING
                    chat_id::text, project_id::text, tenant_id, user_id, title, status, memory_id, created_at, last_activity_at
                """,
                (chat_id, project_id, tenant_id, user_id, title, status, memory_id),
            )
            row = cur.fetchone()
        conn.commit()

        if not row:
            raise DatabaseError(message="Failed to insert chat_session")

        return ChatSession.model_validate(row).model_dump()

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error creating chat_session for project %s: %s",
            project_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to create chat_session", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def upsert_chat_session(
    project_id: str,
    tenant_id: str,
    user_id: str,
    status: str,
    memory_id: str | None,
) -> dict:
    """Update or create a chat_session for a project_id/user_id combination.

    If a chat_session exists, update status, memory_id, and last_activity_at.
    Otherwise, create a new chat_session using the same insertion logic.
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT chat_id::text
                FROM chat_session
                WHERE project_id = %s AND user_id = %s
                LIMIT 1
                """,
                (project_id, user_id),
            )
            row = cur.fetchone()

            if row:
                cur.execute(
                    """
                    UPDATE chat_session
                    SET status = %s,
                        memory_id = %s,
                        last_activity_at = now()
                    WHERE project_id = %s AND user_id = %s
                    RETURNING
                        chat_id::text, project_id::text, tenant_id, user_id, title, status, memory_id, created_at, last_activity_at
                    """,
                    (status, memory_id, project_id, user_id),
                )
                updated = cur.fetchone()
                conn.commit()
                if not updated:
                    raise DatabaseError(message="Failed to update chat_session")

                return ChatSession.model_validate(updated).model_dump()

        return create_chat_session(
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            status=status,
            memory_id=memory_id,
        )

    except DatabaseError:
        raise

    except Exception as e:
        logger.error(
            "Error upserting chat_session for project %s and user %s: %s",
            project_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to upsert chat_session", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def get_chat_session(project_id: str, user_id: str) -> dict | None:
    """Retrieve a chat_session by project_id and user_id.

    There must be only one chat_session entity for a given project_id and user_id combination.

    Args:
        project_id: UUID of the project
        user_id: User identifier

    Returns:
        Dictionary with chat_session data, or None if not found

    Raises:
        DatabaseError: If query fails
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    chat_id::text, project_id::text, tenant_id, user_id, title, status, memory_id, created_at, last_activity_at
                FROM chat_session
                WHERE project_id = %s AND user_id = %s
                LIMIT 1
                """,
                (project_id, user_id),
            )
            row = cur.fetchone()

        if not row:
            return None

        return ChatSession.model_validate(row).model_dump()

    except Exception as e:
        logger.error(
            "Error retrieving chat_session for project %s and user %s: %s",
            project_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve chat_session", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def list_chat_sessions_for_user(tenant_id: str, user_id: str) -> list[dict]:
    """Return chat sessions filtered by tenant_id and user_id.

    Args:
        tenant_id: Tenant identifier
        user_id: User identifier

    Returns:
        List of chat_session rows as dictionaries
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    chat_id::text, project_id::text, tenant_id, user_id, title, status, memory_id, created_at, last_activity_at
                FROM chat_session
                WHERE tenant_id = %s AND user_id = %s
                ORDER BY last_activity_at DESC NULLS LAST, created_at DESC
                """,
                (tenant_id, user_id),
            )
            rows = cur.fetchall() or []

        return [ChatSession.model_validate(row).model_dump() for row in rows]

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

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


async def stream_chat_completion(message: str) -> AsyncGenerator[str, None]:
    """Stream chat completions from Integration Hub.

    Args:
        message: User message to send to Integration Hub

    Yields:
        Formatted SSE events with type and content fields only

    Raises:
        httpx.HTTPError: If the request to Integration Hub fails
    """
    # Build the request payload
    payload = {
        "messages": [{"role": "user", "content": message}],
        "stream": True,
    }

    headers = {
        "accept": "application/json",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }

    # Construct URL properly, removing trailing slash from base URL if present
    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/chat/completions/stream"

    logger.info("Streaming chat completion from IH: %s", url)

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
                            yield "data: [DONE]\n\n"
                            break

                        try:
                            event_data = json.loads(data_str)
                            event_type = event_data.get("type")
                            logger.info(
                                "[IH STREAM EVENT] type=%s data=%s",
                                event_type,
                                data_str,
                            )
                            if event_type is None:
                                # Filter to only include type and content (legacy behavior)
                                filtered_event = {"type": event_data.get("type")}
                                if "content" in event_data:
                                    filtered_event["content"] = event_data["content"]
                                yield f"data: {json.dumps(filtered_event)}\n\n"
                            else:
                                # Yield all journey events as soon as they arrive
                                yield f"data: {json.dumps(event_data)}\n\n"
                                # Stop streaming if journey_run_completed is received
                                if event_type == "journey_run_completed":
                                    break
                        except json.JSONDecodeError as e:
                            logger.warning("Failed to parse stream event: %s", e)
                            continue

    except httpx.HTTPError as e:
        logger.error("Error streaming from Integration Hub: %s", e)
        raise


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


def modify_and_save_journey(workflow_json: str, project_id: UUID) -> UUID:
    """
    Parse and persist a journey from workflow JSON.

    Transforms the incoming workflow format (with agent matches) to the target
    journey format (with structured steps) before persisting.
    """
    try:
        workflow_data = json.loads(workflow_json) if workflow_json else {}
    except json.JSONDecodeError as e:
        logger.error("Invalid workflow JSON for project %s: %s", project_id, e)
        raise DatabaseError(message="Invalid workflow JSON", details=str(e)) from e

    # Transform workflow data from incoming format to target format
    modified_flow = _transform_workflow_to_target_format(workflow_data)

    try:
        journey = create_journey(canvas_id=project_id, flow_json=modified_flow)
    except Exception as e:
        logger.error(
            "Failed to create journey for project %s: %s",
            project_id,
            e,
            exc_info=True,
        )
        raise

    return journey.journey_id


def format_conversation_context(message: str, chat_id: UUID, project_id: UUID) -> str:
    """
    Format a new request with prior conversation history for Integration Hub.

    - Starts with the new message.
    - Appends previous messages (type "chatMessage") from oldest to newest.
    - Skips the current message from history.
    - Omits history if no prior messages exist.

    Args:
        message: New user message.
        chat_id: Chat session UUID.
        project_id: Project UUID.

    Returns:
        Formatted string including new request and conversation history.
    """
    # Start with the new user message
    formatted_content = f"New Request: {message}"

    # Retrieve conversation history
    try:
        history = get_conversation_history(str(chat_id), str(project_id))

        # Only include previous messages (skip the most recent one)
        if len(history) > 1:
            # Exclude the last message which is the current user message
            previous_messages = history[:-1]

            # Filter for chatMessage type only
            chat_messages = [
                msg
                for msg in previous_messages
                # if msg.get("type") == "chat_message"
            ]

            # Append conversation history if there are any previous chat messages
            if chat_messages:
                formatted_content += "\nConversation history:"
                for msg in chat_messages:
                    role = msg.get("role", "Unknown")
                    content = msg.get("raw_content", "")
                    formatted_content += f"\n{role}: {content}"

    except Exception as e:
        logger.warning(
            "Failed to retrieve conversation history for chat %s: %s",
            chat_id,
            e,
        )

    return formatted_content


async def stream_and_log_chat_completion(
    message: str,
    chat_id: UUID,
    project_id: UUID,
    tenant_id: str,
    documents: list[dict] | None = None,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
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
        project_id: UUID of the project
        tenant_id: Tenant identifier
        documents: Optional list of document references (e.g. ingestion IDs) to include in the payload for document-aware completions.
        minio_bucket_name: Optional name of the MinIO bucket where documents are stored.
        document_path: Optional path to the document within the MinIO bucket.

    Yields:
        Formatted SSE events for frontend consumption

    Raises:
        httpx.HTTPError: If the request to Integration Hub fails
    """

    # If documents are provided but no message, use a default prompt
    if documents and not message.strip():
        message = "Here is the document for reference."

    # Retrieve conversation history
    history = get_conversation_history(str(chat_id), str(project_id))

    # Build messages array with full conversation history, normalizing role
    messages = []
    for msg in history:
        role = msg["role"].lower()
        if role not in ("user", "assistant"):
            continue  # skip invalid roles
        messages.append(
            {"role": role, "content": msg.get("raw_content") or msg["content"]}
        )

    # Add the current user message only if it's not already the last message in history
    if (
        not messages
        or messages[-1]["role"] != "user"
        or messages[-1]["content"] != message
    ):
        messages.append({"role": "user", "content": message})

    # Build the request payload
    payload = {
        "messages": messages,
        "stream": True,
        "agentic_mode": True,
    }

    if documents:
        payload["documents"] = documents

    logger.info("\n\nPayload: %s\n\n", payload)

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

                        # Only process if this is a chunk with content
                        delta = None
                        if "choices" in event_data and event_data["choices"]:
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
                                html_output = event_data["output"]
                                if html_output and isinstance(html_output, str):
                                    # Log as conversation message
                                    message_id = log_conversation_message(
                                        chat_id=chat_id,
                                        project_id=project_id,
                                        tenant_id=tenant_id,
                                        message=html_output,
                                        raw_message=json.dumps(event_data),
                                        role="Assistant",
                                        message_type="visualization",
                                        model_used=model_used,
                                        minio_bucket_name=minio_bucket_name,
                                        document_path=document_path,
                                    )
                                    # Save visualization
                                    journey = None
                                    flow_json = None
                                    step_uuid = None
                                    uuid_step = None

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
                                                vis_service.store_visual_output(
                                                    message_id=message_uuid,
                                                    visualization_type="html",
                                                    visualization_output=html_output,
                                                    raw_output=event_data,
                                                    step_id=uuid_step,
                                                    journey_id=journey_id_val,
                                                )
                                            else:
                                                logger.warning(
                                                    f"[VIS DEBUG] Visualization not saved: step_id is None (event_data={event_data})"
                                                )

                                            logger.info(
                                                f"[VIS DEBUG] Saved visualization | message_id={message_id}, "
                                                f"step_uuid={step_uuid}, journey_id={journey_id_val}"
                                            )
                                        visualization_event = {
                                            "type": "system_generated",
                                            "metadata": {
                                                "event": f"{event_type}",
                                                "step_id": str(uuid_step)
                                                if uuid_step
                                                else None,
                                                "message": f"{event_type} visualization saved successfully"
                                                if uuid_step
                                                else f"{event_type} visualization received but not saved due to missing step_id",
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
                                journey_id = await handleIHResponse(
                                    chatResponse=chatResponse,
                                    journeyJson=journeyJson,
                                    raw_journeyJson=raw_journeyJson,
                                    chat_id=chat_id,
                                    project_id=project_id,
                                    tenant_id=tenant_id,
                                    model_used=model_used,
                                    journey_created_event_received=journey_created_event_received,
                                    minio_bucket_name=minio_bucket_name,
                                    document_path=document_path,
                                )

                                # If journey was created, yield system_generated event
                                if journey_id:
                                    system_event = {
                                        "type": "system_generated",
                                        "metadata": {
                                            "event": "journey_created",
                                            "journey_id": str(journey_id),
                                            "message": "Journey created successfully and event sent to browser",
                                        },
                                    }
                                    yield f"data: {json.dumps(system_event)}\n\n"
                                    logger.info(
                                        "Yielded journey_created system event: journey_id=%s",
                                        journey_id,
                                    )

                                # Yield stream_end event
                                yield f"data: {json.dumps({'type': 'stream_end'})}\n\n"
                                continue

                            # Check for finish_reason "stop" - triggers skip of next 2 events
                            if "choices" in event_data and event_data["choices"]:
                                delta = event_data["choices"][0].get("delta", {})
                                finish_reason = event_data["choices"][0].get(
                                    "finish_reason"
                                )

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
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE chat_session SET title = %s WHERE chat_id = %s",
                (title, chat_id)
            )
        conn.commit()
    except Exception as e:
        logger.error("Failed to update chat_session title: %s", e, exc_info=True)
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()

    


async def handleIHResponse(
    chatResponse: str,
    journeyJson: str,
    raw_journeyJson: str,
    chat_id: UUID,
    project_id: UUID,
    tenant_id: str,
    model_used: str | None,
    journey_created_event_received: bool = False,
    minio_bucket_name: str | None = None,
    document_path: str | None = None,
) -> UUID | None:
    """Handle the accumulated response from Integration Hub.

    This function processes the chat response and journey JSON,
    logs them to conversation history, and creates journey if applicable.

    Args:
        chatResponse: Accumulated chat message content
        journeyJson: Accumulated journey JSON content (including markers)
        chat_id: UUID of the chat session
        project_id: UUID of the project
        tenant_id: Tenant identifier
        model_used: Model used for the response

    Returns:
        journey_id if a journey was created, None otherwise
    """
    logger.info(
        "Handling IH response: chat_id=%s, chatResponse_length=%d, journeyJson_length=%d, journey_created_event_received=%s",
        chat_id,
        len(chatResponse),
        len(journeyJson),
        journey_created_event_received,
    )

    journey_id = None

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

            # Log the journey JSON to conversation history
            token_count = _estimate_token_count(extracted_json)
            log_conversation_message(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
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
                "Logged journey JSON: chat_id=%s, length=%d",
                chat_id,
                len(extracted_json),
            )

            # Modify and save journey
            try:
                journey_id = modify_and_save_journey(extracted_json, project_id)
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

    return journey_id


def tenant_exists(tenant_id: str) -> bool:
    """Check if a tenant exists in the tenant table.

    Args:
        tenant_id: Tenant identifier

    Returns:
        True if tenant exists, False otherwise

    Raises:
        DatabaseError: If query fails
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                "SELECT 1 FROM tenant WHERE tenant_id = %s LIMIT 1",
                (tenant_id,),
            )
            return cur.fetchone() is not None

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

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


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
    conn = None
    name = name or tenant_id
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO tenant (tenant_id, name, region)
                VALUES (%s, %s, %s)
                """,
                (tenant_id, name, region),
            )
        conn.commit()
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

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def log_conversation_message(
    chat_id: UUID,
    project_id: UUID,
    tenant_id: str,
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
        project_id: UUID of the project
        tenant_id: Tenant identifier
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
        create_tenant(tenant_id)

    message_id = str(uuid.uuid4())
    conn = None
    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO conversation_history (
                    message_id, chat_id, project_id, tenant_id, role, content, raw_content, type, model_used, token_count, minio_bucket_name, document_path, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now())
                """,
                (
                    message_id,
                    str(chat_id),
                    str(project_id),
                    tenant_id,
                    role,
                    message,
                    raw_message,
                    message_type,
                    model_used,
                    token_count,
                    minio_bucket_name,
                    document_path,
                ),
            )
        conn.commit()
        logger.info(
            "Logged message to conversation_history: message_id=%s, chat_id=%s, project_id=%s, type=%s",
            message_id,
            chat_id,
            project_id,
            message_type,
        )
        return message_id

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

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def get_conversation_history(chat_id: str, project_id: str) -> list[dict]:
    """Retrieve conversation history for a given chat session and project.

    Args:
        chat_id: UUID of the chat session
        project_id: UUID of the project

    Returns:
        List of conversation messages ordered by created_at

    Raises:
        DatabaseError: If query fails
    """
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT
                    message_id::text, chat_id::text, project_id::text, tenant_id,
                    role, content, raw_content, type, model_used, token_count,
                    minio_bucket_name, document_path, created_at
                FROM conversation_history
                WHERE chat_id = %s AND project_id = %s
                ORDER BY created_at ASC
                """,
                (chat_id, project_id),
            )
            rows = cur.fetchall()

        messages = []
        for row in rows:
            messages.append(ConversationHistory.model_validate(row).model_dump())

        return messages

    except Exception as e:
        logger.error(
            "Error retrieving conversation history for chat %s and project %s: %s",
            chat_id,
            project_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to retrieve conversation history", details=str(e)
        ) from e

    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()
