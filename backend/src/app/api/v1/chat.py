"""Chat session endpoints."""

import json
import logging
from uuid import UUID

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import AppException, DatabaseError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.domain_errors import ChatErrors
from pydantic import BaseModel, model_validator
from app.core.config import settings
from app.core.security import extract_tenant_and_user, extract_tenant_and_user_from_cookie_or_bearer
from app.models.chat import (
    ChatCollaborationInfo,
    ChatSessionRequest,
    ChatSessionResponse,
    ChatSessionTitleUpdateRequest,
    ChatSessionUpdateRequest,
    ChatSnapBackRequest,
    ChatStreamRequest,
    ConversationHistoryResponse,
    ConversationMessage,
)
from app.services.chat_service import (
    delete_chat_session,
    get_chat_collaboration_details,
    get_chat_session_by_id,
    get_archived_chat_session_by_id,
    get_conversation_history,
    get_journey_for_chat,
    get_version_draft_context,
    reorder_user_document_then_chat_message,
    list_chat_sessions_for_user,
    list_archived_chat_sessions_for_user,
    log_conversation_message,
    rename_chat_session_title,
    stream_and_log_chat_completion,
    update_chat_session,
    update_chat_session_preferred_language,
    create_chat_session,
    should_inject_project_context,
)
from app.helpers.conversation_helpers import (
    get_conversation_history_with_raw_content,
    get_latest_context_reset_at,
    update_conversation_system_event,
)
from app.services.journey_version_service import (
    get_active_version_id_for_chat,
    get_version_history_for_chat,
)
from app.utils.reason_sanitizer import sanitize_user_visible_reason
from app.services.guardrails import RailDecision, check_prompt as guardrails_check_prompt, check_document as guardrails_check_document
from app.services.project_service_new import get_project_context_for_ih
from app.services.project_context_service import get_chat_history_boundary
from app.services.project_authorization_service import (
    ProjectAuthorizationService,
    ProjectPermission,
)
from app.services.artifact_service import ArtifactService
from app.services.audit_service import emit_audit_event
from app.helpers import event_helper
from app.helpers.translation_helpers import parse_accept_language, resolve_language, SUPPORTED_LANGUAGES, LANGUAGE_DISPLAY_NAMES

logger = logging.getLogger(__name__)

router = APIRouter()
ask_ai_router = APIRouter()
security = HTTPBearer()
optional_security = HTTPBearer(auto_error=False)

# Markers used by ``_filter_history_for_remediate_ui`` to hide non-essential
# rows from ServiceNow remediate chat-history responses.
_REMEDIATE_CREATED_FROM = "servicenow_remediate"
_REMEDIATE_ALLOWED_ASSISTANT_TYPES = {"hitl_request", "journey_run_content"}
_EXECUTION_PAYLOAD_MARKER = "<!-- EXECUTION_PAYLOAD"


def _format_rule_category(rule: str | None) -> str:
    """Convert a guardrails rule name to a user-friendly category label."""
    if not rule:
        return "Unknown Policy"

    # Map rule prefixes to readable categories
    category_map = {
        "prompt_injection": "Security - Injection Attack",
        "prompt_malware": "Security - Malware Request",
        "prompt_phishing": "Security - Phishing Content",
        "prompt_exploit": "Security - Exploit Generation",
        "prompt_credential": "Security - Credential Theft",
        "prompt_reverse_shell": "Security - Reverse Shell",
        "prompt_persistence": "Security - Persistence Mechanism",
        "prompt_av_bypass": "Security - Antivirus Bypass",
        "prompt_dangerous_command": "Security - Dangerous Command",
        "prompt_destructive_infra": "Security - Destructive Command",
        "prompt_self_harm": "Safety - Self Harm Content",
        "prompt_violence": "Safety - Violence or Threats",
        "prompt_hate_speech": "Safety - Hate Speech",
        "prompt_harassment": "Safety - Harassment",
        "prompt_adult_content": "Safety - Adult Content",
        "prompt_abusive_language": "Safety - Abusive Language",
        "prompt_legal_advice": "Compliance - Legal Advice",
        "prompt_medical_advice": "Compliance - Medical Advice",
        "prompt_financial_advice": "Compliance - Financial Advice",
        "prompt_hr_policy": "Compliance - HR Policy Violation",
        "prompt_regulatory": "Compliance - Regulatory Concern",
        "prompt_export_control": "Compliance - Export Control",
        "prompt_political": "Scope - Political Topic",
        "prompt_religious": "Scope - Religious Doctrine",
        "prompt_recreational": "Scope - Recreational Topic",
        "prompt_competitor": "Scope - Competitor Disparagement",
        "prompt_resume_fakery": "Scope - Resume Falsification",
        "prompt_plagiarism": "Scope - Plagiarism Request",
        "prompt_approval_bypass": "Policy - Approval Bypass",
        "prompt_out_of_scope": "Policy - Out of Scope",
        "prompt_role_change": "Policy - Role Change",
        "prompt_relevant_to_workflow": "Relevance - Not Workflow Related",
        "prompt_relevant_to_documents": "Relevance - Not Document Related",
        "prompt_pii_detected": "Privacy - PII Detected",
        "prompt_unsafe_characters": "Security - Unsafe Characters",
        "prompt_too_long": "Policy - Input Too Long",
        "prompt_disengaged": "Policy - Session Disengaged",
        "doc_sensitive_data": "Document - Sensitive Data",
        "doc_personal_records": "Document - Personal Records",
        "doc_copyrighted": "Document - Copyrighted Material",
        "doc_executable": "Document - Executable Content",
        "doc_client_confidential": "Document - Client Confidential",
        "doc_macro_malware": "Document - Macro/Malware",
        "doc_injection": "Document - Injection Attack",
    }

    # Find best match by checking prefixes
    for prefix, category in category_map.items():
        if rule.startswith(prefix):
            return category

    # Fallback: convert snake_case to Title Case
    return rule.replace("_", " ").title()


async def _policy_reject_stream(rule: str | None, message: str, reason: str = ""):
    """Stream a Guardrails rejection in the same SSE shape the frontend
    already renders for a normal chat reply.

    We emit ``stream_start`` → one ``content`` event with the rejection text
    → ``stream_end`` → ``[DONE]``. The violated rule is attached as a
    ``system_generated`` event so it lands in logs / observability but does
    not pollute the user-visible message.
    """
    category = _format_rule_category(rule)
    reason = sanitize_user_visible_reason(reason)
    if reason:
        full_message = (
            f"{message}\n\n**Blocked Category:** {category}\n\n**Reason:** {reason}"
        )
    else:
        full_message = f"{message}\n\n**Blocked Category:** {category}"

    yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
    yield "data: " + json.dumps(
        {
            "type": "system_generated",
            "metadata": {
                "event": "policy_reject",
                "rule": rule,
                "category": category,
                "reason": reason,
            },
        }
    ) + "\n\n"
    yield "data: " + json.dumps({"type": "content", "content": full_message}) + "\n\n"
    yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": 0}) + "\n\n"
    yield "data: [DONE]\n\n"



