"""Amazon Bedrock AgentCore Runtime deployment for LangGraph (HTTP + A2A) agents."""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
from uuid import UUID, uuid4

import boto3
from botocore.exceptions import ClientError

from app.core.config import settings
from app.db.engine import engine
from app.db.models import Agent
from app.models.agent import AgentBuildRequest
from app.services.http_agent_service import (
    _AGENT_PY_TEMPLATE,
    _A2A_AGENT_EXECUTOR_TEMPLATE,
    _EM_TOOL_TEMPLATE,
    _WEB_SEARCH_TOOL_TEMPLATE,
    _WEB_SEARCH_ENV_EXAMPLE,
    _find_free_port,
    _friendly_build_error,
    _sanitize_classification_context,
    _slugify,
    _web_search_env,
    _BUILDS_DIR,
)
from app.services.lambda_agent_service import (
    _aws_credential_kwargs,
    _build_and_push_to_ecr,
    _get_or_create_ecr_repository,
    _is_aws_credential_error,
    _push_to_github,
    _reset_aws_clients,
)
from sqlmodel import Session

logger = logging.getLogger(__name__)

_AGENTCORE_PLATFORM = "linux/arm64"

_AGENTCORE_DOCKERFILE = """\
FROM public.ecr.aws/docker/library/python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8080
CMD ["python", "agent.py"]
"""

# AgentCore A2A contract: ARM64 container, listen on 0.0.0.0:9000, agent card + JSON-RPC.
_AGENTCORE_A2A_DOCKERFILE = """\
FROM public.ecr.aws/docker/library/python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 9000
CMD ["python", "a2a_server.py"]
"""

_AGENTCORE_REQUIREMENTS = """\
python-dotenv>=1.0.0
bedrock-agentcore>=0.1.0
fastapi>=0.115.0
starlette>=0.37.0
uvicorn>=0.34.0
pydantic>=2.0.0
langgraph>=0.2.0
langchain>=0.3.0
langchain-core>=0.3.0
langchain-community>=0.3.0
langchain-litellm>=0.1.0
httpx>=0.27.0
requests>=2.31.0
"""

# Note: do NOT use bedrock-agentcore[a2a] / serve_a2a here — that path still
# targets a2a-sdk 0.3.x (a2a.server.apps), while CanvasAgentExecutor is v1.x.
# a2a-sdk[http-server] pulls starlette + sse-starlette; we pin them explicitly too.
_AGENTCORE_A2A_REQUIREMENTS = """\
python-dotenv>=1.0.0
a2a-sdk[http-server]>=1.0.0,<2
starlette>=0.37.0
sse-starlette>=2.0.0
uvicorn>=0.34.0
pydantic>=2.0.0
protobuf>=5.29.5,<7
langgraph>=0.2.0
langchain>=0.3.0
langchain-core>=0.3.0
langchain-community>=0.3.0
langchain-litellm>=0.1.0
httpx>=0.28.1
requests>=2.31.0
"""

# AgentCore A2A on port 9000 using a2a-sdk v1 routes (same executor as Lambda A2A).
# IAM/SigV4 is enforced by AgentCore at the edge — no in-container JWT middleware.
_AGENTCORE_A2A_SERVER_TEMPLATE = '''\
"""Bedrock AgentCore A2A server for __AGENT_NAME__.

Serves:
  POST /                            A2A JSON-RPC (message/send, …)
  GET  /.well-known/agent-card.json Agent Card discovery
  GET  /ping                        AgentCore health check

Uses a2a-sdk v1 routes on port 9000 (not bedrock_agentcore.runtime.serve_a2a,
which still requires incompatible a2a-sdk 0.3.x).
AGENTCORE_RUNTIME_URL is injected by the platform for the public card URL.
"""
import os

import uvicorn
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentSkill
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route

from agent_executor import CanvasAgentExecutor

# Platform sets this after deploy; local default for docker/dev.
_RUNTIME_URL = os.environ.get("AGENTCORE_RUNTIME_URL", "http://localhost:9000/")

agent_card = AgentCard(
    name="__AGENT_NAME__",
    description="__DESCRIPTION__",
    version="1.0.0",
    default_input_modes=["text/plain"],
    default_output_modes=["text/plain"],
    capabilities=AgentCapabilities(streaming=False),
    supported_interfaces=[
        AgentInterface(protocol_binding="JSONRPC", url=_RUNTIME_URL),
    ],
    skills=[
        AgentSkill(
            id="__AGENT_SLUG__",
            name="__AGENT_NAME__",
            description="__DESCRIPTION__",
            tags=["canvas", "a2a", "agentcore"],
        )
    ],
)

request_handler = DefaultRequestHandler(
    agent_executor=CanvasAgentExecutor(),
    task_store=InMemoryTaskStore(),
    agent_card=agent_card,
)

routes = [
    Route("/ping", lambda _request: JSONResponse({"status": "Healthy"}), methods=["GET"]),
]
routes.extend(create_agent_card_routes(agent_card))
routes.extend(create_jsonrpc_routes(request_handler, "/", enable_v0_3_compat=True))

app = Starlette(routes=routes)

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=9000)
'''

