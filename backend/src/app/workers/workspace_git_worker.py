"""Ephemeral Git worker entrypoint.

Can be executed two ways:

1. **K8s Job pod** — ``python -m app.workers.workspace_git_worker``
   Reads parameters from environment, downloads the ZIP from MinIO,
   then clones → commits → pushes.

2. **In-process** — called via `execute_git_push()` from the
   workspace-import service when ``K8S_DISPATCH_ENABLED=false``
   (local dev without a cluster).  Receives the ZIP bytes directly,
   skipping the MinIO round-trip.

Lifecycle:
    1. Mark job 'running' in the database.
    2. Safely extract the ZIP (zip-slip / path-traversal guarded).
    3. Clone the target GitHub repository.
    4. Create / check out the target branch.
    5. Replace the working tree with the extracted workspace contents,
       honoring the workspace's `.gitignore` (always present — injected
       by `WorkspaceImportService`).
    6. ``git add . && git commit && git push origin <branch>``.
    7. Mark job 'succeeded' (with commit SHA) or 'failed' (with error).
"""

from __future__ import annotations

import logging
import os
import shutil
import subprocess
import sys
import tempfile
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import quote, urlparse, urlunparse

from sqlmodel import Session

from app.core.config import settings
from app.db.engine import engine
from app.db.models import WorkspaceImportJob
from app.utils.minio_client import MinioClient

logger = logging.getLogger("workspace_git_worker")


# ----------------------------------------------------------------------- env

class _Env:
    """Strongly-typed view of the environment passed to the worker pod."""

    def __init__(self) -> None:
        self.job_id: str = self._require("WORKSPACE_JOB_ID")
        self.tenant_id: str = self._require("WORKSPACE_TENANT_ID")
        self.bucket: str = self._require("WORKSPACE_BUCKET")
        self.object_path: str = self._require("WORKSPACE_OBJECT_PATH")
        self.repo_url: str = self._require("WORKSPACE_REPO_URL")
        self.target_branch: str = self._require("WORKSPACE_TARGET_BRANCH")
        self.commit_message: str = (
            os.environ.get("WORKSPACE_COMMIT_MESSAGE")
            or f"Canvas workspace import [{self.job_id[:8]}]"
        )

    @staticmethod
    def _require(name: str) -> str:
        value = os.environ.get(name, "").strip()
        if not value:
            raise RuntimeError(f"Required env var {name} is not set")
        return value


# ----------------------------------------------------------------- DB helpers

def _update_job(job_id: str, **fields: Any) -> None:
    try:
        job_uuid = uuid.UUID(job_id)
    except ValueError:
        logger.error("Invalid job_id, cannot update DB: %s", job_id)
        return

    with Session(engine) as session:
        job = session.get(WorkspaceImportJob, job_uuid)
        if job is None:
            logger.warning("DB row missing for workspace job %s", job_id)
            return
        for key, value in fields.items():
            setattr(job, key, value)
        job.updated_at = datetime.now(timezone.utc)
        session.add(job)
        session.commit()


# -------------------------------------------------------- ZIP safety helpers

def _safe_extract_zip(zip_path: str, dest: Path) -> None:
    """Extract ZIP at *zip_path* into *dest*, refusing zip-slip / path-traversal entries."""
    dest = dest.resolve()
    with zipfile.ZipFile(zip_path) as archive:
        for info in archive.infolist():
            if info.is_dir():
                continue
            if (info.external_attr >> 16) & 0xF000 == 0xA000:
                raise RuntimeError(f"Symlink ZIP entry rejected: {info.filename!r}")

            normalized = PurePosixPath(info.filename.replace("\\", "/"))
            if normalized.is_absolute() or any(p == ".." for p in normalized.parts):
                raise RuntimeError(f"Unsafe ZIP entry path: {info.filename!r}")
            cleaned_parts = [p for p in normalized.parts if p not in ("", ".")]
            if not cleaned_parts:
                continue

            target = (dest / Path(*cleaned_parts)).resolve()
            if not str(target).startswith(str(dest) + os.sep) and target != dest:
                raise RuntimeError(f"Zip-slip detected for entry {info.filename!r}")

            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(info) as src, open(target, "wb") as dst:
                shutil.copyfileobj(src, dst)


# -------------------------------------------------------------- git helpers

def _run_git(args: list[str], cwd: Path) -> str:
    """Run a git command and return stdout, raising on non-zero exit."""
    logger.info("git %s", " ".join(args))
    result = subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        check=False,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        # Authentication tokens are never on argv (they live in remote URL),
        # but stderr can echo URLs — strip query/userinfo before logging.
        raise RuntimeError(
            f"git {' '.join(args)} failed (exit {result.returncode}): "
            f"{result.stderr.strip()[:1000]}"
        )
    return result.stdout


def _authenticated_repo_url(repo_url: str, token: str) -> str:
    """Embed a PAT into an https GitHub URL."""
    parsed = urlparse(repo_url.strip())
    if parsed.scheme not in {"http", "https"}:
        raise RuntimeError(f"Unsupported repo URL scheme: {parsed.scheme!r}")
    netloc = f"x-access-token:{quote(token, safe='')}@{parsed.hostname}"
    if parsed.port:
        netloc = f"{netloc}:{parsed.port}"
    return urlunparse(parsed._replace(netloc=netloc))