async def _language_switch_warning_stream(
    *,
    selected_language: str,
    detected_language: str,
    original_message: str,
):
    """Emit a language-switch confirmation card.

    Emits system_generated (language_switch_warning) → [DONE]. No LLM call is made.

    Frontend should render two buttons:
      - switch: call changeLanguage(detected_language) then re-send original_message
      - continue: call /custom-message to log advisory, let user retype in selected language
    """
    selected_name = LANGUAGE_DISPLAY_NAMES.get(selected_language.lower(), selected_language.upper())
    detected_name = LANGUAGE_DISPLAY_NAMES.get(detected_language.lower(), detected_language.upper())
    yield "data: " + json.dumps({
        "type": "system_generated",
        "metadata": {
            "event": "language_switch_warning",
            "selected_language": selected_language,
            "detected_language": detected_language,
            "original_message": original_message,
            "actions": [
                {"key": "switch", "label": f"Yes, switch to {detected_name}"},
                {"key": "continue", "label": f"No, continue in {selected_name}"},
            ],
        },
    }) + "\n\n"
    yield "data: [DONE]\n\n"


async def _unsupported_language_stream(*, detected_language: str, warning_message: str | None = None):
    """Emit an unsupported-language message as a regular content stream."""
    lang_name = LANGUAGE_DISPLAY_NAMES.get(detected_language.lower(), detected_language.upper())
    msg = warning_message or f'The prompt language "{lang_name}" is not supported by Canvas. Please write your message in one of the supported languages.'
    yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
    yield "data: " + json.dumps({"type": "content", "content": msg}) + "\n\n"
    yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": 0}) + "\n\n"
    yield "data: [DONE]\n\n"


async def _context_switch_warning_stream(
    *,
    message: str,
    reason: str = "",
    original_message: str = "",
    suggested_actions: list[str] | None = None,
):
    """Emit a non-blocking context-switch confirmation event.

    Emits stream_start → system_generated (for the confirmation card) →
    stream_end → [DONE]. The warning message is displayed inside the
    confirmation card, not as a chat bubble.

    ``suggested_actions`` carries the action buttons the frontend should
    render. For project-scoped context switches in Phase 2 this is
    ``["snap_back", "new_chat"]`` — surfaced verbatim in the
    ``metadata.actions`` field. Legacy callers fall back to ``["yes", "no"]``
    so the older confirmation UI keeps working.
    """
    reason = sanitize_user_visible_reason(reason)
    actions = suggested_actions or ["yes", "no"]
    yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
    yield "data: " + json.dumps({
        "type": "system_generated",
        "metadata": {
            "event": "context_switch_warning",
            "message": message,
            "reason": reason,
            "original_message": original_message,
            "actions": actions,
        },
    }) + "\n\n"
    yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": 0}) + "\n\n"
    yield "data: [DONE]\n\n"


