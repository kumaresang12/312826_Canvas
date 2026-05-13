"""GitHub Wrapper endpoints.

These endpoints proxy requests to the GitHub REST API using the configured
``GITHUB_URL`` / ``GIT_PAT_TOKEN`` credentials so that callers do not need
direct access to GitHub or a personal access token.

All three endpoints mirror the official GitHub API path structure so that
existing tooling and documentation can be reused with minimal changes.
"""

import logging
import re

import requests
from fastapi import APIRouter, Body, Depends, HTTPException, Path, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings
from app.core.security import extract_tenant_and_user
from app.models.github import (
    BranchCommitShasRequest,
    BranchCommitShasResponse,
    CommitResponse,
    ContentItem,
    ErrorResponse,
)
from app.utils.github_client import GitHubClient

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()
optional_security = HTTPBearer(auto_error=False)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _resolve_owner_repo(owner: str, repo: str) -> tuple[str, str]:
    """Strip whitespace and validate owner/repo path segments."""
    owner = owner.strip()
    repo = repo.strip()
    if not owner:
        raise ValueError("owner must not be empty")
    if not repo:
        raise ValueError("repo must not be empty")
    return owner, repo


def _build_github_client() -> GitHubClient:
    """Instantiate a GitHubClient using environment-level credentials.

    The ``GITHUB_URL`` setting is used solely to derive the API base URL when
    it is a full repository URL (e.g. ``https://github.com/org/repo``).  If it
    already looks like an API base URL it is used as-is; otherwise the standard
    GitHub REST API base (``https://api.github.com``) is used.

    Raises:
        HTTPException 503: When GIT_PAT_TOKEN is not configured.
    """
    pat_token = (settings.git_pat_token or "").strip()
    if not pat_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GitHub integration is not configured: GIT_PAT_TOKEN is missing.",
        )

    # Determine the API base URL from GITHUB_URL if it points to a GitHub
    # Enterprise instance (e.g. https://github.mycompany.com).
    github_url = (settings.github_url or "").strip()
    api_base = GitHubClient.BASE_URL  # default: https://api.github.com

    if github_url:
        match = re.match(r"(https?://[^/]+)", github_url)
        if match:
            host = match.group(1)
            # Only override when the host is NOT the public github.com
            if "github.com" not in host or host != "https://github.com":
                # GitHub Enterprise exposes its API at /api/v3
                api_base = f"{host}/api/v3" if "api" not in host else host

    client = GitHubClient(access_token=pat_token)
    client.base_url = api_base
    return client


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@router.get(
    "/repos/{owner}/{repo}/commits/{sha}",
    response_model=CommitResponse,
    summary="Get Commit Details",
    responses={
        200: {
            "description": "Commit details retrieved successfully.",
            "content": {
                "application/json": {
                    "example": {
                        "sha": "abc123def456",
                        "url": "https://api.github.com/repos/accenture/hello-world/commits/abc123def456",
                        "html_url": "https://github.com/accenture/hello-world/commit/abc123def456",
                        "author": {
                            "login": "accenture",
                            "id": 1,
                            "avatar_url": "https://avatars.githubusercontent.com/u/1?v=4",
                            "html_url": "https://github.com/accenture",
                            "type": "User",
                        },
                        "commit": {
                            "message": "Fix typo in README",
                            "author": {
                                "name": "accenture",
                                "email": "accenture@github.com",
                                "date": "2024-01-15T10:30:00Z",
                            },
                            "tree": {
                                "sha": "tree123",
                                "url": "https://api.github.com/repos/accenture/hello-world/git/trees/tree123",
                            },
                            "comment_count": 0,
                            "verification": {
                                "verified": False,
                                "reason": "unsigned",
                                "signature": None,
                                "payload": None,
                            },
                        },
                        "parents": [
                            {
                                "sha": "parent123",
                                "url": "https://api.github.com/repos/accenture/hello-world/commits/parent123",
                            }
                        ],
                        "stats": {"additions": 3, "deletions": 1, "total": 4},
                        "files": [
                            {
                                "filename": "README.md",
                                "status": "modified",
                                "additions": 3,
                                "deletions": 1,
                                "changes": 4,
                                "patch": "@@ -1 +1 @@\n-Hello\n+Hello World",
                            }
                        ],
                    }
                }
            },
        },
        404: {
            "description": "Commit or repository not found.",
            "model": ErrorResponse,
            "content": {
                "application/json": {
                    "example": {"detail": "Commit 'abc123' not found in repository 'accenture/hello-world'"}
                }
            },
        },
        401: {
            "description": "Unauthorized — invalid or missing GitHub PAT.",
            "model": ErrorResponse,
        },
        403: {
            "description": "Forbidden — the PAT does not have sufficient repository scope.",
            "model": ErrorResponse,
        },
        503: {
            "description": "Service unavailable — GIT_PAT_TOKEN is not configured.",
            "model": ErrorResponse,
        },
    },
)
async def get_commit_details(
    owner: str = Path(..., description="GitHub repository owner (user or organisation name)", example="accenture"),
    repo: str = Path(..., description="GitHub repository name", example="hello-world"),
    sha: str = Path(
        ...,
        description="Full or abbreviated commit SHA to retrieve details for",
        example="abc123def456abc123def456abc123def456abc1",
    ),
    # credentials: HTTPAuthorizationCredentials = Depends(security),
) -> CommitResponse:
    """Retrieve details of a specific commit from a GitHub repository.

    Internally calls ``GET https://api.github.com/repos/{owner}/{repo}/commits/{sha}``
    and returns the full commit object including diff statistics and changed files.
    """
    # extract_tenant_and_user(credentials)
    owner, repo = _resolve_owner_repo(owner, repo)
    client = _build_github_client()

    try:
        data = client.get_commit(owner=owner, repo=repo, sha=sha)
        return CommitResponse.model_validate(data)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error("GitHub API error fetching commit %s/%s@%s: %s", owner, repo, sha, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"GitHub API returned an error: {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error fetching commit %s/%s@%s", owner, repo, sha)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while fetching commit details.",
        ) from exc