# Appended to the shared LangGraph agent.py template — AgentCore entrypoint.
_AGENTCORE_ENTRYPOINT_TAIL = '''
from bedrock_agentcore.runtime import BedrockAgentCoreApp

app = BedrockAgentCoreApp()


@app.entrypoint
async def agent_invocation(payload, context):
    """AgentCore Runtime entry — maps prompt/history/token into run_agent()."""
    if not isinstance(payload, dict):
        payload = {}
    query = (
        payload.get("prompt")
        or payload.get("query")
        or payload.get("message")
        or "No prompt found in input"
    )
    history = payload.get("history") or []
    token = payload.get("authorization_token") or payload.get("token")
    session_id = None
    if context is not None:
        session_id = getattr(context, "session_id", None) or getattr(context, "runtime_session_id", None)
    session_id = payload.get("session_id") or session_id
    result = await run_agent(query=query, session_id=session_id, token=token, history=history)
    return {
        "result": result.get("response", ""),
        "response": result.get("response", ""),
        "tool_calls": result.get("tool_calls") or [],
    }


if __name__ == "__main__":
    app.run()
'''

_control_client = None
_runtime_client = None


def _reset_agentcore_clients() -> None:
    global _control_client, _runtime_client
    _control_client = _runtime_client = None
    _reset_aws_clients()


def _get_control_client():
    global _control_client
    if _control_client is None:
        region = settings.aws_region or "us-east-1"
        _control_client = boto3.client(
            "bedrock-agentcore-control",
            region_name=region,
            **_aws_credential_kwargs(),
        )
    return _control_client


def _get_runtime_client():
    global _runtime_client
    if _runtime_client is None:
        region = settings.aws_region or "us-east-1"
        _runtime_client = boto3.client(
            "bedrock-agentcore",
            region_name=region,
            **_aws_credential_kwargs(),
        )
    return _runtime_client


def _execution_role_arn() -> str:
    role = (settings.agentcore_execution_role_arn or settings.bedrock_agent_role_arn or "").strip()
    if not role:
        raise RuntimeError(
            "AgentCore execution role not configured. "
            "Set AGENTCORE_EXECUTION_ROLE_ARN (or BEDROCK_AGENT_ROLE_ARN)."
        )
    return role


def _agentcore_runtime_name(
    agent_id: str,
    protocol: str,
    agent_name: str | None = None,
) -> str:
    """Build AgentCore agentRuntimeName from the UI display name.

    AgentCore constraint: [a-zA-Z][a-zA-Z0-9_]{0,47} (max 48).
    Format: {slug}_{protocol}_{agent_id[:8]} so names stay unique and readable.
    Falls back to canvas_{protocol}_{id} when name is empty.
    """
    slug = re.sub(r"[^a-zA-Z0-9_]", "_", (agent_name or "").strip())
    slug = re.sub(r"_+", "_", slug).strip("_").lower()
    if slug and slug[0].isdigit():
        slug = f"a_{slug}"
    suffix = f"_{protocol}_{agent_id[:8]}"
    if slug:
        slug = slug[: max(1, 48 - len(suffix))]
        safe = f"{slug}{suffix}"
    else:
        safe = f"canvas{suffix}"
    if not safe or not safe[0].isalpha():
        safe = f"a_{safe}"
    return safe[:48]


def _graph_codegen_parts(payload: AgentBuildRequest) -> dict:
    """Shared LangGraph codegen fragments (tools, graph builder) for AgentCore agents."""
    em = payload.em_config
    has_knowledge_files = bool(em and em.ingestion_ids)
    has_web_search = True
    has_tools = has_knowledge_files or has_web_search

    em_tool_import = "from em_tool import search_knowledge_base, set_subject_token" if has_knowledge_files else ""
    web_tool_import = "from web_search_tool import web_search" if has_web_search else ""
    tool_imports = "\n".join(i for i in (em_tool_import, web_tool_import) if i)
    graph_imports = "\nfrom langgraph.prebuilt import ToolNode, tools_condition" if has_tools else ""
    tool_names = (
        (["search_knowledge_base"] if has_knowledge_files else [])
        + (["web_search"] if has_web_search else [])
    )
    tools_init = f"tools = [{', '.join(tool_names)}]"
    llm_with_tools = "llm_with_tools = llm.bind_tools(tools)" if has_tools else "llm_with_tools = llm"
    invoke_method = "_with_tools" if has_tools else ""
    em_token_setup = "set_subject_token(token)" if has_knowledge_files else ""

    if has_tools:
        graph_builder = '''
def build_graph() -> StateGraph:
    graph = StateGraph(AgentState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", ToolNode(tools))
    graph.add_conditional_edges("agent", tools_condition)
    graph.add_edge("tools", "agent")
    graph.set_entry_point("agent")
    return graph.compile()

agent_graph = build_graph()'''
    else:
        graph_builder = '''
def build_graph() -> StateGraph:
    graph = StateGraph(AgentState)
    graph.add_node("agent", agent_node)
    graph.add_edge("agent", END)
    graph.set_entry_point("agent")
    return graph.compile()

agent_graph = build_graph()'''

    return {
        "has_knowledge_files": has_knowledge_files,
        "has_web_search": has_web_search,
        "tool_imports": tool_imports,
        "graph_imports": graph_imports,
        "tools_init": tools_init,
        "llm_with_tools": llm_with_tools,
        "invoke_method": invoke_method,
        "em_token_setup": em_token_setup,
        "graph_builder": graph_builder,
    }


