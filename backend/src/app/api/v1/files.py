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
	folder_path: str = Query(..., description="Folder path"),
	credentials: HTTPAuthorizationCredentials = Depends(security),
):
	"""Return folder entities from MinIO in tree response format."""
	try:
		tenant_id, user_id = extract_tenant_and_user(credentials)
		journey_id = _require_journey_id_from_source_path(folder_path, "folder_path")

		validate_journey_access_for_user(
			journey_id=journey_id,
			tenant_id=tenant_id,
			user_id=user_id,
		)

		files_service = FilesService()
		return await files_service.list_files(folder_path=folder_path)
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
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail=f"Failed to list files for folder_path '{folder_path}': {exc}",
		) from exc


@router.get(
	"/content",
	status_code=status.HTTP_200_OK,
	response_model=FileContentResponse,
	summary="Get file content",
)
async def get_file_content(
	file_path: str = Query(..., description="File path"),
	credentials: HTTPAuthorizationCredentials = Depends(security),
):
	"""Return file content and metadata for a path in source-code storage."""
	try:
		tenant_id, user_id = extract_tenant_and_user(credentials)
		journey_id = _require_journey_id_from_source_path(file_path, "file_path")

		validate_journey_access_for_user(
			journey_id=journey_id,
			tenant_id=tenant_id,
			user_id=user_id,
		)

		files_service = FilesService()
		return await files_service.get_file_content(file_path=file_path)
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
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail=f"Failed to fetch file content for path '{file_path}': {exc}",
		) from exc
