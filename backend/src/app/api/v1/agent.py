"""Agent endpoints."""

import asyncio
import json
import logging
import queue
import re
import tempfile
import threading
import time
from functools import partial
from pathlib import Path
from urllib.parse import urlparse
from uuid import uuid4

import httpx

# Strong references to background build tasks — prevents asyncio GC mid-build.
# Tasks remove themselves on completion via the done callback.
_background_tasks: set[asyncio.Task] = set()

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import AppException
from app.core.config import settings
from app.core.llm_client import LLMClient
from app.core.security import extract_tenant_and_user
from app.models.agent import (
    AgentBuildRequest,
    AgentChatRequest,
    AgentExecuteRequest,
    AgentExecuteResponse,
    AgentPreviewRequest,
    AgentRegisterHttpRequest,
    AgentResponse,
    AgentUpdateRequest,
    CollectionStatusResponse,
    PromptHealthRequest,
    PromptHealthResponse,
)
from app.services.prompt_health_service import assess_prompt_health
from app.services.agent_build_service import (
    create_agent_building,
    create_agent_http,
    delete_agent,
    get_agent_by_id,
    get_agent_runtime_config,
    mark_agent_published,
    reset_agent_for_rebuild,
    run_build_deploy_test_pipeline,
    update_agent_fields,
)
from app.services import sdk_agent_service, http_agent_service
from app.services.agent_service import (
    create_agent_from_multipart,
    list_agents_for_tenant,
)
from app.services.artifact_service import (
    ArtifactService,
    create_em_collection,
    delete_em_collection_file,
    get_em_collection,
    patch_em_collection,
    upload_files_to_em_collection,
)
from app.utils.file_validation import (
    validate_file_type_allowed,
    validate_file_count,
    validate_file_content,
    resolve_content_type_for_validation,
    read_upload_file_bytes,
)
from app.utils.minio_client import build_object_path

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


_STALE_BUILD_MINUTES = 15


def _maybe_mark_stale_build_failed(agent: dict) -> None:
    """
    If an agent is stuck in CREATING/PREPARING for more than _STALE_BUILD_MINUTES,
    check whether the Lambda function was actually deployed:
      - Active Lambda found  → recover as PREPARED (deploy succeeded, DB update was lost)
      - No Lambda / inactive → mark as FAILED so the user can retry
    """
    from datetime import datetime, timedelta, timezone
    from uuid import UUID
    from sqlmodel import Session
    from app.db.audit_engine import audit_engine
    from app.db.models import Agent as AgentModel
    from botocore.exceptions import ClientError

    rc = agent.get("runtime_config") or {}
    bp = rc.get("build_progress") or {}
    updated_at_str = bp.get("updated_at") or agent.get("updated_at")

    if not updated_at_str:
        return

    try:
        updated_at = datetime.fromisoformat(str(updated_at_str))
        if updated_at.tzinfo is None:
            updated_at = updated_at.replace(tzinfo=timezone.utc)
    except (ValueError, TypeError):
        return

    deployment = rc.get("deployment", "lambda")
    stale_minutes = 20 if deployment == "ecs" else _STALE_BUILD_MINUTES
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=stale_minutes)
    if updated_at >= cutoff:
        return

    agent_id = agent["agent_id"]
    new_status = "FAILED"
    deploy_url = None
    build_error = "Build process was interrupted — please retry."

    if deployment == "ecs":
        # Probe the deterministic ECS URL — if the container is up, recover as PREPARED.
        from app.core.config import settings as _cfg
        protocol = rc.get("protocol") or agent.get("protocol") or "http"
        application = f"{protocol}-{agent_id[:8]}"
        tenant_id = agent.get("tenant_id") or ""
        ecs_user = (tenant_id or "default").lower().replace(" ", "-")

        if _cfg.ecs_base_domain:
            expected_url = f"https://{_cfg.ecs_base_domain}/{ecs_user}/{application}"
            try:
                import httpx as _httpx
                resp = _httpx.get(f"{expected_url}/health", timeout=2.0, follow_redirects=True)
                if resp.status_code == 200:
                    new_status = "PREPARED"
                    deploy_url = expected_url
                    build_error = None
                    logger.info(
                        "Stale ECS build recovered: agent %s health probe passed → PREPARED (url: %s)",
                        agent_id, expected_url,
                    )
                else:
                    logger.warning(
                        "Stale ECS build: agent %s health probe returned %s → FAILED",
                        agent_id, resp.status_code,
                    )
            except Exception as probe_exc:
                logger.warning(
                    "Stale ECS build: health probe failed for %s (%s) → FAILED", agent_id, probe_exc,
                )
        else:
            logger.warning(
                "Stale ECS build: ECS_BASE_DOMAIN not configured — marking agent %s FAILED", agent_id,
            )
        # Fall through to the shared DB update block below (same as Lambda path).
        # When deploy_url is set it restores runtime_config and marks PREPARED.

    else:
        function_name = f"canvas-agent-{agent_id[:8]}"

        # Check Lambda — if the function is Active the deploy completed successfully.
        try:
            from app.services.lambda_agent_service import _get_lambda_client
            lambda_client = _get_lambda_client()
            config = lambda_client.get_function(FunctionName=function_name)["Configuration"]

            if config.get("State") == "Active":
                # Retrieve the function URL.
                try:
                    url_resp = lambda_client.get_function_url_config(FunctionName=function_name)
                    deploy_url = url_resp.get("FunctionUrl")
                except ClientError:
                    pass

                if deploy_url:
                    new_status = "PREPARED"
                    build_error = None
                    logger.info(
                        "Stale build recovered: agent %s Lambda is Active → PREPARED (url: %s)",
                        agent_id, deploy_url,
                    )
                else:
                    logger.warning(
                        "Stale build: agent %s Lambda is Active but no function URL found → FAILED",
                        agent_id,
                    )
            else:
                logger.warning(
                    "Stale build: agent %s Lambda state=%s → FAILED",
                    agent_id, config.get("State"),
                )
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ResourceNotFoundException":
                logger.warning("Stale build: agent %s Lambda not found → FAILED", agent_id)
            else:
                logger.warning("Stale build: Lambda check failed for %s (%s) → FAILED", agent_id, exc)
        except Exception as exc:
            logger.warning("Stale build: Lambda check error for %s (%s) → FAILED", agent_id, exc)

    try:
        with Session(audit_engine) as session:
            row = session.get(AgentModel, UUID(agent_id))
            if row and row.status in ("CREATING", "PREPARING", "UPDATING"):
                row.status = new_status
                row.build_error = build_error
                row.updated_at = datetime.now(timezone.utc)
                if deploy_url:
                    row.deploy_url = deploy_url
                    existing_rc = dict(row.runtime_config or {})
                    protocol = row.protocol or existing_rc.get("protocol", "http")
                    if protocol == "a2a":
                        existing_rc["protocol"] = "a2a"
                        existing_rc["type"] = "a2a"
                        existing_rc["a2a_config"] = {
                            "url": deploy_url,
                            "agent_name": row.name or "",
                        }
                    else:
                        existing_rc["http_config"] = {
                            "url": f"{deploy_url.rstrip('/')}/execute",
                            "http_method": "POST",
                            "auth": {"type": "none"},
                            "headers": {},
                            "timeout": 60,
                            "message_field": "query",
                            "response_field": "response",
                        }
                    row.runtime_config = existing_rc
                session.add(row)
                session.commit()
    except Exception as exc:
        logger.warning("_maybe_mark_stale_build_failed DB update failed for %s: %s", agent_id, exc)


