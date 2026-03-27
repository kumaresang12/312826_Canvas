"""Business logic for project context operations."""

import json
import logging
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from uuid import UUID, uuid4

import requests
from fastapi import HTTPException
from sqlmodel import Session, select

from app.api.exceptions import NotFoundError, ValidationError
from app.core.config import settings
from app.core.security import exchange_token_for_audience
from app.db.engine import engine
from app.db.models import Project, ProjectContext
from app.utils.minio_client import MinioClient

logger = logging.getLogger(__name__)


def _pretty_log(payload: dict) -> str:
	"""Serialize a dictionary in a readable log-friendly format."""
	return json.dumps(payload, indent=2, sort_keys=True, default=str, ensure_ascii=True)


def _get_canvas_minio_client() -> MinioClient:
	"""Build a MinIO client from Canvas settings."""
	return MinioClient(
		endpoint=settings.minio_endpoint,
		access_key=settings.minio_access_key,
		secret_key=settings.minio_secret_key,
		secure=settings.minio_secure,
	)


def _build_context_attachment_path(tenant_id: str, project_id: UUID, filename: str) -> str:
	"""Build a stable and safe object path for context attachments in Canvas MinIO."""
	normalized_filename = filename.replace("\\", "/").split("/")[-1].strip()
	base_name = Path(normalized_filename).name or "unnamed"
	stem = Path(base_name).stem or "file"
	suffix = Path(base_name).suffix

	safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._-") or "file"
	safe_suffix = re.sub(r"[^A-Za-z0-9.]", "", suffix)
	safe_filename = f"{safe_stem}{safe_suffix}" if safe_suffix else safe_stem

	unique_filename = f"{uuid4()}_{safe_filename}"
	return f"{tenant_id}/{project_id}/contexts/{unique_filename}"


def _upload_files_to_canvas_minio(
	tenant_id: str,
	project_id: UUID,
	all_files: list[tuple[str, bytes, str]],
) -> dict[int, str]:
	"""Upload context files to Canvas MinIO and return object path by flattened doc index."""
	if not settings.minio_bucket_name:
		raise ValidationError("minio_bucket_name is not configured")

	minio_client = _get_canvas_minio_client()
	uploaded_paths: dict[int, str] = {}

	for doc_idx, (filename, file_content, content_type) in enumerate(all_files):
		object_path = _build_context_attachment_path(tenant_id, project_id, filename)
		minio_client.upload_stream(
			bucket_name=settings.minio_bucket_name,
			object_name=object_path,
			data=file_content,
			content_type=content_type,
		)
		uploaded_paths[doc_idx] = object_path

	logger.info(
		"Canvas MinIO upload complete | bucket=%s | uploaded_count=%d",
		settings.minio_bucket_name,
		len(uploaded_paths),
	)
	return uploaded_paths


def _build_attachments_from_em_documents(documents: list[dict], source_id: str) -> list[dict]:
	"""Normalize EM documents payload into project_context.attachments records."""
	attachments: list[dict] = []
	for idx, document in enumerate(documents):
		if not isinstance(document, dict):
			raise ValidationError(f"EM response documents[{idx}] must be an object")

		document_id = str(document.get("document_id") or "").strip()
		filename = str(document.get("filename") or "").strip()
		minio_path = str(document.get("minio_path") or "").strip()
		status = str(document.get("status") or "").strip()
		if not document_id or not filename or not minio_path or not status:
			raise ValidationError(
				"EM response document is missing one or more required fields: "
				"document_id, filename, minio_path, status"
			)

		file_size_raw = document.get("file_size")
		file_size = file_size_raw if isinstance(file_size_raw, int) else None

		attachments.append(
			{
				"em_document_id": document_id,
				"em_minio_path": minio_path,
				"canvas_filename": filename,
				"status": status,
				"file_size": file_size,
				"source_id": str(document.get("source_id") or source_id),
				"is_latest": bool(document.get("is_latest", True)),
				"version": document.get("version"),
			}
		)

	return attachments


