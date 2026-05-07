"""GitLab API client utility."""

import json
import logging
from urllib.parse import quote

import requests


logger = logging.getLogger(__name__)


class GitLabClient:
	"""Client for interacting with GitLab repository APIs."""

	BASE_URL = "https://gitlab.com/api/v4"

	def __init__(
		self,
		private_token: str | None = None,
		timeout_seconds: int = 30,
	):
		self.base_url = self.BASE_URL
		self.private_token = (private_token or "").strip()
		self.timeout_seconds = timeout_seconds

	def _headers(self) -> dict[str, str]:
		headers = {"Accept": "application/json"}
		if self.private_token:
			headers["PRIVATE-TOKEN"] = self.private_token
		return headers

	def _log_request_payload(
		self,
		method: str,
		url: str,
		headers: dict[str, str],
		params: dict[str, str | bool | int],
	) -> None:
		"""Log outbound GitLab request payload as indented JSON."""
		safe_headers = dict(headers)
		private_token_header_present = "PRIVATE-TOKEN" in safe_headers
		if private_token_header_present:
			safe_headers["PRIVATE-TOKEN"] = "[REDACTED]"

		payload = {
			"method": method,
			"url": url,
			"headers": safe_headers,
			"auth": {
				"pat_configured": bool(self.private_token),
				"pat_header_included": private_token_header_present,
			},
			"params": params,
			"timeout_seconds": self.timeout_seconds,
		}
		logger.info("GitLab request payload:\n%s", json.dumps(payload, indent=2, sort_keys=True))

	def get_project_id(self, project_path: str) -> int | None:
		"""Look up the numeric GitLab project ID for a given namespace/path.

		Uses GET /api/v4/projects/:encoded_path.
		Returns the numeric ``id`` from the response, or None on failure.
		A valid PAT must be configured for private projects.
		"""
		if not project_path or not project_path.strip():
			return None

		encoded_path = quote(project_path.strip().strip("/"), safe="")
		url = f"{self.base_url}/projects/{encoded_path}"
		headers = self._headers()
		self._log_request_payload(
			method="GET",
			url=url,
			headers=headers,
			params={},
		)
		try:
			response = requests.get(
				url,
				headers=headers,
				timeout=self.timeout_seconds,
			)
			if not response.ok:
				logger.warning(
					"GitLab project lookup failed for '%s': HTTP %s",
					project_path,
					response.status_code,
				)
				return None
			data = response.json()
			numeric_id = data.get("id")
			if isinstance(numeric_id, int):
				return numeric_id
			logger.warning("GitLab project lookup for '%s' returned no numeric id", project_path)
			return None
		except Exception as exc:
			logger.warning("GitLab project lookup failed for '%s': %s", project_path, exc)
			return None

	def list_repository_tree(
		self,
		project_id: str,
		path: str | None = None,
		ref: str = "HEAD",
		recursive: bool = True,
	) -> list[dict]:
		"""List repository tree entries for a GitLab project."""
		if not self.base_url:
			raise ValueError("GitLab base URL is not configured")
		if not project_id or not project_id.strip():
			raise ValueError("repo_id is required for GitLab source")

		encoded_project_id = quote(project_id.strip(), safe="")
		url = f"{self.base_url}/projects/{encoded_project_id}/repository/tree"
		all_entries: list[dict] = []
		page = 1
		per_page = 100

		while True:
			params: dict[str, str | bool | int] = {
				"ref": ref,
				"recursive": recursive,
				"page": page,
				"per_page": per_page,
			}
			if path:
				params["path"] = path

			headers = self._headers()
			self._log_request_payload(
				method="GET",
				url=url,
				headers=headers,
				params=params,
			)

			response = requests.get(
				url,
				headers=headers,
				params=params,
				timeout=self.timeout_seconds,
			)

			if response.status_code == 404:
				raise FileNotFoundError(f"GitLab repository or path not found for repo_id '{project_id}'")
			if response.status_code in {401, 403}:
				raise PermissionError("Unauthorized to access the GitLab repository")

			response.raise_for_status()
			payload = response.json()
			if not isinstance(payload, list):
				raise ValueError("Unexpected GitLab tree response format")

			all_entries.extend(payload)
			next_page = (response.headers.get("X-Next-Page") or "").strip()

			if next_page:
				try:
					page = int(next_page)
				except ValueError:
					break
			elif len(payload) == per_page:
				page += 1
			else:
				break

		return all_entries

	def get_repository_file(
		self,
		project_id: str,
		file_path: str,
		ref: str = "HEAD",
	) -> dict:
		"""Get a single repository file from GitLab."""
		if not self.base_url:
			raise ValueError("GitLab base URL is not configured")
		if not project_id or not project_id.strip():
			raise ValueError("repo_id is required for GitLab source")
		if not file_path or not file_path.strip():
			raise ValueError("file_path is required for GitLab source")

		encoded_project_id = quote(project_id.strip(), safe="")
		encoded_file_path = quote(file_path.strip().lstrip("/"), safe="")
		url = f"{self.base_url}/projects/{encoded_project_id}/repository/files/{encoded_file_path}"
		params: dict[str, str | bool | int] = {"ref": ref}
		headers = self._headers()
		self._log_request_payload(
			method="GET",
			url=url,
			headers=headers,
			params=params,
		)

		response = requests.get(
			url,
			headers=headers,
			params=params,
			timeout=self.timeout_seconds,
		)

		if response.status_code == 404:
			raise FileNotFoundError(
				f"GitLab file not found for repo_id '{project_id}' and path '{file_path}'",
			)
		if response.status_code in {401, 403}:
			raise PermissionError("Unauthorized to access the GitLab repository")

		response.raise_for_status()
		payload = response.json()
		if not isinstance(payload, dict):
			raise ValueError("Unexpected GitLab file response format")
		return payload