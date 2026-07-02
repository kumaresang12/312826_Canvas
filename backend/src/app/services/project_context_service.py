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
import time

from app.api.exceptions import NotFoundError, ValidationError
from app.helpers.conversation_helpers import (
	_strip_project_context_comment,
	_strip_chat_context_comment,
	_strip_ih_state_comments,
)
from app.core.config import settings
from app.core.security import exchange_token_for_audience
from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory, Project, ProjectContext
from app.utils.minio_client import MinioClient

logger = logging.getLogger(__name__)

EM_POLL_START_DELAY = 5
EM_POLL_ATTEMPTS = 6
EM_POLL_INTERVAL = 5
EM_WAIT_AFTER_404 = 3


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


CHAT_HISTORY_CONTEXT_STATUS = "chat_history_boundary"

_TEXT_EXTENSIONS = {
	".md", ".txt", ".py", ".js", ".ts", ".jsx", ".tsx",
	".json", ".xml", ".html", ".css", ".csv", ".yaml", ".yml",
	".sh", ".sql", ".rst", ".toml", ".cfg", ".ini", ".tf",
}


def _llm_generate_context_metadata(messages: list) -> tuple[str, str]:
	try:
		proxy_url = (settings.llm_proxy_url or "").rstrip("/")
		model = (settings.llm_model_name or "").strip()
		if not proxy_url or not model:
			return "", ""

		lines: list[str] = []
		for msg in messages[-15:]:
			role = str(msg.role or "").upper() or "USER"
			content = str(msg.content or "").strip()
			if not content:
				continue
			lines.append(f"{role}: {content[:400]}")

		if not lines:
			return "", ""

		conversation_text = "\n".join(lines)
		prompt = (
			"Analyse the conversation below and respond in EXACTLY this format "
			"(no extra text):\n"
			"TITLE: <5-8 word title capturing the main topic>\n"
			"DESCRIPTION: <1-2 sentence summary of what was discussed and its purpose>\n\n"
			f"CONVERSATION:\n{conversation_text}"
		)

		headers: dict[str, str] = {"Content-Type": "application/json"}
		api_key = (settings.llm_proxy_api_key or "").strip()
		if api_key:
			headers["Authorization"] = f"Bearer {api_key}"

		resp = requests.post(
			f"{proxy_url}/chat/completions",
			json={
				"model": model,
				"messages": [
					{
						"role": "system",
						"content": "You create concise labels for business conversations. Reply only in the exact format requested.",
					},
					{"role": "user", "content": prompt},
				],
				"stream": False,
				"max_tokens": 100,
			},
			headers=headers,
			timeout=15,
		)
		resp.raise_for_status()

		content = (
			resp.json()
			.get("choices", [{}])[0]
			.get("message", {})
			.get("content", "")
			.strip()
		)

		title = ""
		description = ""
		for line in content.splitlines():
			if line.startswith("TITLE:"):
				title = line[6:].strip()
			elif line.startswith("DESCRIPTION:"):
				description = line[12:].strip()

		return title, description
	except Exception:
		logger.debug("_llm_generate_context_metadata failed, using fallback", exc_info=True)
		return "", ""


def _try_download_text_content(
	minio_client: MinioClient,
	bucket: str,
	object_path: str,
) -> str | None:
	ext = os.path.splitext(object_path.split("/")[-1])[1].lower()
	if ext not in _TEXT_EXTENSIONS:
		return None
	try:
		data = minio_client.download_bytes(bucket, object_path)
		return data.decode("utf-8", errors="replace")
	except Exception:
		logger.debug(
			"Could not download file for context embedding: %s/%s",
			bucket,
			object_path,
			exc_info=True,
		)
		return None


def _extract_presigned_urls_from_em_documents(documents: list[dict]) -> list[str]:
	"""Extract presigned URLs from EM document records in response order."""
	presigned_urls: list[str] = []
	for idx, document in enumerate(documents):
		if not isinstance(document, dict):
			raise ValidationError(f"EM response documents[{idx}] must be an object")

		info = document.get("presigned_url_info")
		if not isinstance(info, dict):
			continue

		url = str(info.get("presigned_url") or "").strip()
		if url:
			presigned_urls.append(url)

	return presigned_urls