def _require_tenant_and_user(
    credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


@router.get(
    "/em-config",
    summary="Get Enterprise Memory configuration defaults for agent creation",
)
async def get_em_config(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return EM config defaults (base_url, tenant_id, etc.) for building agents with knowledge files."""
    try:
        _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    return {
        "base_url": settings.em_api_url or "",
        "tenant_id": settings.em_tenant_id or "",
        "classification_context": settings.tools_classification_context or "sop",
        "language": "en",
        "collection_id": "",
        "top_k": 10,
        "similarity_percentage": 60,
        "chunk_limit": 10,
        "em_token_audience": settings.em_audience or "enterprise-memory-backend-core",
    }


@router.post(
    "/preview",
    summary="Stream a preview response using the agent's instructions and selected model",
)
async def preview_agent(
    body: AgentPreviewRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    SSE streaming endpoint for the agent preview pane.
    Uses the instructions from the request as the system prompt and maps the
    UI model key (e.g. "nova-pro") to the LiteLLM proxy model name.
    """
    try:
        _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    # For preview we always use the default LiteLLM model configured in the proxy
    # (_MODEL_MAP values are raw Bedrock IDs — not valid LiteLLM router names).
    messages: list[dict] = []
    if body.instructions:
        messages.append({"role": "system", "content": body.instructions})
    for msg in body.history:
        messages.append({"role": msg.role, "content": msg.content})
    messages.append({"role": "user", "content": body.message})

    client = LLMClient()

    async def event_stream():
        try:
            async for chunk in client.stream_complete(messages=messages):
                yield f"data: {json.dumps({'type': 'content', 'content': chunk})}\n\n"
        except Exception as e:
            logger.error("Preview stream error: %s", e, exc_info=True)
            yield f"data: {json.dumps({'type': 'error', 'content': 'Stream failed'})}\n\n"
        finally:
            yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.post(
    "/register-http",
    response_model=AgentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a pre-existing HTTP agent (no AWS pipeline needed)",
)
async def register_http_agent(
    body: AgentRegisterHttpRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    Register an HTTP agent by storing its URL + auth config.
    The agent is immediately PREPARED — no build pipeline runs.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        return create_agent_http(tenant_id=tenant_id, user_id=user_id, payload=body)
    except AppException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error registering HTTP agent: %s", e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to register agent")


@router.post(
    "/prompt-health",
    response_model=PromptHealthResponse,
    summary="Assess the health of an agent system prompt",
)
async def prompt_health(
    body: PromptHealthRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    Evaluate a system prompt and return a structured health assessment.

    Optionally pass tone and/or style — they are injected into the instructions
    (overriding any existing directives) before assessment. The modified text is
    returned as effective_instructions so callers can persist it via POST /build
    or PATCH /{agent_id}.

    This endpoint is stateless — it does not write to the database.
    """
    try:
        _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        return await assess_prompt_health(
            instructions=body.instructions,
            tone=body.tone,
            style=body.style,
        )
    except AppException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error in prompt health assessment: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Prompt health assessment failed",
        )


@router.post(
    "/build",
    response_model=AgentResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Build and deploy an AWS Bedrock agent in the background",
)
async def build_agent(
    body: AgentBuildRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    Create an agent record (status='building') then kick off the background
    pipeline: create Bedrock agent → prepare → test invoke.
    Poll GET /v1/agents/{agent_id} to track progress.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        agent = create_agent_building(tenant_id=tenant_id, user_id=user_id, payload=body)
    except AppException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error initiating agent build: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to initiate agent build",
        )

    # Fire-and-forget — keep a strong reference so the task isn't GC'd mid-build.
    _task = asyncio.create_task(
        run_build_deploy_test_pipeline(
            agent_id=str(agent["agent_id"]),
            payload=body,
            access_token=credentials.credentials,
        )
    )
    _background_tasks.add(_task)
    _task.add_done_callback(_background_tasks.discard)
    return agent


@router.post(
    "/{agent_id}/rebuild",
    response_model=AgentResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Rebuild and redeploy an existing agent in place",
)
async def rebuild_agent(
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    Reset a failed/stuck agent back to CREATING and re-run the build pipeline
    using the same agent_id. This reuses the same build_id, GitHub branch,
    and Lambda function — no duplicate agent records are created.
    """
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        agent, payload = reset_agent_for_rebuild(agent_id=agent_id, tenant_id=tenant_id)
    except AppException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error initiating agent rebuild: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to initiate agent rebuild",
        )

    _task = asyncio.create_task(
        run_build_deploy_test_pipeline(
            agent_id=agent_id,
            payload=payload,
            access_token=credentials.credentials,
        )
    )
    _background_tasks.add(_task)
    _task.add_done_callback(_background_tasks.discard)
    return agent


@router.get(
    "/{agent_id}/build-stream",
    summary="Stream build status events for an agent via SSE",
)
async def build_status_stream(
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    SSE endpoint that streams build progress events for a single agent.

    Events:
      {"type": "status",    "status": "PREPARING", "message": "..."}
      {"type": "ready",     "status": "PREPARED",  "deploy_url": "..."}
      {"type": "failed",    "status": "FAILED",    "error": "..."}
      {"type": "heartbeat"}

    The stream ends after the first terminal event (ready/failed).
    If the agent is already in a terminal state when the client connects,
    the terminal event is sent immediately and the stream closes.
    """
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    from app.services import build_events

    async def event_generator():
        # Check if agent is already done — send the cached event and close immediately.
        cached = build_events.get_terminal(agent_id)
        if cached:
            yield f"data: {json.dumps(cached)}\n\n"
            return

        # Also check the DB directly (handles server restarts where in-memory cache is empty).
        agent = get_agent_by_id(agent_id=agent_id, tenant_id=tenant_id)
        if agent:
            db_status = agent.get("status", "")
            if db_status in ("PREPARED", "PUBLISHED"):
                yield f"data: {json.dumps({'type': 'ready', 'status': 'PREPARED', 'deploy_url': agent.get('deploy_url')})}\n\n"
                return
            if db_status == "FAILED":
                yield f"data: {json.dumps({'type': 'failed', 'status': 'FAILED', 'error': agent.get('build_error') or 'Build failed'})}\n\n"
                return

            rc = agent.get("runtime_config") or {}
            bp = rc.get("build_progress") or {}
            if bp.get("step") and bp.get("message"):
                yield f"data: {json.dumps({'type': 'status', 'step': bp['step'], 'message': bp['message']})}\n\n"

        # Track the last step shown so DB polls don't re-emit the same step.
        last_step: str = (bp.get("step") if agent else None) or ""

        q = build_events.subscribe(agent_id)
        try:
            while True:
                try:
                    event = await asyncio.wait_for(q.get(), timeout=25.0)
                    if event.get("step"):
                        last_step = event["step"]
                    yield f"data: {json.dumps(event)}\n\n"
                    if event.get("type") in ("ready", "failed"):
                        return
                except asyncio.TimeoutError:
                    # Poll DB on every heartbeat so progress written by a different
                    # pod is picked up even without shared in-memory pub/sub.
                    fresh = await asyncio.to_thread(get_agent_by_id, agent_id=agent_id, tenant_id=tenant_id)
                    if fresh:
                        fresh_status = fresh.get("status", "")
                        if fresh_status in ("PREPARED", "PUBLISHED"):
                            yield f"data: {json.dumps({'type': 'ready', 'status': 'PREPARED', 'deploy_url': fresh.get('deploy_url')})}\n\n"
                            return
                        if fresh_status == "FAILED":
                            yield f"data: {json.dumps({'type': 'failed', 'status': 'FAILED', 'error': fresh.get('build_error') or 'Build failed'})}\n\n"
                            return
                        rc_f = fresh.get("runtime_config") or {}
                        bp_f = rc_f.get("build_progress") or {}
                        new_step = bp_f.get("step") or ""
                        if new_step and new_step != last_step:
                            last_step = new_step
                            yield f"data: {json.dumps({'type': 'status', 'step': new_step, 'message': bp_f.get('message', '')})}\n\n"
                            continue
                    yield f"data: {json.dumps({'type': 'heartbeat'})}\n\n"
        finally:
            build_events.unsubscribe(agent_id, q)

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get(
    "/{agent_id}/warmup",
    summary="Ping the agent Lambda to pre-warm it before first chat",
)
async def agent_warmup_check(
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    Sends a lightweight GET request to the agent's Lambda function URL.
    Any HTTP response (even 404) means the Lambda container is warm and ready.
    Lambda container images can take 10-30 s on first invocation — this endpoint
    lets the frontend poll until the container is up before showing the chat UI.

    Returns {"ready": true} when warm, {"ready": false, "reason": "..."} if still cold.
    """
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    agent = get_agent_by_id(agent_id=agent_id, tenant_id=tenant_id)
    if not agent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")

    rc_full = agent.get("runtime_config") or {}
    protocol = rc_full.get("protocol", "")

    # A2A agents expose /.well-known/agent-card.json as a public health/warmup endpoint.
    # HTTP agents: warmup via root URL.
    # SDK/Bedrock agents: no Lambda cold-start — allow chat immediately.
    ping_url: str | None = None

    if protocol == "a2a":
        a2a_config = rc_full.get("a2a_config") or {}
        base_url = a2a_config.get("url") or agent.get("deploy_url") or ""
        if base_url:
            ping_url = base_url.rstrip("/") + "/.well-known/agent-card.json"
    else:
        # HTTP: prefer deploy_url (base Lambda URL), fall back to stripping /execute
        ping_url = agent.get("deploy_url")
        if not ping_url:
            http_config = rc_full.get("http_config") or {}
            raw = http_config.get("url", "")
            if raw.endswith("/execute"):
                ping_url = raw[: -len("/execute")] + "/"
            elif raw:
                ping_url = raw.rstrip("/") + "/"

    if not ping_url:
        # SDK/Bedrock agent or no URL yet — no Lambda warmup needed.
        return {"ready": True, "reason": "no_warmup_needed"}

    import httpx
    try:
        async with httpx.AsyncClient(timeout=35.0, follow_redirects=True) as client:
            await client.get(
                ping_url,
                headers={"Authorization": f"Bearer {credentials.credentials}"},
            )
        return {"ready": True}
    except httpx.TimeoutException:
        return {"ready": False, "reason": "timeout"}
    except Exception as exc:
        logger.warning("Warmup ping failed for agent %s: %s", agent_id, exc)
        return {"ready": False, "reason": "error"}


@router.post(
    "/{agent_id}/execute",
    response_model=AgentExecuteResponse,
    summary="Execute a published Bedrock agent and return the full response",
)
async def execute_agent(
    agent_id: str,
    body: AgentExecuteRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Invoke a published AWS Bedrock agent synchronously."""
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    rc = get_agent_runtime_config(agent_id=agent_id, tenant_id=tenant_id)
    if rc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found or not yet published",
        )

    session_id = body.session_id or f"canvas-{agent_id[:8]}"

    try:
        protocol = rc.get("protocol")
        if protocol == "a2a":
            result = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: http_agent_service.invoke_a2a_agent_sync(
                    url=rc["a2a_config"]["url"],
                    message=body.message,
                    session_id=session_id,
                    access_token=credentials.credentials,
                ),
            )
        elif protocol == "http":
            result = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: http_agent_service.invoke_http_agent_sync(
                    http_config=rc["http_config"],
                    message=body.message,
                    session_id=session_id,
                    access_token=credentials.credentials,
                ),
            )
        else:
            # SDK / Bedrock (legacy)
            result = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: sdk_agent_service.invoke_bedrock_agent_sync(
                    bedrock_agent_id=rc["bedrock_agent_id"],
                    alias_id=rc["alias_id"],
                    region=rc["region"],
                    message=body.message,
                    session_id=session_id,
                ),
            )
        return AgentExecuteResponse(
            agent_id=agent_id,
            status="success",
            output=result["output"],
            execution_time=result["elapsed"],
            tool_calls=result.get("tool_calls") or [],
            guardrails=result.get("guardrails"),
        )
    except Exception as exc:
        logger.error("Agent execute error [%s]: %s", agent_id, exc, exc_info=True)
        return AgentExecuteResponse(
            agent_id=agent_id,
            status="failed",
            output="",
            execution_time=0.0,
            error=str(exc),
        )


@router.post(
    "/{agent_id}/chat",
    summary="Stream a chat response from a published Bedrock agent (SSE)",
)
async def chat_with_agent(
    agent_id: str,
    body: AgentChatRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """SSE streaming chat endpoint for a published Bedrock agent."""
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    rc = get_agent_runtime_config(agent_id=agent_id, tenant_id=tenant_id)
    if rc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Agent not found or not yet published",
        )

    session_id = body.session_id or f"canvas-{agent_id[:8]}"
    result_queue: queue.Queue = queue.Queue()

    protocol = rc.get("protocol")
    if protocol == "a2a":
        threading.Thread(
            target=http_agent_service.invoke_a2a_agent_streaming,
            args=(rc["a2a_config"]["url"], body.message, session_id, result_queue),
            kwargs={
                "access_token": credentials.credentials,
                "context_id": body.a2a_context_id,
                "history": [{"role": m.role, "content": m.content} for m in body.history],
            },
            daemon=True,
        ).start()
    elif protocol == "http":
        threading.Thread(
            target=http_agent_service.invoke_http_agent_streaming,
            args=(rc["http_config"], body.message, session_id, result_queue),
            kwargs={
                "access_token": credentials.credentials,
                "history": [{"role": m.role, "content": m.content} for m in body.history],
            },
            daemon=True,
        ).start()
    else:
        # SDK / Bedrock (legacy)
        threading.Thread(
            target=sdk_agent_service.invoke_bedrock_agent_streaming,
            args=(
                rc["bedrock_agent_id"],
                rc["alias_id"],
                rc["region"],
                body.message,
                session_id,
                result_queue,
            ),
            daemon=True,
        ).start()

    async def event_stream():
        loop = asyncio.get_event_loop()
        try:
            while True:
                item = await loop.run_in_executor(None, result_queue.get)
                if item is None:
                    break
                if isinstance(item, Exception):
                    logger.error("Agent chat stream error [%s]: %s", agent_id, item)
                    yield f"data: {json.dumps({'type': 'error', 'content': str(item)})}\n\n"
                    break
                if isinstance(item, dict) and "__a2a_context_id__" in item:
                    yield f"data: {json.dumps({'type': 'a2a_context', 'context_id': item['__a2a_context_id__']})}\n\n"
                    continue
                if isinstance(item, dict) and "__tool_calls__" in item:
                    yield f"data: {json.dumps({'type': 'tool_calls', 'tool_calls': item['__tool_calls__']})}\n\n"
                    continue
                if isinstance(item, dict) and "__guardrails__" in item:
                    yield f"data: {json.dumps({'type': 'guardrails', 'guardrails': item['__guardrails__']})}\n\n"
                    continue
                yield f"data: {json.dumps({'type': 'content', 'content': item})}\n\n"
        finally:
            yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.post(
    "/{agent_id}/publish",
    response_model=AgentResponse,
    summary="Publish a ready agent (user-triggered explicit publish action)",
)
def publish_agent(
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    Flip a 'ready' agent to 'published'. Lightweight — no AWS calls.
    The agent must already be in 'ready' status (Build→Prepare→Alias done).
    """
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    agent = get_agent_by_id(agent_id=agent_id, tenant_id=tenant_id)
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")
    if agent.get("status") not in ("PREPARED", "PUBLISHED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Agent is not ready to publish (status={agent.get('status')})",
        )
    mark_agent_published(agent_id)
    agent["status"] = "PUBLISHED"
    return agent


@router.delete(
    "/{agent_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Soft-delete a Canvas agent and remove it from AWS Bedrock",
)
def delete_agent_endpoint(
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """
    Marks the agent as deleted in Canvas DB and removes the Bedrock agent
    (aliases first, then the agent itself) from AWS.
    The DB soft-delete always happens; AWS cleanup is best-effort.
    """
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        found = delete_agent(agent_id=agent_id, tenant_id=tenant_id)
    except Exception as e:
        logger.error("Unexpected error deleting agent %s: %s", agent_id, e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete agent",
        )

    if not found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")



@router.patch(
    "/{agent_id}",
    response_model=AgentResponse,
    summary="Update editable fields on an existing agent",
)
def patch_agent(
    agent_id: str,
    body: AgentUpdateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    agent = update_agent_fields(agent_id=agent_id, tenant_id=tenant_id, payload=body)
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")
    return agent


@router.get(
    "/{agent_id}",
    response_model=AgentResponse,
    summary="Get a single agent by ID (use for build status polling)",
)
def get_agent(
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return a single agent scoped to the authenticated tenant."""
    try:
        tenant_id, _ = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    agent = get_agent_by_id(agent_id=agent_id, tenant_id=tenant_id)
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")

    # If the agent is stuck in a building state with stale progress, mark it failed
    # so the frontend can surface a meaningful error rather than spinning forever.
    if agent.get("status") in ("CREATING", "PREPARING", "UPDATING"):
        _maybe_mark_stale_build_failed(agent)
        agent = get_agent_by_id(agent_id=agent_id, tenant_id=tenant_id) or agent

    return agent


@router.get(
    "",
    response_model=list[AgentResponse],
    summary="List all agents for the authenticated tenant",
)
def list_agents(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return all agents belonging to the authenticated user within their tenant."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        agents = list_agents_for_tenant(tenant_id=tenant_id, user_id=user_id)

        # Resolve any agents stuck in a building state before returning.
        building_statuses = {"CREATING", "PREPARING", "UPDATING"}
        stuck = [a for a in agents if a.get("status") in building_statuses]
        if stuck:
            for agent in stuck:
                _maybe_mark_stale_build_failed(agent)
            agents = list_agents_for_tenant(tenant_id=tenant_id, user_id=user_id)

        return agents
    except AppException as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error listing agents: %s", e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to list agents")


@router.post(
    "/upload-knowledge-file",
    summary="Upload one or more knowledge base files for an agent and get collection ID",
)
async def upload_knowledge_file(
    request: Request,
    file: list[UploadFile] = File(..., description="One or more knowledge files to upload"),
    agent_id: str = Form(..., description="Agent ID used to derive the EM collection name"),
    agent_name: str | None = Form(None, description="Agent name used to derive the EM collection name"),
    policy_ids: str = Form(default="[]", description="JSON-encoded array of policy IDs e.g. ['pol_abc123']"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Upload one or more knowledge files for an agent without needing a chat context.

    All files are ingested into a single EM collection. Returns the collection id as
    ingestion_id along with per-file MinIO metadata.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        artifact_service = ArtifactService()
        loop = asyncio.get_running_loop()

        validate_file_count(len(file))

        # Validate, read, and upload each file to MinIO; keep tmp files open for EM upload.
        file_metas: list[dict] = []
        tmp_files: list[tempfile.SpooledTemporaryFile] = []

        try:
            for upload in file:
                content_type = upload.content_type or "application/octet-stream"
                validation_content_type = resolve_content_type_for_validation(upload.filename, content_type)
                validate_file_type_allowed(upload.filename, content_type)

                file_content = await read_upload_file_bytes(upload)
                validate_file_content(file_content, validation_content_type)

                filename = upload.filename or "unnamed"
                object_path = build_object_path(
                    tenant_id,
                    None,
                    f"agent-knowledge-base/{user_id}",
                    filename,
                )

                tmp = tempfile.SpooledTemporaryFile(max_size=10 * 1024 * 1024)
                tmp.write(file_content)
                tmp.seek(0)
                tmp_files.append(tmp)

                await loop.run_in_executor(
                    None,
                    partial(
                        artifact_service.minio_client.upload_file_object,
                        bucket_name=artifact_service.bucket_name,
                        object_name=object_path,
                        file_obj=tmp,
                        length=len(file_content),
                        content_type=content_type,
                    ),
                )

                presigned_url = await loop.run_in_executor(
                    None,
                    partial(
                        artifact_service.minio_client.generate_presigned_url,
                        bucket_name=artifact_service.bucket_name,
                        object_name=object_path,
                    ),
                )

                file_metas.append({
                    "file_name": filename,
                    "object_path": object_path,
                    "size": len(file_content),
                    "content_type": content_type,
                    "presigned_url": presigned_url,
                })
                tmp.seek(0)

            logger.info(
                "Uploading %d knowledge file(s) to MinIO: bucket=%s",
                len(file), artifact_service.bucket_name,
            )

            cookie = request.headers.get("cookie", "")

            try:
                parsed_policy_ids: list[str] = json.loads(policy_ids) if policy_ids else []
                if not isinstance(parsed_policy_ids, list):
                    raise ValueError("policy_ids must be a JSON array")
            except (json.JSONDecodeError, ValueError) as e:
                raise ValueError(f"Invalid policy_ids: {e}") from e

            from uuid import UUID as _UUID
            from sqlmodel import Session as _Session
            from app.db.audit_engine import audit_engine as _audit_engine
            from app.db.models import Agent as _AgentModel, AgentFile as _AgentFile

            # Resolve collection: reuse existing if present in DB and still live in EM,
            # otherwise create a new one.
            existing_collection_id: str | None = None
            try:
                with _Session(_audit_engine) as _session:
                    _agent_row = _session.get(_AgentModel, _UUID(agent_id))
                    if _agent_row:
                        existing_collection_id = _agent_row.collection_id
            except Exception as _db_exc:
                logger.warning("Failed to fetch Agent collection_id from DB: %s", _db_exc)

            collection_exists_in_em = False
            if existing_collection_id:
                try:
                    await get_em_collection(cookie=cookie, collection_id=existing_collection_id)
                    collection_exists_in_em = True
                except Exception:
                    logger.warning(
                        "Existing collection not found in EM, will create a new one: id=%s",
                        existing_collection_id,
                    )

            if existing_collection_id and collection_exists_in_em:
                collection_id = existing_collection_id
                await patch_em_collection(
                    cookie=cookie,
                    collection_id=collection_id,
                    agent_id=agent_id,
                    agent_name=agent_name,
                    filename=file_metas[0]["file_name"],
                    policy_ids=parsed_policy_ids,
                )
                logger.info("Patched existing EM collection: id=%s agent_id=%s", collection_id, agent_id)
            else:
                collection_id = await create_em_collection(
                    cookie=cookie,
                    agent_id=agent_id,
                    agent_name=agent_name,
                    filename=file_metas[0]["file_name"],
                    policy_ids=parsed_policy_ids,
                )
                try:
                    with _Session(_audit_engine) as _session:
                        _agent_row = _session.get(_AgentModel, _UUID(agent_id))
                        if _agent_row:
                            _agent_row.collection_id = collection_id
                            _agent_row.collection_status = "Created"
                            _session.add(_agent_row)
                            _session.commit()
                except Exception as _db_exc:
                    logger.warning("Failed to update Agent after collection creation: %s", _db_exc)

            em_files = [
                (tmp_files[i], file_metas[i]["file_name"], file_metas[i]["content_type"])
                for i in range(len(file_metas))
            ]
            upload_data = await upload_files_to_em_collection(
                cookie=cookie,
                collection_id=collection_id,
                files=em_files,
            )

            try:
                with _Session(_audit_engine) as _session:
                    for _f in upload_data.get("files", []):
                        _agent_file = _AgentFile(
                            file_id=_f.get("id") or str(uuid4()),
                            upload_id=upload_data.get("id"),
                            collection_id=collection_id,
                            agent_id=_UUID(agent_id),
                            status="Draft",
                            failure_reason=_f.get("failure_reason"),
                            file_name=_f.get("file_name"),
                            file_size=_f.get("file_size"),
                            content_type=_f.get("content_type"),
                        )
                        _session.add(_agent_file)
                    _agent_row = _session.get(_AgentModel, _UUID(agent_id))
                    if _agent_row:
                        _agent_row.collection_status = "Processing"
                        _session.add(_agent_row)
                    _session.commit()
            except Exception as _db_exc:
                logger.warning("Failed to update Agent/AgentFile after file upload: %s", _db_exc)

            logger.info(
                "Knowledge files uploaded successfully: %s -> collection_id=%s",
                [m["file_name"] for m in file_metas], collection_id,
            )

            em_file_by_name = {f.get("file_name"): f for f in upload_data.get("files", [])}

            return {
                "collection_id": collection_id,
                "upload_id": upload_data.get("id"),
                "agent_id": agent_id,
                "collection_status": "Processing",
                "bucket": artifact_service.bucket_name,
                "files": [
                    {
                        **{k: v for k, v in m.items() if k != "presigned_url"},
                        "file_id": em_file_by_name.get(m["file_name"], {}).get("id"),
                        "status": "Draft",
                        "failure_reason": em_file_by_name.get(m["file_name"], {}).get("failure_reason"),
                    }
                    for m in file_metas
                ],
            }

        finally:
            for tmp in tmp_files:
                tmp.close()

    except ValueError as e:
        logger.warning("Knowledge file upload validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Knowledge file upload failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Knowledge file upload failed.",
        ) from exc


@router.get(
    "/collections/{collection_id}/agents/{agent_id}/status",
    response_model=CollectionStatusResponse,
    summary="Poll EM collection status and sync file + agent collection status to DB",
)
async def get_collection_status(
    request: Request,
    collection_id: str,
    agent_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        cookie = request.headers.get("cookie", "")

        collection_data = await get_em_collection(cookie=cookie, collection_id=collection_id)

        # Flatten files from all knowledge entries; attach upload_id from parent entry
        em_file_map: dict[str, dict] = {}
        for upload_entry in collection_data.get("knowledge", []):
            upload_id_val = upload_entry.get("id")
            for f in upload_entry.get("files", []):
                if f.get("id"):
                    em_file_map[f["id"]] = {**f, "_upload_id": upload_id_val}

        from uuid import UUID as _UUID
        from sqlmodel import Session as _Session, select as _select
        from app.db.audit_engine import audit_engine as _audit_engine
        from app.db.models import Agent as _AgentModel, AgentFile as _AgentFile

        in_progress_count = 0
        failed_count = 0
        completed_count = 0
        updated_files = []

        with _Session(_audit_engine) as _session:
            db_files = _session.exec(
                _select(_AgentFile).where(_AgentFile.collection_id == collection_id)
            ).all()

            for db_file in db_files:
                em_file = em_file_map.get(db_file.file_id, {})
                new_status = em_file.get("ingestion_status") or db_file.status
                policy_decision = em_file.get("policy_decision")

                if policy_decision == "no_go":
                    policy_reasons = em_file.get("policy_reasons") or []
                    new_failure_reason = "; ".join(policy_reasons) if policy_reasons else db_file.failure_reason
                elif new_status == "failed":
                    new_failure_reason = em_file.get("error_message") or db_file.failure_reason
                else:
                    new_failure_reason = db_file.failure_reason

                db_file.status = new_status
                db_file.failure_reason = new_failure_reason
                _session.add(db_file)

                if new_status == "draft":
                    in_progress_count += 1
                elif new_status == "failed" or policy_decision == "no_go":
                    failed_count += 1
                elif new_status == "completed" and policy_decision == "go":
                    completed_count += 1

                updated_files.append({
                    "file_id": db_file.file_id,
                    "upload_id": db_file.upload_id,
                    "file_name": db_file.file_name,
                    "status": new_status,
                    "failure_reason": new_failure_reason,
                })

            total_count = len(db_files)

            agent_row = _session.get(_AgentModel, _UUID(agent_id))
            current_status = agent_row.collection_status if agent_row else None
            new_collection_status = current_status

            if in_progress_count > 0:
                pass  # still processing — leave collection_status unchanged
            elif failed_count > 0:
                new_collection_status = "Failed"
                if agent_row:
                    agent_row.collection_status = "Failed"
                    _session.add(agent_row)
            elif total_count > 0 and completed_count == total_count:
                new_collection_status = "Completed"
                if agent_row:
                    agent_row.collection_status = "Completed"
                    _session.add(agent_row)

            _session.commit()

        logger.info(
            "Collection status synced: collection_id=%s agent_id=%s "
            "total=%d in_progress=%d failed=%d completed=%d -> collection_status=%s",
            collection_id, agent_id, total_count,
            in_progress_count, failed_count, completed_count, new_collection_status,
        )

        return {
            "agent_id": agent_id,
            "collection_id": collection_id,
            "collection_status": new_collection_status,
            "files": updated_files,
        }

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Collection status check failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Collection status check failed.",
        ) from exc


@router.delete(
    "/collections/{collection_id}/uploads/{upload_id}/files/{file_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a file from an EM collection upload and remove its DB record",
)
async def delete_collection_file(
    request: Request,
    collection_id: str,
    upload_id: str,
    file_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        cookie = request.headers.get("cookie", "")

        await delete_em_collection_file(
            cookie=cookie,
            collection_id=collection_id,
            upload_id=upload_id,
            file_id=file_id,
        )

        from sqlmodel import Session as _Session
        from app.db.audit_engine import audit_engine as _audit_engine
        from app.db.models import AgentFile as _AgentFile

        with _Session(_audit_engine) as _session:
            db_file = _session.get(_AgentFile, file_id)
            if db_file:
                _session.delete(db_file)
                _session.commit()

        logger.info(
            "Collection file deleted: collection_id=%s upload_id=%s file_id=%s",
            collection_id, upload_id, file_id,
        )

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Collection file deletion failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Collection file deletion failed.",
        ) from exc


@router.post(
    "",
    response_model=AgentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an agent for the authenticated user",
)
async def create_agent(
    name: str = Form(...),
    desc: str = Form(...),
    icon: str = Form(...),
    instruction: str = Form(...),
    instruction_template: str = Form(...),
    protocol: str = Form(...),
    model: str = Form(...),
    kf_count: int = Form(0),
    tools: str | None = Form(None),
    knowledge_files: list[UploadFile] = File(default=[]),
    # Extended metadata (optional Form fields — Studio create parity with /build)
    domain: str | None = Form(None),
    environment: str | None = Form(None),
    business_goal: str | None = Form(None),
    target_audience: str | None = Form(None),
    agent_pattern: str | None = Form(None),
    agent_users: str | None = Form(None),
    success_metrics: str | None = Form(None),
    tone: str | None = Form(None),
    style: str | None = Form(None),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create an agent using multipart form-data, including knowledge file uploads."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    try:
        return await create_agent_from_multipart(
            tenant_id=tenant_id,
            user_id=user_id,
            name=name,
            description=desc,
            icon=icon,
            instructions=instruction,
            instruction_template=instruction_template,
            protocol=protocol,
            model=model,
            kf_count=kf_count,
            raw_tools=tools,
            knowledge_files=knowledge_files,
            access_token=credentials.credentials,
            domain=domain,
            environment=environment,
            business_goal=business_goal,
            target_audience=target_audience,
            agent_pattern=agent_pattern,
            raw_agent_users=agent_users,
            raw_success_metrics=success_metrics,
            tone=tone,
            style=style,
        )
    except AppException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        logger.error("Unexpected error creating agent: %s", e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to create agent")
