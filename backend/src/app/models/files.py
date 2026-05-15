"""Models for files endpoints."""

from pydantic import BaseModel


class CreateFileRequest(BaseModel):
	"""Request payload for uploading files from a presigned URL."""

	url: str
	journey_id: str


class UploadFilesResponse(BaseModel):
	"""Response for POST /files upload operation."""

	upload_status: bool
	parent_path: str
	upload_error: str = ""


class TreeEntry(BaseModel):
	"""A single entry in a repository tree listing."""

	name: str
	path: str
	type: str
	language: str | None = None


class FileContentResponse(BaseModel):
	"""Response for GET /files/content operation."""

	file_name: str
	file_path: str
	encoding: str
	content: str
	language: str | None = None