def _write_env_file(build_dir: Path, payload: AgentBuildRequest, port: int) -> None:
    em = payload.em_config
    has_knowledge_files = bool(em and em.ingestion_ids)
    web_env = _web_search_env()
    em_env = ""
    if has_knowledge_files and em:
        em_env = (
            f"EM_BASE_URL={em.base_url or settings.em_api_url or ''}\n"
            f"EM_TENANT_ID={em.tenant_id or settings.em_tenant_id or ''}\n"
            f"EM_CLASSIFICATION_CONTEXT={_sanitize_classification_context(em.classification_context)}\n"
            f"EM_LANGUAGE={em.language or 'en'}\n"
            f"EM_SIMILARITY_PERCENTAGE={em.similarity_percentage or 60}\n"
            f"EM_CHUNK_LIMIT={em.chunk_limit or 10}\n"
            f"EM_INGESTION_IDS={','.join(em.ingestion_ids or [])}\n"
            f"EM_TOKEN_AUDIENCE={em.em_token_audience or settings.em_audience or 'enterprise-memory-backend-core'}\n"
            f"KEYCLOAK_URL={settings.keycloak_url or ''}\n"
            f"KEYCLOAK_REALM={settings.keycloak_realm or ''}\n"
            f"KEYCLOAK_CLIENT_ID={settings.keycloak_client_id or ''}\n"
            f"KEYCLOAK_CLIENT_SECRET={settings.keycloak_client_secret or ''}\n"
            f"KEYCLOAK_VERIFY_SSL={'true' if settings.keycloak_verify_ssl else 'false'}\n"
            "KEYCLOAK_ENABLED=true\n"
        )
    (build_dir / ".env").write_text(
        f"LLM_PROXY_URL={settings.llm_proxy_url or 'http://localhost:4000'}\n"
        f"LLM_PROXY_API_KEY={settings.llm_proxy_api_key or ''}\n"
        f"PORT={port}\n"
        f"{web_env}"
        f"{em_env}",
        encoding="utf-8",
    )
    (build_dir / ".env.example").write_text(
        "LLM_PROXY_URL=http://localhost:4000\n"
        "LLM_PROXY_API_KEY=\n"
        f"PORT={port}\n"
        + _WEB_SEARCH_ENV_EXAMPLE
        + (
            "EM_BASE_URL=\nEM_TENANT_ID=\nEM_CLASSIFICATION_CONTEXT=\n"
            "EM_LANGUAGE=en\nEM_SIMILARITY_PERCENTAGE=60\nEM_CHUNK_LIMIT=10\n"
            "EM_INGESTION_IDS=\nEM_TOKEN_AUDIENCE=enterprise-memory-backend-core\n"
            "KEYCLOAK_URL=\nKEYCLOAK_REALM=\nKEYCLOAK_CLIENT_ID=\n"
            "KEYCLOAK_CLIENT_SECRET=\nKEYCLOAK_VERIFY_SSL=true\nKEYCLOAK_ENABLED=true\n"
            if has_knowledge_files
            else ""
        ),
        encoding="utf-8",
    )


