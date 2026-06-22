"""File endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel import Session

from app.api.exceptions import AppException
from app.core.config import settings
from app.core.security import extract_tenant_and_user_from_cookie_or_bearer
from app.db.engine import engine
from app.models.files import CreateFileRequest, FileContentResponse, TreeEntry, UploadFilesResponse
from app.services.journey_service import validate_journey_access_for_user
from app.services.files_service import FilesService
from app.services.visualization_service import VisualizationService

router = APIRouter()
security = HTTPBearer(auto_error=False)


def get_db():
    with Session(engine) as session:
        yield session


def _resolve_pat_token(step_id: str | None, db: Session) -> str | None:
    """Look up the PAT token stored in the visualization raw_output for a given step.

    Returns None if step_id is absent or no token is found.
    """
    if not step_id:
        return None
    try:
        step_uuid = UUID(step_id)
    except Exception:
        return None
    viz_service = VisualizationService(db)
    results = viz_service.get_all_visualizations_by_step_id(step_uuid)
    for item in results:
        viz = item.get("visualization")
        raw = getattr(viz, "raw_output", {}) or {}
        token = raw.get("pat_token")
        if token:
            return token
    return None


def _resolve_gitlab_pat(step_id: str | None, db: Session) -> str:
    """Resolve a GitLab PAT for use in repository API calls.

    Resolution order:
    1. PAT stored in the visualization ``raw_output.pat_token`` for the given step.
    2. Backend environment variable ``GITLAB_PRIVATE_TOKEN`` (``settings.gitlab_private_token``).

    Raises ``ValueError`` with a descriptive message if no token is available so
    the caller can surface a clear 400 rather than a misleading 404.
    """
    # 1. Step-scoped token from the viz table
    token = _resolve_pat_token(step_id, db)
    if token:
        return token

    # 2. Environment-level fallback
    env_token = (settings.gitlab_private_token or "").strip()
    if env_token:
        return env_token

    raise ValueError(
        "No GitLab access token available. "
        "Ensure a PAT is stored with the visualization (pass step_id) "
        "or set the GITLAB_PRIVATE_TOKEN environment variable."
    )


def _resolve_github_pat(step_id: str | None = None, db: Session | None = None) -> str:
	"""Resolve a GitHub PAT for use in repository API calls.

	Resolution order:
	1. PAT stored in the visualization ``raw_output.pat_token`` for the given step
	   (set for reverse-engineering steps where IH supplied the token).
	2. Backend environment variable ``GIT_PAT_TOKEN`` (``settings.git_pat_token``).
	   This is the only source for forward-engineering steps.

	Raises ``ValueError`` with a descriptive message if no token is available.
	"""
	# 1. Step-scoped token from the viz table (reverse-engineering case)
	if step_id and db is not None:
		token = _resolve_pat_token(step_id, db)
		if token:
			return token

	# 2. Environment-level config (forward-engineering and default case)
	env_token = (settings.git_pat_token or "").strip()
	if env_token:
		return env_token

	raise ValueError(
		"GitHub integration is not configured: GIT_PAT_TOKEN is missing and no "
		"PAT is stored for this step."
	)


def _extract_journey_id_from_source_path(path_value: str) -> str | None:
	"""Extract journey_id from source-code style paths."""
	normalized = (path_value or "").strip().strip('"').strip("'").lstrip("/")
	parts = [part for part in normalized.split("/") if part]
	if len(parts) < 2:
		return None
	# Accept both expected and typo prefix variants for compatibility.
	if parts[0] not in {"source-code", "souce-code"}:
		return None
	return parts[1]


def _require_journey_id_from_source_path(path_value: str, field_name: str) -> str:
	"""Extract journey_id and fail if path does not match expected structure."""
	journey_id = _extract_journey_id_from_source_path(path_value)
	if not journey_id:
		raise ValueError(
			f"{field_name} must follow 'source-code/<journey_id>/...'"
		)
	return journey_id


@router.post(
	"",
	status_code=status.HTTP_200_OK,
	response_model=UploadFilesResponse,
	summary="Create a file from presigned URL",
)
async def create_file(payload: CreateFileRequest):
	"""Download from URL and upload extracted content to MinIO."""
	files_service = FilesService()
	return await files_service.create_file(
		url=payload.url,
		journey_id=payload.journey_id,
	)


@router.get(
	"/tree",
	status_code=status.HTTP_200_OK,
	response_model=list[TreeEntry],
	summary="List files in a folder",
)
async def list_files(
	request: Request,
	source: str = Query(..., description="Data source: minio, gitlab, or github"),
	folder_path: str | None = Query(None, description="Folder path (required for source=minio)"),
	repo_id: str | None = Query(None, description="Repo ID or namespace/project (required for source=gitlab or source=github)"),
	ref: str | None = Query(None, description="Git ref/branch/tag (required for source=gitlab or source=github)"),
	step_id: str | None = Query(None, description="Step UUID to resolve PAT token from stored visualization"),
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
	db: Session = Depends(get_db),
):
	"""Return folder entities from MinIO, GitLab, or GitHub in tree response format."""
	normalized_source = (source or "").strip().lower()
	try:
		if normalized_source == "minio":
			if not folder_path:
				raise ValueError("folder_path is required when source=minio")
			if repo_id:
				raise ValueError("repo_id is not allowed when source=minio")
			if ref:
				raise ValueError("ref is not allowed when source=minio")

			tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
			journey_id = _require_journey_id_from_source_path(folder_path, "folder_path")

			validate_journey_access_for_user(
				journey_id=journey_id,
				tenant_id=tenant_id,
				user_id=user_id,
			)

			minio_service = FilesService()
			return await minio_service.list_files(folder_path=folder_path)

		if normalized_source == "gitlab":
			if not repo_id:
				raise ValueError("repo_id is required when source=gitlab")
			if not ref:
				raise ValueError("ref is required when source=gitlab")
			if folder_path:
				raise ValueError("folder_path is not allowed when source=gitlab")

			await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)

			# Resolve PAT: viz table → env fallback → error
			gitlab_pat = _resolve_gitlab_pat(step_id, db)
			gitlab_service = FilesService(pat_token=gitlab_pat)
			return await gitlab_service.list_files_from_gitlab(repo_id=repo_id, ref=ref)

		if normalized_source == "github":
			if not repo_id:
				raise ValueError("repo_id is required when source=github (format: owner/repo)")
			if not ref:
				raise ValueError("ref is required when source=github")
			if folder_path:
				raise ValueError("folder_path is not allowed when source=github")

			await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)

			github_pat = _resolve_github_pat(step_id, db)
			github_service = FilesService(pat_token=github_pat)
			return await github_service.list_files_from_github(repo_id=repo_id, ref=ref)

		raise ValueError("source must be 'minio', 'gitlab', or 'github'")
	except AppException as exc:
		raise HTTPException(
			status_code=exc.status_code,
			detail=exc.message,
		) from exc
	except PermissionError as exc:
		raise HTTPException(
			status_code=status.HTTP_403_FORBIDDEN,
			detail=str(exc),
		) from exc
	except FileNotFoundError as exc:
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail=str(exc),
		) from exc
	except ValueError as exc:
		raise HTTPException(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail=str(exc),
		) from exc
	except HTTPException:
		raise
	except Exception as exc:
		if normalized_source == "minio":
			target_field, target_value = "folder_path", folder_path
		elif normalized_source in ("gitlab", "github"):
			target_field, target_value = "repo_id", repo_id
		else:
			target_field, target_value = "source", source
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail=f"Failed to list files for {target_field} '{target_value}': {exc}",
		) from exc


@router.get(
	"/content",
	status_code=status.HTTP_200_OK,
	response_model=FileContentResponse,
	summary="Get file content",
)
async def get_file_content(
	request: Request,
	source: str = Query(..., description="Data source: minio, gitlab, or github"),
	file_path: str = Query(..., description="File path (required for all sources)"),
	repo_id: str | None = Query(None, description="Repo ID or namespace/project (required for source=gitlab or source=github)"),
	ref: str | None = Query(None, description="Git ref/branch/tag (required for source=gitlab or source=github)"),
	step_id: str | None = Query(None, description="Step UUID to resolve PAT token from stored visualization"),
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
	db: Session = Depends(get_db),
):
	"""Return file content and metadata from MinIO, GitLab, or GitHub."""
	normalized_source = (source or "").strip().lower()
	try:
		if normalized_source == "minio":
			if repo_id:
				raise ValueError("repo_id is not allowed when source=minio")
			if ref:
				raise ValueError("ref is not allowed when source=minio")

			tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
			journey_id = _require_journey_id_from_source_path(file_path, "file_path")

			validate_journey_access_for_user(
				journey_id=journey_id,
				tenant_id=tenant_id,
				user_id=user_id,
			)

			minio_service = FilesService()
			return await minio_service.get_file_content(file_path=file_path)

		if normalized_source == "gitlab":
			if not repo_id:
				raise ValueError("repo_id is required when source=gitlab")
			if not ref:
				raise ValueError("ref is required when source=gitlab")

			await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)

			# Resolve PAT: viz table → env fallback → error
			gitlab_pat = _resolve_gitlab_pat(step_id, db)
			gitlab_service = FilesService(pat_token=gitlab_pat)
			return await gitlab_service.get_file_content_from_gitlab(
				repo_id=repo_id,
				file_path=file_path,
				ref=ref,
			)

		if normalized_source == "github":
			if not repo_id:
				raise ValueError("repo_id is required when source=github (format: owner/repo)")
			if not ref:
				raise ValueError("ref is required when source=github")

			await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)

			github_pat = _resolve_github_pat(step_id, db)
			github_service = FilesService(pat_token=github_pat)
			return await github_service.get_file_content_from_github(
				repo_id=repo_id,
				file_path=file_path,
				ref=ref,
			)

		raise ValueError("source must be 'minio', 'gitlab', or 'github'")
	except AppException as exc:
		raise HTTPException(
			status_code=exc.status_code,
			detail=exc.message,
		) from exc
	except FileNotFoundError as exc:
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail=str(exc),
		) from exc
	except ValueError as exc:
		raise HTTPException(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail=str(exc),
		) from exc
	except HTTPException:
		raise
	except Exception as exc:
		if normalized_source == "minio":
			target_field, target_value = "file_path", file_path
		elif normalized_source in ("gitlab", "github"):
			target_field, target_value = "repo_id", repo_id
		else:
			target_field, target_value = "source", source
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail=f"Failed to fetch file content for {target_field} '{target_value}': {exc}",
		) from exc
