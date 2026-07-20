"""
Minimal local Canvas agent API server (no Docker, no Postgres, no Keycloak).

Exposes the agent build / status / execute endpoints used by agent-build-tester.html
and deploys to Amazon Bedrock AgentCore when AWS credentials + execution role are set.

Usage (from backend/):
  .\\dev\\start-simple.ps1
  # or:
  #   $env:PYTHONPATH="src"; python dev/simple_server.py
"""

from __future__ import annotations

import asyncio
import logging
import os
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BACKEND_ROOT = Path(__file__).resolve().parents[1]
SRC = BACKEND_ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

os.environ.setdefault("ROOT_PATH", "")

try:
    from dotenv import load_dotenv

    load_dotenv(BACKEND_ROOT / ".env")
except ImportError:
    pass

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("simple_server")

from app.models.agent import AgentBuildRequest  # noqa: E402

security = HTTPBearer(auto_error=False)
_agents: dict[str, dict[str, Any]] = {}
_background: set[asyncio.Task] = set()


class ExecuteBody(BaseModel):
    message: str
    session_id: str | None = None


class ChatBody(BaseModel):
    message: str
    session_id: str | None = None
    history: list[dict] = Field(default_factory=list)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _require_tenant_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> tuple[str, str]:
    """Local auth: accept 'dev-token' or any JWT; decode claims without Keycloak."""
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=401, detail="Authorization Bearer token required")

    token = credentials.credentials.strip()
    if token in {"dev-token", "local-dev-token"}:
        # Hardcoded local identity — do not put these in .env (Settings forbids extras).
        return ("local-tenant", "local-user")

    try:
        from jose import jwt

        claims = jwt.get_unverified_claims(token)
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid token: {exc}") from exc

    tenant = (
        claims.get("tenant_id")
        or claims.get("tenant")
        or claims.get("tid")
        or claims.get("realm")
        or "local-tenant"
    )
    user = claims.get("sub") or claims.get("user_id") or "local-user"
    return str(tenant), str(user)


def _agent_response(row: dict) -> dict:
    return {
        "agent_id": row["agent_id"],
        "tenant_id": row["tenant_id"],
        "user_id": row["user_id"],
        "name": row["name"],
        "icon": row.get("icon"),
        "description": row.get("description"),
        "instructions": row.get("instructions"),
        "instruction_template": row.get("instruction_template"),
        "protocol": row.get("protocol"),
        "model": row.get("model"),
        "knowledge_files": row.get("knowledge_files") or [],
        "tools": row.get("tools") or [],
        "build_id": row.get("build_id"),
        "deploy_url": row.get("deploy_url"),
        "runtime_config": row.get("runtime_config"),
        "source_config": row.get("source_config"),
        "test_result": row.get("test_result"),
        "build_error": row.get("build_error"),
        "catalog_config": row.get("catalog_config"),
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row.get("updated_at"),
    }


async def _run_agentcore(agent_id: str, payload: AgentBuildRequest, access_token: str | None) -> None:
    row = _agents[agent_id]
    row["status"] = "PREPARING"
    row["updated_at"] = _now()

    try:
        from app.services import agent_build_service
        from app.services import agentcore_agent_service as acs

        # Simple server has no Postgres — neutralize DB progress writes that can hang.
        def _mem_progress(aid: str, step: str, message: str) -> None:
            a = _agents.get(aid)
            if not a:
                return
            rc = dict(a.get("runtime_config") or {})
            rc["build_progress"] = {"step": step, "message": message, "updated_at": _now()}
            a["runtime_config"] = rc
            a["updated_at"] = _now()
            logger.info("build progress %s: %s %s", aid, step, message)

        agent_build_service.set_build_progress = _mem_progress  # type: ignore[method-assign]

        protocol = payload.protocol if payload.protocol in ("http", "a2a") else "http"
        build_id = f"agentcore-{protocol}-{agent_id[:8]}"
        port = acs._find_free_port()

        build_dir = await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: acs.generate_agentcore_build_files(
                build_id, agent_id, payload, protocol, port
            ),
        )
        build_dir = Path(build_dir)
        row["build_id"] = f"build-{build_id}"
        logger.info("Generated build files at %s — starting deploy", build_dir)

        agentcore_config, source_meta = await acs.deploy_agent_to_agentcore(
            agent_id=agent_id,
            build_dir=build_dir,
            agent_name=payload.name,
            tenant_id=row["tenant_id"],
            payload=payload,
            protocol=protocol,
        )

        from app.core.config import settings

        arn = agentcore_config["agent_runtime_arn"]
        invoke_timeout = getattr(settings, "agent_invoke_timeout", 300)
        runtime_config: dict[str, Any] = {
            "type": protocol,
            "protocol": protocol,
            "runtime": "bedrock_agentcore",
            "deployment": "bedrock_agentcore",
            "agentcore_config": agentcore_config,
            "em_config": payload.em_config.model_dump() if payload.em_config else None,
        }
        # Protocol-shaped stubs so UI peeking at http_config / a2a_config still works.
        if protocol == "a2a":
            runtime_config["a2a_config"] = {
                "url": agentcore_config.get("invocations_url") or arn,
                "agent_card_url": agentcore_config.get("agent_card_url"),
                "auth": {"type": "none"},
                "timeout": invoke_timeout,
                "transport": "bedrock_agentcore",
                "server_protocol": "A2A",
            }
        else:
            runtime_config["http_config"] = {
                "url": arn,
                "http_method": "POST",
                "auth": {"type": "none"},
                "headers": {},
                "timeout": invoke_timeout,
                "message_field": "prompt",
                "response_field": "result",
                "transport": "bedrock_agentcore",
            }
        row.update(
            {
                "status": "PREPARED",
                "deploy_url": agentcore_config["agent_runtime_arn"],
                "runtime_config": runtime_config,
                "source_config": source_meta,
                "build_error": None,
                "updated_at": _now(),
            }
        )
        logger.info("AgentCore ready %s → %s", agent_id, agentcore_config["agent_runtime_arn"])
    except Exception as exc:
        logger.exception("AgentCore build failed for %s", agent_id)
        row.update(
            {
                "status": "FAILED",
                "build_error": str(exc),
                "updated_at": _now(),
            }
        )


