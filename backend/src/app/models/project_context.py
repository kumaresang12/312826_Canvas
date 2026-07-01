"""Pydantic models for Project Context endpoints."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ProjectContextCreateRequest(BaseModel):
	"""Request body for creating a project context."""

	project_id: UUID
	context_title: str
	context_description: Optional[str] = None
	status: Optional[str] = None
	attachments: list[dict] = Field(default_factory=list)


class ProjectContextCreateResponse(BaseModel):
	"""Response body for created project context."""

	context_id: UUID


class ProjectContextResponse(BaseModel):
	"""Response body for project context entity."""

	model_config = ConfigDict(from_attributes=True)

	context_id: UUID
	project_id: UUID
	context_title: str
	context_description: Optional[str] = None
	status: Optional[str] = None
	attachments: list[dict] = Field(default_factory=list)
	created_at: datetime
	updated_at: datetime
	chat_session_id: Optional[UUID] = None


class BatchContextInput(BaseModel):
	"""Input for a single context in batch creation."""

	name: str = Field(..., alias="name")
	desc: Optional[str] = Field(default=None, alias="desc")
	files: str = Field(..., alias="files", description="Comma-separated file indices (0-based) e.g. '0,1,2'")


class BatchContextCreateRequest(BaseModel):
	"""Request body for batch creating project contexts with file uploads.
	
	Note: This model is used to validate JSON-encoded contexts[i] data extracted from
	multipart/form-data payload. File attachments are handled separately as form files.
	"""

	project_id: UUID
	# contexts: list[BatchContextInput]  # Handled separately in multipart processing


class BatchContextCreateResponse(BaseModel):
	"""Response body for batch context creation."""

	project_id: UUID
	ingestion_id: Optional[str] = None
	message: Optional[str] = None


class DocumentAttachment(BaseModel):
	"""Represents a document attachment after EM ingestion."""

	document_id: str
	filename: str
	minio_path: str
	status: str
	file_size: int


class ProjectContextUpdateResponse(BaseModel):
	"""Response body for project context update."""

	message: str
	ingestion_id: Optional[str] = None
	document_ids: list[str] = Field(default_factory=list)
	# em_response: Optional[dict] = None


class ContextDocumentInfo(BaseModel):
	"""Represents context with associated documents."""

	document_id: str
	minio_path: str
	status: str


class ChatHistoryContextToggleRequest(BaseModel):
	"""Optional payload for setting chat-history context boundary."""
	model_config = ConfigDict(populate_by_name=True)

	context_title: Optional[str] = Field(default=None, alias="contextTitle")


class ChatHistoryContextToggleResponse(BaseModel):
	"""Response for chat-history context boundary toggle operations."""

	context_id: UUID
	project_id: UUID
	chat_id: UUID
	boundary_message_id: UUID
	messages_included: int
	is_active: bool = True


class ChatHistoryContextRemoveResponse(BaseModel):
	"""Response for removing chat-history context boundary."""

	success: bool
	context_id: UUID
	project_id: UUID
	chat_id: UUID
	removed_at: datetime