def generate_agentcore_build_files(
    build_id: str,
    agent_id: str,
    payload: AgentBuildRequest,
    protocol: str,
    port: int,
) -> Path:
    """Generate LangGraph + BedrockAgentCoreApp source for HTTP or A2A protocol."""
    build_dir = _BUILDS_DIR / f"build-{build_id}"
    build_dir.mkdir(parents=True, exist_ok=True)

    agent_name = payload.name
    agent_slug = _slugify(agent_name)
    description = payload.description or f"Canvas agent: {agent_name}"
    # Prefer explicit instructions; instruction_template is the product UI alternate.
    instructions = (
        (payload.instructions or "").strip()
        or (payload.instruction_template or "").strip()
        or f"You are {agent_name}. {description}"
    )
    model_id = payload.model or "gpt-4"
    parts = _graph_codegen_parts(payload)

    (build_dir / "instructions.md").write_text(
        "Follow these instructions strictly for every user message.\n\n" + instructions,
        encoding="utf-8",
    )

    agent_py = (
        _AGENT_PY_TEMPLATE
        .replace("__DISPLAY_NAME__", agent_name)
        .replace("__MODEL__", f"openai/{model_id}")
        .replace("__GRAPH_IMPORTS__", parts["graph_imports"])
        .replace("__EM_TOOL_IMPORT__", parts["tool_imports"])
        .replace("__TOOLS_INIT__", parts["tools_init"])
        .replace("__LLM_WITH_TOOLS__", parts["llm_with_tools"])
        .replace("__INVOKE_METHOD__", parts["invoke_method"])
        .replace("__GRAPH_BUILDER__", parts["graph_builder"])
        .replace("__EM_TOKEN_SETUP__", parts["em_token_setup"])
    )
    # HTTP: BedrockAgentCoreApp on 8080. A2A: LangGraph only; serve_a2a is in a2a_server.py.
    if protocol != "a2a":
        agent_py = agent_py.rstrip() + "\n" + _AGENTCORE_ENTRYPOINT_TAIL
    (build_dir / "agent.py").write_text(agent_py, encoding="utf-8")

    if parts["has_web_search"]:
        (build_dir / "web_search_tool.py").write_text(_WEB_SEARCH_TOOL_TEMPLATE, encoding="utf-8")
    if parts["has_knowledge_files"]:
        (build_dir / "em_tool.py").write_text(_EM_TOOL_TEMPLATE, encoding="utf-8")

    manifest_files = ["instructions.md", "agent.py", "requirements.txt", "Dockerfile", ".env.example"]
    if parts["has_knowledge_files"]:
        manifest_files.append("em_tool.py")
    if parts["has_web_search"]:
        manifest_files.append("web_search_tool.py")

    if protocol == "a2a":
        executor_py = _A2A_AGENT_EXECUTOR_TEMPLATE.replace("__AGENT_NAME__", agent_name)
        (build_dir / "agent_executor.py").write_text(executor_py, encoding="utf-8")
        a2a_server = (
            _AGENTCORE_A2A_SERVER_TEMPLATE
            .replace("__AGENT_NAME__", agent_name.replace("\\", "\\\\").replace('"', '\\"'))
            .replace("__DESCRIPTION__", description.replace("\\", "\\\\").replace('"', '\\"').replace("\n", " "))
            .replace("__AGENT_SLUG__", agent_slug)
        )
        (build_dir / "a2a_server.py").write_text(a2a_server, encoding="utf-8")
        manifest_files.extend(["agent_executor.py", "a2a_server.py"])
        (build_dir / "requirements.txt").write_text(_AGENTCORE_A2A_REQUIREMENTS, encoding="utf-8")
        (build_dir / "Dockerfile").write_text(_AGENTCORE_A2A_DOCKERFILE, encoding="utf-8")
        effective_port = 9000
    else:
        (build_dir / "requirements.txt").write_text(_AGENTCORE_REQUIREMENTS, encoding="utf-8")
        (build_dir / "Dockerfile").write_text(_AGENTCORE_DOCKERFILE, encoding="utf-8")
        effective_port = port

    _write_env_file(build_dir, payload, effective_port)

    manifest = {
        "build_id": f"build-{build_id}",
        "agent_id": agent_id,
        "agent_name": agent_name,
        "display_name": agent_name,
        "description": description,
        "protocol": protocol,
        "runtime": "bedrock_agentcore",
        "model": model_id,
        "port": effective_port,
        "server_protocol": "A2A" if protocol == "a2a" else "HTTP",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "built",
        "files": manifest_files,
        "agent_slug": agent_slug,
    }
    (build_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (build_dir / ".gitignore").write_text(
        ".env\n.env.*\n!.env.example\n__pycache__/\n*.pyc\n*.pyo\n.venv/\n",
        encoding="utf-8",
    )
    logger.info("AgentCore build files generated: %s (protocol=%s)", build_dir, protocol)
    return build_dir


def _build_env_variables(payload: AgentBuildRequest) -> dict[str, str]:
    env_variables = {
        "LLM_PROXY_URL": settings.llm_proxy_url or "",
        "LLM_PROXY_API_KEY": settings.llm_proxy_api_key or "",
        "WEB_SEARCH_PROVIDER": settings.web_search_provider or "parallel",
        "WEB_SEARCH_NUM_RESULTS": "5",
        "TAVILY_API_KEY": settings.tavily_api_key or "",
        "PARALLEL_API_KEY": settings.parallel_api_key or "",
        "LOG_LEVEL": "INFO",
    }
    em = payload.em_config
    if em and em.ingestion_ids:
        env_variables.update({
            "EM_BASE_URL": em.base_url or settings.em_api_url or "",
            "EM_TENANT_ID": em.tenant_id or settings.em_tenant_id or "",
            "EM_CLASSIFICATION_CONTEXT": _sanitize_classification_context(em.classification_context),
            "EM_LANGUAGE": em.language or "en",
            "EM_SIMILARITY_PERCENTAGE": str(em.similarity_percentage or 60),
            "EM_CHUNK_LIMIT": str(em.chunk_limit or 10),
            "EM_INGESTION_IDS": ",".join(em.ingestion_ids or []),
            "EM_TOKEN_AUDIENCE": em.em_token_audience or settings.em_audience or "enterprise-memory-backend-core",
            "KEYCLOAK_URL": settings.keycloak_url or "",
            "KEYCLOAK_REALM": settings.keycloak_realm or "",
            "KEYCLOAK_CLIENT_ID": settings.keycloak_client_id or "",
            "KEYCLOAK_CLIENT_SECRET": settings.keycloak_client_secret or "",
            "KEYCLOAK_VERIFY_SSL": "true" if settings.keycloak_verify_ssl else "false",
            "KEYCLOAK_ENABLED": "true",
        })
    return env_variables


def _find_existing_runtime(runtime_name: str) -> dict | None:
    """Return an existing AgentCore runtime summary by name, if present."""
    client = _get_control_client()
    try:
        next_token = None
        while True:
            kwargs: dict = {"maxResults": 100}
            if next_token:
                kwargs["nextToken"] = next_token
            page = client.list_agent_runtimes(**kwargs)
            for item in page.get("agentRuntimes", page.get("agentRuntimeSummaries", [])):
                name = item.get("agentRuntimeName") or item.get("name")
                if name == runtime_name:
                    return item
            next_token = page.get("nextToken")
            if not next_token:
                break
    except Exception as exc:
        # list may be unavailable in some regions/accounts — fall through to create.
        logger.warning("list_agent_runtimes failed (%s); will try create", exc)
    return None


def _wait_for_runtime_ready(agent_runtime_id: str, timeout: int = 900) -> dict:
    client = _get_control_client()
    deadline = time.time() + timeout
    while time.time() < deadline:
        resp = client.get_agent_runtime(agentRuntimeId=agent_runtime_id)
        status = resp.get("status") or resp.get("agentRuntime", {}).get("status", "")
        if status in ("READY", "ACTIVE", "CREATE_COMPLETE", "UPDATE_COMPLETE"):
            return resp
        if status in ("CREATE_FAILED", "UPDATE_FAILED", "FAILED", "DELETED"):
            raise RuntimeError(f"AgentCore runtime entered terminal status: {status}")
        time.sleep(5)
    raise RuntimeError(f"AgentCore runtime did not become READY within {timeout}s")


def _agentcore_invocations_url(runtime_arn: str, region: str | None = None) -> str:
    """Public AgentCore invocations base URL (agent card lives under this path)."""
    region = region or settings.aws_region or "us-east-1"
    encoded = quote(runtime_arn, safe="")
    return f"https://bedrock-agentcore.{region}.amazonaws.com/runtimes/{encoded}/invocations"


def _create_or_update_runtime(
    *,
    runtime_name: str,
    image_uri: str,
    role_arn: str,
    description: str,
    env_variables: dict[str, str],
    server_protocol: str | None = None,
) -> dict:
    client = _get_control_client()
    network_mode = settings.agentcore_network_mode or "PUBLIC"
    artifact = {"containerConfiguration": {"containerUri": image_uri}}
    existing = _find_existing_runtime(runtime_name)
    # Only set for A2A so existing HTTP runtimes keep prior create behavior.
    protocol_kw: dict = {}
    if server_protocol:
        protocol_kw["protocolConfiguration"] = {"serverProtocol": server_protocol}

    def _call_update(runtime_id: str, with_env: bool) -> None:
        kwargs = {
            "agentRuntimeId": runtime_id,
            "agentRuntimeArtifact": artifact,
            "roleArn": role_arn,
            "networkConfiguration": {"networkMode": network_mode},
            "description": description[:200] if description else runtime_name,
            **protocol_kw,
        }
        if with_env:
            kwargs["environmentVariables"] = env_variables
        client.update_agent_runtime(**kwargs)

    def _call_create(with_env: bool) -> dict:
        kwargs = {
            "agentRuntimeName": runtime_name,
            "agentRuntimeArtifact": artifact,
            "roleArn": role_arn,
            "networkConfiguration": {"networkMode": network_mode},
            "description": description[:200] if description else runtime_name,
            **protocol_kw,
        }
        if with_env:
            kwargs["environmentVariables"] = env_variables
        return client.create_agent_runtime(**kwargs)

    if existing:
        runtime_id = existing.get("agentRuntimeId") or existing.get("id")
        if not runtime_id:
            raise RuntimeError(f"Existing AgentCore runtime '{runtime_name}' missing id")
        logger.info(
            "Updating AgentCore runtime %s (%s) serverProtocol=%s",
            runtime_name, runtime_id, server_protocol or "(default)",
        )
        try:
            _call_update(runtime_id, with_env=True)
        except ClientError as exc:
            if "environmentVariables" in str(exc) or "Unknown" in str(exc):
                logger.warning("update_agent_runtime without environmentVariables: %s", exc)
                _call_update(runtime_id, with_env=False)
            else:
                raise
        return _wait_for_runtime_ready(runtime_id)

    logger.info(
        "Creating AgentCore runtime %s serverProtocol=%s",
        runtime_name, server_protocol or "(default)",
    )
    try:
        resp = _call_create(with_env=True)
    except ClientError as exc:
        if "environmentVariables" in str(exc) or "UnknownParameter" in str(exc):
            logger.warning("create_agent_runtime without environmentVariables: %s", exc)
            resp = _call_create(with_env=False)
        else:
            raise

    runtime_id = resp.get("agentRuntimeId") or (resp.get("agentRuntime") or {}).get("agentRuntimeId")
    if not runtime_id:
        raise RuntimeError(f"create_agent_runtime response missing agentRuntimeId: {resp}")
    return _wait_for_runtime_ready(runtime_id)


async def deploy_agent_to_agentcore(
    agent_id: str,
    build_dir: Path,
    agent_name: str,
    tenant_id: str,
    payload: AgentBuildRequest,
    protocol: str,
) -> tuple[dict, dict | None]:
    """
    Push source, build ARM64 image, create/update AgentCore Runtime.
    Returns (agentcore_config, source_meta).
    """
    from app.services.agent_build_service import set_build_progress
    from app.services import build_events

    loop = asyncio.get_event_loop()
    runtime_name = _agentcore_runtime_name(agent_id, protocol, agent_name)
    image_tag = f"agentcore-{agent_id[:8]}-{int(time.time())}"
    env_variables = _build_env_variables(payload)
    role_arn = _execution_role_arn()

    build_events.emit(agent_id, {"type": "status", "step": "1/4", "message": "Preparing your agent…"})
    set_build_progress(agent_id, "1/4", "Preparing your agent…")
    try:
        source_meta = await loop.run_in_executor(
            None,
            lambda: _push_to_github(
                build_dir, agent_id, agent_name, tenant_id, is_update=True, protocol=protocol,
            ),
        )
    except Exception as gh_exc:
        logger.warning("GitHub push failed for AgentCore agent %s (%s)", agent_id, gh_exc)
        source_meta = None

    build_events.emit(agent_id, {"type": "status", "step": "2/4", "message": "Getting things ready…"})
    set_build_progress(agent_id, "2/4", "Getting things ready…")
    repo_uri = await loop.run_in_executor(
        None, lambda: _get_or_create_ecr_repository("reinvention-ai/agent-source-code"),
    )

    build_events.emit(agent_id, {"type": "status", "step": "3/4", "message": "Building your agent…"})
    set_build_progress(agent_id, "3/4", "Building your agent…")
    image_uri, build_method = await loop.run_in_executor(
        None,
        lambda: _build_and_push_to_ecr(
            build_dir,
            f"canvas-agentcore-{agent_id[:8]}",
            repo_uri,
            image_tag,
            env_vars=env_variables,
            platform=_AGENTCORE_PLATFORM,
        ),
    )
    logger.info("AgentCore image ready via %s: %s", build_method, image_uri)

    build_events.emit(agent_id, {"type": "status", "step": "4/4", "message": "Deploying to AgentCore…"})
    set_build_progress(agent_id, "4/4", "Deploying to AgentCore…")
    server_protocol = "A2A" if protocol == "a2a" else None
    ready = await loop.run_in_executor(
        None,
        lambda: _create_or_update_runtime(
            runtime_name=runtime_name,
            image_uri=image_uri,
            role_arn=role_arn,
            description=payload.description or agent_name,
            env_variables=env_variables,
            server_protocol=server_protocol,
        ),
    )

    runtime_id = ready.get("agentRuntimeId") or (ready.get("agentRuntime") or {}).get("agentRuntimeId")
    runtime_arn = (
        ready.get("agentRuntimeArn")
        or (ready.get("agentRuntime") or {}).get("agentRuntimeArn")
    )
    region = settings.aws_region or "us-east-1"
    if not runtime_arn and runtime_id:
        # Construct ARN when API returns only the id.
        account = image_uri.split(".")[0]
        runtime_arn = f"arn:aws:bedrock-agentcore:{region}:{account}:runtime/{runtime_id}"

    if not runtime_arn:
        raise RuntimeError(f"AgentCore deploy succeeded but ARN missing: {ready}")

    invocations_url = _agentcore_invocations_url(runtime_arn, region)
    agentcore_config = {
        "agent_runtime_arn": runtime_arn,
        "agent_runtime_id": runtime_id,
        "agent_runtime_name": runtime_name,
        "qualifier": "DEFAULT",
        "region": region,
        "image_uri": image_uri,
        "protocol": protocol,
        "server_protocol": "A2A" if protocol == "a2a" else "HTTP",
        "invocations_url": invocations_url,
        "agent_card_url": f"{invocations_url}/.well-known/agent-card.json",
    }
    return agentcore_config, source_meta


def _update_agent(agent_id: str, fields: dict) -> None:
    try:
        with Session(engine) as session:
            agent = session.get(Agent, UUID(agent_id))
            if agent:
                for key, value in fields.items():
                    setattr(agent, key, value)
                agent.updated_at = datetime.now(timezone.utc)
                session.add(agent)
                session.commit()
    except Exception as exc:
        logger.error("Failed to update agent %s: %s", agent_id, exc)


async def run_agentcore_build_pipeline(
    agent_id: str,
    payload: AgentBuildRequest,
    access_token: str | None = None,
    protocol: str = "http",
) -> None:
    """Build LangGraph agent and deploy to Amazon Bedrock AgentCore Runtime."""
    from app.services import build_events

    source_meta: dict | None = None
    build_dir: Path | None = None
    protocol = protocol if protocol in ("http", "a2a") else "http"

    try:
        logger.info(
            "AgentCore build starting — agent: %s, protocol: %s, model: %s",
            agent_id, protocol, payload.model or "gpt-4",
        )
        build_id = f"agentcore-{protocol}-{agent_id[:8]}"
        port = _find_free_port()

        if payload.em_config is not None:
            from app.services.agent_build_service import get_agent_by_id
            agent_record = get_agent_by_id(
                agent_id=agent_id,
                tenant_id=payload.em_config.tenant_id or "",
            )
            if not agent_record:
                with Session(engine) as _s:
                    _row = _s.get(Agent, UUID(agent_id))
                    agent_record = _row.model_dump(mode="json") if _row else {}
            kf_ingestion_ids = [
                kf["ingestion_id"]
                for kf in (agent_record.get("knowledge_files") or [])
                if kf.get("ingestion_id")
            ]
            if kf_ingestion_ids:
                existing = list(payload.em_config.ingestion_ids or [])
                merged = list(dict.fromkeys(existing + kf_ingestion_ids))
                payload = payload.model_copy(
                    update={"em_config": payload.em_config.model_copy(update={"ingestion_ids": merged})}
                )

        build_dir = await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: generate_agentcore_build_files(build_id, agent_id, payload, protocol, port),
        )
        build_dir = Path(build_dir)

        _update_agent(agent_id, {"build_id": f"build-{build_id}", "status": "PREPARING"})
        build_events.emit(
            agent_id,
            {"type": "status", "status": "PREPARING", "message": "Setting up AgentCore runtime…"},
        )

        tenant_id = ""
        with Session(engine) as _s:
            _agent = _s.get(Agent, UUID(agent_id))
            if _agent:
                tenant_id = _agent.tenant_id or ""

        agentcore_config, source_meta = await deploy_agent_to_agentcore(
            agent_id, build_dir, payload.name, tenant_id, payload, protocol,
        )

        runtime_config: dict = {
            "type": protocol,
            "protocol": protocol,
            "runtime": "bedrock_agentcore",
            "deployment": "bedrock_agentcore",
            "build_dir": str(build_dir),
            "agentcore_config": agentcore_config,
            "em_config": payload.em_config.model_dump() if payload.em_config else None,
        }
        # Keep protocol-shaped stubs so existing UI code that peeks at
        # http_config / a2a_config does not break — invoke uses agentcore_config.
        if protocol == "a2a":
            runtime_config["a2a_config"] = {
                "url": agentcore_config.get("invocations_url") or agentcore_config["agent_runtime_arn"],
                "agent_card_url": agentcore_config.get("agent_card_url"),
                "agent_name": payload.name,
                "transport": "bedrock_agentcore",
                "server_protocol": "A2A",
            }
        else:
            runtime_config["http_config"] = {
                "url": agentcore_config["agent_runtime_arn"],
                "http_method": "POST",
                "auth": {"type": "none"},
                "headers": {},
                "timeout": settings.agent_invoke_timeout,
                "message_field": "prompt",
                "response_field": "result",
                "transport": "bedrock_agentcore",
            }

        update_payload: dict = {
            "status": "PREPARED",
            "build_id": f"build-{build_id}",
            "deploy_url": agentcore_config["agent_runtime_arn"],
            "runtime_config": runtime_config,
            "source_config": source_meta or None,
        }
        if payload.knowledge_files_metadata:
            update_payload["knowledge_files"] = [kf.model_dump() for kf in payload.knowledge_files_metadata]
        elif payload.em_config and payload.em_config.ingestion_ids:
            update_payload["knowledge_files"] = [
                {"ingestion_id": iid} for iid in payload.em_config.ingestion_ids
            ]
        _update_agent(agent_id, update_payload)
        build_events.emit(
            agent_id,
            {
                "type": "ready",
                "status": "PREPARED",
                "deploy_url": agentcore_config["agent_runtime_arn"],
            },
        )
        logger.info(
            "AgentCore build complete — agent: %s, arn: %s",
            agent_id, agentcore_config["agent_runtime_arn"],
        )

    except Exception as exc:
        if _is_aws_credential_error(exc):
            _reset_agentcore_clients()
        logger.error("AgentCore build failed — agent: %s, error: %s", agent_id, exc, exc_info=True)
        user_error = _friendly_build_error(exc)
        failed_payload: dict = {"status": "FAILED", "build_error": user_error}
        if source_meta:
            failed_payload["source_config"] = source_meta
        _update_agent(agent_id, failed_payload)
        build_events.emit(agent_id, {"type": "failed", "status": "FAILED", "error": user_error})

    finally:
        if build_dir and build_dir.exists():
            if settings.keep_build_dir:
                logger.info("KEEP_BUILD_DIR set — preserving AgentCore build dir: %s", build_dir)
            else:
                try:
                    import shutil
                    shutil.rmtree(build_dir, ignore_errors=True)
                except Exception as exc:
                    logger.warning("Failed to clean AgentCore build dir %s: %s", build_dir, exc)


