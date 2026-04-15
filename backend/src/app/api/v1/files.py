"""File endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import AppException
from app.core.security import extract_tenant_and_user
from app.models.files import CreateFileRequest, FileContentResponse, TreeEntry, UploadFilesResponse
from app.services.journey_service import validate_journey_access_for_user
from app.services.files_service import FilesService

router = APIRouter()
security = HTTPBearer()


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
	source: str = Query(..., description="Data source: minio or gitlab"),
	folder_path: str | None = Query(None, description="Folder path (required for source=minio)"),
	repo_id: str | None = Query(None, description="Repo ID or namespace/project (required for source=gitlab)"),
	ref: str | None = Query(None, description="GitLab ref/branch/tag (required for source=gitlab)"),
	credentials: HTTPAuthorizationCredentials = Depends(security),
):
	"""Return folder entities from MinIO or GitLab in tree response format."""
	try:
		files_service = FilesService()
		normalized_source = (source or "").strip().lower()
		if normalized_source == "minio":
			if not folder_path:
				raise ValueError("folder_path is required when source=minio")
			if repo_id:
				raise ValueError("repo_id is not allowed when source=minio")
			if ref:
				raise ValueError("ref is not allowed when source=minio")

			tenant_id, user_id = extract_tenant_and_user(credentials)
			journey_id = _require_journey_id_from_source_path(folder_path, "folder_path")

			validate_journey_access_for_user(
				journey_id=journey_id,
				tenant_id=tenant_id,
				user_id=user_id,
			)

			return await files_service.list_files(folder_path=folder_path)

		if normalized_source == "gitlab":
			if not repo_id:
				raise ValueError("repo_id is required when source=gitlab")
			if not ref:
				raise ValueError("ref is required when source=gitlab")
			if folder_path:
				raise ValueError("folder_path is not allowed when source=gitlab")

			# Enforce authenticated access for GitLab source as well.
			extract_tenant_and_user(credentials)

			return await files_service.list_files_from_gitlab(repo_id=repo_id, ref=ref)

		raise ValueError("source must be either 'minio' or 'gitlab'")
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
		target_field = "folder_path" if normalized_source == "minio" else "repo_id" if normalized_source == "gitlab" else "source"
		target_value = folder_path if normalized_source == "minio" else repo_id if normalized_source == "gitlab" else source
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
	source: str = Query(..., description="Data source: minio or gitlab"),
	file_path: str = Query(..., description="File path (required for both sources)"),
	repo_id: str | None = Query(None, description="Repo ID or namespace/project (required for source=gitlab)"),
	ref: str | None = Query(None, description="GitLab ref/branch/tag (required for source=gitlab)"),
	credentials: HTTPAuthorizationCredentials = Depends(security),
):
	"""Return file content and metadata from MinIO or GitLab."""
	try:
		files_service = FilesService()
		normalized_source = (source or "").strip().lower()

		if normalized_source == "minio":
			if repo_id:
				raise ValueError("repo_id is not allowed when source=minio")
			if ref:
				raise ValueError("ref is not allowed when source=minio")

			tenant_id, user_id = extract_tenant_and_user(credentials)
			journey_id = _require_journey_id_from_source_path(file_path, "file_path")

			validate_journey_access_for_user(
				journey_id=journey_id,
				tenant_id=tenant_id,
				user_id=user_id,
			)

			return await files_service.get_file_content(file_path=file_path)

		if normalized_source == "gitlab":
			if not repo_id:
				raise ValueError("repo_id is required when source=gitlab")
			if not ref:
				raise ValueError("ref is required when source=gitlab")

			# Enforce authenticated access for GitLab source as well.
			extract_tenant_and_user(credentials)

			return await files_service.get_file_content_from_gitlab(
				repo_id=repo_id,
				file_path=file_path,
				ref=ref,
			)

		raise ValueError("source must be either 'minio' or 'gitlab'")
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
		target_field = "file_path" if normalized_source == "minio" else "repo_id" if normalized_source == "gitlab" else "source"
		target_value = file_path if normalized_source == "minio" else repo_id if normalized_source == "gitlab" else source
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail=f"Failed to fetch file content for {target_field} '{target_value}': {exc}",
		) from exc