@router.get(
    "/repos/{owner}/{repo}/contents/{path:path}",
    summary="Get File or Directory Contents by Commit SHA",
    responses={
        200: {
            "description": (
                "File or directory contents retrieved successfully. "
                "Returns a single object for a file or an array of objects for a directory."
            ),
            "content": {
                "application/json": {
                    "examples": {
                        "file": {
                            "summary": "Single file response",
                            "value": {
                                "type": "file",
                                "encoding": "utf-8",
                                "size": 1234,
                                "name": "README.md",
                                "path": "README.md",
                                "content": "# Hello World\n\nThis is a sample repository.",
                                "sha": "blob123abc",
                                "url": "https://api.github.com/repos/accenture/hello-world/contents/README.md?ref=abc123",
                                "html_url": "https://github.com/accenture/hello-world/blob/abc123/README.md",
                                "download_url": "https://raw.githubusercontent.com/accenture/hello-world/abc123/README.md",
                            },
                        },
                        "directory": {
                            "summary": "Directory listing response",
                            "value": [
                                {
                                    "type": "file",
                                    "size": 1234,
                                    "name": "README.md",
                                    "path": "README.md",
                                    "sha": "blob123abc",
                                    "url": "https://api.github.com/repos/accenture/hello-world/contents/README.md?ref=abc123",
                                    "html_url": "https://github.com/accenture/hello-world/blob/abc123/README.md",
                                    "download_url": "https://raw.githubusercontent.com/accenture/hello-world/abc123/README.md",
                                },
                                {
                                    "type": "dir",
                                    "size": 0,
                                    "name": "src",
                                    "path": "src",
                                    "sha": "tree456def",
                                    "url": "https://api.github.com/repos/accenture/hello-world/contents/src?ref=abc123",
                                    "html_url": "https://github.com/accenture/hello-world/tree/abc123/src",
                                    "download_url": None,
                                },
                            ],
                        },
                    }
                }
            },
        },
        400: {
            "description": "Bad request — missing or invalid parameters.",
            "model": ErrorResponse,
        },
        404: {
            "description": "Path or repository not found at the given ref.",
            "model": ErrorResponse,
            "content": {
                "application/json": {
                    "example": {
                        "detail": "Path 'src/main.py' not found in repository 'accenture/hello-world' at ref 'abc123'"
                    }
                }
            },
        },
        401: {
            "description": "Unauthorized — invalid or missing GitHub PAT.",
            "model": ErrorResponse,
        },
        403: {
            "description": "Forbidden — the PAT does not have sufficient repository scope.",
            "model": ErrorResponse,
        },
        503: {
            "description": "Service unavailable — GIT_PAT_TOKEN is not configured.",
            "model": ErrorResponse,
        },
    },
)
async def get_contents_by_ref(
    owner: str = Path(..., description="GitHub repository owner (user or organisation name)", example="accenture"),
    repo: str = Path(..., description="GitHub repository name", example="hello-world"),
    path: str = Path(
        ...,
        description="Path to the file or directory within the repository (supports nested paths)",
        example="src/app/main.py",
    ),
    ref: str = Query(
        ...,
        description=(
            "Git reference to resolve the contents at. Accepts:\n"
            "- **commitSha** — the SHA of the commit whose tree should be used\n"
            "- **parentCommitSha** — the SHA of the parent commit to retrieve the "
            "pre-change state of a file or directory\n"
            "- A branch name or tag name"
        ),
        example="abc123def456abc123def456abc123def456abc1",
    ),
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_security),
) -> ContentItem | list[ContentItem]:
    """Retrieve the contents of a file or directory at a specific git reference.

    The ``ref`` query parameter accepts **any** valid git reference:

    * **Commit SHA** — retrieve the exact file tree at a specific commit.
    * **Parent commit SHA** — retrieve the file tree as it existed *before* a
      commit was applied (i.e. the parent's snapshot).
    * Branch or tag name — the latest commit on that branch/tag is used.

    Internally calls:
    ``GET https://api.github.com/repos/{owner}/{repo}/contents/{path}?ref={ref}``

    Returns a single ``ContentItem`` for a file, or an array of ``ContentItem``
    objects when ``path`` resolves to a directory.
    """
    if credentials is not None:
        extract_tenant_and_user(credentials)
    owner, repo = _resolve_owner_repo(owner, repo)
    client = _build_github_client()

    try:
        data = client.get_contents(owner=owner, repo=repo, path=path, ref=ref)

        if isinstance(data, list):
            return [ContentItem.model_validate(item) for item in data]
        return ContentItem.model_validate(data)

    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error(
            "GitHub API error fetching contents %s/%s/%s@%s: %s",
            owner, repo, path, ref, exc,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"GitHub API returned an error: {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "Unexpected error fetching contents %s/%s/%s@%s", owner, repo, path, ref
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while fetching repository contents.",
        ) from exc


