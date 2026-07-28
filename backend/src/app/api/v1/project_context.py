"""Project context endpoints."""

import json
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status, Form, UploadFile, File
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import NotFoundError, ValidationError
from app.core.config import settings
from app.core.security import extract_tenant_and_user, extract_tenant_user_and_info
from app.models.project_context import (
	ProjectContextCreateRequest,
	ProjectContextCreateResponse,
	ProjectContextResponse,
	BatchContextCreateResponse,
	ProjectContextUpdateResponse,
	ChatHistoryContextToggleResponse,
	ChatHistoryContextRemoveResponse,
)
from app.services.project_context_service import (
	_get_canvas_minio_client,
	create_project_context,
	get_project_context,
	list_all_project_contexts,
	list_project_contexts,
	create_batch_contexts_with_files,
	update_project_context,
	delete_project_context,
	clear_existing_chat_history_boundary,
	patch_context_chat_boundary_metadata,
	remove_chat_history_from_project_context,
	generate_chat_history_transcript,
)
from app.services.audit_service import emit_audit_event
from app.services.guardrails import (
	check_documents_batch as guardrails_check_documents_batch,
	check_prompt as guardrails_check_prompt,
)
from app.helpers.translation_helpers import parse_accept_language, resolve_language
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


def _emit_context_audit(
	*,
	tenant_id: str,
	user_id: str,
	project_id: UUID,
	context_id: UUID | None,
	event_type: str,
	message: str,
	extra: dict | None = None,
) -> None:
	event_data = {"message": message}
	if extra:
		event_data.update(extra)

	emit_audit_event(
		event_type=event_type,
		resource_type="project_context",
		resource_id=str(context_id) if context_id else str(project_id),
		tenant_id=tenant_id,
		user_id=str(user_id),
		project_id=project_id,
		event_data=event_data,
	)


def _normalize_context_attachments(attachments: object) -> dict[str, dict]:
	if not isinstance(attachments, list):
		return {}

	normalized: dict[str, dict] = {}
	for item in attachments:
		if not isinstance(item, dict):
			continue
		doc_id = str(item.get("em_document_id") or "").strip()
		filename = str(item.get("canvas_filename") or "").strip()
		if not doc_id:
			continue
		normalized[doc_id] = {
			"filename": filename,
			"status": str(item.get("status") or "").strip().lower(),
		}
	return normalized