def _parse_agentcore_http_response(data) -> tuple[str, list]:
    if isinstance(data, str):
        return data, []
    if isinstance(data, dict):
        output = str(
            data.get("result")
            or data.get("response")
            or data.get("output")
            or data.get("message")
            or ""
        )
        tool_calls = data.get("tool_calls") if isinstance(data.get("tool_calls"), list) else []
        return output, tool_calls
    return str(data), []


def _parse_agentcore_a2a_response(data: dict) -> tuple[str, list, str | None]:
    """Extract text/tool_calls/context from A2A JSON-RPC result."""
    if "error" in data:
        err = data["error"] or {}
        raise RuntimeError(f"A2A error {err.get('code')}: {err.get('message')}")
    result = data.get("result") or {}
    if not isinstance(result, dict):
        return str(result), [], None
    status = result.get("status") or {}
    if status.get("state") == "failed":
        parts = ((status.get("message") or {}).get("parts") or [{}])
        fail_text = parts[0].get("text", "unknown error") if isinstance(parts[0], dict) else "unknown error"
        raise RuntimeError(f"A2A task failed: {fail_text}")
    text = ""
    tool_calls: list = []
    for artifact in result.get("artifacts") or []:
        if not isinstance(artifact, dict):
            continue
        artifact_name = artifact.get("name")
        for part in artifact.get("parts") or []:
            if not isinstance(part, dict):
                continue
            part_text = ""
            if part.get("kind") == "text":
                part_text = part.get("text", "")
            elif isinstance(part.get("root"), dict) and part["root"].get("kind") == "text":
                part_text = part["root"].get("text", "")
            if not part_text:
                continue
            if artifact_name == "tool_calls":
                try:
                    parsed = json.loads(part_text)
                    if isinstance(parsed, list):
                        tool_calls = parsed
                except Exception:
                    pass
            else:
                text += part_text
    return text, tool_calls, result.get("contextId")


