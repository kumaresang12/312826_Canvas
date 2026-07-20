"""Tests for Bedrock AgentCore runtime selection and wiring."""

from pathlib import Path

import pytest

from app.models.agent import AGENT_RUNTIMES, AgentBuildRequest

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _can_import_agent_services() -> bool:
    try:
        from app.services import agent_build_service  # noqa: F401
        from app.services import agentcore_agent_service  # noqa: F401
        return True
    except Exception:
        return False


REQUIRES_BACKEND_DEPS = pytest.mark.skipif(
    not _can_import_agent_services(),
    reason="backend service deps not installed in this environment",
)


def test_agent_runtimes_include_agentcore():
    assert "bedrock_agentcore" in AGENT_RUNTIMES
    assert "azure_ai_foundry" in AGENT_RUNTIMES
    assert "lambda" in AGENT_RUNTIMES
    assert "ecs" in AGENT_RUNTIMES


def test_build_request_accepts_runtime():
    req = AgentBuildRequest(
        name="Core Agent",
        model="gpt-4",
        protocol="http",
        runtime="bedrock_agentcore",
    )
    assert req.runtime == "bedrock_agentcore"


def test_build_request_runtime_defaults_to_none():
    """None keeps Lambda/ECS until the UI ships a runtime picker."""
    req = AgentBuildRequest(name="Default Agent", model="gpt-4", protocol="http")
    assert req.runtime is None


def test_agentcore_service_source_has_langgraph_entrypoint():
    src = (BACKEND_ROOT / "src/app/services/agentcore_agent_service.py").read_text(
        encoding="utf-8"
    )
    assert "BedrockAgentCoreApp" in src
    assert "_AGENT_PY_TEMPLATE" in src
    assert "@app.entrypoint" in src
    assert "linux/arm64" in src
    assert "invoke_agent_runtime" in src
    assert "run_agentcore_build_pipeline" in src


def test_build_service_dispatches_on_runtime():
    src = (BACKEND_ROOT / "src/app/services/agent_build_service.py").read_text(
        encoding="utf-8"
    )
    assert 'runtime == "bedrock_agentcore"' in src
    assert "run_agentcore_build_pipeline" in src
    assert "resolve_agent_runtime" in src


def test_api_routes_agentcore_invoke():
    src = (BACKEND_ROOT / "src/app/api/v1/agent.py").read_text(encoding="utf-8")
    assert 'runtime == "bedrock_agentcore"' in src
    assert "invoke_agentcore_agent_sync" in src
    assert "invoke_agentcore_agent_streaming" in src


@REQUIRES_BACKEND_DEPS
def test_resolve_runtime_defaults_to_deployment_target():
    from unittest.mock import patch

    from app.services.agent_build_service import resolve_agent_runtime

    with patch("app.services.agent_build_service.settings") as mock_settings:
        mock_settings.agent_deployment_target = "ecs"
        assert resolve_agent_runtime(None) == "ecs"
        assert resolve_agent_runtime("") == "ecs"


@REQUIRES_BACKEND_DEPS
def test_resolve_runtime_accepts_agentcore():
    from app.services.agent_build_service import resolve_agent_runtime

    assert resolve_agent_runtime("bedrock_agentcore") == "bedrock_agentcore"


@REQUIRES_BACKEND_DEPS
def test_resolve_runtime_rejects_unknown():
    from app.api.exceptions import ValidationError
    from app.services.agent_build_service import resolve_agent_runtime

    with pytest.raises(ValidationError):
        resolve_agent_runtime("vertex_agent_engine")


@REQUIRES_BACKEND_DEPS
@pytest.mark.asyncio
async def test_pipeline_dispatches_http_and_a2a_agentcore():
    from unittest.mock import AsyncMock, patch

    from app.services.agent_build_service import run_build_deploy_test_pipeline

    for protocol in ("http", "a2a"):
        payload = AgentBuildRequest(
            name="Core Agent",
            model="gpt-4",
            protocol=protocol,
            runtime="bedrock_agentcore",
        )
        with patch(
            "app.services.agentcore_agent_service.run_agentcore_build_pipeline",
            new_callable=AsyncMock,
        ) as mock_ac:
            await run_build_deploy_test_pipeline(
                "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", payload
            )
            mock_ac.assert_awaited_once()
            assert mock_ac.await_args.kwargs["protocol"] == protocol


@REQUIRES_BACKEND_DEPS
@pytest.mark.asyncio
async def test_pipeline_keeps_lambda_ecs_default():
    from unittest.mock import AsyncMock, patch

    from app.services.agent_build_service import run_build_deploy_test_pipeline

    payload = AgentBuildRequest(
        name="Default Agent",
        model="gpt-4",
        protocol="http",
        runtime=None,
    )
    with patch("app.services.agent_build_service.settings") as mock_settings:
        mock_settings.agent_deployment_target = "lambda"
        with patch(
            "app.services.http_agent_service.run_http_build_pipeline",
            new_callable=AsyncMock,
        ) as mock_http:
            with patch(
                "app.services.agentcore_agent_service.run_agentcore_build_pipeline",
                new_callable=AsyncMock,
            ) as mock_ac:
                await run_build_deploy_test_pipeline(
                    "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", payload
                )
                mock_http.assert_awaited_once()
                mock_ac.assert_not_awaited()


