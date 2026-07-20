"""Tests for Azure AI Foundry runtime selection and wiring (parallel to AgentCore)."""

from pathlib import Path

import pytest

from app.models.agent import AGENT_RUNTIMES, AgentBuildRequest

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _can_import_foundry_service() -> bool:
    try:
        from app.services import azure_ai_foundry_agent_service  # noqa: F401
        return True
    except Exception:
        return False


REQUIRES_BACKEND_DEPS = pytest.mark.skipif(
    not _can_import_foundry_service(),
    reason="backend service deps not installed in this environment",
)


def test_agent_runtimes_include_foundry():
    assert "azure_ai_foundry" in AGENT_RUNTIMES
    assert "bedrock_agentcore" in AGENT_RUNTIMES


def test_build_request_accepts_foundry_runtime():
    req = AgentBuildRequest(
        name="Foundry Agent",
        model="gpt-4o-mini",
        protocol="http",
        runtime="azure_ai_foundry",
    )
    assert req.runtime == "azure_ai_foundry"


def test_foundry_service_source_has_invocations_entrypoint():
    src = (BACKEND_ROOT / "src/app/services/azure_ai_foundry_agent_service.py").read_text(
        encoding="utf-8"
    )
    assert "azure_ai_foundry" in src
    assert "generate_foundry_build_files" in src
    assert "run_foundry_build_pipeline" in src
    assert "invoke_foundry_agent_sync" in src
    assert "linux/amd64" in src
    assert "/invocations" in src
    # Must stay isolated from AgentCore implementation (no imports / runtime calls)
    assert "from app.services import agentcore_agent_service" not in src
    assert "import agentcore_agent_service" not in src
    assert "BedrockAgentCoreApp" not in src
    assert "invoke_agent_runtime" not in src


def test_build_service_dispatches_foundry():
    src = (BACKEND_ROOT / "src/app/services/agent_build_service.py").read_text(
        encoding="utf-8"
    )
    assert 'runtime == "azure_ai_foundry"' in src
    assert "run_foundry_build_pipeline" in src


def test_api_routes_foundry_invoke():
    src = (BACKEND_ROOT / "src/app/api/v1/agent.py").read_text(encoding="utf-8")
    assert 'runtime == "azure_ai_foundry"' in src
    assert "invoke_foundry_agent_sync" in src
    assert "invoke_foundry_agent_streaming" in src


@REQUIRES_BACKEND_DEPS
def test_foundry_agent_name_uses_display_name():
    from app.services.azure_ai_foundry_agent_service import _foundry_agent_name

    name = _foundry_agent_name(
        "deadbeef-0000-0000-0000-000000000001",
        "http",
        "My Summarizer Agent",
    )
    assert name.startswith("my-summarizer-agent-http-")
    assert "deadbeef" in name
    assert len(name) <= 63
    assert name[0].isalpha()


@REQUIRES_BACKEND_DEPS
def test_foundry_codegen_writes_entrypoint(tmp_path, monkeypatch):
    from app.services import azure_ai_foundry_agent_service as afs

    monkeypatch.setattr(afs, "_BUILDS_DIR", tmp_path)
    payload = AgentBuildRequest(
        name="LangGraph Foundry",
        model="gpt-4o-mini",
        protocol="http",
        runtime="azure_ai_foundry",
        instructions="Be helpful.",
    )
    build_dir = afs.generate_foundry_build_files(
        build_id="foundry-http-deadbeef",
        agent_id="deadbeef-0000-0000-0000-000000000001",
        payload=payload,
        protocol="http",
        port=8088,
    )
    agent_py = (build_dir / "agent.py").read_text(encoding="utf-8")
    assert "ChatLiteLLM" in agent_py
    assert "/invocations" in agent_py
    assert "/readiness" in agent_py
    assert "8088" in agent_py
    assert "Be helpful." in (build_dir / "instructions.md").read_text(encoding="utf-8")
    assert "linux/amd64" not in (build_dir / "Dockerfile").read_text()  # platform is build flag
    assert "EXPOSE 8088" in (build_dir / "Dockerfile").read_text(encoding="utf-8")


def test_tester_html_includes_foundry_runtime():
    html = (BACKEND_ROOT / "dev/agent-build-tester.html").read_text(encoding="utf-8")
    assert "azure_ai_foundry" in html
