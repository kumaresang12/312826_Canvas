"""Azure AI Foundry Hosted Agent deployment for LangGraph (HTTP + A2A) agents.

Parallel to Amazon Bedrock AgentCore — intentionally separate module.
Do not import or modify agentcore_agent_service from here.
"""

from __future__ import annotations

import asyncio
import json
import logging
import queue
import re
import shutil
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

import httpx
from sqlmodel import Session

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

logger = logging.getLogger(__name__)

# Foundry Hosted Agents require linux/amd64 (NOT arm64).
_FOUNDRY_PLATFORM = "linux/amd64"
_FOUNDRY_PORT = 8088
_AZURE_AI_SCOPE = "https://ai.azure.com/.default"

_FOUNDRY_DOCKERFILE = """\
FROM public.ecr.aws/docker/library/python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8088
CMD ["python", "agent.py"]
"""

_FOUNDRY_REQUIREMENTS = """\
python-dotenv>=1.0.0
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
azure-ai-agentserver-invocations>=1.0.0b0
"""

_FOUNDRY_A2A_REQUIREMENTS = _FOUNDRY_REQUIREMENTS + """\
python-jose[cryptography]>=3.3.0
a2a-sdk>=1.0.0
"""

# Appended to shared LangGraph agent.py — Foundry Invocations + /readiness on 8088.
_FOUNDRY_ENTRYPOINT_TAIL = '''
# --- Azure AI Foundry Hosted Agent entry (Invocations protocol, port 8088) ---
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
import uvicorn

foundry_app = FastAPI(title="Canvas Foundry Agent")


@foundry_app.get("/readiness")
async def readiness():
    return {"status": "ok"}


@foundry_app.post("/invocations")
async def invocations(request: Request):
    """Foundry Invocations protocol handler."""
    try:
        payload = await request.json()
    except Exception:
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    query = (
        payload.get("message")
        or payload.get("prompt")
        or payload.get("query")
        or payload.get("input")
        or "No prompt found in input"
    )
    if isinstance(query, dict):
        query = query.get("text") or query.get("content") or str(query)
    history = payload.get("history") or []
    token = payload.get("authorization_token") or payload.get("token")
    session_id = payload.get("session_id")
    result = await run_agent(query=str(query), session_id=session_id, token=token, history=history)
    return JSONResponse({
        "result": result.get("response", ""),
        "response": result.get("response", ""),
        "tool_calls": result.get("tool_calls") or [],
    })


if __name__ == "__main__":
    uvicorn.run(foundry_app, host="0.0.0.0", port=8088)
'''


def _foundry_agent_name(agent_id: str, protocol: str, agent_name: str | None = None) -> str:
    """Foundry agent names: alphanumeric + hyphens, max 63."""
    slug = re.sub(r"[^a-z0-9-]", "-", (agent_name or "").lower().strip())
    slug = re.sub(r"-+", "-", slug).strip("-")
    suffix = f"-{protocol}-{agent_id[:8]}"
    if slug:
        slug = slug[: max(1, 63 - len(suffix))]
        name = f"{slug}{suffix}"
    else:
        name = f"canvas{suffix}"
    if not name[0].isalpha():
        name = f"a-{name}"
    return name[:63]


def _graph_codegen_parts(payload: AgentBuildRequest) -> dict:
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
    em_token_setup = "set_subject_token(token)" if has_knowledge_files else "pass"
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


def _write_env_file(build_dir: Path, payload: AgentBuildRequest) -> None:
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
        f"PORT={_FOUNDRY_PORT}\n"
        f"{web_env}"
        f"{em_env}",
        encoding="utf-8",
    )
    (build_dir / ".env.example").write_text(
        "LLM_PROXY_URL=http://localhost:4000\n"
        "LLM_PROXY_API_KEY=\n"
        f"PORT={_FOUNDRY_PORT}\n"
        + _WEB_SEARCH_ENV_EXAMPLE
        + (
            "EM_BASE_URL=\nEM_TENANT_ID=\nEM_CLASSIFICATION_CONTEXT=\n"
            if has_knowledge_files
            else ""
        ),
        encoding="utf-8",
    )


