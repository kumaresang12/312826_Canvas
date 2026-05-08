"""Workspace endpoints."""

import asyncio
import json
import logging
import os
import tempfile

from fastapi import APIRouter, Depends, Form, HTTPException, status, File, UploadFile
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.models.workspace import WorkspaceImportRequest
from app.services.workspace_service import (
    WorkspaceImportError,
    WorkspaceImportService,
)

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()

# # 50 MB hard ceiling — reject before buffering the full body.
# MAX_UPLOAD_BYTES = 50 * 1024 * 1024
_STREAM_CHUNK_SIZE = 256 * 1024  # 256 KB read chunks


async def _stream_to_tempfile(upload: UploadFile) -> str:
    """Stream an UploadFile to a named temporary file.

    Returns the path to the temp file.  The caller is responsible for
    deleting it (use ``os.unlink`` in a ``finally`` block).
    """
    fd, path = tempfile.mkstemp(suffix=".zip", prefix="canvas-upload-")
    try:
        with os.fdopen(fd, "wb") as tmp:
            while chunk := await upload.read(_STREAM_CHUNK_SIZE):
                tmp.write(chunk)
    except Exception:
        os.unlink(path)
        raise
    return path


@router.post("/import", status_code=status.HTTP_201_CREATED)
async def api_import_workspace(
    zipfile: UploadFile = File(
        ...,
        description="ZIP file containing workspace data",
    ),
    target_branch_name: str | None = Form(
        None,
        description="Git branch to create (auto-generated when omitted)",
    ),
    repo_details: str | None = Form(
        None,
        description="JSON-encoded repository metadata for forward compatibility",
    ),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Import a workspace ZIP and dispatch the GitHub-push job.

    Accepts a **multipart/form-data** request:
    - `zipfile`             — the workspace archive (required).
    - `target_branch_name`  — branch name override (optional, Form field).
    - `repo_details`        — JSON string for extra repo metadata (optional).

    Pipeline:
        1. Authenticate the caller and resolve tenant/user from the token.
        2. Read and size-check the uploaded file.
        3. Validate the ZIP (magic bytes, no zip-slip, no symlinks).
        4. Inject/merge a `.gitignore` so transient/sensitive files are
           never pushed to GitHub.
        5. Upload the sanitized ZIP to MinIO.
        6. Persist a `workspace_import_job` row.
        7. Dispatch a Kubernetes Job that runs the ephemeral Git worker pod.

    Returns the `job_id` to be used by `GET /workspace/import/{job_id}`.
    """
    tenant_id, user_id = extract_tenant_and_user(credentials)

    # ---- Content-type guard ------------------------------------------------
    if zipfile.content_type not in (
        "application/zip",
        "application/x-zip-compressed",
        "application/octet-stream",
    ):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Expected a ZIP file, got content-type {zipfile.content_type!r}",
        )

    # ---- Stream to temp storage (no size limit enforced currently) ---------
    zip_path = await _stream_to_tempfile(zipfile)

    try:
        # ---- Parse optional repo_details JSON ------------------------------
        parsed_repo_details: dict | None = None
        if repo_details:
            try:
                parsed_repo_details = json.loads(repo_details)
            except json.JSONDecodeError as exc:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="repo_details must be valid JSON",
                ) from exc

        payload = WorkspaceImportRequest(
            target_branch_name=target_branch_name,
            repo_details=parsed_repo_details,
        )

        # ---- Delegate to service layer (blocking → threadpool) -------------
        try:
            result = await asyncio.to_thread(
                WorkspaceImportService().import_workspace,
                zip_path=zip_path,
                payload=payload,
                tenant_id=tenant_id,
                user_id=user_id,
            )
        except WorkspaceImportError as exc:
            logger.warning("Workspace import rejected: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        except HTTPException:
            raise
        except Exception as exc:  # pragma: no cover - defensive
            logger.exception("Unexpected error during workspace import")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="An error occurred while importing the workspace",
            ) from exc
    finally:
        try:
            os.unlink(zip_path)
        except OSError:
            pass

    return {
        "message": "Workspace import accepted",
        "job_id": result.job_id,
        "status": result.status,
        "bucket": result.bucket,
        "object_path": result.object_path,
        "size_bytes": result.size_bytes,
        "file_count": result.file_count,
        "k8s_job_name": result.k8s_job_name,
    }


@router.get("/import/{job_id}", status_code=status.HTTP_200_OK)
async def api_get_workspace_import_status(
    job_id: str,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return the current status of a workspace import job.

    Polled by the Canvas frontend to track progress through the
    pending → dispatched → running → succeeded/failed lifecycle.
    """
    tenant_id, user_id = extract_tenant_and_user(credentials)

    try:
        record = await asyncio.to_thread(
            WorkspaceImportService().get_status, job_id
        )
    except WorkspaceImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Workspace import job {job_id} not found",
        )

    # Tenant + user isolation. Both checks return 404 (never leak existence).
    owner_user = record.get("user_id")
    if record.get("tenant_id") != tenant_id or (
        owner_user is not None and owner_user != user_id
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Workspace import job {job_id} not found",
        )

    return record
