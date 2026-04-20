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
from uuid import UUID, uuid4

import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from sqlmodel import Session, select
from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory
from app.services.chat_service import stream_and_log_chat_completion
from app.utils.minio_client import MinioClient, build_object_path
from app.utils.keycloak import exchange_token_for_access
from app.utils.em_poller import wait_for_ingestion_ready_async

logger = logging.getLogger(__name__)

# Localized ingestion wait configuration (kept in-file intentionally)
# Strategy: "sleep" = fixed asyncio.sleep delay; "poll" = poll EM status endpoint
INGESTION_WAIT_STRATEGY = "poll"  # options: "sleep" or "poll"
INGESTION_SLEEP_SECONDS = 30  # wait at least 30s when using sleep strategy
INGESTION_POLL_TIMEOUT = 30  # total time window to wait for readiness (seconds)
INGESTION_POLL_START_DELAY = 5  # initial delay before first poll (seconds)
INGESTION_POLL_INITIAL_INTERVAL = 1
INGESTION_POLL_MAX_INTERVAL = 5
INGESTION_POLL_ATTEMPTS = 6  # number of attempts: first at 5s, then every 5s until 30s total
INGESTION_POLL_INTERVAL = 5  # fixed interval between consecutive requests when using fixed attempts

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
        access_token: str | None = None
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
                access_token=access_token,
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

        # Extract ingestion_id early so SSE events can reference it
        ingestion_id = self._extract_ingestion_id(em_response) if em_response else None

        # --- Stream IH response using shared helper ---
        ingestion_id = self._extract_ingestion_id(em_response) if em_response else None
        if ingestion_id is None:
            logger.warning("Skipping Integration Hub stream: no ingestion_id available")
            yield "data: [DONE]\n\n"
            return

        # Delegate streaming + logging to the shared chat_service helper
        documents = [{"ingestion_id": ingestion_id}]

        if message:
            message = f"{message}\n<!-- CHAT_CONTEXT -->\n{{'documents': {documents}}}\n<!-- CHAT_CONTEXT_END -->"
        
        # Decide whether to use a fixed delay or poll EM for readiness based
        # on the localized in-file config above. Keep behavior localized
        # so it can be toggled quickly during testing.
        em_trace_id = None
        em_access_token = None
        if isinstance(em_response, dict):
            em_trace_id = em_response.get("metadata", {}).get("trace_id")
        if access_token:
            try:
                em_access_token = await exchange_token_for_access(access_token, audience=settings.em_audience)
            except Exception:
                logger.debug("Failed to exchange token for EM access before polling", exc_info=True)

        if INGESTION_WAIT_STRATEGY == "sleep":
            logger.info(
                "Waiting %d seconds before starting stream (sleep strategy)...",
                INGESTION_SLEEP_SECONDS,
            )
            await asyncio.sleep(INGESTION_SLEEP_SECONDS)
        elif INGESTION_WAIT_STRATEGY == "poll":
            logger.info("Waiting for ingestion to be ready before starting stream (poll strategy)...")
            try:
                ready = await wait_for_ingestion_ready_async(
                    ingestion_id=ingestion_id,
                    em_api_url=settings.em_api_url,
                    em_tenant_id=settings.em_tenant_id,
                    em_access_token=em_access_token,
                    timeout=INGESTION_POLL_TIMEOUT,
                    start_delay=INGESTION_POLL_START_DELAY,
                    initial_interval=INGESTION_POLL_INITIAL_INTERVAL,
                    max_interval=INGESTION_POLL_MAX_INTERVAL,
                    fixed_attempts=INGESTION_POLL_ATTEMPTS,
                    fixed_interval=INGESTION_POLL_INTERVAL,
                    trace_id=em_trace_id,
                )
                if ready is None:
                    logger.info(
                        "Ingestion %s did not become ready within %ds; continuing",
                        ingestion_id,
                        INGESTION_POLL_TIMEOUT,
                    )
                    # notify frontend that ingestion still appears PENDING after waiting
                    pending_event = {
                        "type": "system_generated",
                        "metadata": {
                            "event": "ingestion_status",
                            "ingestion_id": ingestion_id,
                            "status": "PENDING",
                            "em_response": em_response,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        },
                    }
                    yield f"data: {json.dumps(pending_event)}\n\n"
                else:
                    # Emit final status (COMPLETED/FAILED/other) to frontend
                    ingestion_status = (ready.get("ingestion_status") or "").upper()
                    logger.info("Ingestion %s reported %s; details: %s", ingestion_id, ingestion_status, ready)
                    status_event = {
                        "type": "system_generated",
                        "metadata": {
                            "event": "ingestion_status",
                            "ingestion_id": ingestion_id,
                            "status": ingestion_status,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        },
                    }
                    yield f"data: {json.dumps(status_event)}\n\n"
            except Exception:
                logger.debug(
                    "Error or timeout while polling ingestion readiness; continuing stream",
                    exc_info=True,
                )
        else:
            logger.warning("Unknown INGESTION_WAIT_STRATEGY='%s' - falling back to sleep", INGESTION_WAIT_STRATEGY)
            await asyncio.sleep(INGESTION_SLEEP_SECONDS)

        logger.info("Starting Integration Hub stream for ingestion_id=%s", ingestion_id)
        
        async for event in stream_and_log_chat_completion(
            access_token=access_token,
            message=message,
            chat_id=UUID(chat_id),
            project_id=UUID(project_id) if project_id else None,
            tenant_id=tenant_id,
            user_id=user_id,
            documents=documents,
            minio_bucket_name=self.bucket_name,
            document_path=object_path,
            model=None,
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
        access_token: str | None = None
    ) -> dict | None:
        """Forward the file to the Enterprise Memory and return its response.

        ``file_obj`` must be a seekable, readable binary file-like object
        positioned at the start of the data to send.

        Returns None (instead of raising) when the EM call fails so the
        upload response can still be returned to the client.
        """
        try:
            em_response = await self._call_enterprise_memory(
                access_token=access_token,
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
        access_token: str | None = None
    ) -> dict[str, Any]:
        """Upload the file to the Enterprise Memory for processing.

        ``file_obj`` is a seekable binary file-like object (e.g.
        ``SpooledTemporaryFile``) that ``httpx`` will read for the
        multipart upload body.
        """
        url = f"{settings.em_api_url}/v1/ingestions"
        if access_token:
            em_access_token = await exchange_token_for_access(access_token,audience=settings.em_audience)
        headers = {
            "authorization": f"Bearer {em_access_token}",  # Authorization not implemented yet in EM, Using placeholder token for now
            "tenant-id": settings.em_tenant_id,
            "classification-context": "sop",  # TODO: Make this dynamic based on the use case (e.g. sop, rfp, etc.)
            "language": language,
            "x-productCaller": "canvas-backend",
            # "x-api-key":settings.em_api_key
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


    async def _wait_for_ingestion_ready(
        self,
        ingestion_id: str,
        access_token: str | None = None,
        timeout: int = 60,
        start_delay: float = 0,
        initial_interval: float = 1.0,
        max_interval: float = 8.0,
        fixed_attempts: int = 0,
        fixed_interval: float = 5.0,
        trace_id: str | None = None,
    ) -> dict | None:
        """Poll the EM ingestion status until it's no longer PENDING or until timeout.

        Returns the final EM response dict or None on timeout/failure.
        """
        url = f"{settings.em_api_url}/v1/ingestions/{ingestion_id}"
        start = asyncio.get_event_loop().time()
        interval = initial_interval

        em_access_token = None
        if access_token:
            try:
                em_access_token = await exchange_token_for_access(access_token, audience=settings.em_audience)
            except Exception:
                logger.debug("Failed to exchange token for EM access during polling", exc_info=True)

        headers: dict[str, str] = {
            "classification-context": "sop",
            "language": "en",
            "tenant-id": settings.em_tenant_id,
            "x-productcaller": "canvas-backend",
        }

        if em_access_token:
            headers["authorization"] = f"Bearer {em_access_token}"
        if trace_id:
            headers["trace_id"] = trace_id

        # seconds to wait specifically after a 404 response before retrying
        _WAIT_AFTER_404 = 3

        # If fixed_attempts > 0, use fixed attempts with fixed interval
        if fixed_attempts and fixed_attempts > 0:
            async with httpx.AsyncClient(timeout=10.0) as client:
                for attempt in range(fixed_attempts):
                    try:
                        resp = await client.get(url, headers=headers)
                        resp.raise_for_status()
                        data = resp.json()
                        logger.info("EM ingestion poll response for %s (attempt %d/%d): %s", ingestion_id, attempt+1, INGESTION_POLL_ATTEMPTS, data)
                        status = data.get("ingestion_status") or data.get("status")
                        if status and status.upper() != "PENDING":
                            logger.info("Ingestion %s status=%s", ingestion_id, status)
                            return data
                        documents = data.get("documents", [])
                        if documents:
                            all_done = all(
                                d.get("status") and d.get("status").upper() not in ("PENDING", "PROCESSING")
                                for d in documents
                            )
                            if all_done:
                                logger.info("Ingestion %s documents finished", ingestion_id)
                                return data
                    except httpx.HTTPStatusError as exc:
                        status_code = getattr(exc.response, "status_code", None)
                        if status_code == 404:
                            logger.info("EM ingestion status returned 404 for %s (may not be available yet); waiting %ds before retrying", ingestion_id, _WAIT_AFTER_404)
                            await asyncio.sleep(_WAIT_AFTER_404)
                            # proceed to next attempt without consuming extra wait
                        else:
                            logger.debug("Polling EM ingestion returned HTTP error: %s", exc)
                    except Exception as exc:
                        logger.debug("Error polling EM ingestion: %s", exc)

                    # if not returned, wait fixed interval before next attempt (unless last)
                    if attempt < fixed_attempts - 1:
                        await asyncio.sleep(fixed_interval)

            # exhausted attempts
            logger.debug("Exhausted %d polling attempts for ingestion %s", fixed_attempts, ingestion_id)
            return None

        # fallback: fixed-interval polling (default 5s between consecutive requests)
        async with httpx.AsyncClient(timeout=10.0) as client:
            while True:
                try:
                    resp = await client.get(url, headers=headers)
                    resp.raise_for_status()
                    data = resp.json()
                    logger.info("EM ingestion poll response for %s: %s", ingestion_id, data)
                    status = data.get("ingestion_status") or data.get("status")
                    # Consider ready if status is not PENDING
                    if status and status.upper() != "PENDING":
                        logger.info("Ingestion %s status=%s", ingestion_id, status)
                        return data
                    # Also check documents list for non-pending statuses
                    documents = data.get("documents", [])
                    if documents:
                        all_done = all(
                            d.get("status") and d.get("status").upper() not in ("PENDING", "PROCESSING")
                            for d in documents
                        )
                        if all_done:
                            logger.info("Ingestion %s documents finished", ingestion_id)
                            return data
                except httpx.HTTPStatusError as exc:
                    # Log 404s as info and wait a short period before retrying
                    status_code = getattr(exc.response, "status_code", None)
                    if status_code == 404:
                        logger.info("EM ingestion status returned 404 for %s (may not be available yet); waiting %ds before retrying", ingestion_id, _WAIT_AFTER_404)
                        await asyncio.sleep(_WAIT_AFTER_404)
                        # continue to next iteration without applying exponential backoff
                        continue
                    else:
                        logger.debug("Polling EM ingestion returned HTTP error: %s", exc)
                except Exception as exc:
                    logger.debug("Error polling EM ingestion: %s", exc)

                now = asyncio.get_event_loop().time()
                # If timeout is <= 0, treat as no timeout (poll indefinitely)
                if timeout > 0 and (now - start) > timeout:
                    logger.debug("Timeout waiting for ingestion %s after %ds", ingestion_id, timeout)
                    return None

                # maintain fixed interval between consecutive requests
                await asyncio.sleep(fixed_interval)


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
        except HTTPException:
            raise
        except ValueError as e:
            message = str(e)
            logger.warning(
                "Invalid presigned URL request for bucket=%s, path=%s: %s",
                bucket_name,
                object_name,
                message,
            )
            status_code = (
                status.HTTP_404_NOT_FOUND
                if "does not exist" in message.lower() or "not found" in message.lower()
                else status.HTTP_400_BAD_REQUEST
            )
            raise HTTPException(status_code=status_code, detail=message) from e
        except Exception as e:
            logger.error(
                "Error generating presigned URL for bucket=%s, path=%s: %s",
                bucket_name,
                object_name,
                e,
            )
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to generate presigned URL due to an internal error.",
            ) from e