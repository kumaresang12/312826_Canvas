"""Service for handling artifact-related operations."""

import asyncio
import io
import json
import logging
import os
import re
import tempfile
import time
from collections.abc import AsyncGenerator
from datetime import datetime, timezone
from functools import partial
from pathlib import Path
from typing import Any, cast
from urllib.parse import urlparse
from uuid import UUID, uuid4

import httpx
from fastapi import HTTPException, status

from app.utils.otel_helper import current_otel_trace_hex

from app.core.config import settings
from sqlmodel import Session, select
from app.db.engine import engine
from app.db.models import ChatIngestion, ChatSession, ConversationHistory, ProjectContext
from app.services.chat_service import stream_and_log_chat_completion
from app.helpers.conversation_helpers import update_conversation_message_content
from app.utils.minio_client import MinioClient, build_object_path
from app.utils.keycloak import exchange_token_for_access
from app.utils.em_poller import wait_for_ingestion_ready_async

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Document guardrail — client_credentials auth mirroring the generated agent
# ---------------------------------------------------------------------------
_GUARDRAIL_CLIENT_ID = os.environ.get("GUARDRAIL_CLIENT_ID") or os.environ.get("KEYCLOAK_CLIENT_ID", "")
_GUARDRAIL_CLIENT_SECRET = os.environ.get("GUARDRAIL_CLIENT_SECRET") or os.environ.get("KEYCLOAK_CLIENT_SECRET", "")
_KEYCLOAK_URL = os.environ.get("KEYCLOAK_URL", "").rstrip("/")
_KEYCLOAK_REALM = os.environ.get("KEYCLOAK_REALM", "")
_GUARDRAIL_TOKEN_URL = os.environ.get("GUARDRAIL_TOKEN_URL") or (
    f"{_KEYCLOAK_URL}/realms/{_KEYCLOAK_REALM}/protocol/openid-connect/token"
    if _KEYCLOAK_URL and _KEYCLOAK_REALM else ""
)
_parsed_kc = urlparse(_KEYCLOAK_URL)
_GUARDRAIL_DOCUMENTS_URL = os.environ.get("GUARDRAIL_DOCUMENTS_URL") or (
    f"{_parsed_kc.scheme}://{_parsed_kc.netloc}/riai/guardrails/v1/check/documents"
    if _parsed_kc.netloc else ""
)

_guardrail_token_cache: dict = {"token": None, "expires_at": 0.0}
_guardrail_token_lock = asyncio.Lock()