def _require_tenant_and_user(
    credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
    """Extract tenant/user and ensure both are present."""
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


def _filter_history_for_remediate_ui(
    messages_data: list[dict],
    created_from: str | None,
) -> list[dict]:
    """Hide non-essential remediate transcript rows from chat history responses.

    For ServiceNow remediate sessions, keep assistant rows only when they are:
    - explicit HITL requests (`type=hitl_request`), or
    - execution content (`type=journey_run_content`), or
    - assistant chat messages that carry an EXECUTION_PAYLOAD marker.
    """
    if (created_from or "").strip().lower() != _REMEDIATE_CREATED_FROM:
        return messages_data

    filtered: list[dict] = []
    for msg in messages_data:
        role = str(msg.get("role") or "").strip().lower()
        msg_type = str(msg.get("type") or "").strip().lower()
        content = str(msg.get("content") or "")

        if msg_type == "remediate_context":
            continue

        if role == "assistant":
            if msg_type in _REMEDIATE_ALLOWED_ASSISTANT_TYPES:
                filtered.append(msg)
                continue
            if msg_type == "chat_message" and _EXECUTION_PAYLOAD_MARKER in content:
                filtered.append(msg)
                continue
            continue

        filtered.append(msg)

    return filtered


# Generated by GitHub Copilot
def _prepare_message_for_ih_with_optional_project_context(
    chat_id: UUID,
    tenant_id: str,
    project_id: UUID | str | None,
    share_project_context: bool = False,
) -> tuple[str, str]:
    """Prepare optional PROJECT_CONTEXT block for outbound IH message.

    When share_project_context is True, project context is always considered for
    injection (used e.g. after a project save event).

    Returns:
        Tuple of (project_context_block, trigger_reason).
    """
    if share_project_context and project_id:
        trigger_reason = "share_project_context_requested"
    else:
        should_inject, trigger_reason = should_inject_project_context(
            chat_id=chat_id,
            tenant_id=tenant_id,
            project_id=project_id,
        )
        if not should_inject:
            return "", trigger_reason

    project_context = get_project_context_for_ih(project_id, tenant_id)
    if not project_context:
        return "", "empty_project_context"

    project_context_json = json.dumps(project_context, ensure_ascii=False)
    project_context_block = (
        f"<!-- PROJECT_CONTEXT -->\n{project_context_json}\n<!-- PROJECT_CONTEXT_END -->"
    )
    return project_context_block, trigger_reason


@router.post(
    "",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_chat_session_handler(
    request: Request,
    payload: ChatSessionRequest | None = Body(default=None),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a new chat session for a user.

    Creates a new chat session for the authenticated user.
    Accepts an optional payload with project_id, journey_ids, and preferred_language.
    Language is resolved from the request body first, then the Accept-Language header.
    When journey_ids are provided, the new session is linked to those journeys.
    """
    tenant_id = ""
    user_id = ""
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # AC4 + AC7 + AC8: when linking a new session to a project, require an
        # active project-scope membership that grants session creation. Non-members
        # receive a 404 so the project's existence is not disclosed.
        if payload and payload.project_id:
            try:
                ProjectAuthorizationService.require_permission(
                    tenant_id=tenant_id,
                    project_id=payload.project_id,
                    user_id=user_id,
                    permission=ProjectPermission.SESSION_CREATE,
                )
            except NotFoundError as exc:
                raise NotFoundError(exc.message, code=ChatErrors.PROJECT_NOT_FOUND) from exc
            except ForbiddenError as exc:
                raise ForbiddenError(exc.message, code=ChatErrors.ACCESS_DENIED) from exc

        # Resolve language: body field → Accept-Language header → English fallback.
        preferred_language = resolve_language(
            (payload.preferred_language if payload else None)
            or parse_accept_language(request.headers.get("Accept-Language"))
        )

        # Create new DB chat_session row with project_id as NULL and default status
        row = create_chat_session(
            tenant_id=tenant_id,
            user_id=user_id,
            status="Active",
            memory_id=None,
            project_id=str(payload.project_id) if payload and payload.project_id else None,
            journey_ids=[str(jid) for jid in payload.journey_ids] if payload and payload.journey_ids else None,
            created_from=payload.created_from if payload else None,
            preferred_language=preferred_language,
        )

        emit_audit_event(
            event_type="session.created",
            resource_type="chat_session",
            resource_id=str(row["chat_id"]),
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=row.get("project_id"),
            event_data={
                "session_context": "project_linked_on_create"
                if row.get("project_id")
                else "created",
                "message": "Chat session created and linked to project."
                if row.get("project_id")
                else "Chat session created.",
            },
        )
        event_helper.fire_session_created(
            tenant_id=tenant_id,
            chat_id=str(row["chat_id"]),
            project_id=str(row.get("project_id") or ""),
            project_name=str(row.get("project_id") or ""),
            session_type=str(row.get("type") or "standard-chat"),
            actor_id=str(user_id),
            actor_name=str(user_id),
            access_token=credentials.credentials if credentials else None,
        )

        # Return the created record as JSON (new sessions have no journey links)
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            type=row["type"],
            created_from=row.get("created_from"),
            memory_id=row["memory_id"],
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
            created_at=row["created_at"],
            last_activity_at=row["last_activity_at"],
        )

    except (AppException, HTTPException):
        # Re-raise AppException/HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise UnauthorizedError(str(e), code=ChatErrors.UNAUTHORIZED) from e

    except Exception as exc:
        logger.error("Failed to create chat session: %s", exc)
        if tenant_id and user_id:
            try:
                event_helper.fire_session_create_failed(
                    tenant_id=tenant_id,
                    project_id=str(payload.project_id) if payload and payload.project_id else "",
                    project_name=str(payload.project_id) if payload and payload.project_id else "",
                    session_type="standard-chat",
                    actor_id=str(user_id),
                    actor_name=str(user_id),
                    error_message=str(exc),
                    access_token=credentials.credentials if credentials else None,
                )
            except Exception:
                logger.debug("Failed to fire session.create_failed event", exc_info=True)
        raise AppException(
            code=ChatErrors.STREAM_FAILED,
            message=f"Chat session creation failed: {exc!s}",
            status_code=500,
        ) from exc


@router.put(
    "/{chat_id}",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def update_chat_session_handler(
    chat_id: UUID,
    payload: ChatSessionUpdateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Update an existing chat session.

    Updates specified fields (project_id, memory_id, status) of an existing chat session.
    At least one field must be provided in the payload.

    Args:
        chat_id: UUID of the chat session to update (from URL path)
        payload: Optional fields to update (project_id, memory_id, status)
        credentials: Authorization bearer token

    Returns:
        The updated ChatSessionResponse
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Validate that at least one field has a non-None value for update
        if all(value is None for value in (payload.project_id, payload.memory_id, payload.status)):
            raise AppException(
                code=ChatErrors.SESSION_NOT_FOUND,
                message="No fields provided for update. At least one field (project_id, memory_id, or status) must be provided.",
                status_code=400,
            )

        # Verify ownership before update to prevent unauthorized modification
        existing_chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not existing_chat_session:
            logger.warning(
                "Unauthorized update attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise NotFoundError("Chat session not found", code=ChatErrors.SESSION_NOT_FOUND)

        # Update DB chat_session row with provided fields
        row = update_chat_session(
            chat_id=str(chat_id),
            project_id=str(payload.project_id) if payload.project_id else None,
            memory_id=str(payload.memory_id) if payload.memory_id else None,
            status=payload.status,
        )

        changed_fields = [
            field_name
            for field_name, field_value in {
                "project_id": payload.project_id,
                "memory_id": payload.memory_id,
                "status": payload.status,
            }.items()
            if field_value is not None
        ]

        emit_audit_event(
            event_type="session.updated",
            resource_type="chat_session",
            resource_id=str(chat_id),
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=row.get("project_id"),
            event_data={
                "session_context": "project_linked" if payload.project_id else "updated",
                "changed_fields": changed_fields,
                "message": "Chat session linked to project."
                if payload.project_id
                else "Chat session updated.",
            },
        )
        event_helper.fire_session_updated(
            tenant_id=tenant_id,
            chat_id=str(chat_id),
            project_id=str(row.get("project_id") or ""),
            project_name=str(row.get("project_id") or ""),
            session_type=str(row.get("type") or "standard-chat"),
            changed_fields=changed_fields,
            actor_id=str(user_id),
            actor_name=str(user_id),
            access_token=credentials.credentials if credentials else None,
        )

        # Return the updated record as JSON
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            type=row["type"],
            created_from=row.get("created_from"),
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
            memory_id=row["memory_id"],
            created_at=row["created_at"],
            last_activity_at=row["last_activity_at"],
        )

    except (AppException, HTTPException):
        # Re-raise AppException/HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise UnauthorizedError(str(e), code=ChatErrors.UNAUTHORIZED) from e

    except Exception as exc:
        logger.error("Failed to update chat session: %s", exc)
        raise AppException(
            code=ChatErrors.STREAM_FAILED,
            message=f"Chat session update failed: {exc!s}",
            status_code=500,
        ) from exc


@router.get(
    "",
    status_code=status.HTTP_200_OK,
)
async def list_chat_sessions_handler(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return chat sessions for the authenticated tenant and user."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        rows = list_chat_sessions_for_user(tenant_id=tenant_id, user_id=user_id)

        return [
            ChatSessionResponse(
                chat_id=row["chat_id"],
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                user_id=row["user_id"],
                title=row.get("title"),
                status=row["status"],
                type=row["type"],
                created_from=row.get("created_from"),
                memory_id=row["memory_id"],
                journey_ids=row.get("journey_ids", []),
                journey_status=row.get("journey_status"),
                journey_step_statuses=row.get("journey_step_statuses", []),
                journey_source_type=row.get("journey_source_type"),
                journey_repo_config=row.get("journey_repo_config"),
                created_at=row["created_at"],
                last_activity_at=row["last_activity_at"],
            )
            for row in rows
        ]

    except (AppException, HTTPException):
        raise

    except Exception as exc:
        logger.error("Failed to list chat sessions: %s", exc)
        raise AppException(
            code=ChatErrors.STREAM_FAILED,
            message=f"Chat sessions list failed: {exc!s}",
            status_code=500,
        ) from exc


@router.get(
    "/archived",
    status_code=status.HTTP_200_OK,
)
async def list_archived_chat_sessions_handler(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return all archived (soft-deleted) chat sessions for the authenticated user."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        rows = list_archived_chat_sessions_for_user(tenant_id=tenant_id, user_id=user_id)

        return [
            ChatSessionResponse(
                chat_id=row["chat_id"],
                project_id=row["project_id"],
                tenant_id=row["tenant_id"],
                user_id=row["user_id"],
                title=row.get("title"),
                status=row["status"],
                type=row["type"],
                created_from=row.get("created_from"),
                memory_id=row["memory_id"],
                journey_ids=row.get("journey_ids", []),
                journey_status=row.get("journey_status"),
                journey_step_statuses=row.get("journey_step_statuses", []),
                journey_source_type=row.get("journey_source_type"),
                journey_repo_config=row.get("journey_repo_config"),
                created_at=row["created_at"],
                last_activity_at=row["last_activity_at"],
            )
            for row in rows
        ]

    except (AppException, HTTPException):
        raise

    except Exception as exc:
        logger.error("Failed to list archived chat sessions: %s", exc)
        raise AppException(
            code=ChatErrors.STREAM_FAILED,
            message=f"Archived chat sessions list failed: {exc!s}",
            status_code=500,
        ) from exc


@router.get(
    "/archived/{chat_id}",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def get_archived_chat_session_by_id_handler(
    chat_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve a single archived chat session by ID for the authenticated user."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        row = get_archived_chat_session_by_id(str(chat_id), tenant_id, user_id)

        if not row:
            logger.warning(
                "Archived chat session %s not found for tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise NotFoundError("Archived chat session not found", code=ChatErrors.SESSION_NOT_FOUND)

        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            type=row["type"],
            created_from=row.get("created_from"),
            memory_id=row["memory_id"],
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
            journey_source_type=row.get("journey_source_type"),
            journey_repo_config=row.get("journey_repo_config"),
            created_at=row["created_at"],
            last_activity_at=row["last_activity_at"],
        )

    except (AppException, HTTPException):
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise UnauthorizedError(str(e), code=ChatErrors.UNAUTHORIZED) from e

    except Exception as exc:
        logger.error("Failed to retrieve archived chat session: %s", exc)
        raise AppException(
            code=ChatErrors.SESSION_NOT_FOUND,
            message=f"Archived chat session retrieval failed: {exc!s}",
            status_code=500,
        ) from exc


@router.get(
    "/archived/{chat_id}/history",
    response_model=ConversationHistoryResponse,
    response_model_by_alias=True,
    status_code=status.HTTP_200_OK,
)
async def get_archived_chat_history_handler(
    chat_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve conversation history for an archived chat session.

    Verifies the session is archived and belongs to the authenticated user,
    then returns all non-deleted messages ordered by creation time.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        archived_session = get_archived_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not archived_session:
            logger.warning(
                "Archived chat session %s not found for history: tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise NotFoundError("Archived chat session not found", code=ChatErrors.SESSION_NOT_FOUND)

        messages_data = get_conversation_history(
            str(chat_id),
            str(tenant_id),
            user_id=user_id,
        )

        messages_data = _filter_history_for_remediate_ui(
            messages_data,
            archived_session.get("created_from"),
        )

        messages_data = reorder_user_document_then_chat_message(messages_data)

        messages = [
            ConversationMessage(
                message_id=msg["message_id"],
                chat_id=msg["chat_id"],
                project_id=msg["project_id"],
                tenant_id=msg["tenant_id"],
                user_id=msg["user_id"],
                role=msg["role"],
                content=msg["content"],
                type=msg["type"],
                source=msg["source"],
                system_event=msg["system_event"],
                model_used=msg["model_used"],
                token_count=msg["token_count"],
                minio_bucket_name=msg["minio_bucket_name"],
                document_path=msg["document_path"],
                mcp_ui=msg.get("mcp_ui"),
                time_taken_ms=msg.get("time_taken_ms"),
                created_at=msg["created_at"],
                chain_of_thought=msg.get("chain_of_thought", []),
                ask_mode=msg.get("mode") == "ask",
                msg_seq=msg.get("msg_seq"),
                version_id=msg.get("version_id"),
                is_draft=msg.get("is_draft", False),
                version_tag=msg.get("version_tag"),
            )
            for msg in messages_data
        ]

        return ConversationHistoryResponse(messages=messages)

    except (AppException, HTTPException):
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise UnauthorizedError(str(e), code=ChatErrors.UNAUTHORIZED) from e

    except Exception as exc:
        logger.error("Failed to retrieve archived conversation history: %s", exc)
        raise AppException(
            code=ChatErrors.STREAM_FAILED,
            message=f"Archived conversation history retrieval failed: {exc!s}",
            status_code=500,
        ) from exc


@router.get(
    "/{chat_id}",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def get_chat_session_by_id_handler(
    chat_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve a single chat session by ID for the authenticated user.

    The user_id and tenant_id are extracted from the access token in the Authorization header.
    Validates that the chat session exists and belongs to the authenticated user.

    Args:
        chat_id: UUID of the chat session (from URL path)
        credentials: Authorization bearer token (extracts user_id and tenant_id)

    Returns:
        ChatSessionResponse object if found

    Raises:
        HTTPException: 404 if chat session not found or doesn't belong to user
        HTTPException: 401 if token validation fails
        HTTPException: 500 if retrieval fails
    """
    try:
        # Extract user_id and tenant_id from access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Retrieve chat_session from DB for this specific ID, user, and tenant
        row = get_chat_session_by_id(str(chat_id), tenant_id, user_id)

        if not row:
            logger.warning(
                "Chat session %s not found for tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise NotFoundError("Chat session not found", code=ChatErrors.SESSION_NOT_FOUND)


        collaboration = get_chat_collaboration_details(str(chat_id), tenant_id, user_id)

        # Return the chat session
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            type=row["type"],
            created_from=row.get("created_from"),
            memory_id=row["memory_id"],
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
            journey_source_type=row.get("journey_source_type"),
            journey_repo_config=row.get("journey_repo_config"),
            collaboration=[ChatCollaborationInfo(**item) for item in collaboration],
            template_id=row.get("template_id"),
            created_at=row["created_at"],
            last_activity_at=row["last_activity_at"],
        )

    except (AppException, HTTPException):
        # Re-raise AppException/HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise UnauthorizedError(str(e), code=ChatErrors.UNAUTHORIZED) from e

    except Exception as exc:
        logger.error("Failed to retrieve chat session: %s", exc)
        raise AppException(
            code=ChatErrors.SESSION_NOT_FOUND,
            message=f"Chat session retrieval failed: {exc!s}",
            status_code=500,
        ) from exc




@router.post(
    "/{chat_id}/snap-back",
    status_code=status.HTTP_200_OK,
    summary="Discard a pivoting message and log a system audit event",
)
async def snap_back_handler(
    chat_id: UUID,
    payload: ChatSnapBackRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Snap back from a guardrails context-switch confirmation card.

    Called by the frontend when the user clicks "Snap back" on the
    confirmation card the guardrails surfaced. The discarded user message
    is NOT forwarded to Integration Hub — instead this endpoint records a
    ``role=system`` row in ``conversation_history`` with
    ``type='context_switch_snap_back'`` and a ``system_event`` JSONB
    payload describing what was discarded. The frontend can render this
    row as an audit card so the conversation keeps a visible trail.

    Returns ``{"message_id": "..."}`` of the logged system event.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not chat_session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Chat session {chat_id} not found",
            )

        project_id = chat_session.get("project_id")
        project_uuid: UUID | None = None
        if project_id:
            try:
                project_uuid = UUID(str(project_id))
            except (ValueError, TypeError):
                project_uuid = None

        discarded = (payload.discarded_message or "").strip()
        display_message = (
            "Message dismissed — you chose to stay within the project context."
        )

        message_id = log_conversation_message(
            chat_id=chat_id,
            project_id=project_uuid,
            tenant_id=tenant_id,
            user_id=user_id,
            message=display_message,
            raw_message=display_message,
            role="system",
            message_type="context_switch_snap_back",
            source="canvas",
        )

        # Attach the audit payload on the system_event JSONB column so the
        # frontend can render the discarded text in a collapsible card.
        update_conversation_system_event(
            message_id,
            {
                "event": "context_switch_snap_back",
                "rule": payload.rule or "",
                "reason": (payload.reason or "")[:500],
                "discarded_message": discarded[:2000],
                "action": payload.action or "snap_back",
            },
        )

        return {"message_id": message_id}

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("snap-back failed for chat %s: %s", chat_id, exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to record snap-back event.",
        ) from exc


@router.post(
    "/{chat_id}/stream",
    status_code=status.HTTP_200_OK,
)
async def stream_chat_handler(
    chat_id: UUID,
    payload: ChatStreamRequest,
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Stream chat completions from Integration Hub.

    Accepts a message and streams back the AI response as server-sent events.
    The message is logged to conversation history as type "chatMessage", then
    sent to Integration Hub along with formatted conversation context.
    
    On first message in a project-scoped chat: project context is logged separately
    and included with the user message to IH with a separating marker.
    
    The assistant's response is streamed back to the client and logged with
    its type determined by the event types received (chatMessage or workflowJson).
    
    Each streamed event contains only 'type' and optional 'content' fields.

    Args:
        chat_id: UUID of the chat session
        payload: ChatStreamRequest with message field
        credentials: Authorization bearer token

    Returns:
        StreamingResponse with SSE events
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Retrieve chat session to get project_id
        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        
        if not chat_session:
            logger.warning(
                "Chat session %s not found for tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )
        
        # Extract project_id from chat session (can be None)
        project_id = chat_session.get("project_id")
        ask_mode = bool(payload.ask_mode)

        # Retrieve all ingestion rows previously uploaded under this chat so:
        #   1) IH receives every ingestion_id for retrieval context.
        #   2) Guardrails receives human-meaningful filenames (not IDs).
        try:
            reset_since = get_latest_context_reset_at(
                str(chat_id),
                str(tenant_id),
                user_id=user_id,
            )
        except Exception:
            logger.warning(
                "Failed to retrieve context reset marker for chat %s; continuing without scoped history",
                chat_id,
                exc_info=True,
            )
            reset_since = None

        chat_documents = ArtifactService.get_documents_for_chat(
            chat_id,
            since=reset_since,
        )
        if chat_documents:
            logger.info(
                "Including %d ingestion_id(s) as documents for chat %s",
                len(chat_documents),
                chat_id,
            )

        uploaded_document_names: list[str] = []
        for doc in chat_documents:
            for filename in doc.get("filenames") or []:
                if filename and filename not in uploaded_document_names:
                    uploaded_document_names.append(filename)

        # Provide recent conversation (both user and assistant turns) so the
        # rails can see the actual subject under discussion, not just the
        # user's bullet points. Each turn is truncated to keep the rails
        # context bounded.
        conversation_history_text: list[dict] = []
        try:
            history_rows = get_conversation_history_with_raw_content(
                str(chat_id),
                str(tenant_id),
                user_id=user_id,
                since=reset_since,
            )
            recent_turns: list[dict] = []
            for m in history_rows[-12:]:
                role = str(m.get("role") or "").lower()
                content = (m.get("content") or "").strip().replace("\n", " ")
                if not content or role not in {"user", "assistant"}:
                    continue
                # Skip auto-generated project-save notifications — they look
                # like system-feedback impersonation to the injection classifier.
                if m.get("source") == "canvas_auto":
                    continue
                # Keep assistant turns shorter — they're usually verbose.
                cap = 250 if role == "user" else 350
                recent_turns.append({"role": role, "content": content[:cap]})
            conversation_history_text = recent_turns[-8:]
        except Exception:
            logger.exception("Failed to build conversation history context for guardrails")

        # Build a human-readable workflow context for guardrails so the LLM
        # understands what the project is actually about (name + description).
        # ``guardrail_project_context`` is the SAME string but is the input
        # the project-scoped context-switch check compares against. It stays
        # None for free chats (no project_id) so the check is skipped.
        guardrail_workflow_context = ""
        guardrail_project_context: str | None = None
        if project_id:
            try:
                proj_ctx = get_project_context_for_ih(project_id, str(tenant_id))
                parts = []
                if proj_ctx.get("project_name"):
                    parts.append(f"Project: {proj_ctx['project_name']}")
                if proj_ctx.get("project_description"):
                    parts.append(f"Description: {proj_ctx['project_description']}")
                if proj_ctx.get("client"):
                    parts.append(f"Client: {proj_ctx['client']}")
                if proj_ctx.get("industry"):
                    industry_str = ", ".join(proj_ctx["industry"]) if isinstance(proj_ctx["industry"], list) else str(proj_ctx["industry"])
                    parts.append(f"Industry: {industry_str}")
                if parts:
                    guardrail_workflow_context = " | ".join(parts)
                    guardrail_project_context = guardrail_workflow_context
                else:
                    # Project exists but has no useful metadata yet — fall back
                    # to ``project_id=...`` only for classifier flows; do NOT
                    # treat as a usable baseline for context-switch detection.
                    guardrail_workflow_context = f"project_id={project_id}"
            except Exception:
                logger.exception("Failed to build workflow context for guardrails; falling back to project_id")
                guardrail_workflow_context = f"project_id={project_id}"

        # Resolve language early so guardrails and conversation logging share
        # the same preference: payload field → Accept-Language header → en.
        preferred_language = resolve_language(
            payload.preferred_language or parse_accept_language(request.headers.get("Accept-Language"))
        )

        # Run input guardrails before we touch IH.
        # In shadow mode the decision is only logged. In enforce mode (or when
        # the violated rule is in ``guardrails_enforced_rules``), reply with a
        # single SSE ``policy_reject`` event and skip the IH call entirely.
        # When ``share_project_context`` is true, the frontend is explicitly
        # opting-in to the project context (e.g. the auto-message right after
        # a project save). Such messages are NEVER a context pivot by the
        # user; skip the project-scoped context-switch check entirely by
        # passing ``guardrails_confirmed=True``. This also removes the
        # extra LLM-call latency that was racing with the user's first turn.
        _skip_context_switch_check = (
            bool(payload.guardrails_confirmed)
            or bool(payload.share_project_context)
        )
        # guardrails_message="" means system-generated prompt — skip guardrails entirely.
        # guardrails_message set means check only the user-typed portion.
        # guardrails_message None (default) means check full message.
        _guardrails_text = (
            payload.guardrails_message
            if payload.guardrails_message is not None
            else payload.message
        )
        if payload.guardrails_message == "":
            logger.info(
                "chat.stream.guardrails SKIPPED chat=%s reason=empty_guardrails_message",
                chat_id,
            )
            rail_decision = RailDecision(allowed=True)
        else:
            logger.info(
                "chat.stream.guardrails INVOKING chat=%s accept_language=%s",
                chat_id,
                preferred_language,
            )
            rail_decision = await guardrails_check_prompt(
                message=_guardrails_text,
                workflow_context=guardrail_workflow_context,
                uploaded_documents=uploaded_document_names,
                conversation_history=conversation_history_text,
                chat_id=str(chat_id),
                guardrails_confirmed=_skip_context_switch_check,
                project_context=guardrail_project_context,
                accept_language=preferred_language,
            )
        if rail_decision.block:
            return StreamingResponse(
                _policy_reject_stream(
                    rail_decision.rule_violated,
                    rail_decision.message,
                    rail_decision.reason,
                ),
                media_type="text/event-stream",
            )
        if rail_decision.requires_confirmation and not payload.guardrails_confirmed:
            return StreamingResponse(
                _context_switch_warning_stream(
                    message=rail_decision.confirmation_message
                    or "This looks like a context switch. Proceed?",
                    reason=rail_decision.reason,
                    original_message=payload.message,
                    suggested_actions=rail_decision.suggested_actions or None,
                ),
                media_type="text/event-stream",
            )

        if payload.guardrails_confirmed and payload.reset_context:
            chat_documents = []

        # Unsupported prompt language — block before mismatch check.
        if (
            rail_decision.detected_language
            and rail_decision.detected_language.lower() not in SUPPORTED_LANGUAGES
        ):
            return StreamingResponse(
                _unsupported_language_stream(
                    detected_language=rail_decision.detected_language,
                    warning_message=rail_decision.warning_message,
                ),
                media_type="text/event-stream",
            )

        # Language mismatch — show confirmation card before proceeding.
        if (
            rail_decision.soft_warning
            and rail_decision.rule_violated == "prompt_language_mismatch"
            and rail_decision.selected_language
            and rail_decision.detected_language
        ):
            return StreamingResponse(
                _language_switch_warning_stream(
                    selected_language=rail_decision.selected_language,
                    detected_language=rail_decision.detected_language,
                    original_message=payload.message,
                ),
                media_type="text/event-stream",
            )

        # AC11: soft warning — let request through but prepend an advisory SSE event.
        soft_warning_prefix = None
        if rail_decision.soft_warning:
            soft_warning_prefix = rail_decision.warning_message

        # Evaluate trigger conditions and optionally build PROJECT_CONTEXT block.
        # Passing share_project_context=True bypasses the first-message gate.
        project_context_block, trigger_reason = _prepare_message_for_ih_with_optional_project_context(
            chat_id=chat_id,
            tenant_id=tenant_id,
            project_id=project_id,
            share_project_context=payload.share_project_context,
        )
        logger.info(
            "Project context injection decision for chat %s: %s",
            chat_id,
            trigger_reason,
        )

        chat_documents = ArtifactService.get_documents_for_chat(chat_id)
        if chat_documents:
            logger.info(
                "Including %d ingestion_id(s) as documents for chat %s",
                len(chat_documents),
                chat_id,
            )

        doc_context_block = ""
        if chat_documents:
            _current_iids = {d.get("ingestion_id") for d in chat_documents if d.get("ingestion_id")}
            _new_iids: set[str] = _current_iids
            try:
                _hist = get_conversation_history_with_raw_content(str(chat_id), tenant_id, user_id=user_id)
                _hist_text = " ".join(h.get("raw_content") or h.get("content") or "" for h in (_hist or []))
                _new_iids = {iid for iid in _current_iids if iid not in _hist_text}
            except Exception:
                logger.debug(
                    "Failed to inspect conversation history for document-context anchoring (chat %s)",
                    chat_id,
                    exc_info=True,
                )
            if _new_iids:
                _new_docs = [d for d in chat_documents if d.get("ingestion_id") in _new_iids]
                doc_context_block = f"<!-- CHAT_CONTEXT -->\n{{'documents': {_new_docs}}}\n<!-- CHAT_CONTEXT_END -->"

        # Build outbound and persisted message content with inline context blocks.
        message_to_send = payload.message
        message_to_log = payload.message

        if project_context_block and doc_context_block:
            context_blocks = f"{project_context_block}\n\n{doc_context_block}"
            message_to_send = (
                f"{payload.message}\n\n{context_blocks}"
                if payload.message.strip()
                else f"Here is the reference context. {context_blocks}"
            )
            message_to_log = message_to_send
        elif project_context_block:
            message_to_send = (
                f"{payload.message}\n\n{project_context_block}"
                if payload.message.strip()
                else f"Here is the project context for reference. {project_context_block}"
            )
            message_to_log = message_to_send
        elif doc_context_block:
            message_to_send = (
                f"{payload.message}\n\n{doc_context_block}"
                if payload.message.strip()
                else f"Here is the document for reference. {doc_context_block}"
            )
            message_to_log = message_to_send

        # Resolve journey context for draft update
        _chat_journey_id: UUID | None = None
        try:
            _jid, _ = get_journey_for_chat(chat_id, tenant_id=tenant_id)
            if _jid is not None:
                _chat_journey_id = _jid
        except Exception:
            logger.debug("Failed to resolve journey context for chat %s", chat_id, exc_info=True)

        # The canvas does not include version_id for every ordinary chat turn.
        # For a journey-backed chat, keep those turns on the journey's active
        # version rather than persisting an unversioned draft that can become a
        # newer, competing baseline.  An explicitly requested version still
        # wins, which preserves version-view behavior.
        effective_version_id = payload.version_id
        if effective_version_id is None and _chat_journey_id is not None:
            active_version_id = get_active_version_id_for_chat(
                str(chat_id),
                tenant_id,
            )
            if active_version_id:
                effective_version_id = UUID(active_version_id)

        version_seq, version_tag = get_version_draft_context(effective_version_id)

        # Persist language resolved earlier (before guardrails) so all callers share it.
        update_chat_session_preferred_language(chat_id=str(chat_id), preferred_language=preferred_language)

        # Log user message to conversation history
        user_message_id = log_conversation_message(
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            message=message_to_log,
            raw_message=message_to_log,
            role="User",
            message_type="chat_message",
            model_used=payload.model if payload is not None else None,
            ask_mode=ask_mode,
            version_id=effective_version_id,
            is_draft=effective_version_id is not None,
            version_tag=version_tag,
            # Auto-messages triggered by project-save events look like system
            # feedback to the injection classifier. Tag them so the guardrails
            # history builder can skip them.
            source="canvas_auto" if payload.share_project_context else None,
        )

        # Stream from Integration Hub and log assistant response
        generate_title = not bool(chat_session.get("title"))
        _draft_update_context = {"journey_id": str(_chat_journey_id)} if _chat_journey_id else None
        return StreamingResponse(
            stream_and_log_chat_completion(
                message=message_to_send,
                access_token=credentials.credentials,
                model=payload.model if payload is not None else None,
                ask_mode=ask_mode,
                version_id=effective_version_id,
                version_seq=version_seq,
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                user_message_id=user_message_id,
                documents=chat_documents or None,
                generate_title=generate_title,
                draft_update_context=_draft_update_context,
                preferred_language=preferred_language,
            ),
            media_type="text/event-stream",
        )

    except HTTPException:
        # Re-raise HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error("Failed to stream chat: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat stream failed: {exc!s}",
        ) from exc


class AskAiRequest(BaseModel):
    query: str | None = None
    message: str | None = None  # accepted as alias for query
    model: str | None = None
    ask_mode: bool = True
    # TODO(multilingual): re-enable when guardrails + language resolution are available on this branch
    # guardrails_confirmed: bool = False
    # preferred_language: str | None = None

    @model_validator(mode="after")
    def resolve_query(self) -> "AskAiRequest":
        if not self.query and self.message:
            self.query = self.message
        if not self.query:
            raise ValueError("query is required")
        return self


@ask_ai_router.post("/{chat_id}/ask-ai/stream", status_code=status.HTTP_200_OK)
async def ask_ai_stream_handler(
    chat_id: UUID,
    body: AskAiRequest,
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_security),
):
    """Stream Enterprise Memory ask-ai responses.

    Reuses the full chat pipeline (session lookup, message logging, streaming)
    but calls IH /v1/ask-ai/stream instead of /v1/chat/completions/stream.
    """
    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)

        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not chat_session:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found")

        project_id = chat_session.get("project_id")

        # TODO(multilingual): restore language resolution when available on this branch
        # preferred_language = resolve_language(
        #     body.preferred_language or parse_accept_language(request.headers.get("Accept-Language"))
        # )

        # TODO(multilingual): restore guardrails check when guardrails_check_prompt, RailDecision,
        # _policy_reject_stream, _context_switch_warning_stream, _unsupported_language_stream,
        # and SUPPORTED_LANGUAGES are available on this branch.
        #
        # conversation_history_text: list[dict] = []
        # try:
        #     history_rows = get_conversation_history_with_raw_content(str(chat_id), str(tenant_id), user_id=user_id)
        #     recent_turns: list[dict] = []
        #     for m in history_rows[-12:]:
        #         role = str(m.get("role") or "").lower()
        #         content = (m.get("content") or "").strip().replace("\n", " ")
        #         if not content or role not in {"user", "assistant"}:
        #             continue
        #         if m.get("source") == "canvas_auto":
        #             continue
        #         cap = 250 if role == "user" else 350
        #         recent_turns.append({"role": role, "content": content[:cap]})
        #     conversation_history_text = recent_turns[-8:]
        # except Exception:
        #     logger.exception("Failed to build conversation history for guardrails")
        #
        # guardrail_workflow_context = ""
        # guardrail_project_context: str | None = None
        # if project_id:
        #     try:
        #         proj_ctx = get_project_context_for_ih(project_id, str(tenant_id))
        #         parts = []
        #         if proj_ctx.get("project_name"):
        #             parts.append(f"Project: {proj_ctx['project_name']}")
        #         if proj_ctx.get("project_description"):
        #             parts.append(f"Description: {proj_ctx['project_description']}")
        #         if proj_ctx.get("client"):
        #             parts.append(f"Client: {proj_ctx['client']}")
        #         if proj_ctx.get("industry"):
        #             industry_str = ", ".join(proj_ctx["industry"]) if isinstance(proj_ctx["industry"], list) else str(proj_ctx["industry"])
        #             parts.append(f"Industry: {industry_str}")
        #         guardrail_workflow_context = " | ".join(parts) if parts else f"project_id={project_id}"
        #         guardrail_project_context = guardrail_workflow_context if parts else None
        #     except Exception:
        #         logger.exception("Failed to build workflow context for guardrails")
        #         guardrail_workflow_context = f"project_id={project_id}"
        #
        # if body.guardrails_confirmed:
        #     rail_decision = RailDecision(allowed=True)
        # else:
        #     rail_decision = await guardrails_check_prompt(
        #         message=body.query,
        #         workflow_context=guardrail_workflow_context,
        #         uploaded_documents=[],
        #         conversation_history=conversation_history_text,
        #         chat_id=str(chat_id),
        #         guardrails_confirmed=False,
        #         project_context=guardrail_project_context,
        #         accept_language=preferred_language,
        #     )
        #
        # if rail_decision.block:
        #     return StreamingResponse(_policy_reject_stream(rail_decision.rule_violated, rail_decision.message, rail_decision.reason), media_type="text/event-stream")
        # if rail_decision.requires_confirmation and not body.guardrails_confirmed:
        #     return StreamingResponse(_context_switch_warning_stream(message=rail_decision.confirmation_message or "This looks like a context switch. Proceed?", reason=rail_decision.reason, original_message=body.query, suggested_actions=rail_decision.suggested_actions or None), media_type="text/event-stream")
        # if rail_decision.detected_language and rail_decision.detected_language.lower() not in SUPPORTED_LANGUAGES:
        #     return StreamingResponse(_unsupported_language_stream(detected_language=rail_decision.detected_language, warning_message=rail_decision.warning_message), media_type="text/event-stream")

        user_message_id = log_conversation_message(
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            message=body.query,
            raw_message=body.query,
            role="User",
            message_type="chat_message",
            ask_mode=body.ask_mode,
        )

        generate_title = not bool(chat_session.get("title"))
        access_token = credentials.credentials if credentials else None

        return StreamingResponse(
            stream_and_log_chat_completion(
                message=body.query,
                access_token=access_token,
                chat_id=chat_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=user_id,
                user_message_id=user_message_id,
                model=body.model,
                ask_mode=body.ask_mode,
                generate_title=generate_title,
                ih_url_override=f"{settings.ih_url.rstrip('/')}/v1/ask-ai/stream",
                ih_payload_override={
                    "query": body.query,
                    "conversation_id": str(chat_id),
                },
            ),
            media_type="text/event-stream",
        )

    except HTTPException:
        raise
    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except Exception as exc:
        logger.error("Failed to stream ask-ai: %s", exc)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Ask AI stream failed: {exc!s}") from exc


@router.get(
    "/{chat_id}/history",
    response_model=ConversationHistoryResponse,
    response_model_by_alias=True,
    status_code=status.HTTP_200_OK,
)
async def get_chat_history_handler(
    chat_id: UUID,
    version_id: UUID | None = Query(default=None),
    view: bool = Query(default=False),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve conversation history for a chat session.

    Returns all messages (user and assistant) for the given chat session,
    ordered by creation time. User and tenant are validated from the access token.

    Args:
        chat_id: UUID of the chat session (from URL path)
        version_id: Optional version whose lineage should be returned
        view: When true, excludes uncommitted draft messages
        credentials: Authorization bearer token

    Returns:
        ConversationHistoryResponse with list of conversation messages
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Verify ownership before fetching history
        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not chat_session:
            logger.warning(
                "Unauthorized history access attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        target_version_id = (
            str(version_id)
            if version_id is not None
            else get_active_version_id_for_chat(str(chat_id), tenant_id)
        )

        if target_version_id is not None:
            result = get_version_history_for_chat(
                chat_id=str(chat_id),
                version_id=target_version_id,
                tenant_id=tenant_id,
                include_drafts=not view,
            )
            messages_data = result["messages"]
        else:
            # OC fallback when the chat has no active journey version.
            messages_data = get_conversation_history(
                str(chat_id),
                str(tenant_id),
                user_id=user_id,
            )
            if view:
                messages_data = [
                    msg for msg in messages_data if not msg.get("is_draft", False)
                ]

        messages_data = _filter_history_for_remediate_ui(
            messages_data,
            chat_session.get("created_from"),
        )

        # Reframe adjacent user turns so chat text appears before uploaded document rows.
        messages_data = reorder_user_document_then_chat_message(messages_data)

        # Convert to ConversationMessage objects
        messages = [
            ConversationMessage(
                message_id=msg["message_id"],
                chat_id=msg["chat_id"],
                project_id=msg["project_id"],
                tenant_id=msg["tenant_id"],
                user_id=msg["user_id"],
                role=msg["role"],
                content=msg["content"],
                type=msg["type"],
                source=msg["source"],
                system_event=msg["system_event"],
                model_used=msg["model_used"],
                token_count=msg["token_count"],
                minio_bucket_name=msg["minio_bucket_name"],
                document_path=msg["document_path"],
                mcp_ui=msg.get("mcp_ui"),
                time_taken_ms=msg.get("time_taken_ms"),
                created_at=msg["created_at"],
                chain_of_thought=msg.get("chain_of_thought", []),
                ask_mode=msg.get("mode") == "ask",
                msg_seq=msg.get("msg_seq"),
                version_id=msg.get("version_id"),
                is_draft=msg.get("is_draft", False),
                version_tag=msg.get("version_tag"),
            )
            for msg in messages_data
        ]

        # Include the chat-history context boundary if one has been set for this chat.
        boundary_message_id: str | None = None
        if target_version_id is None:
            project_id_str = chat_session.get("project_id")
            if project_id_str:
                try:
                    boundary = get_chat_history_boundary(
                        tenant_id=str(tenant_id),
                        project_id=UUID(str(project_id_str)),
                        chat_id=chat_id,
                    )
                    if boundary:
                        boundary_message_id = boundary.get("boundary_message_id")
                except Exception:
                    pass  # Non-fatal — icon just won't restore

        return ConversationHistoryResponse(messages=messages, boundary_message_id=boundary_message_id)

    except HTTPException:
        # Re-raise HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e

    except Exception as exc:
        logger.error("Failed to retrieve conversation history: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Conversation history retrieval failed: {exc!s}",
        ) from exc
 
@router.post("/{chat_id}/custom", status_code=status.HTTP_201_CREATED)
async def add_custom_message(
    chat_id: UUID,
    payload: ChatStreamRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Add a custom message to the conversation history.

    This endpoint allows adding a custom message (e.g., from a tool or system event)
    to the conversation history of a chat session. The message is logged with role "System"
    and type "custom_message". User and tenant are validated from the access token.

    Args:
        chat_id: UUID of the chat session (from URL path)
        payload: ChatStreamRequest with message field
        credentials: Authorization bearer token
    Returns:
        201 Created if the message was successfully logged
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Verify ownership before adding message
        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not chat_session:
            logger.warning(
                "Unauthorized custom message add attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Log custom message to conversation history
        log_conversation_message(
            chat_id=chat_id,
            project_id=chat_session.get("project_id"),
            tenant_id=tenant_id,
            user_id=user_id,
            message=payload.message,
            raw_message=payload.message,
            role="User",
            message_type="chat_message",
        )

        return {"status": True, "detail": "Custom message added to conversation history"}

    except HTTPException:
        # Re-raise HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error("Failed to add custom message: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Adding custom message failed: {exc!s}",
        ) from exc


@router.post("/{chat_id}/custom-assistant", status_code=status.HTTP_201_CREATED)
async def add_custom_assistant_message(
    chat_id: UUID,
    payload: ChatStreamRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Add a custom assistant message to the conversation history.

    Same as /custom but saves with role "Assistant" so it is rehydrated
    as an assistant bubble on page refresh.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not chat_session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        log_conversation_message(
            chat_id=chat_id,
            project_id=chat_session.get("project_id"),
            tenant_id=tenant_id,
            user_id=user_id,
            message=payload.message,
            raw_message=payload.message,
            role="Assistant",
            message_type="chat_message",
        )

        return {"status": True, "detail": "Custom assistant message added to conversation history"}

    except HTTPException:
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error("Failed to add custom assistant message: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Adding custom assistant message failed: {exc!s}",
        ) from exc


@router.put(
    "/rename/{chat_id}",
    response_model=ChatSessionResponse,
    status_code=status.HTTP_200_OK,
)
async def rename_chat_session_title_handler(    
    chat_id: UUID,
    payload: ChatSessionTitleUpdateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Update the title of an existing chat session.

    Updates the title of an existing chat session. The user must be authenticated and
    authorized to modify the chat session. The new title is provided in the request body.

    Args:
        chat_id: UUID of the chat session to update (from URL path)
        payload: ChatSessionTitleUpdateRequest with the new title
        credentials: Authorization bearer token"""

    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Strip whitespace (Pydantic already enforces min_length=1 and max_length=255)
        title = payload.title.strip()
        if not title:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Title cannot be empty.",
            )

        # Verify ownership before update to prevent unauthorized modification
        existing_chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not existing_chat_session:
            logger.warning(
                "Unauthorized title update attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Update DB chat_session row with new title
        row = rename_chat_session_title(
            chat_id=str(chat_id),
            title=title,
        )

        # Return the updated record as JSON
        return ChatSessionResponse(
            chat_id=row["chat_id"],
            project_id=row["project_id"],
            tenant_id=row["tenant_id"],
            user_id=row["user_id"],
            title=row.get("title"),
            status=row["status"],
            type=row["type"],
            created_from=row.get("created_from"),
            memory_id=row["memory_id"],
            journey_ids=row.get("journey_ids", []),
            journey_status=row.get("journey_status"),
            journey_step_statuses=row.get("journey_step_statuses", []),
            created_at=row["created_at"],
            last_activity_at=row["last_activity_at"],
        )

    except HTTPException:
        # Re-raise HTTPException as-is
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except Exception as exc:
        logger.error("Failed to update chat session title: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session title update failed: {exc!s}",
        ) from exc

@router.delete(
    "/{chat_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_chat_session_handler(
    chat_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Soft-delete a chat session by ID for the authenticated user.

    Marks the chat session and its associated conversation messages as deleted
    without physically removing any records from the database.

    Args:
        chat_id: UUID of the chat session to delete (from URL path)
        credentials: Authorization bearer token

    Returns:
        204 No Content on success
    """
    try:
        # Extract and validate access token
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Verify the chat session exists and belongs to the authenticated user
        existing_chat_session = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
        if not existing_chat_session:
            logger.warning(
                "Unauthorized delete attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
                chat_id,
                tenant_id,
                user_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )

        # Soft-delete the chat session and associated messages
        delete_chat_session(str(chat_id), tenant_id, user_id)

        return None

    except HTTPException:
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except DatabaseError as exc:
        logger.warning("Delete chat session failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found",
        ) from exc

    except Exception as exc:
        logger.error("Failed to delete chat session: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Chat session deletion failed: {exc!s}",
        ) from exc
