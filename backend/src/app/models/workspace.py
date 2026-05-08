"""Workspace request/response models."""

import re
from typing import Optional

from pydantic import BaseModel, Field, field_validator

# GitHub branch protection rule: ^(feat|fix|hotfix)\/RIAI-\d+-[A-Za-z0-9-]+$
BRANCH_NAME_PATTERN = re.compile(
    r"^(feat|fix|hotfix)/RIAI-\d+-[A-Za-z0-9-]+$"
)


class WorkspaceImportRequest(BaseModel):
    """Payload for POST /api/v1/workspace/import."""
    repo_details: Optional[dict] = Field(
        default=None,
        alias="repo_details",
        description="Details of the source repository (e.g. URL, commit message)",
    )
    target_branch_name: Optional[str] = Field(
        default=None,
        alias="target_branch_name",
        description="Name of the target branch to create in the repository",
    )

    @field_validator("target_branch_name")
    @classmethod
    def validate_branch_name(cls, v: str | None) -> str | None:
        if v is None or v.strip() == "":
            return v
        v = v.strip()
        if not BRANCH_NAME_PATTERN.match(v):
            raise ValueError(
                f"Branch name {v!r} does not match required pattern: "
                "(feat|fix|hotfix)/RIAI-<number>-<description>  "
                "Example: feat/RIAI-123-my-feature"
            )
        return v

    model_config = {"populate_by_name": True}