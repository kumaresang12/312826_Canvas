"""Artifact upload endpoints."""

import logging
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Query,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings
from app.core.security import extract_tenant_and_user
from app.services.artifact_service import ArtifactService
from app.services.chat_service import log_conversation_message
from app.utils.file_validation import (
    read_upload_file_bytes,
    resolve_content_type_for_validation,
    validate_file_content,
    validate_file_count,
    validate_file_type_allowed,
)
from app.utils.minio_client import build_object_path
from app.guardrails.extractors import extract_text
from app.guardrails.runner import check_document

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/upload",
    status_code=status.HTTP_200_OK,
    summary="Upload one or more documents and stream IH response",
)
async def upload_document(
    chat_id: UUID = Query(..., description="Chat ID (UUID)"),
    project_id: UUID | None = Query(None, description="Optional project ID (UUID)"),
    message: str | None = Query(None, description="Optional message to send with the upload"),
    ask_mode: bool = Query(False, description="Whether ask mode is enabled for this request"),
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
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing user_id in access token",
            )

        artifact_service = ArtifactService()

        if not files:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="At least one file must be provided.",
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
        workflow_context = (
            f"project_id={project_id}" if project_id else f"chat_id={chat_id}"
        )
        for upload in files:
            content_type = upload.content_type or "application/octet-stream"
            validation_content_type = resolve_content_type_for_validation(
                upload.filename,
                content_type,
            )
            validate_file_type_allowed(upload.filename, content_type)

            file_bytes = await read_upload_file_bytes(upload)
            validate_file_content(file_bytes, validation_content_type)

            filename = upload.filename or "unnamed"

            # Run document guardrails. Unparseable formats (legacy .doc/.xls,
            # scanned PDFs) produce empty text and are allowed through with a
            # log line — failing closed on a parser limit punishes users.
            extracted = extract_text(file_bytes, validation_content_type)
            if extracted.is_empty:
                logger.info(
                    "guardrails: skipping doc rails for %s (parser=%s, empty extraction)",
                    filename,
                    extracted.parser,
                )
            else:
                doc_decision = await check_document(
                    text=extracted.text,
                    declared_type=validation_content_type,
                    workflow_context=workflow_context,
                )
                if doc_decision.block:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail={
                            "code": "policy_reject",
                            "rule": doc_decision.rule_violated,
                            "message": doc_decision.message,
                            "filename": filename,
                        },
                    )

            prepared_files.append((file_bytes, filename, content_type))
            filenames.append(filename)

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
        log_conversation_message(
            chat_id=chat_id,
            project_id=project_id if project_id else None,
            tenant_id=tenant_id,
            user_id=user_id,
            message=upload_message,
            raw_message=upload_message,
            role="User",
            message_type="document",
            source="canvas",
            minio_bucket_name=settings.minio_bucket_name,
            document_path=document_path,
        )

        # Persist the optional prompt as an explicit user chat message row.
        prompt_text = (message or "").strip()
        if prompt_text:
            log_conversation_message(
                chat_id=chat_id,
                project_id=project_id if project_id else None,
                tenant_id=tenant_id,
                user_id=user_id,
                message=prompt_text,
                raw_message=prompt_text,
                role="User",
                message_type="chat_message",
                source="canvas",
                minio_bucket_name=settings.minio_bucket_name,
                document_path=document_path,
            )

        return StreamingResponse(
            artifact_service.upload_documents(
                access_token=credentials.credentials,
                files=prepared_files,
                tenant_id=tenant_id,
                user_id=user_id,
                project_id=str(project_id) if project_id else None,
                chat_id=str(chat_id),
                message=message or "",
                ask_mode=ask_mode,
                model=model,
            ),
            media_type="text/event-stream",
        )

    except ValueError as e:
        logger.warning("Upload validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Artifact upload failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Artifact upload failed.",
        ) from exc

# Endpoint for generating Presigned  URLs
@router.get(
    "/presigned-url",
    status_code=status.HTTP_200_OK,
    summary="Generate a presigned URL for artifact upload",
)
async def generate_presigned_url(chat_id: UUID = Query(..., description="Chat ID (UUID)"), 
                                 project_id: UUID | None = Query(None, description="Optional project ID (UUID)"), 
                                 bucket_name: str = Query(None, description="Bucket name for the artifact"),
                                 document_path: str = Query(None, description="Document path for the artifact"),
                                 credentials: HTTPAuthorizationCredentials = Depends(security)
                        ):
    """Generate a presigned URL for direct artifact upload to MinIO."""
    try:       
        tenant_id, user_id = extract_tenant_and_user(credentials)
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing user_id in access token",
            )
        
        artifact_service = ArtifactService()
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

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Failed to generate presigned URL: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate presigned URL.",
        ) from exc