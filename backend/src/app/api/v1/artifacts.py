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
from app.services.artifact_service import ALLOWED_CONTENT_TYPES, ArtifactService
from app.services.chat_service import log_conversation_message
from app.utils.file_validation import validate_file_content
from app.utils.minio_client import build_object_path

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


@router.post(
    "/upload",
    status_code=status.HTTP_200_OK,
    summary="Upload a single document and stream IH response",
)
async def upload_document(
    chat_id: UUID = Query(..., description="Chat ID (UUID)"),
    project_id: UUID | None = Query(None, description="Optional project ID (UUID)"),
    message: str | None = Query(None, description="Optional message to send with the upload"),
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
        tenant_id, user_id = extract_tenant_and_user(credentials)
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing user_id in access token",
            )

        artifact_service = ArtifactService()

        # `chat_id` and `project_id` are validated by FastAPI as UUIDs when provided.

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

        artifact_service.validate_chat_session_exists(str(chat_id), str(project_id) if project_id else None)

        # Enforce a maximum upload size to prevent memory exhaustion.
        # The file is read in chunks so we can bail out early without
        # buffering an arbitrarily large payload into memory.
        max_upload_bytes = settings.max_upload_size_mb * 1024 * 1024
        chunks: list[bytes] = []
        bytes_read = 0
        while True:
            chunk = await file.read(1024 * 1024)  # 1 MB at a time
            if not chunk:
                break
            bytes_read += len(chunk)
            if bytes_read > max_upload_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=(
                        f"File exceeds the maximum allowed size of "
                        f"{settings.max_upload_size_mb} MB."
                    ),
                )
            chunks.append(chunk)

        file_content = b"".join(chunks)
        if len(file_content) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty.",
            )

        # Server-side validation: verify the actual file content matches
        # the declared MIME type to prevent Content-Type spoofing.
        validate_file_content(file_content, content_type)

        # Log the document upload as a user message in conversation history
        filename = file.filename or "unnamed"
        document_path = build_object_path(
            settings.em_tenant_id,
            str(project_id) if project_id else None,
            str(chat_id),
            filename,
        )
        upload_message = f"Uploaded document: {filename}"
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

        return StreamingResponse(
                artifact_service.upload_document(
                    file_content=file_content,
                    filename=file.filename or "unnamed",
                    content_type=content_type,
                    tenant_id=tenant_id,
                    user_id=user_id,
                    project_id=str(project_id) if project_id else None,
                    chat_id=str(chat_id),
                    message=message or "",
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

        # Get minio_bucket_name and document_path from get_filepath in artifacts_service to determine the correct path for the artifact based on chat_id and project_id
        result = artifact_service.validate_filepath(chat_id=str(chat_id), bucket_name=bucket_name, document_path=document_path, project_id=str(project_id) if project_id else None)

        if not result:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="No document path could be determined.",
            )
        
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