def _humanize_error_detail(detail: object) -> object:
	if not isinstance(detail, str):
		return detail

	normalized = detail.replace("_", " ").strip()
	if not normalized:
		return detail
	return normalized[0].upper() + normalized[1:]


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
	accept_language_header: str | None = Header(default=None, alias="Accept-Language"),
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

		# Validate existing count from database and enforce max contexts per project
		existing_contexts = list_project_contexts(tenant_id=tenant_id, project_id=project_uuid)
		if len(existing_contexts) >= 5:
			raise ValidationError(
				"Maximum of 5 contexts per project reached. "
				f"Existing contexts: {len(existing_contexts)}"
			)

		# Validate total contexts count (existing + new) does not exceed 5
		if len(existing_contexts) + len(contexts_data) > 5:
			raise ValidationError(
				f"Creating {len(contexts_data)} contexts would exceed the maximum of 5 contexts per project. "
				f"Existing contexts: {len(existing_contexts)}"
			)
		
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
			if not isinstance(ctx_data, dict):
				raise ValidationError(f"Context at index {ctx_idx} must be an object")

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

		accept_language = resolve_language(parse_accept_language(accept_language_header))

		# Guardrails check — scan context names and descriptions for injection
		text_fields = " | ".join(
			f"{ctx_data.get('name', '')} {ctx_data.get('desc', '')}".strip()
			for ctx_data in contexts_data
			if isinstance(ctx_data, dict)
		).strip()
		if text_fields:
			text_decision = await guardrails_check_prompt(
				message=text_fields,
				chat_id=str(project_uuid),
				workflow_context=f"project_id={project_uuid}",
				accept_language=accept_language,
			)
			if text_decision.block:
				raise HTTPException(
					status_code=status.HTTP_400_BAD_REQUEST,
					detail={
						"code": "policy_reject",
						"message": text_decision.message or "Context text was blocked by policy.",
						"reason": text_decision.reason,
					},
				)

		# Guardrails check — scan all uploaded files before ingestion
		if file_contents:
			batch_decision = await guardrails_check_documents_batch(
				documents=[
					{"file_name": fn, "file_bytes": fb, "declared_type": ct}
					for fn, fb, ct in file_contents
				],
				chat_id=str(project_uuid),
				workflow_context=f"project_id={project_uuid}",
				accept_language=accept_language,
			)
			if batch_decision.requires_user_confirmation:
				first_soft = batch_decision.soft_blocked_documents[0] if batch_decision.soft_blocked_documents else None
				raise HTTPException(
					status_code=status.HTTP_409_CONFLICT,
					detail={
						"code": "batch_confidential_required",
						"message": first_soft.confirmation_message if first_soft else batch_decision.message,
						"reason": first_soft.reason if first_soft else None,
						"soft_blocked_files": [d.file_name for d in batch_decision.soft_blocked_documents],
						"hard_blocked_files": [d.file_name for d in batch_decision.hard_blocked_documents],
					},
				)
			if not batch_decision.request_allowed:
				hard = batch_decision.hard_blocked_documents
				blocked_names = [d.file_name for d in hard]
				reason = hard[0].reason if hard else None
				raise HTTPException(
					status_code=status.HTTP_400_BAD_REQUEST,
					detail={
						"code": "policy_reject",
						"message": f"The following file(s) were blocked by policy: {', '.join(blocked_names)}",
						"blocked_files": blocked_names,
						"reason": reason,
					},
				)

		# Call service to create contexts and upload files
		result_project_id, ingestion_id = create_batch_contexts_with_files(
			tenant_id=tenant_id,
			project_id=project_uuid,
			contexts_data=contexts_data,
			files_by_context=files_by_context,
			access_token=access_token,
		)

		for ctx_idx, ctx_data in enumerate(contexts_data):
			if not isinstance(ctx_data, dict):
				continue

			context_name = str(ctx_data.get("name", "")).strip()
			context_desc = str(ctx_data.get("desc", "")).strip()
			if context_name:
				_emit_context_audit(
					tenant_id=tenant_id,
					user_id=str(user_id),
					project_id=result_project_id,
					context_id=None,
					event_type="project.context.created",
					message=f"Context name set to {context_name}.",
					extra={"context_name": context_name},
				)

			if context_desc:
				_emit_context_audit(
					tenant_id=tenant_id,
					user_id=str(user_id),
					project_id=result_project_id,
					context_id=None,
					event_type="project.context.updated",
					message=f"Context description set to {context_desc}.",
					extra={"context_name": context_name, "context_description": context_desc},
				)

			for file_name, _file_content, _content_type in files_by_context.get(ctx_idx, []):
				resolved_file_name = str(file_name or "").strip()
				if not resolved_file_name:
					continue
				_emit_context_audit(
					tenant_id=tenant_id,
					user_id=str(user_id),
					project_id=result_project_id,
					context_id=None,
					event_type="project.context.document.uploaded",
					message=f"{resolved_file_name} uploaded.",
					extra={"context_name": context_name, "filename": resolved_file_name},
				)
		
		return BatchContextCreateResponse(
			project_id=result_project_id,
			ingestion_id=ingestion_id,
			message=f"Successfully created {len(contexts_data)} contexts and uploaded {len(file_contents)} files",
		)
	
	except ValidationError as e:
		logger.warning("Validation error in batch context creation: %s", e.message)
		raise HTTPException(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail=_humanize_error_detail(
				e.message if hasattr(e, "message") else str(e)
			),
		) from e
	except NotFoundError as e:
		logger.warning("Not found error in batch context creation: %s", e.message)
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail="Project not found.",
		) from e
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
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail="Project not found.",
		) from e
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
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail="Project context not found.",
		) from e
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error in get context: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to fetch project context",
		) from e

