"""GitLab API client utility."""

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

			response = requests.get(
				url,
				headers=self._headers(),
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

		response = requests.get(
			url,
			headers=self._headers(),
			params={"ref": ref},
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