"""Pydantic response models for GitHub Wrapper endpoints."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Commit models
# ---------------------------------------------------------------------------


class CommitAuthorInfo(BaseModel):
    """Git author/committer identity embedded inside a commit object."""

    name: str = Field(..., description="Name of the author or committer")
    email: str = Field(..., description="Email address of the author or committer")
    date: str = Field(..., description="ISO 8601 timestamp of the commit action")


class CommitTree(BaseModel):
    """Reference to the git tree associated with a commit."""

    sha: str = Field(..., description="SHA of the tree object")
    url: str = Field(..., description="GitHub API URL for the tree object")


class CommitVerification(BaseModel):
    """GPG/SSH signature verification details for a commit."""

    verified: bool = Field(..., description="Whether the commit signature is verified")
    reason: str = Field(..., description="Reason for the verification status")
    signature: str | None = Field(None, description="The signature payload, if present")
    payload: str | None = Field(None, description="The signed payload, if present")


class CommitDetails(BaseModel):
    """Core commit data (message, tree, authorship) returned by GitHub."""

    author: CommitAuthorInfo | None = Field(None, description="Author of the commit")
    committer: CommitAuthorInfo | None = Field(None, description="Committer of the commit")
    message: str = Field(..., description="Commit message")
    tree: CommitTree = Field(..., description="Tree object associated with the commit")
    comment_count: int = Field(0, description="Number of comments on the commit")
    verification: CommitVerification | None = Field(
        None, description="Signature verification status"
    )


class CommitStats(BaseModel):
    """Aggregated line-change statistics for a commit."""

    additions: int = Field(0, description="Total lines added")
    deletions: int = Field(0, description="Total lines deleted")
    total: int = Field(0, description="Total lines changed")


class CommitFile(BaseModel):
    """A single file changed within a commit."""

    sha: str | None = Field(None, description="SHA of the file blob")
    filename: str = Field(..., description="Path of the file in the repository")
    status: str = Field(
        ...,
        description="Change status: added | removed | modified | renamed | copied | changed | unchanged",
    )
    additions: int = Field(0, description="Lines added in this file")
    deletions: int = Field(0, description="Lines deleted in this file")
    changes: int = Field(0, description="Total lines changed in this file")
    blob_url: str | None = Field(None, description="URL to the rendered file blob")
    raw_url: str | None = Field(None, description="URL to the raw file content")
    contents_url: str | None = Field(None, description="GitHub contents API URL for the file")
    patch: str | None = Field(None, description="Unified diff patch for the file")
    previous_filename: str | None = Field(
        None, description="Previous filename for renamed/copied files"
    )


class GitHubUser(BaseModel):
    """Minimal GitHub user reference returned inside commit objects."""

    login: str | None = Field(None, description="GitHub username")
    id: int | None = Field(None, description="GitHub user ID")
    avatar_url: str | None = Field(None, description="URL of the user's avatar image")
    url: str | None = Field(None, description="GitHub API URL for the user")
    html_url: str | None = Field(None, description="GitHub profile URL for the user")
    type: str | None = Field(None, description="Account type: User | Organization | Bot")


class CommitParent(BaseModel):
    """A parent commit reference."""

    sha: str = Field(..., description="SHA of the parent commit")
    url: str = Field(..., description="GitHub API URL for the parent commit")
    html_url: str | None = Field(None, description="GitHub HTML URL for the parent commit")


class CommitResponse(BaseModel):
    """Full commit object as returned by GET /repos/{owner}/{repo}/commits/{sha}."""

    sha: str = Field(..., description="SHA of the commit")
    url: str = Field(..., description="GitHub API URL for this commit")
    html_url: str | None = Field(None, description="GitHub HTML URL for this commit")
    author: GitHubUser | None = Field(
        None, description="GitHub user who authored the commit (may be null for unlinked authors)"
    )
    committer: GitHubUser | None = Field(
        None, description="GitHub user who committed (may be null for unlinked committers)"
    )
    commit: CommitDetails = Field(..., description="Core commit data")
    parents: list[CommitParent] = Field(
        default_factory=list, description="Parent commits (empty for root commits)"
    )
    stats: CommitStats | None = Field(None, description="Aggregated change statistics")
    files: list[CommitFile] | None = Field(
        None, description="Individual files changed in the commit"
    )

    model_config = {"extra": "allow"}


# ---------------------------------------------------------------------------
# Contents models
# ---------------------------------------------------------------------------


class ContentLinks(BaseModel):
    """Hypermedia links embedded in a content item."""

    self_url: str | None = Field(None, alias="self", description="Self link (Contents API URL)")
    git: str | None = Field(None, description="Git object URL")
    html: str | None = Field(None, description="HTML URL on github.com")

    model_config = {"populate_by_name": True}


class ContentItem(BaseModel):
    """A single file or directory entry from GET /repos/{owner}/{repo}/contents/{path}."""

    type: str = Field(
        ...,
        description="Entry type: file | dir | symlink | submodule",
        examples=["file"],
    )
    encoding: str | None = Field(
        None,
        description="Content encoding; 'utf-8' after server-side base64 decoding (files only)",
    )
    size: int = Field(0, description="File size in bytes (0 for directories)")
    name: str = Field(..., description="Entry name (filename or directory name)")
    path: str = Field(..., description="Full path to the entry within the repository")
    content: str | None = Field(
        None,
        description="File content (base64-decoded to UTF-8 for text files; absent for directories)",
    )
    sha: str = Field(..., description="Git blob or tree SHA for the entry")
    url: str = Field(..., description="GitHub Contents API URL for the entry")
    git_url: str | None = Field(None, description="Git object URL for the entry")
    html_url: str | None = Field(None, description="GitHub HTML URL for the entry")
    download_url: str | None = Field(
        None, description="Direct download URL (null for directories)"
    )
    links: ContentLinks | None = Field(None, alias="_links", description="Hypermedia links")

    model_config = {"populate_by_name": True, "extra": "allow"}


# ---------------------------------------------------------------------------
# Branch commit SHAs models
# ---------------------------------------------------------------------------


class BranchCommitShasRequest(BaseModel):
    """Request body for the Get Branch Commit SHAs endpoint."""

    branch: str = Field(
        ...,
        description="Branch name to retrieve the current and previous commit SHAs for",
        examples=["main", "feat/my-feature"],
    )


class BranchCommitShasResponse(BaseModel):
    """Response for GET /repos/{owner}/{repo}/branches/commit-shas."""

    branch: str = Field(..., description="The requested branch name")
    current_commit_sha: str = Field(
        ..., description="SHA of the HEAD (latest) commit on the branch"
    )
    previous_commit_sha: str | None = Field(
        None,
        description="SHA of the parent commit immediately before the HEAD commit. "
                    "Null when the branch has only a single (root) commit.",
    )


class ErrorResponse(BaseModel):
    """Standard error response returned by GitHub Wrapper endpoints."""

    detail: str = Field(..., description="Human-readable description of the error")
    github_status: int | None = Field(
        None, description="HTTP status code returned by the upstream GitHub API, if applicable"
    )
    extra: Any | None = Field(None, description="Additional error context, if available")
