"""Project context endpoints."""

import json
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status, Form, UploadFile, File
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import NotFoundError, ValidationError
from app.core.security import extract_tenant_and_user, extract_tenant_user_and_info
from app.models.project_context import (
	ProjectContextCreateRequest,
	ProjectContextCreateResponse,
	ProjectContextResponse,
	BatchContextCreateResponse,
	ProjectContextUpdateResponse,
)
from app.services.project_context_service import (
	create_project_context,
	get_project_context,
	list_all_project_contexts,
	list_project_contexts,
	create_batch_contexts_with_files,
	update_project_context,
)
from app.services.audit_service import emit_audit_event
from app.utils.file_validation import (
	read_upload_file_bytes,
	resolve_content_type_for_validation,
	validate_file_content,
	validate_file_count,
	validate_file_type_allowed,
)

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)
router = APIRouter()


# ---------------------------------------------------------------------------
# Shared validation helpers
# ---------------------------------------------------------------------------

def _parse_uuid_form(value: str, field_name: str) -> UUID:
	"""Parse a form string as UUID, raising ValidationError on bad format."""
	try:
		return UUID(value)
	except ValueError:
		raise ValidationError(f"Invalid {field_name} format: {value}")


def _parse_document_list_json(raw_json: str) -> list[dict]:
	"""Deserialize and structurally validate the document_list form field."""
	try:
		data = json.loads(raw_json) if isinstance(raw_json, str) else raw_json
		if not isinstance(data, list):
			raise TypeError("document_list must be an array")
	except json.JSONDecodeError as e:
		raise ValidationError(f"Invalid JSON in document_list field: {e}") from e
	except TypeError as e:
		raise ValidationError(str(e)) from e

	if not data:
		raise ValidationError("At least one document entry is required in document_list")

	for idx, doc in enumerate(data):
		if not isinstance(doc, dict):
			raise ValidationError(f"Document entry at index {idx} must be an object")
		if "filename" not in doc:
			raise ValidationError(f"Document entry at index {idx} is missing required field 'filename'")
		if not isinstance(doc["filename"], str) or not doc["filename"].strip():
			raise ValidationError(f"Document entry at index {idx} has invalid 'filename' value")
		if "document_id" in doc and (not isinstance(doc["document_id"], str) or not doc["document_id"].strip()):
			raise ValidationError(f"Document entry at index {idx} has invalid 'document_id' value")

	return data


async def _read_and_validate_uploads(files: list[UploadFile]) -> list[tuple[str, bytes]]:
	"""Read upload file contents asynchronously and validate filenames / non-empty bodies."""
	contents: list[tuple[str, bytes]] = []
	for upload_file in files:
		if upload_file.filename is None or not upload_file.filename.strip():
			raise ValidationError("Uploaded files must include a valid filename")
		data = await upload_file.read()
		if not data:
			raise ValidationError(f"Uploaded file '{upload_file.filename}' is empty")
		contents.append((upload_file.filename, data))

	if not contents:
		raise ValidationError("At least one file is required for context update")

	return contents


def _validate_document_file_alignment(
	documents: list[dict],
	file_contents: list[tuple[str, bytes]],
) -> None:
	"""Ensure document_list entries and uploaded files match in count and filename order."""
	if len(file_contents) != len(documents):
		raise ValidationError(
			"The number of uploaded files does not match the number of document entries"
		)

	for idx, doc in enumerate(documents):
		expected = str(doc.get("filename", "")).strip()
		actual = str(file_contents[idx][0]).strip()
		if expected != actual:
			raise ValidationError(
				f"Filename mismatch at index {idx}: "
				f"document_list has '{expected}' but uploaded file is '{actual}'"
			)


