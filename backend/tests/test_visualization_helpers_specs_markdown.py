"""Regression tests for non-reverse visualization markdown selection."""

import pytest

from app.helpers import visualization_helpers


@pytest.mark.asyncio
async def test_resolve_result_url_prefers_specs_field(monkeypatch: pytest.MonkeyPatch) -> None:
    async def _fake_fetch_presigned_url_content(presigned_url: str, timeout_seconds: int = 30):
        return {
            "build_id": "build-123",
            "specs": "# Example Spec\n\n- item one\n- item two",
            "result_url": presigned_url,
        }

    monkeypatch.setattr(
        visualization_helpers,
        "fetch_presigned_url_content",
        _fake_fetch_presigned_url_content,
    )

    resolved = await visualization_helpers._resolve_result_url_wrapped_markdown(
        '{"result_url": "https://example.test/presigned.json"}'
    )

    assert resolved == "# Example Spec\n\n- item one\n- item two"


@pytest.mark.asyncio
async def test_resolve_result_url_formats_json_payload_via_llm(monkeypatch: pytest.MonkeyPatch) -> None:
    async def _fake_fetch_presigned_url_content(presigned_url: str, timeout_seconds: int = 30):
        return {
            "openapi_doc": {"info": {"title": "AIRE API", "version": "1.0.0"}},
            "contract_ready": True,
            "contract_paths": 39,
        }

    async def _fake_format_non_reverse_payload_markdown_with_llm(payload):
        return "# AIRE API\n\n## Summary\n\n- Contract ready: yes"

    monkeypatch.setattr(
        visualization_helpers,
        "fetch_presigned_url_content",
        _fake_fetch_presigned_url_content,
    )
    monkeypatch.setattr(
        visualization_helpers,
        "_format_non_reverse_payload_markdown_with_llm",
        _fake_format_non_reverse_payload_markdown_with_llm,
    )

    resolved = await visualization_helpers._resolve_result_url_wrapped_markdown(
        '{"result_url": "https://example.test/presigned.json"}'
    )

    assert resolved == "# AIRE API\n\n## Summary\n\n- Contract ready: yes"


@pytest.mark.asyncio
async def test_resolve_result_url_json_payload_falls_back_when_llm_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    async def _fake_fetch_presigned_url_content(presigned_url: str, timeout_seconds: int = 30):
        return {
            "openapi_doc": {"info": {"title": "AIRE API"}},
            "contract_ready": True,
        }

    async def _fake_format_non_reverse_payload_markdown_with_llm(payload):
        return None

    monkeypatch.setattr(
        visualization_helpers,
        "fetch_presigned_url_content",
        _fake_fetch_presigned_url_content,
    )
    monkeypatch.setattr(
        visualization_helpers,
        "_format_non_reverse_payload_markdown_with_llm",
        _fake_format_non_reverse_payload_markdown_with_llm,
    )

    resolved = await visualization_helpers._resolve_result_url_wrapped_markdown(
        '{"result_url": "https://example.test/presigned.json"}'
    )

    assert isinstance(resolved, str)
    assert '"openapi_doc"' in resolved
    assert '"contract_ready": true' in resolved