@router.post(
	"/{project_id}/context/from-chat/{chat_id}/{message_id}",
	response_model=ChatHistoryContextToggleResponse,
	status_code=status.HTTP_201_CREATED,
)
async def toggle_chat_history_context_boundary(
	project_id: UUID,
	chat_id: UUID,
	message_id: UUID,
	context_title: Optional[str] = Form(None),
	context_description: Optional[str] = Form(None),
	file: Optional[UploadFile] = File(None),
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Add chat history up to a message boundary into project context via the EM pipeline."""
	try:
		tenant_id, user_id = extract_tenant_and_user(credentials)

		access_token = credentials.credentials if credentials else None
		if not access_token:
			raise HTTPException(
				status_code=status.HTTP_401_UNAUTHORIZED,
				detail="Missing authorization credentials",
			)

		# Generate conversation transcript from DB messages up to boundary_message_id.
		# The file sent by the frontend (canvas markdown) is intentionally ignored here.
		filename, raw_bytes, content_type, resolved_title, resolved_desc = await run_in_threadpool(
			generate_chat_history_transcript,
			tenant_id=tenant_id,
			project_id=project_id,
			chat_id=chat_id,
			boundary_message_id=message_id,
			context_title=(context_title or "").strip() or None,
		)

		clear_existing_chat_history_boundary(
			tenant_id=tenant_id,
			project_id=project_id,
			chat_id=chat_id,
		)

		contexts_data = [{"name": resolved_title, "desc": resolved_desc}]
		files_by_context = {0: [(filename, raw_bytes, content_type)]}

		result_project_id, ingestion_id = create_batch_contexts_with_files(
			tenant_id=tenant_id,
			project_id=project_id,
			contexts_data=contexts_data,
			files_by_context=files_by_context,
			access_token=access_token,
		)

		context_id = patch_context_chat_boundary_metadata(
			tenant_id=tenant_id,
			project_id=project_id,
			ingestion_id=ingestion_id,
			chat_id=chat_id,
			boundary_message_id=message_id,
		)

		_emit_context_audit(
			tenant_id=tenant_id,
			user_id=str(user_id),
			project_id=project_id,
			context_id=context_id,
			event_type="project.context.chat_boundary_set",
			message="Chat history boundary set for project context.",
			extra={
				"chat_id": str(chat_id),
				"boundary_message_id": str(message_id),
				"ingestion_id": ingestion_id,
			},
		)

		return ChatHistoryContextToggleResponse(
			context_id=context_id,
			project_id=project_id,
			chat_id=chat_id,
			boundary_message_id=message_id,
			messages_included=0,
			is_active=True,
		)
	except ValidationError as e:
		raise HTTPException(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail=_humanize_error_detail(e.message if hasattr(e, "message") else str(e)),
		) from e
	except NotFoundError as e:
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail=_humanize_error_detail(e.message if hasattr(e, "message") else "Not found"),
		) from e
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error while toggling chat context boundary: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to add chat history to project context",
		) from e


@router.delete(
	"/{project_id}/context/from-chat/{chat_id}",
	response_model=ChatHistoryContextRemoveResponse,
)
async def remove_chat_history_context_boundary(
	project_id: UUID,
	chat_id: UUID,
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Remove the chat-history boundary context from project context."""
	try:
		tenant_id, user_id = extract_tenant_and_user(credentials)
		result = remove_chat_history_from_project_context(
			tenant_id=tenant_id,
			project_id=project_id,
			chat_id=chat_id,
		)

		_emit_context_audit(
			tenant_id=tenant_id,
			user_id=str(user_id),
			project_id=project_id,
			context_id=UUID(result["context_id"]),
			event_type="project.context.chat_boundary_removed",
			message="Chat history boundary removed from project context.",
			extra={"chat_id": str(chat_id)},
		)

		return ChatHistoryContextRemoveResponse(
			success=bool(result["success"]),
			context_id=UUID(result["context_id"]),
			project_id=project_id,
			chat_id=chat_id,
			removed_at=result["removed_at"],
		)
	except ValidationError as e:
		raise HTTPException(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail=_humanize_error_detail(e.message if hasattr(e, "message") else str(e)),
		) from e
	except NotFoundError as e:
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail=_humanize_error_detail(e.message if hasattr(e, "message") else "Not found"),
		) from e
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error while removing chat context boundary: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to remove chat history from project context",
		) from e