async def _run_foundry(agent_id: str, payload: AgentBuildRequest, access_token: str | None) -> None:
    """Azure AI Foundry path — separate from AgentCore; does not call agentcore APIs."""
    row = _agents[agent_id]
    row["status"] = "PREPARING"
    row["updated_at"] = _now()

    try:
        from app.services import agent_build_service
        from app.services import azure_ai_foundry_agent_service as afs

        def _mem_progress(aid: str, step: str, message: str) -> None:
            a = _agents.get(aid)
            if not a:
                return
            rc = dict(a.get("runtime_config") or {})
            rc["build_progress"] = {"step": step, "message": message, "updated_at": _now()}
            a["runtime_config"] = rc
            a["updated_at"] = _now()
            logger.info("build progress %s: %s %s", aid, step, message)

        agent_build_service.set_build_progress = _mem_progress  # type: ignore[method-assign]

        protocol = payload.protocol if payload.protocol in ("http", "a2a") else "http"
        build_id = f"foundry-{protocol}-{agent_id[:8]}"
        from app.services.http_agent_service import _find_free_port
        port = _find_free_port()

        build_dir = await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: afs.generate_foundry_build_files(
                build_id, agent_id, payload, protocol, port
            ),
        )
        build_dir = Path(build_dir)
        row["build_id"] = f"build-{build_id}"
        logger.info("Generated Foundry build files at %s — starting deploy", build_dir)

        foundry_config, source_meta = await afs.deploy_agent_to_foundry(
            agent_id=agent_id,
            build_dir=build_dir,
            agent_name=payload.name,
            tenant_id=row["tenant_id"],
            payload=payload,
            protocol=protocol,
        )

        from app.core.config import settings

        invoke_url = foundry_config["invoke_url"]
        invoke_timeout = getattr(settings, "agent_invoke_timeout", 300)
        runtime_config: dict[str, Any] = {
            "type": protocol,
            "protocol": protocol,
            "runtime": "azure_ai_foundry",
            "deployment": "azure_ai_foundry",
            "foundry_config": foundry_config,
            "em_config": payload.em_config.model_dump() if payload.em_config else None,
        }
        if protocol == "a2a":
            runtime_config["a2a_config"] = {
                "url": invoke_url,
                "auth": {"type": "none"},
                "timeout": invoke_timeout,
                "transport": "azure_ai_foundry",
            }
        else:
            runtime_config["http_config"] = {
                "url": invoke_url,
                "http_method": "POST",
                "auth": {"type": "none"},
                "headers": {},
                "timeout": invoke_timeout,
                "message_field": "message",
                "response_field": "result",
                "transport": "azure_ai_foundry",
            }
        row.update(
            {
                "status": "PREPARED",
                "deploy_url": invoke_url,
                "runtime_config": runtime_config,
                "source_config": source_meta,
                "build_error": None,
                "updated_at": _now(),
            }
        )
        logger.info("Foundry ready %s → %s", agent_id, invoke_url)
    except Exception as exc:
        logger.exception("Foundry build failed for %s", agent_id)
        row.update(
            {
                "status": "FAILED",
                "build_error": str(exc),
                "updated_at": _now(),
            }
        )