def _get_project_for_tenant(session: Session, tenant_id: str, project_id: UUID) -> Project:
	statement = select(Project).where(
		Project.project_id == project_id,
		Project.tenant_id == tenant_id,
	)
	project = session.exec(statement).first()
	if project is None:
		raise NotFoundError("Project not found", resource="project")
	return project
def _get_chat_session_for_tenant(session: Session, tenant_id: str, chat_id: UUID) -> ChatSession:
	statement = select(ChatSession).where(
		ChatSession.chat_id == chat_id,
		ChatSession.tenant_id == tenant_id,
		ChatSession.is_deleted.is_(False),
	)
	chat_session = session.exec(statement).first()
	if chat_session is None:
		raise NotFoundError("Chat session not found", resource="chat_session")
	return chat_session


def _render_chat_history_markdown(
	messages: list,
	title: str,
	chat_id: UUID,
	boundary_message_id: UUID,
	file_contents: dict[str, str] | None = None,
) -> str:
	lines: list[str] = []
	for message in messages:
		role = str(message.role or "assistant").strip().upper() or "ASSISTANT"
		if role == "SYSTEM":
			continue
		timestamp = (
			message.created_at.isoformat(timespec="seconds") if message.created_at else ""
		)
		raw_content = str(message.content or "")
		raw_content = _strip_project_context_comment(raw_content)
		raw_content = _strip_chat_context_comment(raw_content)
		raw_content = _strip_ih_state_comments(raw_content)
		content = raw_content.strip()
		if not content:
			continue
		lines.append(f"**[{timestamp}] {role}**")
		lines.append("")
		lines.append(content)
		if message.document_path:
			filename = message.document_path.split("/")[-1]
			label = "Generated file" if role == "ASSISTANT" else "Attached file"
			text_content = (file_contents or {}).get(message.document_path)
			lines.append("")
			lines.append(f"**{label}:** `{filename}`")
			if text_content is not None:
				ext = filename.rsplit(".", 1)[-1] if "." in filename else "txt"
				lines.append("")
				lines.append(f"```{ext}")
				lines.append(text_content.strip())
				lines.append("```")
		lines.append("")
		lines.append("---")
		lines.append("")
	if not lines:
		raise ValidationError("No chat content available up to the selected message")
	return "\n".join(lines).strip()


def generate_chat_history_transcript(
	*,
	tenant_id: str,
	project_id: UUID,
	chat_id: UUID,
	boundary_message_id: UUID,
	context_title: str | None = None,
) -> tuple[str, bytes, str, str, str]:
	"""Generate a conversation transcript .txt file from DB messages up to boundary_message_id.

	Returns (filename, file_bytes, content_type, resolved_title, resolved_description).
	"""
	with Session(engine) as session:
		project = _get_project_for_tenant(session, tenant_id, project_id)
		chat_session = _get_chat_session_for_tenant(session, tenant_id, chat_id)

		if chat_session.project_id != project_id:
			raise ValidationError("chat session is not linked to the provided project")

		boundary_stmt = select(ConversationHistory).where(
			ConversationHistory.message_id == boundary_message_id,
			ConversationHistory.chat_id == chat_id,
			ConversationHistory.tenant_id == tenant_id,
			ConversationHistory.is_deleted.is_(False),
		)
		boundary_message = session.exec(boundary_stmt).first()
		if boundary_message is None:
			raise NotFoundError("Boundary message not found", resource="conversation_history")

		messages_stmt = (
			select(ConversationHistory)
			.where(
				ConversationHistory.chat_id == chat_id,
				ConversationHistory.tenant_id == tenant_id,
				ConversationHistory.is_deleted.is_(False),
				ConversationHistory.created_at <= boundary_message.created_at,
			)
			.order_by(ConversationHistory.created_at.asc())
		)
		messages = list(session.exec(messages_stmt).all())
		if not messages:
			raise ValidationError("No chat messages found for the selected boundary")

		llm_title, llm_description = _llm_generate_context_metadata(messages)
		resolved_title = llm_title or (context_title or "").strip() or "Chat History Context"
		resolved_description = llm_description or f"Chat history context containing {len(messages)} message(s)."

		minio_client = _get_canvas_minio_client()
		default_bucket = settings.minio_bucket_name or "canvas-bucket"
		file_contents: dict[str, str] = {}
		for msg in messages:
			if msg.document_path:
				bucket = (msg.minio_bucket_name or "").strip() or default_bucket
				text = _try_download_text_content(minio_client, bucket, msg.document_path)
				if text is not None:
					file_contents[msg.document_path] = text

		generated_md = _render_chat_history_markdown(
			messages, resolved_title, chat_id, boundary_message_id, file_contents
		)
		filename = f"{resolved_title.replace(' ', '_')}.md"
		file_bytes = generated_md.encode("utf-8")
		return filename, file_bytes, "text/markdown", resolved_title, resolved_description


