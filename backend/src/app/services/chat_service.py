import contextlib
import json
import logging
import uuid
from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
from uuid import UUID

import httpx
from psycopg.rows import dict_row

from app.api.exceptions import DatabaseError
from app.core.config import settings
from app.db.models import ChatSession, ConversationHistory
from app.db.postgres import get_connection
from app.models.chat import IntegrationHubResponse
from app.services.journey_service import create_journey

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
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                INSERT INTO chat_session (
                    chat_id, project_id, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                ) VALUES (%s, %s, %s, %s, %s, %s, now(), now())
                RETURNING
                    chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
                """,
                (chat_id, project_id, tenant_id, user_id, status, memory_id),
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
                        chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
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
                    chat_id::text, project_id::text, tenant_id, user_id, status, memory_id, created_at, last_activity_at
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
                        # Extract JSON after "data: " prefix
                        data_str = line[6:]

                        if data_str == "[DONE]":
                            yield "data: [DONE]\n\n"
                            break

                        try:
                            event_data = json.loads(data_str)

                            # Filter to only include type and content
                            filtered_event = {"type": event_data.get("type")}

                            # Add content if present
                            if "content" in event_data:
                                filtered_event["content"] = event_data["content"]

                            # Format as SSE
                            yield f"data: {json.dumps(filtered_event)}\n\n"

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
        "chatMessage" if task_name is "conversation", "workflowJson" if task_name is "journey",
        defaults to "chatMessage" if task_name is None or unrecognized
    """
    if task_name == "journey":
        return "workflowJson"
    return "chatMessage"