def create_app() -> FastAPI:
    app = FastAPI(
        title="Canvas Agent Simple Server",
        version="0.1.0",
        description="Local AgentCore test API (no Docker / Postgres / Keycloak)",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    @app.get("/v1/health/")
    async def health():
        return {"status": "ok", "mode": "simple_server"}

    @app.get("/v1/agents/em-config")
    async def em_config(_: tuple[str, str] = Depends(_require_tenant_user)):
        from app.core.config import settings

        return {
            "base_url": getattr(settings, "em_api_url", "") or "",
            "tenant_id": getattr(settings, "em_tenant_id", "") or "",
            "classification_context": getattr(settings, "tools_classification_context", None) or "sop",
            "language": "en",
            "similarity_percentage": 60,
            "chunk_limit": 10,
            "em_token_audience": getattr(settings, "em_audience", None)
            or "enterprise-memory-backend-core",
        }

    @app.get("/v1/agents/models")
    async def list_models(_: tuple[str, str] = Depends(_require_tenant_user)):
        """Return chat models from the configured LiteLLM proxy (for the local tester)."""
        from app.core.config import settings

        import httpx

        default = ["gpt-4o-mini", "gpt-4o", "bedrock-claude-haiku-4-5"]
        base = (settings.llm_proxy_url or "").rstrip("/")
        key = (settings.llm_proxy_api_key or "").strip()
        if not base or not key:
            return {"default": "gpt-4o-mini", "models": default, "source": "fallback"}

        skip = ("embed", "whisper", "image", "flux", "titan-embed")
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.get(
                    f"{base}/v1/models",
                    headers={"Authorization": f"Bearer {key}"},
                )
                resp.raise_for_status()
                rows = resp.json().get("data") or []
            models = sorted(
                {
                    m.get("id")
                    for m in rows
                    if isinstance(m, dict)
                    and m.get("id")
                    and not any(s in str(m.get("id", "")).lower() for s in skip)
                }
            )
            if not models:
                models = default
            preferred = "gpt-4o-mini" if "gpt-4o-mini" in models else models[0]
            return {"default": preferred, "models": models, "source": "litellm"}
        except Exception as exc:
            logger.warning("LiteLLM /v1/models failed: %s", type(exc).__name__)
            return {"default": "gpt-4o-mini", "models": default, "source": "fallback"}

    @app.post("/v1/agents/build", status_code=status.HTTP_202_ACCEPTED)
    async def build_agent(
        body: AgentBuildRequest,
        credentials: HTTPAuthorizationCredentials | None = Depends(security),
        tenant_user: tuple[str, str] = Depends(_require_tenant_user),
    ):
        tenant_id, user_id = tenant_user
        agent_id = str(uuid.uuid4())
        runtime = (body.runtime or "").strip().lower() or "bedrock_agentcore"

        row = {
            "agent_id": agent_id,
            "tenant_id": tenant_id,
            "user_id": user_id,
            "name": body.name,
            "icon": body.icon,
            "description": body.description,
            "instructions": body.instructions,
            "instruction_template": body.instruction_template,
            "protocol": body.protocol,
            "model": body.model,
            "tools": [t.model_dump() for t in body.tools],
            "knowledge_files": [k.model_dump() for k in body.knowledge_files_metadata],
            "catalog_config": body.catalog_config,
            "build_id": None,
            "deploy_url": None,
            "runtime_config": {"runtime": runtime, "deployment": runtime},
            "source_config": None,
            "test_result": None,
            "build_error": None,
            "status": "CREATING",
            "created_at": _now(),
            "updated_at": _now(),
            "_payload": body,
            "_token": credentials.credentials if credentials else None,
        }
        _agents[agent_id] = row

        if runtime not in {"bedrock_agentcore", "azure_ai_foundry"}:
            row["status"] = "FAILED"
            row["build_error"] = (
                "Simple server supports runtime=bedrock_agentcore or azure_ai_foundry "
                f"(got '{runtime}')."
            )
            return _agent_response(row)

        if body.protocol not in ("http", "a2a"):
            row["status"] = "FAILED"
            row["build_error"] = (
                f"AgentCore/Foundry require protocol http or a2a (got '{body.protocol}')."
            )
            return _agent_response(row)

        if runtime == "azure_ai_foundry":
            task = asyncio.create_task(_run_foundry(agent_id, body, row["_token"]))
        else:
            task = asyncio.create_task(_run_agentcore(agent_id, body, row["_token"]))
        _background.add(task)
        task.add_done_callback(_background.discard)
        return _agent_response(row)

    @app.get("/v1/agents/{agent_id}")
    async def get_agent(
        agent_id: str,
        _: tuple[str, str] = Depends(_require_tenant_user),
    ):
        row = _agents.get(agent_id)
        if not row:
            raise HTTPException(status_code=404, detail="Agent not found")
        return _agent_response(row)

    @app.get("/v1/agents")
    async def list_agents(_: tuple[str, str] = Depends(_require_tenant_user)):
        return [_agent_response(r) for r in _agents.values()]

    @app.post("/v1/agents/{agent_id}/execute")
    async def execute_agent(
        agent_id: str,
        body: ExecuteBody,
        credentials: HTTPAuthorizationCredentials | None = Depends(security),
        _: tuple[str, str] = Depends(_require_tenant_user),
    ):
        row = _agents.get(agent_id)
        if not row:
            raise HTTPException(status_code=404, detail="Agent not found")
        if row["status"] != "PREPARED":
            raise HTTPException(
                status_code=409,
                detail=f"Agent not ready (status={row['status']})",
            )

        rc = row.get("runtime_config") or {}
        runtime = rc.get("runtime") or rc.get("deployment")
        session_id = body.session_id or f"canvas-{agent_id[:8]}"
        # Local bearer tokens are not Keycloak JWTs; skip forwarding them.
        raw_token = credentials.credentials if credentials else None
        access_token = None if raw_token in {None, "dev-token", "local-dev-token"} else raw_token
        start = time.perf_counter()
        try:
            if runtime == "azure_ai_foundry":
                foundry_config = rc.get("foundry_config")
                if not foundry_config:
                    raise HTTPException(status_code=400, detail="Missing foundry_config")
                from app.services import azure_ai_foundry_agent_service as afs

                result = await asyncio.get_event_loop().run_in_executor(
                    None,
                    lambda: afs.invoke_foundry_agent_sync(
                        foundry_config=foundry_config,
                        message=body.message,
                        session_id=session_id,
                        access_token=access_token,
                    ),
                )
            else:
                agentcore_config = rc.get("agentcore_config")
                if not agentcore_config:
                    raise HTTPException(status_code=400, detail="Missing agentcore_config")
                from app.services import agentcore_agent_service as acs

                result = await asyncio.get_event_loop().run_in_executor(
                    None,
                    lambda: acs.invoke_agentcore_agent_sync(
                        agentcore_config=agentcore_config,
                        message=body.message,
                        session_id=session_id,
                        access_token=access_token,
                    ),
                )
            return {
                "agent_id": agent_id,
                "status": "success",
                "output": result.get("output", ""),
                "execution_time": result.get("elapsed", time.perf_counter() - start),
                "error": None,
                "tool_calls": result.get("tool_calls") or [],
            }
        except Exception as exc:
            logger.exception("Execute failed")
            return {
                "agent_id": agent_id,
                "status": "failed",
                "output": "",
                "execution_time": 0.0,
                "error": str(exc),
                "tool_calls": [],
            }

    @app.post("/v1/agents/{agent_id}/chat")
    async def chat_agent(
        agent_id: str,
        body: ChatBody,
        credentials: HTTPAuthorizationCredentials | None = Depends(security),
        __auth: tuple[str, str] = Depends(_require_tenant_user),
    ):
        # Simple server: reuse sync execute and return a one-shot SSE stream.
        import json

        from fastapi.responses import StreamingResponse

        result = await execute_agent(
            agent_id,
            ExecuteBody(message=body.message, session_id=body.session_id),
            credentials,
            __auth,
        )

        async def event_stream():
            if result.get("status") == "success":
                yield f"data: {json.dumps({'type': 'content', 'content': result.get('output', '')})}\n\n"
            else:
                yield f"data: {json.dumps({'type': 'error', 'content': result.get('error', 'failed')})}\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(event_stream(), media_type="text/event-stream")

    @app.post("/v1/agents/{agent_id}/rebuild", status_code=status.HTTP_202_ACCEPTED)
    async def rebuild_agent(
        agent_id: str,
        credentials: HTTPAuthorizationCredentials | None = Depends(security),
        _: tuple[str, str] = Depends(_require_tenant_user),
    ):
        row = _agents.get(agent_id)
        if not row:
            raise HTTPException(status_code=404, detail="Agent not found")
        payload: AgentBuildRequest = row["_payload"]
        row["status"] = "CREATING"
        row["build_error"] = None
        row["updated_at"] = _now()
        token = credentials.credentials if credentials else row.get("_token")
        task = asyncio.create_task(_run_agentcore(agent_id, payload, token))
        _background.add(task)
        task.add_done_callback(_background.discard)
        return _agent_response(row)

    # Serve HTML tester at /dev/...
    app.mount(
        "/dev",
        StaticFiles(directory=str(Path(__file__).resolve().parent), html=True),
        name="dev",
    )
    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("SERVER_HOST", "0.0.0.0")
    port = int(os.getenv("SERVER_PORT", "8000"))
    # reload=False: in-memory agent state + background builds must survive.
    uvicorn.run(
        "simple_server:app",
        app_dir=str(Path(__file__).resolve().parent),
        host=host,
        port=port,
        reload=False,
    )