def generate_foundry_build_files(
    build_id: str,
    agent_id: str,
    payload: AgentBuildRequest,
    protocol: str,
    port: int,
) -> Path:
    """Generate LangGraph + Foundry Invocations source for HTTP or A2A protocol."""
    build_dir = _BUILDS_DIR / f"build-{build_id}"
    build_dir.mkdir(parents=True, exist_ok=True)

    agent_name = payload.name
    agent_slug = _slugify(agent_name)
    description = payload.description or f"Canvas agent: {agent_name}"
    instructions = (
        (payload.instructions or "").strip()
        or (payload.instruction_template or "").strip()
        or f"You are {agent_name}. {description}"
    )
    model_id = payload.model or "gpt-4o-mini"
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
    agent_py = agent_py.rstrip() + "\n" + _FOUNDRY_ENTRYPOINT_TAIL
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
        manifest_files.append("agent_executor.py")
        (build_dir / "requirements.txt").write_text(_FOUNDRY_A2A_REQUIREMENTS, encoding="utf-8")
    else:
        (build_dir / "requirements.txt").write_text(_FOUNDRY_REQUIREMENTS, encoding="utf-8")

    (build_dir / "Dockerfile").write_text(_FOUNDRY_DOCKERFILE, encoding="utf-8")
    _write_env_file(build_dir, payload)

    manifest = {
        "build_id": f"build-{build_id}",
        "agent_id": agent_id,
        "agent_name": agent_name,
        "display_name": agent_name,
        "description": description,
        "protocol": protocol,
        "runtime": "azure_ai_foundry",
        "model": model_id,
        "port": port or _FOUNDRY_PORT,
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
    logger.info("Foundry build files generated: %s (protocol=%s)", build_dir, protocol)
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
        "MODEL_DEPLOYMENT_NAME": payload.model or "gpt-4o-mini",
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


def _require_foundry_settings() -> None:
    missing = []
    if not (settings.azure_foundry_project_endpoint or "").strip():
        missing.append("AZURE_FOUNDRY_PROJECT_ENDPOINT")
    if not (settings.azure_tenant_id or "").strip():
        missing.append("AZURE_TENANT_ID")
    if not (settings.azure_client_id or "").strip():
        missing.append("AZURE_CLIENT_ID")
    if not (settings.azure_client_secret or "").strip():
        missing.append("AZURE_CLIENT_SECRET")
    if missing:
        raise RuntimeError(
            "Azure AI Foundry is not configured. Set: " + ", ".join(missing)
        )


def get_foundry_access_token() -> str:
    """Client-credentials token for https://ai.azure.com/.default."""
    _require_foundry_settings()
    token_url = (
        f"https://login.microsoftonline.com/{settings.azure_tenant_id}/oauth2/v2.0/token"
    )
    data = {
        "grant_type": "client_credentials",
        "client_id": settings.azure_client_id,
        "client_secret": settings.azure_client_secret,
        "scope": _AZURE_AI_SCOPE,
    }
    with httpx.Client(timeout=30.0) as client:
        resp = client.post(token_url, data=data)
        resp.raise_for_status()
        token = resp.json().get("access_token")
    if not token:
        raise RuntimeError("Azure token response missing access_token")
    return token


def _project_base() -> str:
    return (settings.azure_foundry_project_endpoint or "").rstrip("/")


def _api_version() -> str:
    return (settings.azure_foundry_api_version or "v1").strip() or "v1"


def _auth_headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Foundry-Features": "HostedAgents=V1Preview",
    }


