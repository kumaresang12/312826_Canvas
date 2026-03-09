"""Service for handling artifact-related operations."""

import asyncio
import json
import logging
import tempfile
from collections.abc import AsyncGenerator
from datetime import datetime, timezone
from functools import partial
import io
from typing import Any, cast
from uuid import UUID

import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from sqlmodel import Session, select
from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory
from app.services.chat_service import stream_and_log_chat_completion
from app.utils.minio_client import MinioClient, build_object_path

logger = logging.getLogger(__name__)

# Allowed MIME types for upload validation
ALLOWED_CONTENT_TYPES: set[str] = {
    "application/pdf",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv",
}

# Threshold before SpooledTemporaryFile spills to disk (10 MB)
SPOOL_MAX_SIZE: int = 10 * 1024 * 1024


def _get_minio_client() -> MinioClient:
    """Create a MinIO client from application settings."""
    return MinioClient(
        endpoint=settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
    )


class ArtifactService:
    """Service for handling artifact upload and storage operations."""

    def __init__(self) -> None:
        self.minio_client = _get_minio_client()
        self.bucket_name = settings.minio_bucket_name

    @staticmethod
    def validate_chat_session_exists(chat_id: str, project_id: str | None = None) -> None:
        """Verify a chat_session record exists for the given chat_id.

        If `project_id` is provided, validate the chat session exists for that
        project as well. Raises HTTPException(404) if no matching chat session is
        found.
        """
        try:
            with Session(engine) as session:
                stmt = select(ChatSession).where(ChatSession.chat_id == UUID(chat_id))
                if project_id:
                    try:
                        proj_uuid = UUID(project_id)
                    except Exception:
                        proj_uuid = None
                    if proj_uuid:
                        stmt = stmt.where(ChatSession.project_id == proj_uuid)

                result = session.exec(stmt).first()
                if result is None:
                    if project_id:
                        detail = (
                            f"No chat session found for chat_id='{chat_id}' "
                            f"and project_id='{project_id}'. "
                            "Cannot upload artifacts to a non-existing chat session."
                        )
                    else:
                        detail = (
                            f"No chat session found for chat_id='{chat_id}'. "
                            "Cannot upload artifacts to a non-existing chat session."
                        )
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=detail,
                    )
        except HTTPException:
            raise
        except Exception as e:
            logger.error("Error validating chat session existence: %s", e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to validate chat session.",
            ) from e

    def validate_filepath(
        self, chat_id: str, bucket_name: str, document_path: str, project_id: str | None = None
    ) -> tuple[str, str, str | None, str | None]:
        """Get the MinIO object path for an artifact based on chat_id and optional project_id."""
        try:
            with Session(engine) as session:
                stmt = select(ConversationHistory).where(
                    ConversationHistory.chat_id == UUID(chat_id),
                    ConversationHistory.minio_bucket_name == bucket_name,
                    ConversationHistory.document_path == document_path,
                )
                if project_id:
                    try:
                        proj_uuid = UUID(project_id)
                    except Exception:
                        proj_uuid = None
                    if proj_uuid:
                        stmt = stmt.where(ConversationHistory.project_id == proj_uuid)

                result = session.exec(stmt).first()
                if result is None:
                    if project_id:
                        detail = (
                            f"No conversation history found for given parameters. "
                            "Cannot determine artifact path for a non-existing conversation history."
                        )
                    else:
                        detail = (
                            f"No conversation history found for given parameters."
                            "Cannot determine artifact path for a non-existing conversation history."
                        )
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=detail,
                    ) 
                return result

        except Exception as e:
            logger.error("Error constructing MinIO object path: %s", e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to construct artifact storage path: {e}",
            ) from e

    async def upload_document(
        self,
        file_content: bytes,
        filename: str,
        content_type: str,
        tenant_id: str,
        user_id: str,
        project_id: str | None,
        chat_id: str,
        message: str = "",
    ) -> AsyncGenerator[str, None]:
        """Upload a document to MinIO and Enterprise Memory, then stream IH response.

        The caller is responsible for validating content-type, chat-session
        existence, and reading the file bytes eagerly (before the streaming
        response starts).

        Yields SSE events: first an 'upload_complete' event with file metadata
        and em_response, then the IH streaming events, and finally logs the
        assembled assistant response to conversation history.
        """
        file_size = len(file_content)

        # --- Build object path ---
        object_path = build_object_path(tenant_id, project_id, chat_id, filename)

        logger.info(
            "Uploading artifact (streaming): bucket=%s, path=%s, size=%d, type=%s",
            self.bucket_name,
            object_path,
            file_size,
            content_type,
        )

        # --- Spool content to a temp file and release the in-memory bytes ---
        # This avoids holding two copies (bytes + temp file) simultaneously.
        tmp_file = tempfile.SpooledTemporaryFile(max_size=SPOOL_MAX_SIZE)
        tmp_file.write(file_content)
        del file_content  # free the original bytes; tmp_file is the single copy now

        try:
            # --- MinIO upload (sync, run in executor) ---
            # NOTE: MinIO and EM uploads are intentionally sequential, not
            # parallel with asyncio.gather, for two reasons:
            #   1. Both operations share the same tmp_file handle (seek between them).
            #   2. MinIO must succeed before we send to EM; there is no value in
            #      ingesting a file that failed to persist.
            # EM failure is already non-fatal (_send_to_enterprise_memory returns
            # None on error), so partial-failure handling is already in place.
            tmp_file.seek(0)
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(
                None,
                partial(
                    self.minio_client.upload_file_object,
                    bucket_name=self.bucket_name,
                    object_name=object_path,
                    file_obj=tmp_file,
                    length=file_size,
                    content_type=content_type,
                ),
            )

            # --- Enterprise Memory upload (reuse the same temp file) ---
            tmp_file.seek(0)
            em_response = await self._send_to_enterprise_memory(
                tenant_id=settings.em_tenant_id,
                file_obj=tmp_file,
                filename=filename,
                content_type=content_type,
            )
            logger.info("Artifact uploaded successfully: %s", object_path)
        finally:
            tmp_file.close()

        # --- Emit upload_complete event with file metadata ---
        upload_event = {
            "type": "upload_complete",
            "file_name": filename,
            "object_path": object_path,
            "bucket": self.bucket_name,
            "size": file_size,
            "content_type": content_type,
            "uploaded_at": datetime.now(timezone.utc).isoformat(),
            "em_response": em_response,
        }
        yield f"data: {json.dumps(upload_event)}\n\n"

        # --- Stream IH response using shared helper ---
        ingestion_id = self._extract_ingestion_id(em_response) if em_response else None
        if ingestion_id is None:
            logger.warning("Skipping Integration Hub stream: no ingestion_id available")
            yield "data: [DONE]\n\n"
            return

        # Delegate streaming + logging to the shared chat_service helper
        documents = [{"ingestion_id": ingestion_id}]

        async for event in stream_and_log_chat_completion(
            message=message,
            chat_id=UUID(chat_id),
            project_id=UUID(project_id) if project_id else None,
            tenant_id=tenant_id,
            user_id=user_id,
            documents=documents,
            minio_bucket_name=self.bucket_name,
            document_path=object_path,
        ):
            yield event

    @staticmethod
    def _extract_ingestion_id(em_response: dict) -> str | None:
        """Extract the ingestion_id from an Enterprise Memory response.

        Handles common EM response shapes:
        - {"ingestion_id": "..."}
        - {"data": {"ingestion_id": "..."}}
        - {"ingestions": [{"ingestion_id": "..."}]}
        """
        if "ingestion_id" in em_response:
            val = em_response["ingestion_id"]
            return val if isinstance(val, str) else None
        if isinstance(em_response.get("data"), dict):
            val = em_response["data"].get("ingestion_id")
            return val if isinstance(val, str) else None
        ingestions = em_response.get("ingestions", [])
        if len(ingestions) > 0 and isinstance(ingestions[0], dict):
            val = ingestions[0].get("ingestion_id")
            return val if isinstance(val, str) else None
        return None

    async def _send_to_enterprise_memory(
        self,
        tenant_id: str,
        file_obj: io.IOBase,
        filename: str,
        content_type: str,
        language: str = "en",
    ) -> dict | None:
        """Forward the file to the Enterprise Memory and return its response.

        ``file_obj`` must be a seekable, readable binary file-like object
        positioned at the start of the data to send.

        Returns None (instead of raising) when the EM call fails so the
        upload response can still be returned to the client.
        """
        try:
            em_response = await self._call_enterprise_memory(
                tenant_id=tenant_id,
                file_obj=file_obj,
                filename=filename,
                content_type=content_type,
                language=language,
            )
            logger.info("Enterprise Memory response for %s: %s", filename, em_response)
            return em_response

        except httpx.HTTPStatusError as exc:
            logger.error(
                "Enterprise Memory returned %d for %s: %s",
                exc.response.status_code,
                filename,
                exc.response.text,
            )
        except httpx.RequestError as exc:
            logger.error(
                "Enterprise Memory request failed for %s: %s",
                filename,
                exc,
            )
        except Exception as exc:
            logger.error(
                "Unexpected error sending %s to Enterprise Memory: %s",
                filename,
                exc,
                exc_info=True,
            )
        return None

    async def _call_enterprise_memory(
        self,
        tenant_id: str,
        file_obj: io.IOBase,
        filename: str,
        content_type: str,
        language: str = "en",
    ) -> dict[str, Any]:
        """Upload the file to the Enterprise Memory for processing.

        ``file_obj`` is a seekable binary file-like object (e.g.
        ``SpooledTemporaryFile``) that ``httpx`` will read for the
        multipart upload body.
        """
        url = f"{settings.em_api_url}/v1/ingestions"
        headers = {
            "authorization": "Bearer test-token-123",  # Authorization not implemented yet in EM, Using placeholder token for now
            "tenant-id": settings.em_tenant_id,
            "classification-context": "sop",  # TODO: Make this dynamic based on the use case (e.g. sop, rfp, etc.)
            "language": language,
            "x-productCaller": "canvas-backend",
            # "x-transactionId": "07b5ec60-cc6f-4062-bdd9-857ac93306fd", # TODO: Generate and pass a unique transaction ID for better traceability in logs across systems, Currently Optional since EM can also accept requests without it
        }
        files = cast(Any, {"files": (filename, file_obj, content_type)})

        logger.info(
            "Calling Enterprise Memory: POST %s | tenant=%s, language=%s, file=%s",
            url,
            tenant_id,
            language,
            filename,
        )

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, files=cast(Any, files), headers=headers)

        response.raise_for_status()
        response_data = cast(dict[str, Any], response.json())

        logger.info(
            "Enterprise Memory responded with status=%d for %s",
            response.status_code,
            filename,
        )
        return response_data


    async def generate_presigned_url(
        self, bucket_name: str, object_name: str
    ) -> dict[str, str]:
        """Generate a presigned URL for an existing artifact object in MinIO."""
        try:
            url = self.minio_client.generate_presigned_url(
                bucket_name=bucket_name,
                object_name=object_name,
                expires_in=3600,  # URL valid for 1 hour
            )
            logger.info(
                "Generated presigned URL for bucket=%s, path=%s",
                bucket_name,
                object_name,
            )
            return {"presigned_url": url, "object_name": object_name}
        except Exception as e:
            logger.error(
                "Error generating presigned URL for bucket=%s, path=%s: %s",
                bucket_name,
                object_name,
                e,
            )
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to generate presigned URL.",
            ) from e