def _get_project_for_tenant(session: Session, tenant_id: str, project_id: UUID) -> Project:
	statement = select(Project).where(
		Project.project_id == project_id,
		Project.tenant_id == tenant_id,
	)
	project = session.exec(statement).first()
	if project is None:
		raise NotFoundError("Project not found", resource="project")
	return project


def create_project_context(
	tenant_id: str,
	project_id: UUID,
	context_title: str,
	context_description: str | None = None,
	status: str | None = None,
	attachments: list[dict] | None = None,
) -> UUID:
	"""Create a new context for a given project in the tenant."""
	if not context_title or not context_title.strip():
		raise ValidationError("context_title is required")

	with Session(engine) as session:
		project = _get_project_for_tenant(session, tenant_id, project_id)

		now = datetime.now(timezone.utc)
		context = ProjectContext(
			context_id=uuid4(),
			project_id=project_id,
			context_title=context_title.strip(),
			context_description=context_description,
			status=status,
			attachments=attachments or [],
			created_at=now,
			updated_at=now,
		)
		session.add(context)
		project_context_ids = list(project.context or [])
		new_context_id = str(context.context_id)
		if new_context_id not in project_context_ids:
			project_context_ids.append(new_context_id)
		project.context = project_context_ids
		project.updated_at = now
		session.commit()

		return context.context_id


def list_project_contexts(tenant_id: str, project_id: UUID) -> list[ProjectContext]:
	"""Return all contexts for a project scoped by tenant."""
	with Session(engine) as session:
		_get_project_for_tenant(session, tenant_id, project_id)

		statement = select(ProjectContext).where(ProjectContext.project_id == project_id)
		return list(session.exec(statement).all())


def get_project_context(
	tenant_id: str,
	project_id: UUID,
	context_id: UUID,
) -> ProjectContext:
	"""Return one context by project and context ids scoped by tenant."""
	with Session(engine) as session:
		_get_project_for_tenant(session, tenant_id, project_id)

		statement = select(ProjectContext).where(
			ProjectContext.project_id == project_id,
			ProjectContext.context_id == context_id,
		)
		context = session.exec(statement).first()
		if context is None:
			raise NotFoundError("Project context not found", resource="project_context")

		return context


def list_all_project_contexts() -> list[ProjectContext]:
	"""Return all project contexts in the system."""
	with Session(engine) as session:
		statement = select(ProjectContext)
		return list(session.exec(statement).all())


