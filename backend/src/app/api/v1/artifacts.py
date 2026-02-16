"""Artifact upload endpoints."""

import logging
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings
from app.core.security import extract_tenant_and_user
from app.services.artifact_service import ALLOWED_CONTENT_TYPES, ArtifactService
from app.services.chat_service import log_conversation_message

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/upload/{project_id}/{chat_id}",
    status_code=status.HTTP_200_OK,
    summary="Upload a single document and stream IH response",
)
async def upload_document(
    project_id: UUID,
    chat_id: UUID,
    file: UploadFile = File(..., description="The document file to upload"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Upload a single document to artifact storage and stream the IH response.

    The file is streamed to MinIO, then forwarded to Enterprise Memory.
    Once upload is complete, an ``upload_complete`` SSE event is emitted
    with file metadata and the EM response.  The Integration Hub streaming
    response follows as subsequent SSE events.

    The file is stored at the path:
    ``<tenant_id>/<project_id>/<chat_id>/<filename.extension>``
    """
    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)
        logger.info(
            "Upload request: tenant=%s, project=%s, chat=%s, file=%s",
            tenant_id,
            project_id,
            chat_id,
            file.filename,
        )

        artifact_service = ArtifactService()

        # StreamingResponse executes the generator lazily; by that time Starlette
        # will have closed the UploadFile's underlying temp-file handle.
        content_type = file.content_type or "application/octet-stream"
        if content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"File type '{content_type}' is not allowed. "
                    f"Allowed types: {', '.join(sorted(ALLOWED_CONTENT_TYPES))}"
                ),
            )

        artifact_service.validate_chat_session_exists(str(chat_id), str(project_id))

        file_content = await file.read()
        if len(file_content) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty.",
            )

        # Log the document upload as a user message in conversation history
        upload_message = f"Uploaded document: {file.filename or 'unnamed'}"
        log_conversation_message(
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            message=upload_message,
            raw_message=upload_message,
            role="User",
            message_type="chat_message",
            minio_bucket_name=settings.minio_bucket_name,
            document_path=f"{tenant_id}/{project_id}/{chat_id}/{file.filename or 'unnamed'}",
        )

        return StreamingResponse(
            artifact_service.upload_document(
                file_content=file_content,
                filename=file.filename or "unnamed",
                content_type=content_type,
                tenant_id=settings.em_tenant_id,
                project_id=str(project_id),
                chat_id=str(chat_id),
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