def _require_access_token(
	credentials: HTTPAuthorizationCredentials | None,
) -> str:
	"""Extract the bearer token or raise 401."""
	if credentials and credentials.credentials:
		return credentials.credentials
	raise HTTPException(
		status_code=status.HTTP_401_UNAUTHORIZED,
		detail="Missing authorization credentials",
	)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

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
		tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
		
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
			try:
				validate_file_count(len(files))
			except ValueError as e:
				raise ValidationError(str(e)) from e

			for upload_file in files:
				file_name = upload_file.filename or "unnamed"
				content_type = upload_file.content_type or "application/octet-stream"
				validation_content_type = resolve_content_type_for_validation(
					file_name,
					content_type,
				)
				try:
					validate_file_type_allowed(file_name, content_type)
					content = await read_upload_file_bytes(upload_file)
				except ValueError as e:
					raise ValidationError(str(e)) from e

				validate_file_content(content, validation_content_type)
				file_contents.append((file_name, content, content_type))
		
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

		emit_audit_event(
			event_type="project.context.added",
			resource_type="project",
			resource_id=str(result_project_id),
			tenant_id=tenant_id,
			user_id=str(user_id),
			project_id=result_project_id,
			event_data={
				"context_count": len(contexts_data),
				"context_names": [str(ctx.get("name", "")).strip() for ctx in contexts_data if isinstance(ctx, dict)],
				"message": "The context has been added successfully",
			},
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

@router.put("/context/edit/{context_id}", response_model=ProjectContextUpdateResponse)
async def edit_context(
    context_id: UUID,
    project_id: str = Form(...),
    context_title: Optional[str] = Form(None),
    context_description: Optional[str] = Form(None),
    document_list: str = Form(...),
    files: list[UploadFile] = File(default=[]),
    x_api_key: str | None = Header(default=None, alias="x-api-key"),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Update project context with mixed file handling (existing + new + replacement)."""

    try:
        tenant_id, _user_id = extract_tenant_and_user(credentials)
        project_uuid = _parse_uuid_form(project_id, "project_id")

        if context_title is not None and not context_title.strip():
            raise ValidationError("context_title cannot be empty if provided")
        if context_description is not None and not context_description.strip():
            raise ValidationError("context_description cannot be empty if provided")

        documents_data = _parse_document_list_json(document_list)

        # Read uploaded files (optional)
        file_contents: list[tuple[str, bytes]] = []
        if files:
            for upload_file in files:
                if upload_file.filename is None or not upload_file.filename.strip():
                    raise ValidationError("Uploaded files must include a valid filename")

                data = await upload_file.read()
                if not data:
                    raise ValidationError(
                        f"Uploaded file '{upload_file.filename}' is empty"
                    )

                file_contents.append((upload_file.filename.strip(), data))

        # NEW: STRICT VALIDATION (supports replacement)
        document_filenames = {
            str(doc.get("filename") or "").strip()
            for doc in documents_data
        }

        uploaded_filenames = [f[0] for f in file_contents]

        # Extra uploaded files not present in document_list
        extra_files = set(uploaded_filenames) - document_filenames
        if extra_files:
            raise ValidationError(
                f"Uploaded file(s) not present in document_list: {list(extra_files)}"
            )

        # Missing uploads for NEW files
        for doc in documents_data:
            filename = str(doc.get("filename") or "").strip()
            document_id = doc.get("document_id")

            if not document_id and filename not in uploaded_filenames:
                raise ValidationError(
                    f"File '{filename}' must be uploaded for new document"
                )

        # Duplicate uploads
        if len(uploaded_filenames) != len(set(uploaded_filenames)):
            raise ValidationError("Duplicate filenames detected in uploaded files")

        access_token = _require_access_token(credentials)

        update_result = await run_in_threadpool(
            update_project_context,
            tenant_id=tenant_id,
            context_id=context_id,
            project_id=project_uuid,
            context_title=context_title,
            context_description=context_description,
            document_list=documents_data,
            files_by_context={0: file_contents},
            access_token=access_token,
            x_api_key=x_api_key,
        )

        return ProjectContextUpdateResponse(
            message="Context updated successfully",
            ingestion_id=str(update_result.get("ingestion_id") or "") or None,
            document_ids=list(update_result.get("document_ids") or []),
        )

    except ValidationError as e:
        logger.warning("Validation error in edit context: %s", e.message)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=e.message
        ) from e

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=e.message
        ) from e

    except HTTPException:
        raise

    except Exception as e:
        logger.error("Unexpected error in edit context: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update project contexts",
        ) from e