@router.delete(
	"/{project_id}/context/{context_id}",
	status_code=status.HTTP_200_OK,
)
async def delete_project_context_by_id(
	project_id: UUID,
	context_id: UUID,
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Delete a project context by context_id."""
	try:
		tenant_id, user_id = extract_tenant_and_user(credentials)
		result = await run_in_threadpool(
			delete_project_context,
			tenant_id=tenant_id,
			project_id=project_id,
			context_id=context_id,
		)

		_emit_context_audit(
			tenant_id=tenant_id,
			user_id=str(user_id),
			project_id=project_id,
			context_id=context_id,
			event_type="project.context.deleted",
			message="Project context deleted.",
		)

		return result
	except NotFoundError as e:
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail=_humanize_error_detail(e.message if hasattr(e, "message") else "Not found"),
		) from e
	except HTTPException:
		raise
	except Exception as e:
		logger.error("Unexpected error while deleting project context: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to delete project context",
		) from e


@router.get(
	"/{project_id}/context/{context_id}/attachment-url",
	status_code=status.HTTP_200_OK,
)
async def get_context_attachment_presigned_url(
	project_id: UUID,
	context_id: UUID,
	object_path: str = Query(..., description="MinIO object_path of the canvas attachment"),
	credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
	"""Return a short-lived presigned download URL for a canvas-only context attachment."""
	try:
		tenant_id, _user_id = extract_tenant_and_user(credentials)
		context = get_project_context(
			tenant_id=tenant_id,
			project_id=project_id,
			context_id=context_id,
		)
		# Security: verify the requested object_path belongs to this context.
		# Attachments may store the path under "canvas_minio_path" or legacy "object_path".
		attachment_paths = {
			str(att.get("canvas_minio_path") or att.get("object_path") or "").strip()
			for att in (context.attachments or [])
			if att.get("canvas_minio_path") or att.get("object_path")
		}
		if object_path not in attachment_paths:
			raise HTTPException(
				status_code=status.HTTP_404_NOT_FOUND,
				detail="Attachment not found in this context",
			)
		bucket = settings.minio_bucket_name or "canvas-bucket"
		minio_client = _get_canvas_minio_client()
		presigned_url = await run_in_threadpool(
			minio_client.generate_presigned_url,
			bucket,
			object_path,
			3600,
		)
		return {"presigned_url": presigned_url, "object_name": object_path}
	except HTTPException:
		raise
	except NotFoundError as e:
		raise HTTPException(
			status_code=status.HTTP_404_NOT_FOUND,
			detail=_humanize_error_detail(e.message if hasattr(e, "message") else "Not found"),
		) from e
	except Exception as e:
		logger.error("Unexpected error generating context attachment URL: %s", e, exc_info=True)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail="Failed to generate download URL",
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
    accept_language_header: str | None = Header(default=None, alias="Accept-Language"),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Update project context with mixed file handling (existing + new + replacement)."""

    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)
        project_uuid = _parse_uuid_form(project_id, "project_id")
        existing_context = get_project_context(
            tenant_id=tenant_id,
            project_id=project_uuid,
            context_id=context_id,
        )

        if context_title is not None and not context_title.strip():
            raise ValidationError("context_title cannot be empty if provided")
        if context_description is not None and not context_description.strip():
            raise ValidationError("context_description cannot be empty if provided")

        documents_data = _parse_document_list_json(document_list)
        try:
            validate_file_count(len(documents_data))
        except ValueError as e:
            raise ValidationError(str(e)) from e

        # Read uploaded files (optional)
        file_contents: list[tuple[str, bytes]] = []
        if files:
            try:
                validate_file_count(len(files))
            except ValueError as e:
                raise ValidationError(str(e)) from e

            for upload_file in files:
                file_name = (upload_file.filename or "").strip()
                if not file_name:
                    raise ValidationError("Uploaded files must include a valid filename")

                content_type = upload_file.content_type or "application/octet-stream"
                validation_content_type = resolve_content_type_for_validation(
                    file_name,
                    content_type,
                )

                try:
                    validate_file_type_allowed(file_name, content_type)
                    data = await read_upload_file_bytes(upload_file)
                except ValueError as e:
                    raise ValidationError(str(e)) from e

                validate_file_content(data, validation_content_type)
                file_contents.append((file_name, data))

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

        accept_language = resolve_language(parse_accept_language(accept_language_header))

        # Guardrails check — scan context title and description for injection
        text_fields = " | ".join(
            filter(None, [
                (context_title or "").strip(),
                (context_description or "").strip(),
            ])
        )
        if text_fields:
            text_decision = await guardrails_check_prompt(
                message=text_fields,
                chat_id=str(project_uuid),
                workflow_context=f"project_id={project_uuid}",
                accept_language=accept_language,
            )
            if text_decision.block:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "policy_reject",
                        "message": text_decision.message or "Context text was blocked by policy.",
                        "reason": text_decision.reason,
                    },
                )

        # Guardrails check — scan newly uploaded files before ingestion
        if file_contents:
            batch_decision = await guardrails_check_documents_batch(
                documents=[
                    {"file_name": fn, "file_bytes": fb, "declared_type": ""}
                    for fn, fb in file_contents
                ],
                chat_id=str(project_uuid),
                workflow_context=f"project_id={project_uuid}",
                accept_language=accept_language,
            )
            if batch_decision.requires_user_confirmation:
                first_soft = batch_decision.soft_blocked_documents[0] if batch_decision.soft_blocked_documents else None
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "batch_confidential_required",
                        "message": first_soft.confirmation_message if first_soft else batch_decision.message,
                        "reason": first_soft.reason if first_soft else None,
                        "soft_blocked_files": [d.file_name for d in batch_decision.soft_blocked_documents],
                        "hard_blocked_files": [d.file_name for d in batch_decision.hard_blocked_documents],
                    },
                )
            if not batch_decision.request_allowed:
                hard = batch_decision.hard_blocked_documents
                blocked_names = [d.file_name for d in hard]
                reason = hard[0].reason if hard else None
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "policy_reject",
                        "message": f"The following file(s) were blocked by policy: {', '.join(blocked_names)}",
                        "blocked_files": blocked_names,
                        "reason": reason,
                    },
                )

        existing_title = str(existing_context.context_title or "").strip()
        existing_description = str(existing_context.context_description or "").strip()
        existing_attachments_by_id = _normalize_context_attachments(existing_context.attachments)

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

        resolved_title = context_title.strip() if context_title is not None else existing_title
        resolved_description = (
            context_description.strip() if context_description is not None else existing_description
        )

        if context_title is not None and resolved_title != existing_title:
            _emit_context_audit(
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_uuid,
                context_id=context_id,
                event_type="project.context.updated",
				message=f"Context name updated to {resolved_title}.",
                extra={
                    "field": "context_title",
                    "previous_value": existing_title,
                    "new_value": resolved_title,
                },
            )

        if context_description is not None and resolved_description != existing_description:
            _emit_context_audit(
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_uuid,
                context_id=context_id,
                event_type="project.context.updated",
				message=f"Context description updated to {resolved_description}.",
                extra={
                    "field": "context_description",
                    "previous_value": existing_description,
                    "new_value": resolved_description,
                },
            )

        uploaded_filename_set = set(uploaded_filenames)
        incoming_doc_ids = {
            str(doc.get("document_id") or "").strip()
            for doc in documents_data
            if str(doc.get("document_id") or "").strip()
        }

        for doc in documents_data:
            filename = str(doc.get("filename") or "").strip()
            if not filename:
                continue

            doc_id = str(doc.get("document_id") or "").strip()
            status_text = str(doc.get("status") or "").strip().lower()
            was_uploaded = filename in uploaded_filename_set

            if not doc_id and was_uploaded:
                _emit_context_audit(
                    tenant_id=tenant_id,
                    user_id=str(user_id),
                    project_id=project_uuid,
                    context_id=context_id,
                    event_type="project.context.document.uploaded",
					message=f"{filename} uploaded.",
                    extra={"filename": filename},
                )

            if doc_id and was_uploaded:
                _emit_context_audit(
                    tenant_id=tenant_id,
                    user_id=str(user_id),
                    project_id=project_uuid,
                    context_id=context_id,
                    event_type="project.context.document.replaced",
					message=f"{filename} updated with a new version.",
                    extra={"filename": filename, "document_id": doc_id},
                )

            if status_text in {"disabled", "disable", "inactive"}:
                _emit_context_audit(
                    tenant_id=tenant_id,
                    user_id=str(user_id),
                    project_id=project_uuid,
                    context_id=context_id,
                    event_type="project.context.document.disabled",
					message=f"{filename} disabled.",
                    extra={"filename": filename, "document_id": doc_id},
                )

        for old_doc_id, old_doc in existing_attachments_by_id.items():
            if old_doc_id in incoming_doc_ids:
                continue
            old_filename = str(old_doc.get("filename") or "").strip()
            if not old_filename:
                continue
            _emit_context_audit(
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_uuid,
                context_id=context_id,
                event_type="project.context.document.removed",
				message=f"{old_filename} removed.",
                extra={"filename": old_filename, "document_id": old_doc_id},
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
			detail=_humanize_error_detail(
				e.message if hasattr(e, "message") else str(e)
			)
        ) from e

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
			detail="Project context not found."
        ) from e

    except HTTPException:
        raise

    except Exception as e:
        logger.error("Unexpected error in edit context: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update project contexts",
        ) from e
