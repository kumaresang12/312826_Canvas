"""GitHub API client utility."""

import json
import logging
from pathlib import Path
from base64 import b64decode

import requests


logger = logging.getLogger(__name__)


class GitHubClient:
    """Client for interacting with GitHub repository APIs."""

    BASE_URL = "https://api.github.com"

    def __init__(
        self,
        access_token: str | None = None,
        timeout_seconds: int = 30,
    ):
        self.base_url = self.BASE_URL
        self.access_token = (access_token or "").strip()
        self.timeout_seconds = timeout_seconds

    def _headers(self) -> dict[str, str]:
        # application/vnd.github+json ensures the contents API returns JSON
        # (with base64-encoded content) rather than raw file bytes.
        headers = {"Accept": "application/vnd.github+json"}
        if self.access_token:
            headers["Authorization"] = f"Bearer {self.access_token}"
        return headers

    def _log_request_payload(
        self,
        method: str,
        url: str,
        headers: dict[str, str],
        params: dict[str, str | bool | int],
    ) -> None:
        """Log outbound GitHub request payload as indented JSON."""
        safe_headers = dict(headers)
        token_present = "Authorization" in safe_headers
        if token_present:
            safe_headers["Authorization"] = "[REDACTED]"

        payload = {
            "method": method,
            "url": url,
            "headers": safe_headers,
            "auth": {
                "token_configured": bool(self.access_token),
                "token_header_included": token_present,
            },
            "params": params,
            "timeout_seconds": self.timeout_seconds,
        }
        logger.info("GitHub request payload:\n%s", json.dumps(payload, indent=2, sort_keys=True))

    def list_repository_tree(
        self,
        repo_id: str,
        ref: str = "main",
        recursive: bool = True,
    ) -> list[dict]:
        """List repository tree entries for a GitHub repository.

        Args:
            repo_id: Repository identifier in format "owner/repo"
            ref: Git reference (branch, tag, or commit hash)
            recursive: Whether to recursively list all files

        Returns:
            List of tree entries with type, path, name
        """
        if not self.base_url:
            raise ValueError("GitHub base URL is not configured")
        if not repo_id or not repo_id.strip():
            raise ValueError("repo_id is required for GitHub source")

        normalized_repo_id = repo_id.strip()
        if "/" not in normalized_repo_id:
            raise ValueError("repo_id must be in format: owner/repo")

        url = f"{self.base_url}/repos/{normalized_repo_id}/git/trees/{ref}"
        all_entries: list[dict] = []

        params: dict[str, str | bool | int] = {
            "recursive": 1 if recursive else 0,
        }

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
            raise FileNotFoundError(f"GitHub repository or ref not found for repo_id '{repo_id}'")
        if response.status_code in {401, 403}:
            raise PermissionError("Unauthorized to access the GitHub repository")

        response.raise_for_status()
        payload = response.json()

        if not isinstance(payload, dict) or "tree" not in payload:
            raise ValueError("Unexpected GitHub tree response format")

        tree = payload.get("tree", [])
        if not isinstance(tree, list):
            raise ValueError("GitHub tree field is not a list")

        if payload.get("truncated"):
            logger.warning(
                "GitHub tree response truncated for repo '%s' ref '%s' — large repo, only partial tree returned",
                repo_id,
                ref,
            )

        all_entries.extend(tree)

        return all_entries

    def get_repository_file(
        self,
        repo_id: str,
        file_path: str,
        ref: str = "main",
    ) -> dict:
        """Get a single repository file from GitHub.

        Args:
            repo_id: Repository identifier in format "owner/repo"
            file_path: Path to file in repository
            ref: Git reference (branch, tag, or commit hash)

        Returns:
            Dictionary with file content and metadata
        """
        if not self.base_url:
            raise ValueError("GitHub base URL is not configured")
        if not repo_id or not repo_id.strip():
            raise ValueError("repo_id is required for GitHub source")
        if not file_path or not file_path.strip():
            raise ValueError("file_path is required for GitHub source")

        normalized_repo_id = repo_id.strip()
        if "/" not in normalized_repo_id:
            raise ValueError("repo_id must be in format: owner/repo")

        normalized_file_path = file_path.strip().lstrip("/")
        url = f"{self.base_url}/repos/{normalized_repo_id}/contents/{normalized_file_path}"

        params: dict[str, str] = {"ref": ref}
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
                f"GitHub file not found for repo_id '{repo_id}' and path '{file_path}'",
            )
        if response.status_code in {401, 403}:
            raise PermissionError("Unauthorized to access the GitHub repository")

        response.raise_for_status()
        payload = response.json()

        if not isinstance(payload, dict):
            raise ValueError("Unexpected GitHub file response format")

        # Handle directory response
        if payload.get("type") == "dir":
            raise ValueError(f"Path '{file_path}' is a directory, not a file")

        # Decode base64 content if present
        content = payload.get("content", "")
        encoding = payload.get("encoding", "utf-8")

        if encoding == "base64" and content:
            try:
                decoded_content = b64decode(content).decode("utf-8")
                payload["content"] = decoded_content
                payload["encoding"] = "utf-8"
            except Exception as e:
                logger.error("Failed to decode base64 content: %s", e)
                payload["content"] = content
                payload["encoding"] = "base64"

        return payload