def _build_and_push_acr_image(build_dir: Path, image_tag: str) -> str:
    """Build linux/amd64 image and push to ACR. Returns full image URI."""
    prebuilt = (settings.azure_foundry_prebuilt_image or "").strip()
    if prebuilt:
        logger.info("Using prebuilt Foundry image: %s", prebuilt)
        return prebuilt

    login_server = (settings.azure_acr_login_server or "").strip()
    repo = (settings.azure_acr_repository or "canvas-foundry-agents").strip()
    if not login_server:
        raise RuntimeError(
            "AZURE_ACR_LOGIN_SERVER is required to build/push images "
            "(or set AZURE_FOUNDRY_PREBUILT_IMAGE to skip Docker)."
        )
    if not shutil.which("docker"):
        raise RuntimeError(
            "docker CLI not found. Install Docker, or set AZURE_FOUNDRY_PREBUILT_IMAGE."
        )

    image_uri = f"{login_server}/{repo}:{image_tag}"
    # ACR login via admin or service principal username = client_id
    login = subprocess.run(
        [
            "docker", "login", login_server,
            "-u", settings.azure_client_id,
            "-p", settings.azure_client_secret,
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if login.returncode != 0:
        raise RuntimeError(
            f"docker login to ACR failed: {(login.stderr or login.stdout or '')[:500]}"
        )

    build = subprocess.run(
        [
            "docker", "build",
            "--platform", _FOUNDRY_PLATFORM,
            "-t", image_uri,
            str(build_dir),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if build.returncode != 0:
        raise RuntimeError(
            f"docker build failed: {(build.stderr or build.stdout or '')[:1500]}"
        )

    push = subprocess.run(
        ["docker", "push", image_uri],
        capture_output=True,
        text=True,
        check=False,
    )
    if push.returncode != 0:
        raise RuntimeError(
            f"docker push failed: {(push.stderr or push.stdout or '')[:1500]}"
        )
    logger.info("Pushed Foundry image %s", image_uri)
    return image_uri


def _create_or_update_hosted_agent(
    agent_name: str,
    image_uri: str,
    description: str,
    env_variables: dict[str, str],
    token: str,
) -> dict:
    """Create Foundry hosted agent (version 1) via REST and wait until active."""
    base = _project_base()
    api = _api_version()
    headers = _auth_headers(token)
    body = {
        "name": agent_name,
        "definition": {
            "kind": "hosted",
            "container_configuration": {"image": image_uri},
            "cpu": settings.azure_foundry_cpu or "1",
            "memory": settings.azure_foundry_memory or "2Gi",
            "protocol_versions": [
                {"protocol": "invocations", "version": "1.0.0"},
            ],
            "environment_variables": env_variables,
        },
    }
    # Prefer create; if exists, create a new version.
    create_url = f"{base}/agents?api-version={api}"
    with httpx.Client(timeout=120.0) as client:
        resp = client.post(create_url, headers=headers, json=body)
        if resp.status_code in (409, 400) and "already" in (resp.text or "").lower():
            version_url = f"{base}/agents/{agent_name}/versions?api-version={api}"
            resp = client.post(
                version_url,
                headers=headers,
                json={"definition": body["definition"]},
            )
        if resp.status_code >= 400:
            raise RuntimeError(
                f"Foundry create agent failed ({resp.status_code}): {resp.text[:1500]}"
            )
        created = resp.json()

    version = str(created.get("version") or created.get("id") or "1")
    return _wait_for_version_active(agent_name, version, token)


def _wait_for_version_active(agent_name: str, version: str, token: str, timeout: int = 900) -> dict:
    base = _project_base()
    api = _api_version()
    headers = _auth_headers(token)
    url = f"{base}/agents/{agent_name}/versions/{version}?api-version={api}"
    deadline = time.time() + timeout
    last: dict = {}
    with httpx.Client(timeout=60.0) as client:
        while time.time() < deadline:
            resp = client.get(url, headers=headers)
            if resp.status_code >= 400:
                raise RuntimeError(
                    f"Foundry get version failed ({resp.status_code}): {resp.text[:800]}"
                )
            last = resp.json()
            status = (last.get("status") or "").lower()
            if status == "active":
                return last
            if status == "failed":
                raise RuntimeError(f"Foundry provisioning failed: {last.get('error') or last}")
            time.sleep(5)
    raise RuntimeError(f"Foundry agent did not become active within {timeout}s: {last}")


async def deploy_agent_to_foundry(
    agent_id: str,
    build_dir: Path,
    agent_name: str,
    tenant_id: str,
    payload: AgentBuildRequest,
    protocol: str,
) -> tuple[dict, dict | None]:
    """Build amd64 image → ACR → create Foundry hosted agent. Returns (foundry_config, source_meta)."""
    from app.services.agent_build_service import set_build_progress
    from app.services import build_events

    loop = asyncio.get_event_loop()
    foundry_name = _foundry_agent_name(agent_id, protocol, agent_name)
    image_tag = f"foundry-{agent_id[:8]}-{int(time.time())}"
    env_variables = _build_env_variables(payload)

    build_events.emit(agent_id, {"type": "status", "step": "1/4", "message": "Preparing your agent…"})
    set_build_progress(agent_id, "1/4", "Preparing your agent…")
    source_meta = {
        "runtime": "azure_ai_foundry",
        "build_dir": str(build_dir),
        "tenant_id": tenant_id,
    }

    build_events.emit(agent_id, {"type": "status", "step": "2/4", "message": "Getting Azure token…"})
    set_build_progress(agent_id, "2/4", "Getting Azure token…")
    token = await loop.run_in_executor(None, get_foundry_access_token)

    build_events.emit(agent_id, {"type": "status", "step": "3/4", "message": "Building your agent image…"})
    set_build_progress(agent_id, "3/4", "Building your agent image…")
    image_uri = await loop.run_in_executor(
        None, lambda: _build_and_push_acr_image(build_dir, image_tag),
    )

    build_events.emit(agent_id, {"type": "status", "step": "4/4", "message": "Deploying to Azure AI Foundry…"})
    set_build_progress(agent_id, "4/4", "Deploying to Azure AI Foundry…")
    ready = await loop.run_in_executor(
        None,
        lambda: _create_or_update_hosted_agent(
            agent_name=foundry_name,
            image_uri=image_uri,
            description=payload.description or agent_name,
            env_variables=env_variables,
            token=token,
        ),
    )

    version = str(ready.get("version") or "1")
    endpoint = (
        f"{_project_base()}/agents/{foundry_name}/endpoint/protocols/invocations"
        f"?api-version={_api_version()}"
    )
    foundry_config = {
        "agent_name": foundry_name,
        "agent_version": version,
        "project_endpoint": _project_base(),
        "invoke_url": endpoint,
        "protocol": protocol,
        "foundry_protocol": "invocations",
        "image_uri": image_uri,
        "status": ready.get("status") or "active",
    }
    return foundry_config, source_meta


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


async def run_foundry_build_pipeline(
    agent_id: str,
    payload: AgentBuildRequest,
    access_token: str | None = None,
    protocol: str = "http",
) -> None:
    """Build LangGraph agent and deploy to Azure AI Foundry Hosted Agents."""
    from app.services import build_events

    build_dir: Path | None = None
    protocol = protocol if protocol in ("http", "a2a") else "http"

    try:
        logger.info(
            "Foundry build starting — agent: %s, protocol: %s, model: %s",
            agent_id, protocol, payload.model or "gpt-4o-mini",
        )
        build_id = f"foundry-{protocol}-{agent_id[:8]}"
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
            lambda: generate_foundry_build_files(build_id, agent_id, payload, protocol, port),
        )
        build_dir = Path(build_dir)

        _update_agent(agent_id, {"build_id": f"build-{build_id}", "status": "PREPARING"})
        build_events.emit(
            agent_id,
            {"type": "status", "status": "PREPARING", "message": "Setting up Azure AI Foundry…"},
        )

        tenant_id = ""
        with Session(engine) as _s:
            _agent = _s.get(Agent, UUID(agent_id))
            if _agent:
                tenant_id = _agent.tenant_id or ""

        foundry_config, source_meta = await deploy_agent_to_foundry(
            agent_id, build_dir, payload.name, tenant_id, payload, protocol,
        )

        runtime_config: dict = {
            "type": protocol,
            "protocol": protocol,
            "runtime": "azure_ai_foundry",
            "deployment": "azure_ai_foundry",
            "build_dir": str(build_dir),
            "foundry_config": foundry_config,
            "em_config": payload.em_config.model_dump() if payload.em_config else None,
        }
        if protocol == "a2a":
            runtime_config["a2a_config"] = {
                "url": foundry_config["invoke_url"],
                "agent_name": payload.name,
                "transport": "azure_ai_foundry",
            }
        else:
            runtime_config["http_config"] = {
                "url": foundry_config["invoke_url"],
                "http_method": "POST",
                "auth": {"type": "none"},
                "headers": {},
                "timeout": settings.agent_invoke_timeout,
                "message_field": "message",
                "response_field": "result",
                "transport": "azure_ai_foundry",
            }

        update_payload: dict = {
            "status": "PREPARED",
            "build_id": f"build-{build_id}",
            "deploy_url": foundry_config["invoke_url"],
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
                "deploy_url": foundry_config["invoke_url"],
            },
        )
        logger.info("Foundry ready %s → %s", agent_id, foundry_config["invoke_url"])
    except Exception as exc:
        logger.exception("Foundry build failed for %s", agent_id)
        err = str(exc)
        try:
            err = _friendly_build_error(exc)
        except Exception:
            pass
        _update_agent(agent_id, {"status": "FAILED", "build_error": err})
        from app.services import build_events
        build_events.emit(agent_id, {"type": "error", "status": "FAILED", "message": err})


def invoke_foundry_agent_sync(
    foundry_config: dict,
    message: str,
    session_id: str,
    access_token: str | None = None,
    history: list[dict] | None = None,
    context_id: str | None = None,
) -> dict:
    """Invoke a deployed Foundry hosted agent via Invocations protocol."""
    from app.services.http_agent_service import _validate_forwarded_user_token

    _validate_forwarded_user_token(access_token)

    url = foundry_config.get("invoke_url")
    agent_name = foundry_config.get("agent_name")
    if not url and agent_name and foundry_config.get("project_endpoint"):
        url = (
            f"{foundry_config['project_endpoint'].rstrip('/')}"
            f"/agents/{agent_name}/endpoint/protocols/invocations"
            f"?api-version={_api_version()}"
        )
    if not url:
        raise RuntimeError("foundry_config missing invoke_url / agent_name")

    token = get_foundry_access_token()
    payload = {
        "message": message,
        "session_id": session_id or context_id,
        "history": history or [],
    }
    if access_token:
        payload["authorization_token"] = access_token

    start = time.perf_counter()
    with httpx.Client(timeout=float(settings.agent_invoke_timeout or 300)) as client:
        resp = client.post(url, headers=_auth_headers(token), json=payload)
        if resp.status_code >= 400:
            raise RuntimeError(
                f"Foundry invoke failed ({resp.status_code}): {resp.text[:1500]}"
            )
        data = resp.json() if resp.content else {}

    output = ""
    if isinstance(data, dict):
        output = (
            data.get("result")
            or data.get("response")
            or data.get("output")
            or data.get("message")
            or ""
        )
        if not output and isinstance(data.get("output_text"), str):
            output = data["output_text"]
    elapsed = time.perf_counter() - start
    return {
        "output": output if isinstance(output, str) else json.dumps(output),
        "elapsed": elapsed,
        "tool_calls": (data.get("tool_calls") if isinstance(data, dict) else None) or [],
        "raw": data,
    }


def invoke_foundry_agent_streaming(
    foundry_config: dict,
    message: str,
    session_id: str,
    result_queue: queue.Queue,
    access_token: str | None = None,
    history: list[dict] | None = None,
    context_id: str | None = None,
) -> None:
    """One-shot streaming shim — Foundry Invocations is request/response."""
    try:
        result = invoke_foundry_agent_sync(
            foundry_config=foundry_config,
            message=message,
            session_id=session_id,
            access_token=access_token,
            history=history,
            context_id=context_id,
        )
        result_queue.put({"type": "token", "content": result.get("output", "")})
        result_queue.put({"type": "done", "elapsed": result.get("elapsed", 0)})
    except Exception as exc:
        logger.exception("Foundry streaming invoke failed")
        result_queue.put({"type": "error", "message": str(exc)})


def delete_foundry_runtime(agent_id: str, runtime_config: dict) -> None:
    """Best-effort delete of Foundry hosted agent."""
    fc = (runtime_config or {}).get("foundry_config") or {}
    agent_name = fc.get("agent_name")
    if not agent_name:
        logger.info("Delete [%s]: no foundry agent_name, skipping Azure cleanup", agent_id)
        return
    try:
        token = get_foundry_access_token()
        url = f"{_project_base()}/agents/{agent_name}?api-version={_api_version()}"
        with httpx.Client(timeout=60.0) as client:
            resp = client.delete(url, headers=_auth_headers(token))
            if resp.status_code >= 400 and resp.status_code != 404:
                logger.warning(
                    "Foundry delete agent %s failed (%s): %s",
                    agent_name, resp.status_code, resp.text[:500],
                )
            else:
                logger.info("Foundry agent deleted: %s", agent_name)
    except Exception as exc:
        logger.warning("Foundry delete cleanup failed for %s: %s", agent_id, exc)
