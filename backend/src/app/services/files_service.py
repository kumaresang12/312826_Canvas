"""Service for file-related operations."""

import base64
import binascii
import io
import logging
import mimetypes
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urljoin, urlparse, urlsplit, urlunsplit
import zipfile
from collections import OrderedDict

import requests

from app.core.config import settings
from app.models.files import FileContentResponse, UploadFilesResponse
from app.utils.gitlab_client import GitLabClient
from app.utils.github_client import GitHubClient
from app.utils.minio_client import MinioClient

logger = logging.getLogger(__name__)

_MAX_PRESIGNED_URL_REDIRECTS = 4


class FilesService:
	"""Service layer for file APIs."""

	_LANGUAGE_BY_EXTENSION = {
		".py": "python",
		".md": "markdown",
		".csv": "csv",
		".json": "json",
		".js": "javascript",
		".jsx": "javascript",
		".ts": "typescript",
		".tsx": "typescript",
		".yaml": "yaml",
		".yml": "yaml",
		".sql": "sql",
		".html": "html",
		".css": "css",
		".java": "java",
		".go": "go",
		".rb": "ruby",
		".php": "php",
		".sh": "shell",
	}

	def __init__(self, pat_token: str | None = None):
		self.minio_client = MinioClient(
			endpoint=settings.minio_endpoint,
			access_key=settings.minio_access_key,
			secret_key=settings.minio_secret_key,
			secure=settings.minio_secure,
		)
		self.bucket_name = settings.minio_bucket_name
		# PAT token from Bearer header takes precedence over env var (forward engineering fallback)
		self.gitlab_client = GitLabClient(
			private_token=pat_token or settings.gitlab_private_token,
		)
		self.github_client = GitHubClient(
			access_token=pat_token or "",
		)

	def _download_from_presigned_url(self, url: str) -> bytes:
		"""Download content bytes from the provided presigned URL."""
		validated_url = self._validate_presigned_url(url)

		# Follow only same-origin redirects. requests follows redirects by default,
		# which could otherwise turn an allowed URL into an SSRF request.
		for redirect_count in range(_MAX_PRESIGNED_URL_REDIRECTS + 1):
			response = requests.get(validated_url, timeout=60, allow_redirects=False)
			try:
				if response.is_redirect or response.is_permanent_redirect:
					if redirect_count == _MAX_PRESIGNED_URL_REDIRECTS:
						raise ValueError("Presigned URL exceeded the redirect limit")
					location = response.headers.get("Location")
					if not location:
						raise ValueError("Presigned URL returned a redirect without a location")
					validated_url = self._validate_presigned_url(
						urljoin(validated_url, location)
					)
					continue

				response.raise_for_status()
				return response.content
			finally:
				response.close()

		raise ValueError("Presigned URL exceeded the redirect limit")

	def _validate_presigned_url(self, url: str) -> str:
		"""Restrict downloads to the server-configured MinIO origin."""
		if not isinstance(url, str) or not url.strip():
			raise ValueError("Presigned URL is required")

		supplied = urlsplit(url.strip())
		trusted = urlsplit(self.minio_client.endpoint_url)

		if supplied.scheme.lower() not in {"http", "https"}:
			raise ValueError("Presigned URL must use HTTP or HTTPS")
		if not supplied.hostname:
			raise ValueError("Presigned URL must include a host")
		if supplied.username is not None or supplied.password is not None:
			raise ValueError("Presigned URL must not contain credentials")

		try:
			supplied_port = supplied.port or (443 if supplied.scheme.lower() == "https" else 80)
			trusted_port = trusted.port or (443 if trusted.scheme.lower() == "https" else 80)
		except ValueError as exc:
			raise ValueError("Presigned URL contains an invalid port") from exc

		if (
			supplied.scheme.lower() != trusted.scheme.lower()
			or supplied.hostname.rstrip(".").lower()
			!= (trusted.hostname or "").rstrip(".").lower()
			or supplied_port != trusted_port
		):
			raise ValueError("Presigned URL origin is not allowed")

		# Rebuild the URL so its scheme and authority come only from trusted
		# server configuration, while preserving the signed path and query.
		return urlunsplit(
			(trusted.scheme, trusted.netloc, supplied.path, supplied.query, "")
		)

	def _is_zip_content(self, content: bytes) -> bool:
		"""Return True if bytes represent a ZIP archive."""
		return zipfile.is_zipfile(io.BytesIO(content))

	def _sanitize_zip_entry_path(self, entry_name: str) -> str:
		"""Normalize zip entry path and prevent directory traversal."""
		normalized = PurePosixPath(entry_name)
		if normalized.is_absolute() or ".." in normalized.parts:
			raise ValueError(f"Unsafe zip entry path: {entry_name}")
		cleaned_parts = [part for part in normalized.parts if part not in ("", ".")]
		if not cleaned_parts:
			raise ValueError(f"Invalid zip entry path: {entry_name}")
		return str(PurePosixPath(*cleaned_parts))

	def _extract_zip_files(self, content: bytes) -> list[tuple[str, bytes]]:
		"""Extract file entries from ZIP while preserving relative hierarchy."""
		extracted_files: list[tuple[str, bytes]] = []
		with zipfile.ZipFile(io.BytesIO(content)) as archive:
			for item in archive.infolist():
				if item.is_dir():
					continue
				relative_path = self._sanitize_zip_entry_path(item.filename)
				extracted_files.append((relative_path, archive.read(item)))
		if not extracted_files:
			raise ValueError("ZIP archive does not contain any files to upload")
		return extracted_files

	def _single_file_entry_from_url(self, url: str, content: bytes) -> list[tuple[str, bytes]]:
		"""Create a single upload entry for non-zip content."""
		parsed = urlparse(url)
		filename = Path(unquote(parsed.path)).name or "downloaded-file"
		return [(filename, content)]

	def _content_type_for_path(self, relative_path: str) -> str:
		"""Best-effort content type for object uploads."""
		guessed, _ = mimetypes.guess_type(relative_path)
		return guessed or "application/octet-stream"

	def _normalize_folder_path(self, folder_path: str) -> str:
		"""Normalize source folder path and validate expected layout."""
		normalized = (folder_path or "").strip().strip('"').strip("'").lstrip("/")
		parts = [part for part in normalized.split("/") if part]
		if len(parts) < 2:
			raise ValueError("folder_path must follow 'source-code/<journey_id>'")
		if parts[0] not in {"source-code", "souce-code"}:
			raise ValueError("folder_path must start with 'source-code/<journey_id>'")
		return "/".join(parts)

	def _normalize_file_path(self, file_path: str) -> str:
		"""Normalize source file path and validate expected layout."""
		normalized = (file_path or "").strip().strip('"').strip("'").lstrip("/")
		parts = [part for part in normalized.split("/") if part]
		if len(parts) < 3:
			raise ValueError("file_path must follow 'source-code/<journey_id>/<file_path>'")
		if parts[0] not in {"source-code", "souce-code"}:
			raise ValueError("file_path must start with 'source-code/<journey_id>/'")
		return "/".join(parts)

	def _normalize_gitlab_repo_id(self, repo_id: str) -> str:
		"""Normalize GitLab repo ID (numeric ID or namespace/project)."""
		normalized = (repo_id or "").strip().strip('"').strip("'")
		if not normalized:
			raise ValueError("repo_id is required when source=gitlab")

		if normalized.startswith("http://") or normalized.startswith("https://"):
			parsed = urlparse(normalized)
			repo_path = parsed.path.strip("/")
			if repo_path.endswith(".git"):
				repo_path = repo_path[:-4]
			if not repo_path:
				raise ValueError("Invalid GitLab repository URL in repo_id")
			return repo_path

		if normalized.endswith(".git"):
			normalized = normalized[:-4]
		return normalized.strip("/")

	def _normalize_gitlab_file_path(self, file_path: str) -> str:
		"""Normalize GitLab file path for repository file API calls."""
		normalized = (file_path or "").strip().strip('"').strip("'").lstrip("/")
		if not normalized:
			raise ValueError("file_path is required")
		parts = [part for part in normalized.split("/") if part]
		if not parts:
			raise ValueError("file_path is required")
		return "/".join(parts)

	def _language_for_path(self, path: str, entity_type: str) -> str | None:
		"""Infer language from extension for blob (file) entities."""
		if entity_type != "blob":
			return None
		extension = Path(path).suffix.lower()
		return self._LANGUAGE_BY_EXTENSION.get(extension)

	def _decode_content_bytes(self, content: bytes) -> str:
		"""Decode file bytes to string using safe fallbacks."""
		for encoding in ("utf-8", "utf-16", "latin-1"):
			try:
				return content.decode(encoding)
			except UnicodeDecodeError:
				continue
		return content.decode("utf-8", errors="replace")

	def _prefix_has_objects(self, prefix: str) -> bool:
		"""Return True if any object exists under the given prefix."""
		objects = self.minio_client.client.list_objects(
			self.bucket_name,
			prefix=prefix,
			recursive=True,
		)
		for _ in objects:
			return True
		return False

	def _upload_entries(
		self,
		journey_id: str,
		entries: list[tuple[str, bytes]],
	) -> str:
		"""Upload extracted entries to MinIO preserving child hierarchy."""
		parent_path = f"source-code/{journey_id}/"
		for relative_path, data in entries:
			object_name = f"{parent_path}{relative_path}"
			self.minio_client.upload_stream(
				bucket_name=self.bucket_name,
				object_name=object_name,
				data=data,
				content_type=self._content_type_for_path(relative_path),
			)
		return parent_path

	async def create_file(self, url: str, journey_id: str) -> UploadFilesResponse:
		"""Download from URL, optionally extract ZIP, and upload to MinIO."""
		parent_path = f"source-code/{journey_id}/"
		try:
			if not self.bucket_name:
				raise ValueError("MinIO bucket is not configured")

			content = self._download_from_presigned_url(url)
			if self._is_zip_content(content):
				entries = self._extract_zip_files(content)
			else:
				entries = self._single_file_entry_from_url(url, content)

			uploaded_parent_path = self._upload_entries(journey_id, entries)
			return UploadFilesResponse(
				upload_status=True,
				parent_path=uploaded_parent_path,
				upload_error="",
			)
		except Exception as exc:
			logger.error("Failed to upload files for journey '%s': %s", journey_id, exc)
			return UploadFilesResponse(
				upload_status=False,
				parent_path=parent_path,
				upload_error=str(exc),
			)

	async def list_files(self, folder_path: str) -> dict:
		"""List all entities under a source-code journey folder from MinIO."""
		if not self.bucket_name:
			raise ValueError("MinIO bucket is not configured")

		normalized_folder = self._normalize_folder_path(folder_path)
		prefix = f"{normalized_folder.rstrip('/')}/"

		entries: OrderedDict[str, dict] = OrderedDict()
		objects = self.minio_client.client.list_objects(
			self.bucket_name,
			prefix=prefix,
			recursive=True,
		)
		found_any_object = False

		for obj in objects:
			found_any_object = True
			object_name = getattr(obj, "object_name", "")
			if not object_name or object_name.endswith("/"):
				continue

			relative = object_name[len(prefix) :] if object_name.startswith(prefix) else object_name
			relative_parts = [part for part in relative.split("/") if part]
			if not relative_parts:
				continue

			# Add tree (directory) entries for each parent segment to preserve hierarchy.
			for idx in range(1, len(relative_parts)):
				folder_rel = "/".join(relative_parts[:idx])
				folder_full = f"/{prefix}{folder_rel}".replace("//", "/")
				if folder_full not in entries:
					entries[folder_full] = {
						"name": relative_parts[idx - 1],
						"path": folder_full,
						"language": None,
						"type": "tree",
					}

			file_full = f"/{prefix}{relative}".replace("//", "/")
			entries[file_full] = {
				"name": relative_parts[-1],
				"path": file_full,
				"language": self._language_for_path(file_full, "blob"),
				"type": "blob",
			}

		if not found_any_object:
			raise FileNotFoundError(f"Folder not found at path '{normalized_folder}'")

		return list(entries.values())

	async def list_files_from_gitlab(self, repo_id: str, ref: str) -> list[dict]:
		"""List repository tree entries from GitLab and map to tree response format."""
		normalized_repo_id = self._normalize_gitlab_repo_id(repo_id)
		entries = self.gitlab_client.list_repository_tree(
			project_id=normalized_repo_id,
			ref=ref,
			recursive=True,
		)

		mapped_entries: list[dict] = []
		for entry in entries:
			entry_type = str(entry.get("type") or "")
			entry_path = str(entry.get("path") or "")
			if not entry_type or not entry_path:
				continue

			mapped_entries.append(
				{
					"name": str(entry.get("name") or Path(entry_path).name),
					"path": f"/{entry_path.lstrip('/')}",
					"type": entry_type,
					"language": self._language_for_path(entry_path, entry_type),
				},
			)

		return mapped_entries

	async def get_file_content(self, file_path: str) -> FileContentResponse:
		"""Return file content from MinIO for the requested path."""
		if not self.bucket_name:
			raise ValueError("MinIO bucket is not configured")

		normalized_path = self._normalize_file_path(file_path)
		folder_prefix = f"{normalized_path.rstrip('/')}/"
		if self._prefix_has_objects(folder_prefix):
			raise ValueError(
				f"Provided file_path '{normalized_path}' points to a folder; expected a file path"
			)

		try:
			self.minio_client.client.stat_object(self.bucket_name, normalized_path)
		except Exception as exc:
			raise FileNotFoundError(f"File not found at path '{normalized_path}'") from exc

		content_bytes = self.minio_client.download_bytes(self.bucket_name, normalized_path)
		blob_content = base64.b64encode(content_bytes).decode("ascii")
		return FileContentResponse(
			file_name=Path(normalized_path).name,
			file_path=f"/{normalized_path}",
			encoding="base64",
			content=blob_content,
			language=self._language_for_path(normalized_path, "blob"),
		)

	async def get_file_content_from_gitlab(self, repo_id: str, file_path: str, ref: str) -> FileContentResponse:
		"""Return file content from GitLab and map to API response format."""
		normalized_repo_id = self._normalize_gitlab_repo_id(repo_id)
		normalized_file_path = self._normalize_gitlab_file_path(file_path)
		entry = self.gitlab_client.get_repository_file(
			project_id=normalized_repo_id,
			file_path=normalized_file_path,
			ref=ref,
		)

		raw_content = str(entry.get("content") or "")
		raw_encoding = str(entry.get("encoding") or "")
		if raw_encoding.lower() == "base64":
			# GitLab may insert line breaks in base64 output; remove whitespace.
			content = "".join(raw_content.split())
		else:
			content = base64.b64encode(raw_content.encode("utf-8")).decode("ascii")

		response_file_path = str(entry.get("file_path") or normalized_file_path)
		return FileContentResponse(
			file_name=str(entry.get("file_name") or Path(response_file_path).name),
			file_path=f"/{response_file_path.lstrip('/')}",
			encoding="base64",
			content=content,
			language=self._language_for_path(response_file_path, "blob"),
		)

	async def list_files_from_github(self, repo_id: str, ref: str) -> list[dict]:
		"""List repository tree entries from GitHub and map to tree response format."""
		normalized_repo_id = (repo_id or "").strip().strip('"').strip("'")
		if not normalized_repo_id:
			raise ValueError("repo_id is required when source=github")

		entries = self.github_client.list_repository_tree(
			repo_id=normalized_repo_id,
			ref=ref,
			recursive=True,
		)

		mapped_entries: list[dict] = []
		for entry in entries:
			entry_type = str(entry.get("type") or "")
			entry_path = str(entry.get("path") or "")
			if not entry_type or not entry_path:
				continue

			mapped_entries.append(
				{
					"name": Path(entry_path).name,
					"path": f"/{entry_path.lstrip('/')}",
					"type": entry_type,
					"language": self._language_for_path(entry_path, entry_type),
				},
			)

		return mapped_entries

	async def get_file_content_from_github(self, repo_id: str, file_path: str, ref: str) -> FileContentResponse:
		"""Return file content from GitHub and map to API response format."""
		normalized_repo_id = (repo_id or "").strip().strip('"').strip("'")
		if not normalized_repo_id:
			raise ValueError("repo_id is required when source=github")

		normalized_file_path = (file_path or "").strip().strip('"').strip("'").lstrip("/")
		if not normalized_file_path:
			raise ValueError("file_path is required")

		entry = self.github_client.get_repository_file(
			repo_id=normalized_repo_id,
			file_path=normalized_file_path,
			ref=ref,
		)

		raw_content = str(entry.get("content") or "")
		raw_encoding = str(entry.get("encoding") or "utf-8")

		if raw_encoding.lower() == "base64":
			content = "".join(raw_content.split())
		else:
			content = base64.b64encode(raw_content.encode("utf-8")).decode("ascii")

		response_file_path = str(entry.get("path") or normalized_file_path)
		return FileContentResponse(
			file_name=str(entry.get("name") or Path(response_file_path).name),
			file_path=f"/{response_file_path.lstrip('/')}",
			encoding="base64",
			content=content,
			language=self._language_for_path(response_file_path, "blob"),
		)
