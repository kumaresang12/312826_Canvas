"""Project context endpoints."""

import json
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Form, UploadFile, File
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import NotFoundError, ValidationError
from app.core.security import extract_tenant_and_user
from app.models.project_context import (
	ProjectContextCreateRequest,
	ProjectContextCreateResponse,
	ProjectContextResponse,
	BatchContextCreateResponse,
)
from app.services.project_context_service import (
	create_project_context,
	get_project_context,
	list_all_project_contexts,
	list_project_contexts,
	create_batch_contexts_with_files,
)

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)
router = APIRouter()


@router.post(
	"/context",
	response_model=BatchContextCreateResponse,
	status_code=status.HTTP_201_CREATED,
)
async def create_batch_contexts(
	project_id: str = Form(...),
	contexts: str = Form(...),
	files: list[UploadFile] = File(default=[]),
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Create multiple project contexts with file uploads to Enterprise Memory.
	
	Expected payload (multipart/form-data):
	- projectId: "<uuid>"
	- contexts: JSON array with objects containing:
	  {
	    "name": "Context Name",
	    "desc": "Optional description",
	    "files": "comma-separated file indices (0,1,2 or just 0)"
	  }
	- files: Multiple file uploads (indexed in order of upload)
	
	Example:
	contexts: [
	  {"name": "Context 1", "desc": "Desc 1", "files": "0,1"},
	  {"name": "Context 2", "desc": "Desc 2", "files": "2,3,4"}
	]
	files: [file1, file2, file3, file4, file5]
	"""
	try:
		tenant_id, user_id = extract_tenant_and_user(credentials)
		
		# Parse project_id
		try:
			project_uuid = UUID(project_id)
		except ValueError:
			raise ValidationError(f"Invalid project_id format: {project_id}")
		
		# Parse contexts JSON
		try:
			contexts_data = json.loads(contexts) if isinstance(contexts, str) else contexts
			if not isinstance(contexts_data, list):
				raise TypeError("contexts must be an array")
		except json.JSONDecodeError as e:
			raise ValidationError(f"Invalid JSON in contexts field: {e}") from e
		except TypeError as e:
			raise ValidationError(str(e)) from e
		
		# Validate contexts are not empty
		if not contexts_data:
			raise ValidationError("At least one context is required")
		
		# Read all file contents first
		file_contents = []
		if files:
			for upload_file in files:
				content = upload_file.file.read()
				file_contents.append((upload_file.filename or "unknown", content))
		
		# Build files_by_context mapping by parsing file indices from each context
		files_by_context = {}
		
		for ctx_idx, ctx_data in enumerate(contexts_data):
			# Validate context has required fields
			if "name" not in ctx_data:
				raise ValidationError(f"Context at index {ctx_idx} is missing required field 'name'")
			
			context_name = str(ctx_data.get("name", "")).strip()
			if not context_name:
				raise ValidationError(f"Context at index {ctx_idx} has empty 'name'")
			
			# Parse file indices for this context
			files_spec = str(ctx_data.get("files", "")).strip()
			if not files_spec:
				raise ValidationError(f"Context '{context_name}' at index {ctx_idx} is missing 'files' specification (e.g., '0,1,2')")
			
			try:
				file_indices = [int(x.strip()) for x in files_spec.split(",")]
			except ValueError:
				raise ValidationError(f"Context '{context_name}' has invalid file indices format. Expected comma-separated numbers, got: '{files_spec}'")
			
			if not file_indices:
				raise ValidationError(f"Context '{context_name}' has empty file indices")
			
			# Validate file indices are within bounds
			for file_idx in file_indices:
				if file_idx < 0 or file_idx >= len(file_contents):
					raise ValidationError(f"Context '{context_name}' references invalid file index {file_idx}. Valid range: 0-{len(file_contents) - 1}")
			
			# Map files to this context
			files_by_context[ctx_idx] = [file_contents[idx] for idx in file_indices]
		
		# Get access token for EM authentication
		access_token = credentials.credentials if credentials else None
		if not access_token:
			raise HTTPException(
				status_code=status.HTTP_401_UNAUTHORIZED,
				detail="Missing authorization credentials",
			)
		
		# Call service to create contexts and upload files
		result_project_id, ingestion_id = create_batch_contexts_with_files(
			tenant_id=tenant_id,
			project_id=project_uuid,
			contexts_data=contexts_data,
			files_by_context=files_by_context,
			access_token=access_token,
		)
		
		return BatchContextCreateResponse(
			project_id=result_project_id,
			ingestion_id=ingestion_id,
			message=f"Successfully created {len(contexts_data)} contexts and uploaded {len(file_contents)} files",
		)
	
	except ValidationError as e:
		logger.warning("Validation error in batch context creation: %s", e.message)
		raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message) from e
	except NotFoundError as e:
		logger.warning("Not found error in batch context creation: %s", e.message)
		raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error in batch context creation: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to create batch contexts",
		) from e


@router.get(
	"/context/all",
	response_model=list[ProjectContextResponse],
)
async def get_all_contexts(
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Get all project context entities in the system."""
	try:
		# Keeps endpoint protected and validates token.
		extract_tenant_and_user(credentials)
		contexts = list_all_project_contexts()
		return [ProjectContextResponse.model_validate(context) for context in contexts]
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error in list all contexts: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to fetch all project contexts",
		) from e


@router.get(
	"/{project_id}/context",
	response_model=list[ProjectContextResponse],
)
async def get_contexts_by_project(
	project_id: UUID,
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Get all contexts for a project."""
	try:
		tenant_id, _user_id = extract_tenant_and_user(credentials)
		contexts = list_project_contexts(tenant_id=tenant_id, project_id=project_id)
		return [ProjectContextResponse.model_validate(context) for context in contexts]
	except NotFoundError as e:
		raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error in list contexts: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to fetch project contexts",
		) from e


@router.get(
	"/{project_id}/context/{context_id}",
	response_model=ProjectContextResponse,
)
async def get_context_by_id(
	project_id: UUID,
	context_id: UUID,
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Get a specific context by project_id and context_id."""
	try:
		tenant_id, _user_id = extract_tenant_and_user(credentials)
		context = get_project_context(
			tenant_id=tenant_id,
			project_id=project_id,
			context_id=context_id,
		)
		return ProjectContextResponse.model_validate(context)
	except NotFoundError as e:
		raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error in get context: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to fetch project context",
		) from e
