"""Regression tests for source-code visualization extraction."""

from app.helpers.visualization_helpers import extract_source_code_visualization


def test_extract_source_code_visualization_from_github_repo_and_branch_markers() -> None:
    payload = {
        "error": None,
        "success": True,
        "build_id": "build-20260803062752-57293d",
        "project_name": "aire-worklist",
        "github_branch": "feat/RIAI-1111-build-20260803062752-57293d",
        "github_repo_url": "https://github.com/Accenture-NEU/312826_assets",
    }

    result = extract_source_code_visualization(payload)

    assert result is not None
    assert result["visualization_type"] == "source-code"
    assert result["data"]["source"] == "github"
    assert result["data"]["github_repo_url"] == payload["github_repo_url"]
    assert result["data"]["github_branch"] == payload["github_branch"]
    assert result["data"]["github_project_id"] == "Accenture-NEU/312826_assets"
    assert result["data"]["github_enabled"] is True
    assert result["raw_output"]["github_enabled"] is True