def get_agentcore_agent_card(agentcore_config: dict, session_id: str | None = None) -> dict:
    """Fetch A2A agent card via AgentCore GetAgentCard API."""
    arn = agentcore_config.get("agent_runtime_arn")
    if not arn:
        raise RuntimeError("agentcore_config missing agent_runtime_arn")
    qualifier = agentcore_config.get("qualifier") or "DEFAULT"
    runtime_session_id = (session_id or f"canvas-card-{int(time.time())}")[:100]
    if len(runtime_session_id) < 33:
        runtime_session_id = (runtime_session_id + ("0" * 33))[:33]
    client = _get_runtime_client()
    resp = client.get_agent_card(
        agentRuntimeArn=arn,
        qualifier=qualifier,
        runtimeSessionId=runtime_session_id,
    )
    # API may return the card nested or as the body itself.
    if isinstance(resp, dict) and "agentCard" in resp:
        return resp["agentCard"]
    if isinstance(resp, dict) and "name" in resp:
        return resp
    return resp if isinstance(resp, dict) else {"raw": resp}


def invoke_agentcore_agent_sync(
    agentcore_config: dict,
    message: str,
    session_id: str,
    access_token: str | None = None,
    history: list[dict] | None = None,
    context_id: str | None = None,
) -> dict:
    """Invoke a deployed AgentCore runtime. Blocking — use run_in_executor in async contexts.

    HTTP protocol: JSON {prompt/...} payload.
    A2A protocol: JSON-RPC message/send (passed through by AgentCore to port 9000).
    """
    from app.services.http_agent_service import _validate_forwarded_user_token

    _validate_forwarded_user_token(access_token)

    arn = agentcore_config.get("agent_runtime_arn")
    if not arn:
        raise RuntimeError("agentcore_config missing agent_runtime_arn")

    qualifier = agentcore_config.get("qualifier") or "DEFAULT"
    # AgentCore requires runtimeSessionId length in [33, 100].
    runtime_session_id = (context_id or session_id or f"canvas-{int(time.time())}")[:100]
    if len(runtime_session_id) < 33:
        runtime_session_id = (runtime_session_id + ("0" * 33))[:33]

    is_a2a = (
        (agentcore_config.get("server_protocol") or "").upper() == "A2A"
        or agentcore_config.get("protocol") == "a2a"
    )
    if is_a2a:
        metadata: dict = {}
        if access_token:
            metadata["authorization_token"] = access_token
        if history:
            metadata["history"] = history
        payload = {
            "jsonrpc": "2.0",
            "id": str(uuid4()),
            "method": "message/send",
            "params": {
                "message": {
                    "role": "user",
                    "parts": [{"kind": "text", "text": message}],
                    "messageId": str(uuid4()),
                    **({"metadata": metadata} if metadata else {}),
                },
                "contextId": context_id or session_id,
            },
        }
    else:
        payload = {
            "prompt": message,
            "query": message,
            "session_id": session_id,
            "history": history or [],
        }
        if access_token:
            payload["authorization_token"] = access_token

    start = time.perf_counter()
    client = _get_runtime_client()
    resp = client.invoke_agent_runtime(
        agentRuntimeArn=arn,
        qualifier=qualifier,
        runtimeSessionId=runtime_session_id,
        payload=json.dumps(payload).encode("utf-8"),
        contentType="application/json",
        accept="application/json",
    )

    body = resp.get("response")
    if hasattr(body, "read"):
        raw = body.read()
    else:
        raw = body
    if isinstance(raw, (bytes, bytearray)):
        raw = raw.decode("utf-8")
    data = json.loads(raw) if isinstance(raw, str) and raw else (raw or {})

    a2a_context = None
    if is_a2a and isinstance(data, dict):
        output, tool_calls, a2a_context = _parse_agentcore_a2a_response(data)
    else:
        output, tool_calls = _parse_agentcore_http_response(data)

    return {
        "output": output,
        "elapsed": time.perf_counter() - start,
        "tool_calls": tool_calls,
        "context_id": a2a_context or runtime_session_id,
    }


