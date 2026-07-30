"""Artifact upload endpoints."""

import json
import logging
from typing import AsyncGenerator
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Query,
    Body,
    HTTPException,  # kept: re-raised from ArtifactService.validate_chat_session_exists
    Request,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import AppException, UnauthorizedError, ValidationError
from app.core.config import settings
from app.core.domain_errors import ArtifactErrors
from app.core.security import extract_tenant_and_user, extract_tenant_and_user_from_cookie_or_bearer
from app.services.artifact_service import ArtifactService
from app.services.chat_service import get_chat_session_by_id, log_conversation_message
from app.helpers.conversation_helpers import (
    get_conversation_history,
    get_latest_context_reset_at,
    update_conversation_system_event,
)
from app.helpers.translation_helpers import parse_accept_language, resolve_language
from app.utils.file_validation import (
    read_upload_file_bytes,
    resolve_content_type_for_validation,
    validate_file_content,
    validate_file_count,
    validate_file_type_allowed,
)
from app.utils.minio_client import build_object_path
from app.services.guardrails import (
    RailDecision,
    check_prompt as guardrails_check_prompt,
    check_document as guardrails_check_document,
    check_documents_batch as guardrails_check_documents_batch,
)
from app.utils.reason_sanitizer import sanitize_user_visible_reason
from app.services.project_service_new import get_project_context_for_ih

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer(auto_error=False)


async def _prepend_partial_block_event(
    inner: AsyncGenerator[str, None],
    blocked_files: list[dict],
) -> AsyncGenerator[str, None]:
    """Yield a guardrails_partial_block SSE event before the main stream."""
    if blocked_files:
        payload = json.dumps({"type": "guardrails_partial_block", "blocked_files": blocked_files})
        yield f"data: {payload}\n\n"
    async for chunk in inner:
        yield chunk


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
        "prompt_context_switch": "Context Switch - Confirmation Required",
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
        "doc_relevant_to_workflow": "Document - Not Relevant to Conversation",
        "doc_unsafe_to_index": "Document - Unsafe to Index",
        "doc_type_mismatch": "Document - Type Mismatch",
        "doc_malicious": "Document - Malicious Content",
        "doc_unsafe_characters": "Document - Unsafe Characters",
        "doc_too_long": "Document - Too Long",
    }

    # Find best match by checking prefixes
    for prefix, category in category_map.items():
        if rule.startswith(prefix):
            return category

    # Fallback: convert snake_case to Title Case
    return rule.replace("_", " ").title()