def _extract_chat_history_boundary_metadata(context: ProjectContext) -> dict:
	attachments = context.attachments or []
	if not isinstance(attachments, list) or not attachments:
		return {}
	first_attachment = attachments[0]
	return first_attachment if isinstance(first_attachment, dict) else {}


def _is_chat_history_boundary_context(context: ProjectContext, chat_id: UUID) -> bool:
	status = str(context.status or "").strip().lower()
	if status not in {CHAT_HISTORY_CONTEXT_STATUS, "active"}:
		return False
	metadata = _extract_chat_history_boundary_metadata(context)
	if str(metadata.get("chat_id") or "").strip() != str(chat_id):
		return False
	if status == "active" and not metadata.get("canvas_markdown"):
		return False
	return True


def _remove_project_context_and_unlink(
	session: Session,
	project: Project,
	context: ProjectContext,
	*,
	hard_delete: bool,
) -> None:
	"""Delete a ProjectContext record and remove it from project.context list."""
	context_id_str = str(context.context_id)
	if hard_delete:
		# Best-effort cleanup of Canvas MinIO copies to avoid orphaned objects.
		if settings.minio_bucket_name and context.attachments:
			try:
				minio_client = _get_canvas_minio_client()
				for attachment in context.attachments:
					if not isinstance(attachment, dict):
						continue
					object_path = str(
						attachment.get("canvas_minio_path")
						or attachment.get("object_path")
						or ""
					).strip()
					if not object_path:
						continue
					try:
						minio_client.delete_object(settings.minio_bucket_name, object_path)
					except Exception:
						logger.warning(
							"Failed to delete context file from MinIO | path=%s",
							object_path,
							exc_info=True,
						)
			except Exception:
				logger.warning(
					"Could not initialise MinIO client for context file cleanup",
					exc_info=True,
				)
		session.delete(context)
	else:
		context.status = "deleted"
		context.updated_at = datetime.now(timezone.utc)
		session.add(context)

	existing_ids = list(project.context or [])
	if context_id_str in existing_ids:
		existing_ids.remove(context_id_str)
		project.context = existing_ids
		project.updated_at = datetime.now(timezone.utc)
		session.add(project)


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
		
		# Skip EM when EM_API_URL is not configured (local dev)
		em_disabled = not os.getenv("EM_API_URL", "").strip()
		if em_disabled:
			logger.info("EM_API_URL not set - skipping EM ingestion, storing files in Canvas MinIO only")
			ingestion_id = f"local-{uuid4()}"
			documents = []
			presigned_urls = []
		else:
			# Exchange token for EM audience
			try:
				em_token = exchange_token_for_audience(
					access_token,
					"EM",
					x_api_key=x_api_key,
				)
			except HTTPException as e:
				logger.error("Failed to exchange token for EM audience: %s", e.detail)
				raise ValidationError("Failed to create contexts") from e
			except Exception as e:
				logger.error("Failed to exchange token for EM audience: %s", e, exc_info=True)
				raise ValidationError("Failed to create contexts") from e

		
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

			form_data = {}
			if em_project_id:
				form_data["source_id"] = em_project_id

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
						"source_id": em_project_id,
					}
				),
			)

			try:
				response = requests.post(
					ingestions_endpoint,
					files=files_form,
					data=form_data,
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
				raise ValidationError("Failed to create contexts") from e
		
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
			if not isinstance(documents, list):
				raise ValidationError("Enterprise Memory response documents must be an array")
			presigned_urls = _extract_presigned_urls_from_em_documents(documents)
		
			logger.info(
				"EM ingestion accepted | ingestion_id=%s | document_count=%d",
				ingestion_id,
				len(documents),
			)
			logger.info(
				"EM ingestion presigned URL count=%d",
				len(presigned_urls),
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
			context_presigned_urls: list[str] = []
			
			for doc_idx in doc_indices:
				if em_disabled:
					# No EM documents — build attachment record from local upload info only
					filename = all_files[doc_idx][0] if doc_idx < len(all_files) else ""
					context_attachments.append({
						"em_document_id": None,
						"em_minio_path": None,
						"canvas_filename": filename,
						"canvas_minio_path": canvas_minio_paths.get(doc_idx),
						"status": "local",
					})
				elif doc_idx < len(documents):
					doc = documents[doc_idx]
					if not isinstance(doc, dict):
						raise ValidationError(f"EM response documents[{doc_idx}] must be an object")
					presigned_url_info = doc.get("presigned_url_info")
					presigned_url = ""
					if isinstance(presigned_url_info, dict):
						presigned_url = str(presigned_url_info.get("presigned_url") or "").strip()
					if presigned_url:
						context_presigned_urls.append(presigned_url)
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
				presigned_urls=context_presigned_urls,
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
						"presigned_urls_count": len(context_presigned_urls),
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
		
		# After commit, poll EM status (synchronously) to get final ingestion state
		try:
			from app.utils.em_poller import wait_for_ingestion_ready_sync

			final_em_status = wait_for_ingestion_ready_sync(
				ingestion_id=ingestion_id,
				em_api_url=em_api_url,
				em_tenant_id=em_tenant_id,
				em_access_token=em_token,
				start_delay=EM_POLL_START_DELAY,
				attempts=EM_POLL_ATTEMPTS,
				interval=EM_POLL_INTERVAL,
			)
			logger.info("Final EM status for ingestion %s: %s", ingestion_id, final_em_status)
		except Exception:
			logger.debug("Error while polling EM status for ingestion %s", ingestion_id, exc_info=True)

		return project_id, ingestion_id


def clear_existing_chat_history_boundary(
	*,
	tenant_id: str,
	project_id: UUID,
	chat_id: UUID,
) -> None:
	"""Remove any existing chat-history boundary context for this project/chat pair.

	Called before creating a new boundary so only one active boundary exists per chat.
	"""
	with Session(engine) as session:
		project = _get_project_for_tenant(session, tenant_id, project_id)
		existing_stmt = select(ProjectContext).where(ProjectContext.project_id == project_id)
		for existing in list(session.exec(existing_stmt).all()):
			if _is_chat_history_boundary_context(existing, chat_id):
				_remove_project_context_and_unlink(session, project, existing, hard_delete=True)
		session.commit()


def patch_context_chat_boundary_metadata(
	*,
	tenant_id: str,
	project_id: UUID,
	ingestion_id: str,
	chat_id: UUID,
	boundary_message_id: UUID,
) -> UUID:
	"""After create_batch_contexts_with_files, stamp the new ProjectContext with
	chat_session_id and boundary_message_id so toggle/remove and boundary-check work.

	Returns the context_id of the patched record.
	"""
	with Session(engine) as session:
		stmt = (
			select(ProjectContext)
			.where(
				ProjectContext.project_id == project_id,
				ProjectContext.ingestion_id == ingestion_id,
			)
			.order_by(ProjectContext.created_at.desc())
		)
		context = session.exec(stmt).first()
		if context is None:
			raise NotFoundError("Context record not found after ingestion", resource="project_context")

		context.chat_session_id = chat_id
		context.boundary_message_id = str(boundary_message_id)

		attachments = list(context.attachments or [])
		if attachments and isinstance(attachments[0], dict):
			attachments[0] = {
				**attachments[0],
				"chat_id": str(chat_id),
				"boundary_message_id": str(boundary_message_id),
				"canvas_markdown": True,
			}
			context.attachments = attachments

		context.updated_at = datetime.now(timezone.utc)
		session.add(context)
		session.commit()
		return context.context_id


def get_chat_history_boundary(
	*,
	tenant_id: str,
	project_id: UUID,
	chat_id: UUID,
) -> dict | None:
	"""Return the persisted chat-history boundary for a project/chat pair.

	Returns a dict with boundary_message_id if a boundary exists, or None when none has been saved.
	"""
	with Session(engine) as session:
		_get_project_for_tenant(session, tenant_id, project_id)
		contexts_stmt = select(ProjectContext).where(ProjectContext.project_id == project_id)
		for context in session.exec(contexts_stmt).all():
			if _is_chat_history_boundary_context(context, chat_id):
				metadata = _extract_chat_history_boundary_metadata(context)
				boundary_message_id = str(metadata.get("boundary_message_id") or "").strip()
				if boundary_message_id:
					return {
						"boundary_message_id": boundary_message_id,
						"context_id": str(context.context_id),
					}
	return None


def remove_chat_history_from_project_context(
	*,
	tenant_id: str,
	project_id: UUID,
	chat_id: UUID,
	hard_delete: bool = True,
) -> dict:
	"""Remove active chat-history context boundary for a project chat session."""
	with Session(engine) as session:
		project = _get_project_for_tenant(session, tenant_id, project_id)
		contexts_stmt = select(ProjectContext).where(ProjectContext.project_id == project_id)
		contexts = list(session.exec(contexts_stmt).all())
		target_context: ProjectContext | None = None
		for context in contexts:
			if _is_chat_history_boundary_context(context, chat_id):
				target_context = context
				break

		if target_context is None:
			raise NotFoundError("No active chat history context found", resource="project_context")

		context_id = target_context.context_id
		_remove_project_context_and_unlink(
			session,
			project,
			target_context,
			hard_delete=hard_delete,
		)
		session.commit()

		return {
			"success": True,
			"context_id": str(context_id),
			"project_id": str(project_id),
			"chat_id": str(chat_id),
			"removed_at": datetime.now(timezone.utc).isoformat(),
		}


def delete_project_context(
	*,
	tenant_id: str,
	project_id: UUID,
	context_id: UUID,
) -> dict:
	"""Delete a project context by context_id."""
	with Session(engine) as session:
		project = _get_project_for_tenant(session, tenant_id, project_id)
		context = session.exec(
			select(ProjectContext).where(
				ProjectContext.context_id == context_id,
				ProjectContext.project_id == project_id,
			)
		).first()
		if context is None:
			raise NotFoundError("Context not found", resource="project_context")

		_remove_project_context_and_unlink(session, project, context, hard_delete=True)
		session.commit()

		return {
			"success": True,
			"context_id": str(context_id),
			"project_id": str(project_id),
			"chat_session_id": str(context.chat_session_id) if context.chat_session_id else None,
			"removed_at": datetime.now(timezone.utc).isoformat(),
		}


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
    """Update an existing project context with mixed file handling (existing + new)."""

    # Safety check
    if not isinstance(document_list, list) or not document_list:
        raise ValidationError("document_list cannot be a non-empty array")

    if not document_list:
        raise ValidationError("document_list cannot be empty")


    uploaded_files = files_by_context.get(0, [])
    uploaded_file_map = {
        filename.strip(): content for filename, content in uploaded_files
    }

    logger.debug("Uploaded files received for context update: %s", [f[0] for f in uploaded_files])

    # Filename validation
    document_filenames = {
        str(doc.get("filename") or "").strip()
        for doc in document_list
    }

    uploaded_filenames = set(uploaded_file_map.keys())

    # Extra files uploaded not present in document_list
    extra_files = uploaded_filenames - document_filenames
    if extra_files:
        raise ValidationError(
            f"Uploaded file(s) not present in document_list: {list(extra_files)}"
        )

    # Missing uploads for NEW documents
    for doc in document_list:
        filename = str(doc.get("filename") or "").strip()
        document_id = doc.get("document_id")

        if not document_id and filename not in uploaded_file_map:
            raise ValidationError(
                f"File '{filename}' must be uploaded for new document"
            )

    # MinIO init
    minio_client = _get_canvas_minio_client()

    bucket = settings.minio_bucket_name or "canvas-bucket"

    with Session(engine) as session:
        project = _get_project_for_tenant(session, tenant_id, project_id)

        statement = select(ProjectContext).where(
            ProjectContext.project_id == project_id,
            ProjectContext.context_id == context_id,
        )
        context = session.exec(statement).first()

        if context is None:
            raise NotFoundError("Project context not found", resource="project_context")

        # Hard delete removed files from MinIO and DB before processing new ones
        existing_attachments = context.attachments or []

        incoming_document_ids = {
            str(doc.get("document_id")).strip()
            for doc in document_list
            if doc.get("document_id")
        }

        attachments_to_delete = []

        for att in existing_attachments:
            att_doc_id = str(att.get("em_document_id") or "").strip()

            if att_doc_id and att_doc_id not in incoming_document_ids:
                attachments_to_delete.append(att)

        # Delete from MinIO
        for att in attachments_to_delete:
            minio_path = att.get("canvas_minio_path")

            if minio_path:
                try:
                    minio_client.delete_object(bucket, minio_path)
                except Exception as e:
                    print(f"MinIO DELETE ERROR for {minio_path}: {str(e)}")
                    raise

        # Remove from DB before further processing
        remaining_attachments = [
            att for att in existing_attachments
            if att not in attachments_to_delete
        ]

        context.attachments = remaining_attachments

        # Resolve title/description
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
        ingestion_id = str(context.ingestion_id or project.ingestion_id or "").strip()

        # Prepare files
        final_files: list[tuple[str, bytes]] = []
        sanitized_document_list: list[dict] = []
        new_minio_uploads: list[tuple[str, str]] = []

        for idx, document in enumerate(document_list):
            filename = str(document.get("filename") or "").strip()
            document_id = document.get("document_id")

            # EXISTING FILE
            if document_id:
                matched = next(
                    (
                        a for a in context.attachments
                        if a.get("canvas_filename") == filename
                    ),
                    None,
                )

                if not matched:
                    raise ValidationError(f"File '{filename}' not found in attachments")

                # Only re-ingest to EM when the user is uploading a replacement file.
                # Unchanged existing files are kept in context.attachments as-is and
                # do NOT need an EM round-trip; re-sending them causes EM to return
                # incomplete document fields for certain file types (e.g. chat history
                # boundary transcripts), triggering a validation error.
                if filename in uploaded_file_map:
                    file_bytes = uploaded_file_map[filename]

                    try:
                        object_path = matched.get("canvas_minio_path")
                        minio_client.upload_stream(bucket, object_path, file_bytes)
                    except Exception as e:
                        logger.error("MinIO replace failed for '%s': %s", filename, e, exc_info=True)
                        raise

                    final_files.append((filename, file_bytes))

                    sanitized_document_list.append({
                        "filename": filename,
                        "document_id": str(document_id),
                    })
                # else: existing unchanged file — skip EM re-ingestion

            # NEW FILE
            else:

                file_bytes = uploaded_file_map[filename]

                try:
                    object_path = _build_context_attachment_path(
                        tenant_id,
                        project_id,
                        filename,
                    )
                    minio_client.upload_stream(bucket, object_path, file_bytes)
                    new_minio_uploads.append((filename, object_path))
                except Exception as e:
                    logger.error("MinIO upload failed for '%s': %s", filename, e, exc_info=True)
                    raise

                final_files.append((filename, file_bytes))

                sanitized_document_list.append({
                    "filename": filename
                })

        # If no files need to be sent to EM, skip the round-trip and apply status changes directly.
        if not final_files:
            requested_status_by_filename: dict[str, str] = {}
            for doc in document_list:
                fname = str(doc.get("filename") or "").strip()
                if not fname:
                    continue
                status_text = str(doc.get("status") or "active").strip().lower() or "active"
                requested_status_by_filename[fname] = (
                    "inactive" if status_text in {"disable", "disabled", "inactive"} else "active"
                )

            retained_attachments = []
            for att in (context.attachments or []):
                att_copy = dict(att)
                fname = str(att_copy.get("canvas_filename") or "").strip()
                if fname and fname in requested_status_by_filename:
                    att_copy["status"] = requested_status_by_filename[fname]
                retained_attachments.append(att_copy)

            all_inactive = bool(retained_attachments) and all(
                str(a.get("status") or "").strip().lower() == "inactive"
                for a in retained_attachments
            )

            now = datetime.now(timezone.utc)
            context.context_title = resolved_context_title
            context.context_description = resolved_context_description
            # Preserve special statuses (e.g. chat_history_boundary) — only switch
            # to active/inactive for regular contexts.
            if context.status != CHAT_HISTORY_CONTEXT_STATUS:
                context.status = "inactive" if all_inactive else "active"
            context.attachments = retained_attachments
            context.updated_at = now
            project.updated_at = now
            session.add(context)
            session.add(project)
            session.commit()

            document_ids = [
                str(a.get("em_document_id"))
                for a in retained_attachments
                if a.get("em_document_id")
            ]
            return {
                "ingestion_id": None,
                "document_ids": document_ids,
                "em_response": {},
            }

        # Token Exchange
        em_token = exchange_token_for_audience(
            access_token, "EM", x_api_key=x_api_key
        )

        em_api_url = os.getenv("EM_API_URL", "").rstrip("/")
        em_tenant_id = os.getenv("EM_TENANT_ID", "").strip()

        endpoint = f"{em_api_url}/v1/ingestions"

        headers = {
            "Authorization": f"Bearer {em_token}",
            "Tenant-ID": em_tenant_id,
            "Classification-Context": "sop",
            "Language": "en",
        }

        if x_api_key:
            headers["x-api-key"] = x_api_key

        files_form = [
            ("files", (filename, file_bytes))
            for filename, file_bytes in final_files
        ]

        payload = {
            "source_id": em_project_id,
            "ingestion_id": ingestion_id,
            "document_list": json.dumps(sanitized_document_list),
        }

        logger.info(
            "Final EM context update request | files=%s | payload=%s",
            [f[1][0] for f in files_form],
            payload,
        )

        # EM API CALL
        try:
            response = requests.post(
                endpoint,
                files=files_form,
                data=payload,
                headers=headers,
                timeout=60,
            )

            response.raise_for_status()

        except Exception as e:
            logger.error("EM API error during context update: %s", e, exc_info=True)
            raise ValidationError("Failed to update project context") from e

        em_response = response.json()
        documents = em_response.get("documents", [])
        updated_attachments = _build_attachments_from_em_documents(
            documents, em_response.get("source_id")
        )

        requested_status_by_filename: dict[str, str] = {}
        for doc in document_list:
            fname = str(doc.get("filename") or "").strip()
            if not fname:
                continue
            status_text = str(doc.get("status") or "active").strip().lower() or "active"
            requested_status_by_filename[fname] = (
                "inactive" if status_text in {"disable", "disabled", "inactive"} else "active"
            )

        # Merge MinIO paths and apply requested status to EM-updated attachments
        em_updated_filenames: set[str] = set()
        for attachment in updated_attachments:
            filename = attachment.get("canvas_filename")

            new_match = next(
                (x for x in new_minio_uploads if x[0] == filename),
                None,
            )

            if new_match:
                attachment["canvas_minio_path"] = new_match[1]
            else:
                old = next(
                    (
                        a for a in context.attachments
                        if a.get("canvas_filename") == filename
                    ),
                    None,
                )
                if old:
                    attachment["canvas_minio_path"] = old.get("canvas_minio_path")

            if isinstance(filename, str) and filename.strip():
                attachment["status"] = requested_status_by_filename.get(
                    filename.strip(),
                    str(attachment.get("status") or "active").strip().lower() or "active",
                )
                em_updated_filenames.add(filename.strip())

        # Retain existing attachments that were NOT replaced/added via EM (unchanged
        # files were not re-ingested, so they are missing from updated_attachments).
        retained_existing = []
        for att in (context.attachments or []):
            fname = str(att.get("canvas_filename") or "").strip()
            if fname in em_updated_filenames:
                continue  # superseded by the EM-updated version
            att_copy = dict(att)
            if fname and fname in requested_status_by_filename:
                att_copy["status"] = requested_status_by_filename[fname]
            retained_existing.append(att_copy)

        merged_attachments = retained_existing + updated_attachments

        all_inactive = bool(merged_attachments) and all(
            str(att.get("status") or "").strip().lower() == "inactive"
            for att in merged_attachments
        )

        # DB UPDATE
        now = datetime.now(timezone.utc)

        context.context_title = resolved_context_title
        context.context_description = resolved_context_description
        # Preserve special statuses (e.g. chat_history_boundary) — only switch
        # to active/inactive for regular contexts.
        if context.status != CHAT_HISTORY_CONTEXT_STATUS:
            context.status = "inactive" if all_inactive else "active"
        context.attachments = merged_attachments
        context.presigned_urls = _extract_presigned_urls_from_em_documents(documents)
        context.updated_at = now

        project.updated_at = now

        session.add(context)
        session.add(project)
        session.commit()

        document_ids = [
            str(a.get("em_document_id"))
            for a in merged_attachments
            if a.get("em_document_id")
        ]

        return {
            "ingestion_id": em_response.get("ingestion_id"),
            "document_ids": document_ids,
            "em_response": em_response,
        }