def create_batch_contexts_with_files(
	tenant_id: str,
	project_id: UUID,
	contexts_data: list[dict],
	files_by_context: dict[int, list[tuple[str, bytes, str]]],
	access_token: str,
	x_api_key: Optional[str] = None,
) -> tuple[UUID, str]:
	"""Create multiple project contexts with file uploads to Enterprise Memory.
	
	Args:
		tenant_id: Tenant ID from token
		project_id: Project ID from request
		contexts_data: List of context dicts with 'name' and 'desc' keys
		files_by_context: Dict mapping context index to list of (filename, file_content) tuples
		access_token: Bearer token for EM authentication
		x_api_key: Optional API key for context passing
	
	Returns:
		Tuple of (project_id, ingestion_id) on success
	
	Raises:
		NotFoundError: If project not found
		ValidationError: If EM API call fails or data invalid
	"""
	if not contexts_data:
		raise ValidationError("At least one context is required")
	
	with Session(engine) as session:
		# Fetch and validate project exists
		project = _get_project_for_tenant(session, tenant_id, project_id)
		em_project_id = project.em_project_id
		
		# Prepare all files for upload (flatten across contexts)
		all_files: list[tuple[str, bytes, str]] = []
		context_file_mapping = {}  # Maps context_index to list of document indices
		
		for ctx_idx, ctx_data in enumerate(contexts_data):
			ctx_files = files_by_context.get(ctx_idx, [])
			context_file_mapping[ctx_idx] = []
			for filename, file_content, content_type in ctx_files:
				all_files.append((filename, file_content, content_type))
				context_file_mapping[ctx_idx].append(len(all_files) - 1)
		
		if not all_files:
			raise ValidationError("No files provided for any context")
		
		# Exchange token for EM audience
		try:
			em_token = exchange_token_for_audience(
				access_token,
				"EM",
				x_api_key=x_api_key,
			)
		except HTTPException as e:
			logger.error("Failed to exchange token for EM audience: %s", e.detail)
			detail = e.detail if isinstance(e.detail, (dict, list, str)) else str(e.detail)
			raise ValidationError(
				str(detail),
				details=detail if isinstance(detail, (dict, list)) else None,
			) from e
		except Exception as e:
			logger.error(f"Failed to exchange token for EM audience: {e}")
			raise ValidationError(f"Failed to obtain EM authorization: {str(e)}")
		
		# Get EM configuration
		em_api_url = os.getenv("EM_API_URL", "").rstrip("/")
		em_tenant_id = os.getenv("EM_TENANT_ID", "").strip()
		em_api_key = os.getenv("EM_API_KEY", "").strip()
		
		if not em_api_url:
			logger.error("EM_API_URL not configured")
			raise ValidationError("Enterprise Memory API is not configured")
		
		# Construct EM ingestions endpoint
		ingestions_endpoint = f"{em_api_url}/v1/ingestions"
		
		# Prepare headers for EM ingestions endpoint
		headers = {
			"Authorization": f"Bearer {em_token}",
			"Classification-Context": "sop",
			"Language": "en",
			"Tenant-ID": em_tenant_id,
		}
		effective_api_key = em_api_key or (x_api_key or "").strip()
		if effective_api_key:
			headers["x-api-key"] = effective_api_key
		
		# Prepare multipart form data
		files_form = []
		for filename, file_content, content_type in all_files:
			files_form.append(("files", (filename, file_content, content_type)))
		
		# Log outbound request (with redacted token)
		redacted_headers = dict(headers)
		if "Authorization" in redacted_headers:
			redacted_headers["Authorization"] = "Bearer ***REDACTED***"
		logger.info(
			"EM ingestion request:\n%s",
			_pretty_log(
				{
					"endpoint": ingestions_endpoint,
					"headers": redacted_headers,
					"files": [f[1][0] for f in files_form],
					"contexts_count": len(contexts_data),
				}
			),
		)
		
		try:
			response = requests.post(
				ingestions_endpoint,
				files=files_form,
				headers=headers,
				timeout=60,
			)
			response.raise_for_status()
		except requests.exceptions.RequestException as e:
			error_detail = str(e)
			if hasattr(e, "response") and e.response is not None:
				try:
					error_detail = e.response.json()
				except Exception:
					error_detail = e.response.text
			
			logger.error("EM ingestions failed: %s", error_detail)
			if isinstance(error_detail, dict):
				raise ValidationError(
					str(error_detail.get("detail", "Enterprise Memory ingestion failed")),
					details=error_detail,
				)
			
			raise ValidationError(str(error_detail))
		
		try:
			em_response = response.json()
		except ValueError as e:
			logger.error("Failed to parse EM ingestions response: %s", e)
			raise ValidationError("Invalid response from Enterprise Memory API") from e
		
		logger.info(
			"EM ingestion response:\n%s",
			_pretty_log(
				{
					"ingestion_id": em_response.get("ingestion_id"),
					"ingestion_status": em_response.get("ingestion_status"),
					"tenant_id": em_response.get("tenant_id"),
					"classification_context": em_response.get("classification_context"),
					"total_documents": em_response.get("total_documents"),
					"successful_uploads": em_response.get("successful_uploads"),
					"failed_uploads": em_response.get("failed_uploads"),
					"documents": [
						{
							"document_id": d.get("document_id"),
							"filename": d.get("filename"),
							"status": d.get("status"),
							"minio_path": d.get("minio_path"),
						}
						for d in em_response.get("documents", [])
					],
				}
			),
		)

		ingestion_id = em_response.get("ingestion_id")
		documents = em_response.get("documents", [])
		if not isinstance(ingestion_id, str) or not ingestion_id.strip():
			raise ValidationError("Enterprise Memory ingestion API returned an invalid ingestion_id")
		
		logger.info(
			"EM ingestion accepted | ingestion_id=%s | document_count=%d",
			ingestion_id,
			len(documents),
		)

		canvas_minio_paths = _upload_files_to_canvas_minio(
			tenant_id=tenant_id,
			project_id=project_id,
			all_files=all_files,
		)
		
		# Now create ProjectContext entries and map documents to contexts
		now = datetime.now(timezone.utc)
		created_context_ids: list[str] = []
		
		for ctx_idx, ctx_data in enumerate(contexts_data):
			context_title = ctx_data.get("name", "").strip()
			if not context_title:
				raise ValidationError(f"Context at index {ctx_idx} is missing 'name'")
			
			# Get documents for this context
			doc_indices = context_file_mapping.get(ctx_idx, [])
			context_attachments = []
			
			for doc_idx in doc_indices:
				if doc_idx < len(documents):
					doc = documents[doc_idx]
					context_attachments.append({
						"em_document_id": doc.get("document_id"),
						"em_minio_path": doc.get("minio_path"),
						"canvas_filename": doc.get("filename"),
						"canvas_minio_path": canvas_minio_paths.get(doc_idx),
						"status": doc.get("status"),
					})
			
			# Create ProjectContext entry
			context = ProjectContext(
				context_id=uuid4(),
				project_id=project_id,
				context_title=context_title,
				context_description=ctx_data.get("desc"),
				status="active",
				ingestion_id=ingestion_id,
				attachments=context_attachments,
				created_at=now,
				updated_at=now,
			)
			session.add(context)
			created_context_ids.append(str(context.context_id))
			logger.info(
				"DB update pending (project_context):\n%s",
				_pretty_log(
					{
						"project_id": str(project_id),
						"context_id": str(context.context_id),
						"context_title": context_title,
						"ingestion_id": ingestion_id,
						"attachments_count": len(context_attachments),
					}
				),
			)
		
		# Update project with ingestion_id
		# Append to existing ingestion_id list
		if not project.ingestion_id:
			project.ingestion_id = []
		if ingestion_id not in project.ingestion_id:
			project.ingestion_id.append(ingestion_id)
		existing_context_ids = list(project.context or [])
		for context_id in created_context_ids:
			if context_id not in existing_context_ids:
				existing_context_ids.append(context_id)
		project.context = existing_context_ids
		project.updated_at = now
		logger.info(
			"DB update pending (project):\n%s",
			_pretty_log(
				{
					"project_id": str(project_id),
					"em_project_id": project.em_project_id,
					"ingestion_id": ingestion_id,
					"context_ids_added": created_context_ids,
					"project_context_count": len(project.context or []),
				}
			),
		)
		
		session.commit()
		logger.info(
			"DB commit success:\n%s",
			_pretty_log(
				{
					"project_id": str(project_id),
					"ingestion_id": ingestion_id,
					"contexts_created": len(contexts_data),
					"context_ids_created": created_context_ids,
					"project_ingestion_id_after_commit": project.ingestion_id,
					"project_context_after_commit": project.context,
				}
			),
		)
		
		return project_id, ingestion_id