@router.post(
    "/upload",
    status_code=status.HTTP_200_OK,
    summary="Upload one or more documents and stream IH response",
)
async def upload_document(
    request: Request,
    chat_id: UUID = Query(..., description="Chat ID (UUID)"),
    project_id: UUID | None = Query(None, description="Optional project ID (UUID)"),
    message: str | None = Query(None, description="Optional message to send with the upload"),
    ask_mode: bool = Query(False, description="Whether ask mode is enabled for this request"),
    guardrails_confirmed: bool = Query(
        False,
        description="Whether user confirmed proceeding after a context-switch warning",
    ),
    confidential_confirmed: bool = Query(
        False,
        description="Whether user confirmed proceeding with a confidential document upload",
    ),
    reset_context: bool = Query(
        False,
        description="Whether to ignore previous chat context for this turn",
    ),
    preferred_language: str | None = Body(None, description="Preferred language for the response"),
    model: str | None = Query(None, description="Optional model name to use for processing"),
    files: list[UploadFile] = File(..., description="One or more document files to upload"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Upload one or more documents to artifact storage and stream the IH response.

    All files in a single request are uploaded to MinIO individually and then
    sent to Enterprise Memory in a single batched ingestion call, which yields
    a single ``ingestion_id`` covering the batch.  The ingestion_id is persisted
    in the ``chat_ingestion`` table so subsequent chat requests can reference
    all ingestion_ids accumulated for the chat.

    For every file an ``upload_complete`` SSE event is emitted with file
    metadata; the Integration Hub streaming response follows as subsequent
    SSE events.

    Each file is stored at the path:
    ``<tenant_id>/<project_id>/<chat_id>/<filename.extension>``
    """
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        if not user_id:
            raise UnauthorizedError(
                "Missing user_id in access token",
                code=ArtifactErrors.UNAUTHORIZED,
            )

        accept_language = resolve_language(
            preferred_language or parse_accept_language(request.headers.get("Accept-Language"))
        )

        artifact_service = ArtifactService()

        if not files:
            raise ValidationError(
                "At least one file must be provided.",
                code=ArtifactErrors.MISSING_PARAMS,
            )

        # `chat_id` and `project_id` are validated by FastAPI as UUIDs when provided.
        validate_file_count(len(files))

        artifact_service.validate_chat_session_exists(
            str(chat_id), str(project_id) if project_id else None
        )

        # Read & validate ALL files up-front so a bad file aborts the request
        # before any MinIO/EM side-effects happen (all-or-nothing semantics).
        prepared_files: list[tuple[bytes, str, str]] = []
        filenames: list[str] = []

        # When the user is replying to a previous guardrails warning
        # Session violation state is now managed in Redis by the Guardrails
        # Service. No reset needed here — confirmations are passed via the
        # guardrails_confirmed flag in the check request itself.

        try:
            reset_since = get_latest_context_reset_at(
                str(chat_id),
                tenant_id,
                user_id=user_id,
            )
        except Exception:
            logger.warning(
                "Failed to retrieve context reset marker for chat %s; continuing without scoped history",
                chat_id,
                exc_info=True,
            )
            reset_since = None

        # Build workflow context for document guardrails — must include the
        # same rich project metadata that chat.py provides so the doc_classifier
        # can detect cross-client / cross-domain context switches.  A bare
        # project_id gives the LLM no signal and always produces FALSE for
        # context_switch_detected.
        # Frontend doesn't always pass ?project_id on the upload URL — fall
        # back to the chat session's stored project_id so project-scoped
        # guardrails (snap-back / create-new-project card, project-aware
        # context-switch reasons) work consistently.
        if not project_id:
            try:
                _cs = get_chat_session_by_id(str(chat_id), tenant_id, user_id)
                _cs_pid = (_cs or {}).get("project_id")
                if _cs_pid:
                    try:
                        project_id = UUID(str(_cs_pid))
                    except (ValueError, TypeError):
                        project_id = None
            except Exception:
                logger.warning(
                    "Could not resolve project_id from chat session %s for upload",
                    chat_id,
                    exc_info=True,
                )

        context_parts = []
        # ``guardrail_project_context`` is the baseline the project-scoped
        # context-switch check compares against. None on free-chat uploads
        # (no project_id) → context-switch check is skipped entirely.
        guardrail_project_context: str | None = None
        if project_id:
            try:
                proj_ctx = get_project_context_for_ih(str(project_id), str(tenant_id))
                proj_parts: list[str] = []
                if proj_ctx.get("project_name"):
                    proj_parts.append(f"Project: {proj_ctx['project_name']}")
                if proj_ctx.get("project_description"):
                    proj_parts.append(f"Description: {proj_ctx['project_description']}")
                if proj_ctx.get("client"):
                    proj_parts.append(f"Client: {proj_ctx['client']}")
                if proj_ctx.get("industry"):
                    industry_str = (
                        ", ".join(proj_ctx["industry"])
                        if isinstance(proj_ctx["industry"], list)
                        else str(proj_ctx["industry"])
                    )
                    proj_parts.append(f"Industry: {industry_str}")
                if proj_parts:
                    context_parts.extend(proj_parts)
                    guardrail_project_context = " | ".join(proj_parts)
                else:
                    context_parts.append(f"project_id={project_id}")
            except Exception:
                logger.exception("Failed to enrich guardrails workflow context with project metadata")
                context_parts.append(f"project_id={project_id}")

        logger.info(
            "upload.guardrails.context chat=%s project_id=%s project_context_set=%s",
            chat_id,
            project_id,
            bool(guardrail_project_context),
        )

        # Include both user and assistant turns so the LLM rails can see
        # the actual subject of the conversation (not just user bullets).
        conversation_history_text: list[dict] = []
        try:
            conv_history = get_conversation_history(
                str(chat_id),
                tenant_id,
                user_id,
                since=reset_since,
            )
            recent_turns: list[dict] = []
            for msg in conv_history[-12:]:
                role = str(msg.get("role") or "").lower()
                content = (msg.get("content") or "").strip().replace("\n", " ")
                if not content or role not in {"user", "assistant"}:
                    continue
                cap = 250 if role == "user" else 350
                recent_turns.append({"role": role, "content": content[:cap]})
            recent_turns = recent_turns[-8:]

            if recent_turns and not reset_context:
                turns_str = " | ".join(f"{t['role']}: {t['content']}" for t in recent_turns)
                context_parts.append(f"Recent conversation: {turns_str}")
                conversation_history_text = recent_turns
        except Exception as e:
            logger.warning("Failed to fetch conversation history for guardrails context: %s", e)

        workflow_context = "; ".join(context_parts) if context_parts else f"chat_id={chat_id}"

        # Phase 1 — validate all files and read bytes before any guardrails calls
        all_file_data: list[tuple[bytes, str, str, str]] = []  # (bytes, filename, content_type, declared_type)
        for upload in files:
            content_type = upload.content_type or "application/octet-stream"
            validation_content_type = resolve_content_type_for_validation(
                upload.filename,
                content_type,
            )
            validate_file_type_allowed(upload.filename, content_type)
            file_bytes = await read_upload_file_bytes(upload)
            validate_file_content(file_bytes, validation_content_type)
            all_file_data.append((file_bytes, upload.filename or "unnamed", content_type, validation_content_type))

        # Phase 2 — single batch guardrails call for all documents
        logger.info(
            "upload.guardrails.batch.calling chat=%s files=%d project_context_set=%s",
            chat_id, len(all_file_data), bool(guardrail_project_context),
        )
        batch_decision = await guardrails_check_documents_batch(
            documents=[
                {"file_name": fn, "file_bytes": fb, "declared_type": dt}
                for fb, fn, _ct, dt in all_file_data
            ],
            chat_id=str(chat_id),
            workflow_context=workflow_context,
            project_context=guardrail_project_context,
            guardrails_confirmed=guardrails_confirmed,
            confidential_confirmed=confidential_confirmed,
            accept_language=accept_language,
        )
        logger.info(
            "upload.guardrails.batch.decision chat=%s allowed=%d soft=%d hard=%d "
            "request_allowed=%s requires_confirmation=%s type=%s",
            chat_id,
            len(batch_decision.allowed_documents),
            len(batch_decision.soft_blocked_documents),
            len(batch_decision.hard_blocked_documents),
            batch_decision.request_allowed,
            batch_decision.requires_user_confirmation,
            batch_decision.confirmation_type,
        )

        # Phase 3 — handle aggregate decision
        if batch_decision.requires_user_confirmation:
            # Include per-document confirmation_message and reason for richer UI.
            first_soft = batch_decision.soft_blocked_documents[0] if batch_decision.soft_blocked_documents else None
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": f"{batch_decision.confirmation_type}_required",
                    "confirmation_type": batch_decision.confirmation_type,
                    "message": batch_decision.message,
                    "confirmation_message": first_soft.confirmation_message if first_soft else None,
                    "reason": first_soft.reason if first_soft else None,
                    "soft_blocked_files": [d.file_name for d in batch_decision.soft_blocked_documents],
                    "hard_blocked_files": [d.file_name for d in batch_decision.hard_blocked_documents],
                    "allowed_files": batch_decision.allowed_documents,
                    "can_proceed_partially": batch_decision.can_proceed_partially,
                    "original_message": (message or "").strip(),
                    "actions": batch_decision.suggested_actions or ["confirm", "cancel"],
                },
            )
        if not batch_decision.request_allowed:
            hard = batch_decision.hard_blocked_documents
            rule = hard[0].rule_violated if hard else None
            category = _format_rule_category(rule)
            reason = hard[0].reason if hard else None
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "policy_reject",
                    "rule": rule,
                    "category": category,
                    "reason": reason,
                    "message": batch_decision.message,
                    "blocked_files": [d.file_name for d in hard],
                },
            )

        # Phase 4 — only keep files that the batch decision allowed
        allowed_set = set(batch_decision.allowed_documents)
        for file_bytes, filename, content_type, _dt in all_file_data:
            if filename in allowed_set:
                prepared_files.append((file_bytes, filename, content_type))
                filenames.append(filename)

        # Collect partially blocked files for UI notification.
        # request_allowed=True with hard_blocked_documents means partial processing.
        partially_blocked_files = [
            {"file_name": d.file_name, "reason": d.reason}
            for d in batch_decision.hard_blocked_documents
        ] if batch_decision.hard_blocked_documents and batch_decision.request_allowed else []

        # Apply prompt guardrails to the optional message attached to upload.
        # This keeps upload-with-text behavior consistent across Ask and Agent modes.
        prompt_text = (message or "").strip()
        if prompt_text:
            historical_docs = ArtifactService.get_documents_for_chat(
                chat_id,
                since=reset_since,
            )
            uploaded_document_names: list[str] = []
            for doc in historical_docs:
                for doc_name in doc.get("filenames") or []:
                    if doc_name and doc_name not in uploaded_document_names:
                        uploaded_document_names.append(doc_name)
            for current_name in filenames:
                if current_name and current_name not in uploaded_document_names:
                    uploaded_document_names.append(current_name)

            prompt_decision = await guardrails_check_prompt(
                message=prompt_text,
                workflow_context=workflow_context,
                uploaded_documents=uploaded_document_names,
                conversation_history=conversation_history_text,
                chat_id=str(chat_id),
                guardrails_confirmed=guardrails_confirmed,
                project_context=guardrail_project_context,
                accept_language=accept_language,
            )
            if prompt_decision.requires_confirmation and not guardrails_confirmed:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "context_switch_confirmation_required",
                        "rule": prompt_decision.rule_violated,
                        "reason": sanitize_user_visible_reason(prompt_decision.reason),
                        "message": prompt_decision.confirmation_message
                        or "This looks like a context switch. Proceed?",
                        "original_message": prompt_text,
                        "actions": prompt_decision.suggested_actions or ["yes", "no"],
                    },
                )
            if prompt_decision.block:
                category = _format_rule_category(prompt_decision.rule_violated)
                reason = sanitize_user_visible_reason(prompt_decision.reason)
                rule = (prompt_decision.rule_violated or "").strip()
                if reason and rule:
                    composed_message = (
                        f"{prompt_decision.message}\n\n"
                        f"Blocked Category: {category}\n"
                        f"Failed Rule: {rule}\n"
                        f"Reason: {reason}"
                    )
                elif reason:
                    composed_message = (
                        f"{prompt_decision.message}\n\n"
                        f"Blocked Category: {category}\n"
                        f"Reason: {reason}"
                    )
                elif rule:
                    composed_message = (
                        f"{prompt_decision.message}\n\n"
                        f"Blocked Category: {category}\n"
                        f"Failed Rule: {rule}"
                    )
                else:
                    composed_message = (
                        f"{prompt_decision.message}\n\nBlocked Category: {category}"
                    )
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "policy_reject",
                        "rule": prompt_decision.rule_violated,
                        "category": category,
                        "reason": reason,
                        "message": composed_message,
                        "filename": filenames[0] if filenames else "uploaded file",
                    },
                )

        # Log a single user message describing the uploaded document(s).
        # Use the first file's path as the representative document_path for
        # backwards compatibility with single-file consumers; full filename
        # list is included in the message body.
        primary_filename = filenames[0]
        document_path = build_object_path(
            tenant_id,
            str(project_id) if project_id else None,
            str(chat_id),
            primary_filename,
        )
        if len(filenames) == 1:
            upload_message = f"Uploaded document: {primary_filename}"
        else:
            upload_message = "Uploaded documents: " + ", ".join(filenames)
        document_message_id = log_conversation_message(
            chat_id=chat_id,
            project_id=project_id if project_id else None,
            tenant_id=tenant_id,
            user_id=user_id,
            message=upload_message,
            raw_message=upload_message,
            role="User",
            message_type="document",
            source="canvas",
            model_used=model,
            minio_bucket_name=settings.minio_bucket_name,
            document_path=document_path,
        )

        # Persist the optional prompt as an explicit user chat message row.
        # ``prompt_text`` was already computed above for the guardrails check.
        prompt_message_id: str | None = None
        if prompt_text:
            prompt_message_id = log_conversation_message(
                chat_id=chat_id,
                project_id=project_id if project_id else None,
                tenant_id=tenant_id,
                user_id=user_id,
                message=prompt_text,
                raw_message=prompt_text,
                role="User",
                message_type="chat_message",
                source="canvas",
                model_used=model,
                minio_bucket_name=settings.minio_bucket_name,
                document_path=document_path,
            )

        if guardrails_confirmed and reset_context:
            update_conversation_system_event(
                prompt_message_id or document_message_id,
                {"context_reset": True},
            )

        inner_stream = artifact_service.upload_documents(
            access_token=credentials.credentials,
            files=prepared_files,
            tenant_id=tenant_id,
            user_id=user_id,
            project_id=str(project_id) if project_id else None,
            chat_id=str(chat_id),
            message=message or "",
            ask_mode=ask_mode,
            reset_context=bool(guardrails_confirmed and reset_context),
            model=model,
            prompt_message_id=prompt_message_id,
            preferred_language=accept_language,
        )
        return StreamingResponse(
            _prepend_partial_block_event(inner_stream, partially_blocked_files),
            media_type="text/event-stream",
        )

    except (AppException, HTTPException):
        raise

    except ValueError as e:
        logger.warning("Upload validation failed: %s", e)
        raise ValidationError(str(e), code=ArtifactErrors.MISSING_PARAMS) from e

    except Exception as exc:
        # logger.exception captures the full traceback (vs .error which only
        # logs the str(exc)). That traceback is the actual debug signal —
        # without it the 500 is opaque.
        logger.exception("Artifact upload failed for chat=%s", chat_id)
        # Surface the exception class + message in the response so the
        # frontend / dev tools tell you what blew up without needing to
        # tail the container logs. Keep typed ArtifactErrors for i18n.
        exc_class = type(exc).__name__
        exc_msg = str(exc) or "<no message>"
        raise AppException(
            code=ArtifactErrors.UPLOAD_FAILED,
            message=f"Artifact upload failed: {exc_class}: {exc_msg}",
            status_code=500,
        ) from exc

# Endpoint for generating Presigned  URLs
@router.get(
    "/presigned-url",
    status_code=status.HTTP_200_OK,
    summary="Generate a presigned URL for artifact upload",
)
async def generate_presigned_url(
    request: Request,
    chat_id: UUID | None = Query(None, description="Chat ID (UUID)"),
    project_id: UUID | None = Query(None, description="Optional project ID (UUID)"),
    bucket_name: str = Query(None, description="Bucket name for the artifact"),
    document_path: str = Query(None, description="Document path for the artifact"),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Generate a presigned URL for direct artifact upload to MinIO."""
    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
        if not user_id:
            raise UnauthorizedError(
                "Missing user_id in access token",
                code=ArtifactErrors.UNAUTHORIZED,
            )

        if not bucket_name or not document_path:
            raise ValidationError(
                "bucket_name and document_path are required.",
                code=ArtifactErrors.MISSING_PARAMS,
            )

        artifact_service = ArtifactService()
        if chat_id:
            artifact_service.validate_chat_session_exists(str(chat_id), str(project_id) if project_id else None)

        return await artifact_service.generate_presigned_url(
                bucket_name=bucket_name,
                object_name=document_path,
        )

        # TODO    
        # if type not in ("canvas", "tools"):
        #     raise HTTPException(
        #         status_code=status.HTTP_400_BAD_REQUEST,
        #         detail=f"Unsupported artifact type '{type}' for presigned URL generation.",
        #     )

        # if type == "canvas":
        #     return await artifact_service.generate_presigned_url(
        #         bucket_name=minio_bucket_name,
        #         object_name=document_path,
        #     )
        # elif type == "tools":
        #     # TODO: Implement presigned URL generation for Tools artifacts
        #     return {"presigned_url": "In progress for Tools...."}

    except (AppException, HTTPException):
        raise

    except Exception as exc:
        logger.error("Failed to generate presigned URL: %s", exc)
        raise AppException(
            code=ArtifactErrors.PRESIGNED_URL_FAILED,
            message="Failed to generate presigned URL.",
            status_code=500,
        ) from exc