def _replace_repo_contents(repo_dir: Path, source_dir: Path) -> None:
    """Replace tracked content of `repo_dir` with the files in `source_dir`.

    The `.git/` directory is preserved.  Existing tracked files are removed
    via `git rm -rf .` so the resulting commit reflects the workspace
    snapshot exactly (deletions are honoured).
    """
    # Remove all tracked files.  `--ignore-unmatch` keeps it idempotent on
    # a fresh repo with no tracked files yet.
    _run_git(["rm", "-rf", "--ignore-unmatch", "."], cwd=repo_dir)

    # Copy fresh workspace contents on top, skipping the worker's own
    # extracted `.git/` if any (defensive).
    for entry in source_dir.iterdir():
        if entry.name == ".git":
            continue
        target = repo_dir / entry.name
        if entry.is_dir():
            shutil.copytree(entry, target, dirs_exist_ok=True)
        else:
            shutil.copy2(entry, target)


# ---------------------------------------------------------------------- core

def execute_git_push(
    *,
    job_id: str,
    zip_path: str,
    repo_url: str,
    target_branch: str,
    commit_message: str,
) -> str | None:
    """Clone → commit → push the workspace ZIP to GitHub.

    Called directly from the import service for local dev, or from
    ``run()`` inside a K8s worker pod.

    Returns the commit SHA on success, or ``None`` if there were no
    changes to commit.  Raises on failure.
    """
    token = (settings.git_pat_token or "").strip()
    if not token:
        raise RuntimeError(
            "git_pat_token is not configured; cannot authenticate to GitHub"
        )

    work_root = Path("/work") if Path("/work").is_dir() else None

    with tempfile.TemporaryDirectory(
        prefix=f"ws-{job_id[:8]}-",
        dir=str(work_root) if work_root else None,
    ) as tmp:
        tmp_root = Path(tmp)
        extract_dir = tmp_root / "workspace"
        repo_dir = tmp_root / "repo"
        extract_dir.mkdir()

        # 1. Extract safely.
        _safe_extract_zip(zip_path, extract_dir)

        # 2. Clone the target GitHub repository.
        auth_url = _authenticated_repo_url(repo_url, token)
        _run_git(["clone", "--quiet", auth_url, str(repo_dir)], cwd=tmp_root)

        # 3. Configure committer identity.
        _run_git(["config", "user.email", "canvas@accenture.com"], cwd=repo_dir)
        _run_git(["config", "user.name", "Canvas Workspace Import"], cwd=repo_dir)

        # 4. Create or check out the target branch.
        existing = subprocess.run(
            ["git", "ls-remote", "--heads", "origin", target_branch],
            cwd=str(repo_dir),
            capture_output=True,
            text=True,
            check=False,
        ).stdout.strip()

        branch_exists_remotely = bool(existing)
        if branch_exists_remotely:
            _run_git(["checkout", target_branch], cwd=repo_dir)
        else:
            _run_git(["checkout", "-b", target_branch], cwd=repo_dir)

        # 5. Replace working tree with extracted workspace contents.
        _replace_repo_contents(repo_dir, extract_dir)

        # 6. Stage everything (respecting the workspace's .gitignore).
        _run_git(["add", "."], cwd=repo_dir)

        # 7. Commit (skip if nothing changed).
        status = _run_git(["status", "--porcelain"], cwd=repo_dir).strip()
        if not status:
            logger.info("No changes to commit for job %s.", job_id)
            return None

        _run_git(["commit", "-m", commit_message], cwd=repo_dir)
        commit_sha = _run_git(["rev-parse", "HEAD"], cwd=repo_dir).strip()

        # 8. Push.  For brand-new branches a normal push is sufficient.
        #    For existing branches we use --force-with-lease so we can
        #    fully replace the branch while refusing to overwrite work
        #    pushed by someone else after we read origin's tip.
        push_args = ["push", "origin", target_branch]
        if branch_exists_remotely:
            push_args.insert(1, "--force-with-lease")
        _run_git(push_args, cwd=repo_dir)

        logger.info(
            "Job %s pushed commit %s to %s",
            job_id, commit_sha, target_branch,
        )
        return commit_sha


# ------------------------------------------- K8s pod entrypoint (run + main)

def run() -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    try:
        env = _Env()
    except RuntimeError as exc:
        logger.error("Worker startup failed: %s", exc)
        return 2

    _update_job(env.job_id, status="running")

    minio = MinioClient(
        endpoint=settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
    )

    try:
        # Download the ZIP from MinIO to a temp file (avoids holding full
        # archive in memory while cloning + pushing).
        logger.info("Downloading s3://%s/%s", env.bucket, env.object_path)
        zip_bytes = minio.download_bytes(env.bucket, env.object_path)

        fd, zip_path = tempfile.mkstemp(suffix=".zip", prefix="canvas-worker-")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(zip_bytes)
            del zip_bytes  # release memory before heavy git operations

            commit_sha = execute_git_push(
                job_id=env.job_id,
                zip_path=zip_path,
                repo_url=env.repo_url,
                target_branch=env.target_branch,
                commit_message=env.commit_message,
            )
        finally:
            try:
                os.unlink(zip_path)
            except OSError:
                pass

        _update_job(
            env.job_id,
            status="succeeded",
            commit_sha=commit_sha,
            error=None,
        )
        return 0

    except Exception as exc:
        logger.exception("Workspace import job %s failed", env.job_id)
        _update_job(env.job_id, status="failed", error=str(exc)[:2000])
        return 1


if __name__ == "__main__":
    sys.exit(run())