def invoke_agentcore_agent_streaming(
    agentcore_config: dict,
    message: str,
    session_id: str,
    result_queue,
    access_token: str | None = None,
    history: list[dict] | None = None,
    context_id: str | None = None,
) -> None:
    """Invoke AgentCore and push chunks to result_queue (daemon thread)."""
    try:
        result = invoke_agentcore_agent_sync(
            agentcore_config,
            message,
            session_id,
            access_token=access_token,
            history=history,
            context_id=context_id,
        )
        text = result["output"]
        for i in range(0, max(len(text), 1), 30):
            result_queue.put(text[i : i + 30])
        if result.get("context_id"):
            result_queue.put({"__a2a_context_id__": result["context_id"]})
        tool_calls = result.get("tool_calls") or []
        if tool_calls:
            result_queue.put({"__tool_calls__": tool_calls})
    except Exception as exc:
        result_queue.put(exc)
    finally:
        result_queue.put(None)


def delete_agentcore_runtime(agent_id: str, runtime_config: dict | None) -> None:
    """Delete the AgentCore Runtime for an agent (best-effort)."""
    rc = runtime_config or {}
    agentcore = rc.get("agentcore_config") or {}
    runtime_id = agentcore.get("agent_runtime_id")
    runtime_name = agentcore.get("agent_runtime_name")
    try:
        client = _get_control_client()
        if not runtime_id and runtime_name:
            existing = _find_existing_runtime(runtime_name)
            runtime_id = (existing or {}).get("agentRuntimeId") or (existing or {}).get("id")
        if not runtime_id:
            logger.info("Delete [%s]: no AgentCore runtime id — skipping", agent_id)
            return
        client.delete_agent_runtime(agentRuntimeId=runtime_id)
        logger.info("Delete [%s]: deleted AgentCore runtime %s", agent_id, runtime_id)
    except Exception as exc:
        logger.warning("Delete [%s]: could not delete AgentCore runtime: %s", agent_id, exc)