def modify_and_save_journey(workflow_json: str, project_id: UUID) -> UUID:
    """Parse and persist a journey from workflow JSON."""
    try:
        workflow_data = json.loads(workflow_json) if workflow_json else {}
    except json.JSONDecodeError as e:
        logger.error("Invalid workflow JSON for project %s: %s", project_id, e)
        raise DatabaseError(message="Invalid workflow JSON", details=str(e)) from e

    # Transform workflow data to required format
    steps = []
    
    # workflow_data is expected to be a list of step objects
    if isinstance(workflow_data, list):
        for step_data in workflow_data:
            # Extract step number from "Step: <number>" format
            step_no_str = step_data.get("Step No.", "")
            step_number = None
            if step_no_str.startswith("Step: "):
                try:
                    step_number = int(step_no_str.split(": ")[1])
                except (IndexError, ValueError):
                    logger.warning("Invalid step number format: %s", step_no_str)
                    continue
            else:
                logger.warning("Step number missing or invalid format: %s", step_no_str)
                continue
            
            # Parse pre-requisites
            prereq_str = step_data.get("Pre-requisite")
            prereq_list = []
            
            if prereq_str and prereq_str.lower() != "null":
                # Handle formats like "Step: 1" or "Step: 1 & 2"
                # Split by '&' and extract numbers
                prereq_parts = prereq_str.split("&")
                for part in prereq_parts:
                    part = part.strip()
                    if part.startswith("Step: "):
                        try:
                            prereq_num = int(part.split(": ")[1])
                            prereq_list.append(prereq_num)
                        except (IndexError, ValueError):
                            logger.warning("Invalid prerequisite format: %s", part)
            
            # Determine step type
            step_type = "independent" if not prereq_list else "pre-requisite"
            
            # Build the transformed step
            transformed_step = {
                "id": f"step-{step_number}",
                "phaseId": None,
                "parentStepId": None,
                "order": str(step_number),
                "stepIndex": step_number,

                "phaseTitle": None,
                "phaseDescription": None,

                "Step No.": step_no_str,
                "stepName": step_data.get("Step Name", ""),
                "stepDescription": step_data.get("Description", ""),
                "stepPre-Requisite": prereq_list,
                
                "count": None,
                "status": "",
                "stepType": step_type,
                "layout": {
                    "rowIndex": step_number,
                },
                "agent": {
                    "name": "",
                    "model": ""
                },
                "users": [],
                "documents": []
            }
            
            steps.append(transformed_step)
    
    modified_flow = {"steps": steps}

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
                msg for msg in previous_messages
                if msg.get("type") == "chatMessage"
            ]

            # Append conversation history if there are any previous chat messages
            if chat_messages:
                formatted_content += "\nConversation history:"
                for msg in chat_messages:
                    role = msg.get("role", "Unknown")
                    content = msg.get("content", "")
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
) -> AsyncGenerator[str, None]:
    """Stream chat completions from Integration Hub and log the response.

    This function:
    1. Formats the user message with conversation history context
    2. Streams the response from Integration Hub
    3. Tracks event types to determine if response is chatMessage or workflowJson
    4. Collects the assembled message
    5. Logs the complete message to conversation_history after streaming ends

    Args:
        message: User message to send to Integration Hub
        chat_id: UUID of the chat session
        project_id: UUID of the project
        tenant_id: Tenant identifier

    Yields:
        Formatted SSE events with type and content fields only

    Raises:
        httpx.HTTPError: If the request to Integration Hub fails
    """
    # Format conversation context with history
    formatted_content = format_conversation_context(message, chat_id, project_id)
    
    # Build the request payload
    payload = {
        "messages": [{"role": "user", "content": formatted_content}],
        "stream": True,
    }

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

    # Collect the assembled message content
    assembled_message = ""
    model_used = None
    task_name = None

    try:
        async with httpx.AsyncClient(timeout=300.0) as client:
            async with client.stream(
                "POST", url, json=payload, headers=headers
            ) as response:
                response.raise_for_status()

                async for line in response.aiter_lines():
                    if line.startswith("data: "):
                        # Extract JSON after "data: " prefix
                        data_str = line[6:]

                        if data_str == "[DONE]":
                            yield "data: [DONE]\n\n"
                            break

                        try:
                            event_data = json.loads(data_str)

                            # Extract task_name from stream_end event
                            event_type = event_data.get("type")
                            if event_type == "stream_end":
                                task_name = event_data.get("task_name")

                            # Collect content and model information
                            if "content" in event_data:
                                assembled_message += event_data["content"]

                            if "model" in event_data and not model_used:
                                model_used = event_data["model"]

                            # Filter to only include type and content for client
                            filtered_event = {"type": event_type}

                            # Add content if present
                            if "content" in event_data:
                                filtered_event["content"] = event_data["content"]

                            # Format as SSE
                            yield f"data: {json.dumps(filtered_event)}\n\n"

                        except json.JSONDecodeError as e:
                            logger.warning("Failed to parse stream event: %s", e)
                            continue

        # Determine message type based on task_name from stream_end event
        message_type = determine_message_type(task_name)

        # Log the assembled assistant response to conversation_history
        if not assembled_message:
            return

        if message_type == "chatMessage":
            token_count = _estimate_token_count(assembled_message)
            log_conversation_message(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                message=assembled_message,
                role="Assistant",
                message_type=message_type,
                model_used=model_used,
                token_count=token_count,
            )
            logger.info(
                "Logged assistant response: chat_id=%s, tokens=%d, model=%s",
                chat_id,
                token_count,
                model_used,
            )
        elif message_type == "workflowJson":
            journey_id = modify_and_save_journey(assembled_message, project_id)
            log_message = f"Journey_created: Journey_id [{journey_id}]"
            log_conversation_message(
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                message=log_message,
                role="Assistant",
                message_type="chatMessage",
                model_used=model_used,
                token_count=_estimate_token_count(log_message),
            )
            logger.info(
                "Logged journey creation: chat_id=%s, journey_id=%s",
                chat_id,
                journey_id,
            )

    except httpx.HTTPError as e:
        logger.error("Error streaming from Integration Hub: %s", e)
        raise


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
    role: str,
    message_type: str = "chatMessage",
    model_used: str | None = None,
    token_count: int | None = None,
) -> str:
    """Log a message to the conversation_history table.

    Ensures tenant exists before logging. If tenant doesn't exist, creates it with name and region as null.

    Args:
        chat_id: UUID of the chat session
        project_id: UUID of the project
        tenant_id: Tenant identifier
        message: Message content
        role: Role of the message sender (e.g., "User", "Assistant")
        message_type: Type of message ("chatMessage" or "workflowJson")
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
                    message_id, chat_id, project_id, tenant_id, role, content, type, model_used, token_count, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, now())
                """,
                (
                    message_id,
                    str(chat_id),
                    str(project_id),
                    tenant_id,
                    role,
                    message,
                    message_type,
                    model_used,
                    token_count,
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
                    role, content, type, model_used, token_count, created_at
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