def update_project_context(
	tenant_id: str,
	context_id: UUID,
	project_id: UUID,
	context_title: str | None,
	context_description: str | None,
	document_list: list[dict],
	files_by_context: dict[int, list[tuple[str, bytes]]],
	access_token: str,
	x_api_key: Optional[str] = None,
) -> dict:
	"""Update an existing project context."""
	if not isinstance(document_list, list) or not document_list:
		raise ValidationError("document_list must be a non-empty array")

	all_files = files_by_context.get(0, [])
	if not all_files:
		raise ValidationError("No files provided for context update")

	if len(all_files) != len(document_list):
		raise ValidationError("The number of uploaded files must match document_list entries")

	sanitized_document_list: list[dict] = []
	for idx, document in enumerate(document_list):
		if not isinstance(document, dict):
			raise ValidationError(f"document_list entry at index {idx} must be an object")

		filename = str(document.get("filename") or "").strip()
		if not filename:
			raise ValidationError(f"document_list entry at index {idx} is missing 'filename'")

		uploaded_filename = str(all_files[idx][0] or "").strip()
		if filename != uploaded_filename:
			raise ValidationError(
				f"Filename mismatch at index {idx}: document_list has '{filename}' but uploaded file is '{uploaded_filename}'"
			)

		sanitized_document = {"filename": filename}
		document_id = document.get("document_id")
		if document_id is not None:
			document_id_str = str(document_id).strip()
			if not document_id_str:
				raise ValidationError(f"document_list entry at index {idx} has invalid 'document_id'")
			sanitized_document["document_id"] = document_id_str

		sanitized_document_list.append(sanitized_document)

	with Session(engine) as session:
		project = _get_project_for_tenant(session, tenant_id, project_id)

		statement = select(ProjectContext).where(
			ProjectContext.project_id == project_id,
			ProjectContext.context_id == context_id,
		)
		context = session.exec(statement).first()
		if context is None:
			raise NotFoundError("Project context not found", resource="project_context")

		if context_title is not None:
			resolved_context_title = context_title.strip()
			if not resolved_context_title:
				raise ValidationError("context_title cannot be empty if provided")
		else:
			resolved_context_title = str(context.context_title or "").strip()

		if not resolved_context_title:
			raise ValidationError("context_title is required")

		if context_description is not None:
			resolved_context_description = context_description.strip()
			if not resolved_context_description:
				raise ValidationError("context_description cannot be empty if provided")
		else:
			resolved_context_description = context.context_description

		em_project_id = str(project.em_project_id or "").strip()
		if not em_project_id:
			raise ValidationError("Project is missing em_project_id required for ingestion update")

		ingestion_id = str(context.ingestion_id or project.ingestion_id or "").strip()
		if not ingestion_id:
			raise ValidationError("Context is missing ingestion_id required for ingestion update")

		try:
			em_token = exchange_token_for_audience(
				access_token,
				"EM",
				x_api_key=x_api_key,
			)
		except HTTPException as e:
			logger.error("Failed to exchange token for EM audience: %s", e.detail)
			detail = e.detail if isinstance(e.detail, (dict, list, str)) else str(e.detail)
			raise ValidationError(
				str(detail),
				details=detail if isinstance(detail, (dict, list)) else None,
			) from e
		except Exception as e:
			logger.error("Failed to exchange token for EM audience: %s", e)
			raise ValidationError(f"Failed to obtain EM authorization: {str(e)}")

		em_api_url = os.getenv("EM_API_URL", "").rstrip("/")
		em_tenant_id = os.getenv("EM_TENANT_ID", "").strip()
		em_api_key = os.getenv("EM_API_KEY", "").strip()

		if not em_api_url:
			logger.error("EM_API_URL not configured")
			raise ValidationError("Enterprise Memory API is not configured")
		if not em_tenant_id:
			logger.error("EM_TENANT_ID not configured")
			raise ValidationError("Enterprise Memory API tenant ID is not configured")

		ingestions_endpoint = f"{em_api_url}/v1/ingestions"
		headers = {
			"Authorization": f"Bearer {em_token}",
			"Classification-Context": "sop",
			"Language": "en",
			"Tenant-ID": em_tenant_id,
		}
		effective_api_key = em_api_key or (x_api_key or "").strip()
		if effective_api_key:
			headers["x-api-key"] = effective_api_key

		files_form = [("files", (filename, file_content)) for filename, file_content in all_files]
		payload = {
			"source_id": em_project_id,
			"ingestion_id": ingestion_id,
			"document_list": json.dumps(sanitized_document_list),
		}

		redacted_headers = dict(headers)
		if "Authorization" in redacted_headers:
			redacted_headers["Authorization"] = "Bearer ***REDACTED***"
		if "x-api-key" in redacted_headers:
			redacted_headers["x-api-key"] = "***REDACTED***"
		logger.info(
			"EM ingestion update request:\n%s",
			_pretty_log(
				{
					"endpoint": ingestions_endpoint,
					"headers": redacted_headers,
					"files": [f[1][0] for f in files_form],
					"payload": {
						"source_id": em_project_id,
						"ingestion_id": ingestion_id,
						"document_list": sanitized_document_list,
					},
				}
			),
		)

		try:
			response = requests.post(
				ingestions_endpoint,
				files=files_form,
				data=payload,
				headers=headers,
				timeout=60,
			)
			response.raise_for_status()
		except requests.exceptions.RequestException as e:
			error_detail = str(e)
			if hasattr(e, "response") and e.response is not None:
				try:
					error_detail = e.response.json()
				except Exception:
					error_detail = e.response.text

			logger.error("EM ingestion update failed: %s", error_detail)
			if isinstance(error_detail, dict):
				raise ValidationError(
					str(error_detail.get("detail", "Enterprise Memory ingestion update failed")),
					details=error_detail,
				)

			raise ValidationError(str(error_detail))

		try:
			em_response = response.json()
		except ValueError as e:
			logger.error("Failed to parse EM ingestions response: %s", e)
			raise ValidationError("Invalid response from Enterprise Memory API") from e

		logger.info(
			"EM ingestion update response:\n%s",
			_pretty_log(
				{
					"ingestion_id": em_response.get("ingestion_id"),
					"source_id": em_response.get("source_id"),
					"ingestion_status": em_response.get("ingestion_status"),
					"total_documents": em_response.get("total_documents"),
					"successful_uploads": em_response.get("successful_uploads"),
					"failed_uploads": em_response.get("failed_uploads"),
					"documents": [
						{
							"document_id": d.get("document_id"),
							"filename": d.get("filename"),
							"status": d.get("status"),
						}
						for d in em_response.get("documents", [])
						if isinstance(d, dict)
					],
				}
			),
		)
		logger.debug("EM ingestion update full response:\n%s", _pretty_log(em_response))

		response_ingestion_id = str(em_response.get("ingestion_id") or "").strip()
		if not response_ingestion_id:
			raise ValidationError("EM response is missing required field 'ingestion_id'")

		response_source_id = str(em_response.get("source_id") or "").strip()
		if not response_source_id:
			raise ValidationError("EM response is missing required field 'source_id'")

		if response_source_id != em_project_id:
			raise ValidationError(
				"EM response source_id does not match project em_project_id"
			)

		documents = em_response.get("documents", [])
		if not isinstance(documents, list) or not documents:
			raise ValidationError("EM response is missing required non-empty field 'documents'")

		updated_attachments = _build_attachments_from_em_documents(documents, response_source_id)

		em_ingestion_id = em_response.get("ingestion_id")
		updated_ingestion_id = ingestion_id
		if isinstance(em_ingestion_id, str) and em_ingestion_id.strip():
			updated_ingestion_id = em_ingestion_id.strip()

		now = datetime.now(timezone.utc)
		context.context_title = resolved_context_title
		context.context_description = resolved_context_description
		context.ingestion_id = updated_ingestion_id
		context.attachments = updated_attachments
		context.updated_at = now

		project_context_ids = list(project.context or [])
		new_context_id = str(context_id)
		if new_context_id not in project_context_ids:
			project_context_ids.append(new_context_id)
		project.context = project_context_ids
		project.ingestion_id = updated_ingestion_id
		project.updated_at = now

		logger.info(
			"DB update pending (project_context edit):\n%s",
			_pretty_log(
				{
					"project_id": str(project_id),
					"context_id": str(context_id),
					"context_title": resolved_context_title,
					"context_description": resolved_context_description,
					"ingestion_id": updated_ingestion_id,
					"attachments_count": len(updated_attachments),

					"project_context_count_after_update": len(project.context or []),
				}
			),
		)

		session.add(context)
		session.add(project)
		session.commit()

		document_ids = [
			str(attachment.get("em_document_id"))
			for attachment in updated_attachments
			if attachment.get("em_document_id")
		]
		return {
			"ingestion_id": updated_ingestion_id,
			"document_ids": document_ids,
			"em_response": em_response,
		}