@router.get(
    "/repos/{owner}/{repo}/branches/commit-shas",
    response_model=BranchCommitShasResponse,
    summary="Get Current and Previous Commit SHAs for a Branch",
    responses={
        200: {
            "description": "Commit SHAs retrieved successfully.",
            "content": {
                "application/json": {
                    "example": {
                        "branch": "main",
                        "current_commit_sha": "abc123def456abc123def456abc123def456abc1",
                        "previous_commit_sha": "789xyz000789xyz000789xyz000789xyz000789x",
                    }
                }
            },
        },
        400: {
            "description": "Bad request — branch name is missing or empty.",
            "model": ErrorResponse,
        },
        404: {
            "description": "Branch or repository not found.",
            "model": ErrorResponse,
            "content": {
                "application/json": {
                    "example": {
                        "detail": "Branch 'feat/my-feature' not found in repository 'accenture/hello-world'"
                    }
                }
            },
        },
        401: {
            "description": "Unauthorized — invalid or missing GitHub PAT.",
            "model": ErrorResponse,
        },
        403: {
            "description": "Forbidden — the PAT does not have sufficient repository scope.",
            "model": ErrorResponse,
        },
        503: {
            "description": "Service unavailable — GIT_PAT_TOKEN is not configured.",
            "model": ErrorResponse,
        },
    },
)
async def get_branch_commit_shas(
    owner: str = Path(
        ...,
        description="GitHub repository owner (user or organisation name)",
        example="accenture",
    ),
    repo: str = Path(..., description="GitHub repository name", example="hello-world"),
    branch: str = Query(
        ...,
        description="Git branch name",
        example="main",
    ),
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> BranchCommitShasResponse:
    """Return the current (HEAD) and previous commit SHAs for a given branch.

    Provide the branch name via the ``branch`` query parameter. The response contains:

    - **current_commit_sha** — the latest commit on the branch (HEAD)
    - **previous_commit_sha** — the commit immediately before HEAD (the parent);
      ``null`` when the branch has only a single root commit

    Internally calls:
    ``GET https://api.github.com/repos/{owner}/{repo}/commits?sha={branch}&per_page=2``
    """
    extract_tenant_and_user(credentials)
    owner, repo = _resolve_owner_repo(owner, repo)
    client = _build_github_client()

    try:
        data = client.get_branch_commit_shas(owner=owner, repo=repo, branch=branch)
        return BranchCommitShasResponse(**data)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except requests.HTTPError as exc:
        logger.error(
            "GitHub API error fetching branch commit SHAs %s/%s branch=%s: %s",
            owner, repo, branch, exc,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"GitHub API returned an error: {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "Unexpected error fetching branch commit SHAs %s/%s branch=%s", owner, repo, branch
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred while fetching branch commit SHAs.",
        ) from exc