async def _get_guardrail_token() -> str:
    async with _guardrail_token_lock:
        if _guardrail_token_cache["token"] and time.time() < _guardrail_token_cache["expires_at"] - 30:
            return _guardrail_token_cache["token"]
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                _GUARDRAIL_TOKEN_URL,
                data={
                    "grant_type": "client_credentials",
                    "client_id": _GUARDRAIL_CLIENT_ID,
                    "client_secret": _GUARDRAIL_CLIENT_SECRET,
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            resp.raise_for_status()
            data = resp.json()
        _guardrail_token_cache["token"] = data["access_token"]
        _guardrail_token_cache["expires_at"] = time.time() + float(data.get("expires_in", 300))
        return _guardrail_token_cache["token"]  # type: ignore[return-value]


async def check_document_guardrail(presigned_url: str, filename: str) -> dict | None:
    """Check a document against the guardrail API before ingestion.

    Returns the response dict when the API responds successfully.
    Returns None when the API is unreachable — callers treat None as denied (fail closed).
    """
    if not _GUARDRAIL_DOCUMENTS_URL:
        logger.warning("GUARDRAIL_DOCUMENTS_URL not configured — skipping document guardrail check")
        return {"request_allowed": True}
    try:
        token = await _get_guardrail_token()
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                _GUARDRAIL_DOCUMENTS_URL,
                json={"documents": [{"file_name": filename, "presigned_url": presigned_url}]},
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        logger.error("Document guardrail check failed for '%s': %s", filename, exc)
        return None


# ---------------------------------------------------------------------------
# EM Collections API helpers
# ---------------------------------------------------------------------------

def _em_collections_base_url() -> str:
    parsed = urlparse(settings.em_api_url or "")
    return f"{parsed.scheme}://{parsed.netloc}/riai/canvas-em-backend"


def build_collection_name(agent_id: str, agent_name: str | None) -> str:
    """Derive a collection name from agent_id and optional agent_name.

    - agent_name provided  → "<agent_id>-<hyphenated-agent-name>-collection"
    - agent_name absent    → "<agent_id>-collection"
    """
    if agent_name and agent_name.strip():
        hyphenated = re.sub(r"\s+", "-", agent_name.strip())
        return f"{agent_id}-{hyphenated}-collection"
    return f"{agent_id}-collection"


async def create_em_collection(
    cookie: str,
    agent_id: str,
    agent_name: str | None,
    filename: str,
    policy_ids: list[str] | None = None,
) -> str:
    """Create an EM collection and return its id."""
    base_url = _em_collections_base_url()
    doc_type = Path(filename).suffix.lstrip(".").lower() or "txt"
    name = build_collection_name(agent_id, agent_name)
    body = {
        "name": name,
        "description": f"Knowledge base collection for agent {agent_id}" + (f" ({agent_name})" if agent_name else ""),
        "visibility": "private",
        "document_types": [doc_type],
        "policy_ids": policy_ids or [],
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            f"{base_url}/v1/collections",
            json=body,
            headers={
                "Content-Type": "application/json",
                "Cookie": cookie,
            },
        )
    resp.raise_for_status()
    collection_id = resp.json().get("id")
    if not collection_id:
        raise ValueError("EM collections API returned no id")
    logger.info("EM collection created: id=%s name=%s", collection_id, name)
    return collection_id


async def patch_em_collection(
    cookie: str,
    collection_id: str,
    agent_id: str,
    agent_name: str | None,
    filename: str,
    policy_ids: list[str] | None = None,
) -> None:
    "Update an existing EM collection (idempotent re-upload path)."
    base_url = _em_collections_base_url()
    doc_type = Path(filename).suffix.lstrip(".").lower() or "txt"
    name = build_collection_name(agent_id, agent_name)
    body = {
        "name": name,
        "description": f"Knowledge base collection for agent {agent_id}" + (f" ({agent_name})" if agent_name else ""),
        "visibility": "private",
        "document_types": [doc_type],
        "policy_ids": policy_ids or [],
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.patch(
            f"{base_url}/v1/collections/{collection_id}",
            json=body,
            headers={
                "Content-Type": "application/json",
                "Cookie": cookie,
            },
        )
    resp.raise_for_status()
    logger.info("EM collection patched: id=%s name=%s", collection_id, name)


async def get_em_collection(cookie: str, collection_id: str) -> dict:
    """Fetch collection details (including per-file status) from EM."""
    base_url = _em_collections_base_url()
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(
            f"{base_url}/v1/collections/{collection_id}",
            headers={"Cookie": cookie},
        )
    resp.raise_for_status()
    return resp.json()


async def delete_em_collection_file(
    cookie: str,
    collection_id: str,
    upload_id: str,
    file_id: str,
) -> None:
    """Delete a single file from an EM collection upload."""
    base_url = _em_collections_base_url()
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.delete(
            f"{base_url}/v1/collections/{collection_id}/uploads/{upload_id}/files/{file_id}",
            headers={"Cookie": cookie},
        )
    resp.raise_for_status()


async def upload_files_to_em_collection(
    cookie: str,
    collection_id: str,
    files: list[tuple[io.IOBase, str, str]],
) -> dict:
    """Upload one or more files to an existing EM collection in a single request.

    ``files`` is a list of ``(file_obj, filename, content_type)`` tuples.
    Raises ValueError if the response does not indicate upload_status='processing'.
    Returns the full response dict (includes files[] array for DB writes).
    """
    base_url = _em_collections_base_url()
    files_param = [
        ("files", (filename, file_obj, content_type))
        for file_obj, filename, content_type in files
    ]
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            f"{base_url}/v1/collections/{collection_id}/files",
            files=files_param,
            headers={"Cookie": cookie},
        )
    resp.raise_for_status()
    data = resp.json()
    if data.get("upload_status") != "processing":
        raise ValueError(
            f"Unexpected upload_status from EM collections API: {data.get('upload_status')!r}"
        )
    logger.info(
        "Files uploaded to EM collection %s: count=%d upload_status=processing",
        collection_id, len(files),
    )
    return data


# Localized ingestion wait configuration (kept in-file intentionally)
# Strategy: "sleep" = fixed asyncio.sleep delay; "poll" = poll EM status endpoint
INGESTION_WAIT_STRATEGY = "poll"  # options: "sleep" or "poll"
INGESTION_SLEEP_SECONDS = 30  # wait at least 30s when using sleep strategy
INGESTION_POLL_TIMEOUT = 300  # total time window to wait for readiness (seconds)
INGESTION_POLL_START_DELAY = 5  # initial delay before first poll (seconds)
INGESTION_POLL_INITIAL_INTERVAL = 1
INGESTION_POLL_MAX_INTERVAL = 5
INGESTION_POLL_ATTEMPTS = 30  # number of attempts: 30 attempts × 10s interval = ~300s (5 minutes)
INGESTION_POLL_INTERVAL = 10  # fixed interval between consecutive requests when using fixed attempts

# Allowed MIME types for upload validation
ALLOWED_CONTENT_TYPES: set[str] = {
    "application/pdf",
    "application/msword",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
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

    async def upload_documents(
        self,
        files: list[tuple[bytes, str, str]],
        tenant_id: str,
        user_id: str,
        project_id: str | None,
        chat_id: str,
        message: str = "",
        access_token: str | None = None,
        ask_mode: bool = False,
        model: str | None = None,
        prompt_message_id: str | None = None,
    ) -> AsyncGenerator[str, None]:
        """Upload one or more documents to MinIO + Enterprise Memory and stream IH.

        ``files`` is a list of ``(content, filename, content_type)`` tuples.
        The caller is responsible for validating content-type, chat-session
        existence, and reading the file bytes eagerly (before the streaming
        response starts).

        Each file is uploaded to MinIO individually; all files are then sent to
        Enterprise Memory in a single batched ``/v1/ingestions`` call which
        returns one ``ingestion_id`` covering the batch.  That ingestion_id is
        persisted in the ``chat_ingestion`` table so future chat requests can
        reference all ingestion_ids accumulated for the chat.

        Yields one ``upload_complete`` SSE event per file, then the IH
        streaming events.
        """
        if not files:
            logger.warning("upload_documents called with no files; nothing to do")
            yield "data: [DONE]\n\n"
            return

        filenames = [f[1] for f in files]
        logger.info(
            "Uploading %d artifact(s) for chat_id=%s: %s",
            len(files),
            chat_id,
            filenames,
        )

        # --- Spool each file to its own temp file and free the in-memory bytes ---
        tmp_files: list[tempfile.SpooledTemporaryFile] = []
        file_metadata: list[dict[str, Any]] = []
        try:
            for file_content, filename, content_type in files:
                file_size = len(file_content)
                object_path = build_object_path(tenant_id, project_id, chat_id, filename)

                tmp_file = tempfile.SpooledTemporaryFile(max_size=SPOOL_MAX_SIZE)
                tmp_file.write(file_content)
                tmp_files.append(tmp_file)
                file_metadata.append(
                    {
                        "filename": filename,
                        "content_type": content_type,
                        "size": file_size,
                        "object_path": object_path,
                    }
                )
            del files  # release the in-memory bytes

            # --- MinIO upload (sequential per file, executed in executor) ---
            loop = asyncio.get_running_loop()
            for tmp_file, meta in zip(tmp_files, file_metadata):
                tmp_file.seek(0)
                await loop.run_in_executor(
                    None,
                    partial(
                        self.minio_client.upload_file_object,
                        bucket_name=self.bucket_name,
                        object_name=meta["object_path"],
                        file_obj=tmp_file,
                        length=meta["size"],
                        content_type=meta["content_type"],
                    ),
                )
                logger.info("Artifact uploaded to MinIO: %s", meta["object_path"])

            # --- Enterprise Memory upload (single batched call for all files) ---
            for tmp_file in tmp_files:
                tmp_file.seek(0)
            em_payload = [
                (tmp_file, meta["filename"], meta["content_type"])
                for tmp_file, meta in zip(tmp_files, file_metadata)
            ]
            em_response = await self._send_to_enterprise_memory(
                access_token=access_token,
                tenant_id=settings.em_tenant_id,
                files=em_payload,
            )
        finally:
            for tmp_file in tmp_files:
                try:
                    tmp_file.close()
                except Exception:
                    logger.debug("Failed to close temp file", exc_info=True)

        # --- Emit one upload_complete event per file ---
        uploaded_at = datetime.now(timezone.utc).isoformat()
        for meta in file_metadata:
            upload_event = {
                "type": "upload_complete",
                "file_name": meta["filename"],
                "object_path": meta["object_path"],
                "bucket": self.bucket_name,
                "size": meta["size"],
                "content_type": meta["content_type"],
                "uploaded_at": uploaded_at,
                "em_response": em_response,
            }
            yield f"data: {json.dumps(upload_event)}\n\n"

        # --- Extract & persist ingestion_id ---
        ingestion_id = self._extract_ingestion_id(em_response) if em_response else None
        # --- Extract & persist presigned_urls ---
        presigned_urls = self._extract_presigned_urls(em_response) if em_response else None

        if ingestion_id is None:
            logger.warning("Skipping Integration Hub stream: no ingestion_id available")
            yield "data: [DONE]\n\n"
            return

        # Persist the ingestion_id so subsequent chat requests can include it
        # as document context.  Failure to persist is logged but non-fatal:
        # the current request can still proceed with the ingestion_id.
        try:
            self._persist_chat_ingestion(
                chat_id=chat_id,
                tenant_id=tenant_id,
                ingestion_id=ingestion_id,
                filenames=[meta["filename"] for meta in file_metadata],
                minio_document_path=[meta["object_path"] for meta in file_metadata],
                presigned_urls=[item["url"] for item in (presigned_urls or []) if item.get("url")],
                minio_bucket_name=self.bucket_name,
            )
        except Exception:
            logger.exception(
                "Failed to persist chat_ingestion row for chat_id=%s ingestion_id=%s",
                chat_id,
                ingestion_id,
            )

        # --- Build documents payload covering ALL ingestion_ids for this chat ---
        # Include historical ingestion_ids so a single follow-up upload still
        # references previously uploaded documents in the IH context.
        documents = self.get_documents_for_chat(chat_id)
        if not any(d.get("ingestion_id") == ingestion_id for d in documents):
            documents.append(
                {
                    "ingestion_id": ingestion_id,
                    "presigned_urls": [
                        item["url"] for item in (presigned_urls or []) if item.get("url")
                    ],
                }
            )

        escaped_payload = json.dumps({"documents": documents})
        chat_context_block = (
            f"<!-- CHAT_CONTEXT -->\n{escaped_payload}\n<!-- CHAT_CONTEXT_END -->"
        )

        escaped_documents = ", ".join(
            '{"ingestion_id": "%s"}' % doc["ingestion_id"]
            for doc in documents
        )
        escaped_payload = '{"documents": [%s]}' % escaped_documents
        chat_context_block = (
            f"<!-- CHAT_CONTEXT -->\n{escaped_payload}\n<!-- CHAT_CONTEXT_END -->"
        )

        if message:
            message = f"{message}\n{chat_context_block}"

            if prompt_message_id:
                try:
                    update_conversation_message_content(
                        prompt_message_id, message, message
                    )
                except Exception:
                    logger.exception(
                        "Failed to anchor CHAT_CONTEXT onto prompt row %s for chat_id=%s",
                        prompt_message_id,
                        chat_id,
                    )
        else:
            # No prompt accompanied the upload. Send a minimal default prompt so
            # IH still receives a non-empty user turn that references the
            # documents, rather than an empty message.
            message = f"Here is the document for reference.\n{chat_context_block}"

        # Decide whether to use a fixed delay or poll EM for readiness based
        # on the localized in-file config above. Keep behavior localized
        # so it can be toggled quickly during testing.
        # OTel-only policy: ignore the trace_id returned by EM and use the
        # live OpenTelemetry trace_id when propagating to downstream calls.
        em_trace_id = current_otel_trace_hex()
        logger.info(
            "OTEL-TRACE site=artifact_service ingestion_id=%s | em_trace_id=%s",
            ingestion_id,
            em_trace_id or "<none>",
        )
        em_access_token = None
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

        logger.info(
            "Starting Integration Hub stream for ingestion_id=%s (documents=%d)",
            ingestion_id,
            len(documents),
        )

        # Use the first uploaded file as the representative document_path.
        primary_meta = file_metadata[0]

        async for event in stream_and_log_chat_completion(
            access_token=access_token,
            message=message,
            chat_id=UUID(chat_id),
            project_id=UUID(project_id) if project_id else None,
            tenant_id=tenant_id,
            user_id=user_id,
            documents=documents,
            minio_bucket_name=self.bucket_name,
            document_path=primary_meta["object_path"],
            model=model,
            ask_mode=ask_mode,
        ):
            yield event

    @staticmethod
    def _persist_chat_ingestion(
        chat_id: str,
        tenant_id: str,
        ingestion_id: str,
        filenames: list[str],
        minio_document_path: list[str],
        presigned_urls: list[str],
        minio_bucket_name: str | None,
    ) -> None:
        """Insert a chat_ingestion row associating an ingestion_id with a chat."""
        with Session(engine) as session:
            row = ChatIngestion(
                chat_id=UUID(chat_id),
                tenant_id=tenant_id,
                ingestion_id=ingestion_id,
                filenames=list(filenames),
                minio_document_path=list(minio_document_path),
                presigned_urls=list(presigned_urls),
                minio_bucket_name=minio_bucket_name,
            )
            session.add(row)
            session.commit()
        logger.info(
            "Persisted chat_ingestion: chat_id=%s ingestion_id=%s files=%s",
            chat_id,
            ingestion_id,
            filenames,
        )

    @staticmethod
    def get_documents_for_chat(chat_id: str | UUID) -> list[dict[str, Any]]:
        """Return all ingestion_ids associated with a chat_id as IH documents.

        Returns a list of ``{"ingestion_id": "...", "presigned_urls": [...]}``
        dicts ordered by upload time (oldest first). Returns an empty list when
        no ingestions exist or on error.
        """
        try:
            chat_uuid = chat_id if isinstance(chat_id, UUID) else UUID(str(chat_id))
        except (ValueError, TypeError):
            logger.warning("Invalid chat_id passed to get_documents_for_chat: %s", chat_id)
            return []

        try:
            with Session(engine) as session:
                stmt = (
                    select(ChatIngestion)
                    .where(ChatIngestion.chat_id == chat_uuid)
                    .order_by(ChatIngestion.created_at)
                )
                rows = session.exec(stmt).all()
            return [
                {
                    "ingestion_id": row.ingestion_id,
                    "presigned_urls": list(row.presigned_urls or []),
                }
                for row in rows
            ]
        except Exception:
            logger.exception("Failed to load chat_ingestion rows for chat_id=%s", chat_id)
            return []

    @staticmethod
    def get_project_context_presigned_urls_for_chat(chat_id: str | UUID) -> list[str]:
        """Return all presigned_urls from project_context rows linked to the project
        associated with the given chat_id.

        Returns an empty list when the chat has no project, no contexts exist, or on error.
        """
        try:
            chat_uuid = chat_id if isinstance(chat_id, UUID) else UUID(str(chat_id))
        except (ValueError, TypeError):
            logger.warning(
                "Invalid chat_id in get_project_context_presigned_urls_for_chat: %s", chat_id
            )
            return []

        try:
            with Session(engine) as session:
                chat = session.exec(
                    select(ChatSession).where(ChatSession.chat_id == chat_uuid)
                ).first()
                if not chat or not chat.project_id:
                    return []
                # Select only the presigned_urls column to avoid loading large JSONB
                # attachments/metadata fields that are not needed here.
                presigned_url_rows = session.exec(
                    select(ProjectContext.presigned_urls).where(
                        ProjectContext.project_id == chat.project_id
                    )
                ).all()
            urls: list[str] = []
            for row_urls in presigned_url_rows:
                urls.extend(row_urls or [])
            return urls
        except Exception:
            logger.exception(
                "Failed to load project_context presigned_urls for chat_id=%s", chat_id
            )
            return []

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
    
    @staticmethod
    def _extract_presigned_urls(em_response: dict) -> list[dict[str, str]] | None:
        """Extract presigned URLs from an Enterprise Memory response, if present.
        Handles common EM response shapes:
        - {"documents": [{"filename": "...", "presigned_url_info": {"presigned_url": "..."}}]}
        """
        documents = em_response.get("documents")
        if isinstance(documents, list):
            extracted: list[dict[str, str]] = []
            for doc in documents:
                if not isinstance(doc, dict):
                    continue
                filename = doc.get("filename")
                if not isinstance(filename, str):
                    filename = ""
                info = doc.get("presigned_url_info")
                if not isinstance(info, dict):
                    continue
                url = info.get("presigned_url")
                if isinstance(url, str) and url:
                    extracted.append({"url": url, "filename": filename})
            return extracted if extracted else None
        return None

    async def _send_to_enterprise_memory(
        self,
        tenant_id: str,
        files: list[tuple[io.IOBase, str, str]],
        language: str = "en",
        access_token: str | None = None,
    ) -> dict | None:
        """Forward one or more files to Enterprise Memory in a single batch call.

        ``files`` is a list of ``(file_obj, filename, content_type)`` tuples.
        Each ``file_obj`` must be a seekable, readable binary file-like object
        positioned at the start of the data to send.

        Returns None (instead of raising) when the EM call fails so the
        upload response can still be returned to the client.
        """
        filenames = [f[1] for f in files]
        try:
            em_response = await self._call_enterprise_memory(
                access_token=access_token,
                tenant_id=tenant_id,
                files=files,
                language=language,
            )
            logger.info("Enterprise Memory response for %s: %s", filenames, em_response)
            return em_response

        except httpx.HTTPStatusError as exc:
            logger.error(
                "Enterprise Memory returned %d for %s: %s",
                exc.response.status_code,
                filenames,
                exc.response.text,
            )
        except httpx.RequestError as exc:
            logger.error(
                "Enterprise Memory request failed for %s: %s",
                filenames,
                exc,
            )
        except Exception as exc:
            logger.error(
                "Unexpected error sending %s to Enterprise Memory: %s",
                filenames,
                exc,
                exc_info=True,
            )
        return None

    async def _call_enterprise_memory(
        self,
        tenant_id: str,
        files: list[tuple[io.IOBase, str, str]],
        language: str = "en",
        access_token: str | None = None,
    ) -> dict[str, Any]:
        """Upload one or more files to Enterprise Memory for processing.

        Each entry in ``files`` is ``(file_obj, filename, content_type)``.  All
        files are sent in the same multipart request under the ``files`` field
        so EM treats them as a single ingestion batch (one ingestion_id).
        """
        url = f"{settings.em_api_url}/v1/ingestions"
        em_access_token = None
        if access_token:
            em_access_token = await exchange_token_for_access(access_token, audience=settings.em_audience)
        headers = {
            "authorization": f"Bearer {em_access_token}",  # Authorization not implemented yet in EM, Using placeholder token for now
            "tenant-id": settings.em_tenant_id,
            "classification-context": "sop",  # TODO: Make this dynamic based on the use case (e.g. sop, rfp, etc.)
            "language": language,
            "x-productCaller": "canvas-backend",
            # "x-api-key":settings.em_api_key
            # "x-transactionId": "07b5ec60-cc6f-4062-bdd9-857ac93306fd", # TODO: Generate and pass a unique transaction ID for better traceability in logs across systems, Currently Optional since EM can also accept requests without it
        }
        # Multipart payload: repeat the "files" field once per file so EM
        # receives them all in a single ingestion request.
        multipart_files = cast(
            Any,
            [("files", (filename, file_obj, content_type)) for file_obj, filename, content_type in files],
        )
        filenames = [f[1] for f in files]

        logger.info(
            "Calling Enterprise Memory: POST %s | tenant=%s, language=%s, files=%s",
            url,
            tenant_id,
            language,
            filenames,
        )

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, files=multipart_files, headers=headers)

        response.raise_for_status()
        response_data = cast(dict[str, Any], response.json())

        logger.info(
            "Enterprise Memory responded with status=%d for %s",
            response.status_code,
            filenames,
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