@REQUIRES_BACKEND_DEPS
def test_agentcore_runtime_name_uses_display_name():
    from app.services.agentcore_agent_service import _agentcore_runtime_name

    name = _agentcore_runtime_name(
        "deadbeef-0000-0000-0000-000000000001",
        "http",
        "My Summarizer Agent",
    )
    assert name.startswith("my_summarizer_agent_http_")
    assert "deadbeef" in name
    assert len(name) <= 48
    assert name[0].isalpha()


@REQUIRES_BACKEND_DEPS
def test_agentcore_codegen_writes_entrypoint(tmp_path, monkeypatch):
    from app.services import agentcore_agent_service as acs

    monkeypatch.setattr(acs, "_BUILDS_DIR", tmp_path)
    payload = AgentBuildRequest(
        name="LangGraph Core",
        model="gpt-4",
        protocol="http",
        runtime="bedrock_agentcore",
        instructions="Be helpful.",
    )
    build_dir = acs.generate_agentcore_build_files(
        build_id="agentcore-http-deadbeef",
        agent_id="deadbeef-0000-0000-0000-000000000001",
        payload=payload,
        protocol="http",
        port=8080,
    )
    agent_py = (build_dir / "agent.py").read_text(encoding="utf-8")
    assert "BedrockAgentCoreApp" in agent_py
    assert "ChatLiteLLM" in agent_py
    assert "@app.entrypoint" in agent_py
    assert "StateGraph" in agent_py
    assert "bedrock-agentcore" in (build_dir / "requirements.txt").read_text()
    instructions_md = (build_dir / "instructions.md").read_text(encoding="utf-8")
    assert "Be helpful." in instructions_md
    assert "Follow these instructions strictly" in instructions_md


@REQUIRES_BACKEND_DEPS
def test_agentcore_a2a_codegen_includes_executor(tmp_path, monkeypatch):
    from app.services import agentcore_agent_service as acs

    monkeypatch.setattr(acs, "_BUILDS_DIR", tmp_path)
    payload = AgentBuildRequest(
        name="A2A LangGraph",
        model="gpt-4",
        protocol="a2a",
        runtime="bedrock_agentcore",
    )
    build_dir = acs.generate_agentcore_build_files(
        build_id="agentcore-a2a-deadbeef",
        agent_id="deadbeef-0000-0000-0000-000000000002",
        payload=payload,
        protocol="a2a",
        port=8080,
    )
    assert (build_dir / "agent_executor.py").exists()
    assert (build_dir / "a2a_server.py").exists()
    a2a_server = (build_dir / "a2a_server.py").read_text(encoding="utf-8")
    # v1 routes — not serve_a2a (that path is a2a-sdk 0.3-only)
    assert "serve_a2a" not in a2a_server
    assert "create_jsonrpc_routes" in a2a_server
    assert "create_agent_card_routes" in a2a_server
    assert "/ping" in a2a_server
    assert "AgentCard" in a2a_server
    assert "AgentInterface" in a2a_server
    assert "supported_interfaces" in a2a_server
    assert "9000" in a2a_server
    reqs = (build_dir / "requirements.txt").read_text()
    assert "a2a-sdk[http-server]>=1.0.0,<2" in reqs
    assert "sse-starlette" in reqs
    assert "protobuf" in reqs
    assert "bedrock-agentcore[a2a]" not in reqs
    dockerfile = (build_dir / "Dockerfile").read_text(encoding="utf-8")
    assert "EXPOSE 9000" in dockerfile
    assert "a2a_server.py" in dockerfile
    # HTTP AgentCore entrypoint must NOT be used for A2A
    agent_py = (build_dir / "agent.py").read_text(encoding="utf-8")
    assert "BedrockAgentCoreApp" not in agent_py
    manifest = (build_dir / "manifest.json").read_text(encoding="utf-8")
    assert '"server_protocol": "A2A"' in manifest


@REQUIRES_BACKEND_DEPS
def test_agentcore_invocations_url_and_card_path():
    from app.services.agentcore_agent_service import _agentcore_invocations_url

    arn = "arn:aws:bedrock-agentcore:us-east-1:123456789012:runtime/my_agent_a2a_deadbeef"
    url = _agentcore_invocations_url(arn, "us-east-1")
    assert url.startswith("https://bedrock-agentcore.us-east-1.amazonaws.com/runtimes/")
    assert "/invocations" in url
    assert "arn%3Aaws%3Abedrock-agentcore" in url
    assert f"{url}/.well-known/agent-card.json".endswith("/.well-known/agent-card.json")


def test_agent_build_tester_html_covers_build_request_fields():
    """Dev HTML tester must send every AgentBuildRequest attribute."""
    html = (BACKEND_ROOT / "dev/agent-build-tester.html").read_text(encoding="utf-8")
    js = (BACKEND_ROOT / "dev/agent-build-tester.js").read_text(encoding="utf-8")
    for field in (
        "name",
        "description",
        "icon",
        "instructions",
        "instruction_template",
        "model",
        "protocol",
        "runtime",
        "tools",
        "test_query",
        "bedrock_agent_role_arn",
        "aws_region",
        "em_config",
        "knowledge_files_metadata",
        "catalog_config",
    ):
        assert field in html or field in js, f"missing field in tester: {field}"
    assert "bedrock_agentcore" in html
    assert "/v1/agents/build" in js
    assert "gpt-4o-mini" in html
    assert "/v1/agents/models" in js
