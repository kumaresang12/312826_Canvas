"""Orchestration layer for agent build and deployment."""

import asyncio
import json
import logging
import re
import uuid
from datetime import datetime, timezone

from sqlmodel import Session, select

from app.core.config import settings
from app.db.audit_engine import audit_engine
from app.db.models import Agent, Tenant, User
from app.models.agent import AgentBuildRequest, AgentUpdateRequest
from app.helpers.agent_canvas_helpers import ensure_tenant_and_user_in_canvas
from app.services import sdk_agent_service, http_agent_service

logger = logging.getLogger(__name__)


def create_agent_building(
    tenant_id: str,
    user_id: str,
    payload: AgentBuildRequest,
) -> dict:
    """Insert or update an agent row with status='CREATING' and return its dict.

    If payload.agent_id is provided the existing agent is updated in-place
    (all payload fields overwrite DB values).  Otherwise a new row is inserted.
    """
    from app.api.exceptions import ValidationError, NotFoundError

    name = (payload.name or "").strip()
    if not name:
        raise ValidationError("name is required")

    knowledge_files = None
    if payload.knowledge_files_metadata:
        knowledge_files = [kf.model_dump() for kf in payload.knowledge_files_metadata]
    elif payload.em_config and payload.em_config.collection_id:
        knowledge_files = [{"collection_id": payload.em_config.collection_id}]
    elif payload.em_config and payload.em_config.ingestion_ids:
        knowledge_files = [{"ingestion_id": iid} for iid in payload.em_config.ingestion_ids]

    ensure_tenant_and_user_in_canvas(tenant_id=tenant_id, user_id=user_id)

    with Session(audit_engine) as session:
        if payload.agent_id:
            agent = session.get(Agent, uuid.UUID(payload.agent_id))
            if not agent or agent.tenant_id != tenant_id:
                raise NotFoundError(f"Agent {payload.agent_id} not found")
        else:
            agent = Agent(tenant_id=tenant_id, user_id=user_id)
            session.add(agent)

        agent.name = name
        agent.icon = payload.icon
        agent.description = payload.description
        # Extended metadata
        agent.domain = payload.domain
        agent.environment = payload.environment
        agent.business_goal = payload.business_goal
        agent.target_audience = payload.target_audience
        agent.agent_pattern = payload.agent_pattern
        agent.agent_users = [u.model_dump() for u in payload.agent_users] if payload.agent_users else None
        agent.success_metrics = payload.success_metrics if payload.success_metrics else None
        # Instructions
        agent.instructions = payload.instructions
        agent.instruction_template = payload.instruction_template
        # Prompt configuration
        agent.tone = payload.tone
        agent.style = payload.style
        agent.effective_instructions = payload.effective_instructions
        agent.prompt_health = payload.prompt_health
        # Runtime
        agent.protocol = payload.protocol
        agent.model = payload.model
        agent.tools = [t.model_dump() for t in payload.tools]
        if knowledge_files is not None:
            agent.knowledge_files = knowledge_files
        agent.catalog_config = payload.catalog_config
        agent.status = "CREATING"
        agent.updated_at = datetime.now(timezone.utc)

        session.commit()
        session.refresh(agent)
        return agent.model_dump(mode="json")


async def run_build_deploy_test_pipeline(
    agent_id: str,
    payload: AgentBuildRequest,
    access_token: str | None = None,
) -> None:
    """
    Build pipeline dispatcher — routes to HTTP, A2A, or SDK (Bedrock) pipeline by protocol.
    Runs via asyncio.create_task() — never blocks the request thread.
    """
    if payload.protocol == "a2a":
        await http_agent_service.run_a2a_build_pipeline(agent_id, payload, access_token)
    elif payload.protocol == "http":
        await http_agent_service.run_http_build_pipeline(agent_id, payload, access_token)
    else:
        # Legacy "sdk" / Bedrock Agent SDK path — kept for existing agents
        await sdk_agent_service.run_bedrock_build_pipeline(agent_id, payload)


def set_build_progress(agent_id: str, step: str, message: str) -> None:
    """
    Persist the current build step into runtime_config.build_progress so that
    DB-polling clients (e.g. after an SSE reconnect) know exactly which step
    is running — not just that the status is 'CREATING'.

    The field is stored as a sub-key of the existing runtime_config JSONB column
    so no schema change is needed.  It is automatically cleared when the pipeline
    writes the final runtime_config on success, or explicitly on reset/rebuild.
    """
    try:
        with Session(audit_engine) as session:
            agent = session.get(Agent, uuid.UUID(agent_id))
            if agent:
                rc = dict(agent.runtime_config or {})
                rc["build_progress"] = {
                    "step": step,
                    "message": message,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
                agent.runtime_config = rc
                agent.updated_at = datetime.now(timezone.utc)
                session.add(agent)
                session.commit()
    except Exception as exc:
        # Non-fatal — progress tracking must never break the build pipeline
        logger.warning("set_build_progress failed for %s: %s", agent_id, exc)


def reset_agent_for_rebuild(agent_id: str, tenant_id: str) -> tuple[dict, AgentBuildRequest]:
    """
    Reset an existing agent back to CREATING status and reconstruct its AgentBuildRequest
    so the build pipeline can be re-fired with the same agent_id.
    This ensures the same build_id, GitHub branch, and Lambda function are reused.
    """
    from uuid import UUID
    from app.api.exceptions import NotFoundError

    with Session(audit_engine) as session:
        agent = session.get(Agent, UUID(agent_id))
        if not agent or agent.tenant_id != tenant_id:
            raise NotFoundError(f"Agent {agent_id} not found")

        agent.status = "CREATING"
        agent.build_error = None
        # Clear stale build_progress so polling clients start fresh.
        rc = dict(agent.runtime_config or {})
        rc.pop("build_progress", None)
        agent.runtime_config = rc or None
        agent.updated_at = datetime.now(timezone.utc)
        session.add(agent)
        session.commit()
        session.refresh(agent)
        agent_dict = agent.model_dump(mode="json")

    # Clear cached terminal event for this build so SSE late-joiners don't get stale results.
    from app.services import build_events
    build_events.clear(agent_id)

    from app.models.agent import AgentToolInput, AgentKnowledgeFileMetadata, EnterpriseMemoryConfig
    from app.core.config import settings

    tools = [AgentToolInput(**t) for t in (agent_dict.get("tools") or []) if isinstance(t, dict)]

    # Exclude unknown keys to avoid Pydantic validation errors.
    knowledge_files_metadata = [
        AgentKnowledgeFileMetadata(
            ingestion_id=kf.get("ingestion_id"),
            collection_id=kf.get("collection_id"),
            size_bytes=kf.get("size_bytes"),
            minio_bucket_name=kf.get("minio_bucket_name"),
            minio_object_path=kf.get("minio_object_path"),
        )
        for kf in (agent_dict.get("knowledge_files") or [])
        if isinstance(kf, dict) and kf.get("ingestion_id")
    ]

    em_config = None
    em_config_data = (agent_dict.get("runtime_config") or {}).get("em_config")
    if em_config_data and isinstance(em_config_data, dict):
        em_config = EnterpriseMemoryConfig(**em_config_data)

    # Fallback: reconstruct em_config from stored knowledge files.
    # Priority: Cognee collection_id first, legacy ingestion_ids second.
    if em_config is None and knowledge_files_metadata:
        collection_id = next(
            (kf.collection_id for kf in knowledge_files_metadata if getattr(kf, "collection_id", None)),
            None,
        )
        ingestion_ids = [
            kf.ingestion_id for kf in knowledge_files_metadata if getattr(kf, "ingestion_id", None)
        ]
        if collection_id:
            em_config = EnterpriseMemoryConfig(
                base_url=http_agent_service._em_cognee_base_url(),
                tenant_id=settings.em_tenant_id or "",
                classification_context="sop",
                collection_id=collection_id,
                em_token_audience=settings.em_audience or "enterprise-memory-backend-core",
            )
        elif ingestion_ids:
            em_config = EnterpriseMemoryConfig(
                base_url=settings.em_api_url or "",
                tenant_id=settings.em_tenant_id or "",
                classification_context="sop",
                ingestion_ids=ingestion_ids,
                collection_id=agent_dict.get("collection_id"),
                em_token_audience=settings.em_audience or "enterprise-memory-backend-core",
            )

    # Carry collection_id forward even if em_config was restored from runtime_config.
    if em_config is not None and not em_config.collection_id and agent_dict.get("collection_id"):
        em_config = em_config.model_copy(update={"collection_id": agent_dict["collection_id"]})

    from app.models.agent import AgentUserPermission
    raw_agent_users = agent_dict.get("agent_users") or []
    agent_users = [AgentUserPermission(**u) for u in raw_agent_users if isinstance(u, dict)]

    payload = AgentBuildRequest(
        name=agent_dict["name"],
        description=agent_dict.get("description"),
        icon=agent_dict.get("icon"),
        # Extended metadata
        domain=agent_dict.get("domain"),
        environment=agent_dict.get("environment"),
        business_goal=agent_dict.get("business_goal"),
        target_audience=agent_dict.get("target_audience"),
        agent_pattern=agent_dict.get("agent_pattern"),
        agent_users=agent_users,
        success_metrics=agent_dict.get("success_metrics") or [],
        # Instructions
        instructions=agent_dict.get("instructions"),
        instruction_template=agent_dict.get("instruction_template"),
        # Prompt configuration
        tone=agent_dict.get("tone"),
        style=agent_dict.get("style"),
        effective_instructions=agent_dict.get("effective_instructions"),
        prompt_health=agent_dict.get("prompt_health"),
        # Runtime
        model=agent_dict.get("model") or "gpt-4",
        protocol=agent_dict.get("protocol") or "http",
        tools=tools,
        em_config=em_config,
        knowledge_files_metadata=knowledge_files_metadata,
        catalog_config=agent_dict.get("catalog_config"),
    )

    return agent_dict, payload


def create_agent_http(
    tenant_id: str,
    user_id: str,
    payload,
) -> dict:
    """Register an HTTP agent — delegates to http_agent_service."""
    return http_agent_service.create_agent_http(tenant_id, user_id, payload)


def get_agent_runtime_config(agent_id: str, tenant_id: str) -> dict | None:
    """
    Return the agent's runtime config for execute/chat dispatch.
    Returns None if agent not found, wrong tenant, or not yet ready.

    For SDK agents returns: {protocol, bedrock_agent_id, alias_id, region}
    For HTTP agents returns: {protocol, http_config}
    """
    agent = get_agent_by_id(agent_id=agent_id, tenant_id=tenant_id)
    if not agent:
        return None
    rc = agent.get("runtime_config") or {}
    protocol = rc.get("protocol", "sdk")

    if protocol == "a2a":
        a2a_config = rc.get("a2a_config") or {}
        if not a2a_config.get("url"):
            return None
        return {"protocol": "a2a", "a2a_config": a2a_config}

    if protocol == "http":
        http_config = rc.get("http_config")
        if not http_config or not http_config.get("url"):
            return None
        return {"protocol": "http", "http_config": http_config}

    # Default: SDK / Bedrock (legacy)
    sdk = rc.get("sdk_config") or {}
    if not sdk.get("agent_id") or not sdk.get("agent_alias_id"):
        return None
    return {
        "protocol": "sdk",
        "bedrock_agent_id": sdk["agent_id"],
        "alias_id": sdk["agent_alias_id"],
        "region": sdk.get("region") or settings.aws_region,
    }


def mark_agent_published(agent_id: str) -> None:
    """Flip a PREPARED agent to PUBLISHED status. Called by the explicit Publish action."""
    _update_agent(agent_id, {"status": "PUBLISHED"})


def delete_agent(agent_id: str, tenant_id: str) -> bool:
    """
    Soft-delete the Canvas DB record and remove the agent from AWS Bedrock or stop HTTP server.

    For Bedrock agents: AWS deletion order (required by Bedrock):
      1. Delete all agent aliases
      2. Delete the agent itself

    For HTTP agents: Stop the local subprocess

    The DB record is soft-deleted regardless of whether the AWS cleanup
    succeeds — if AWS deletion fails we log the error but still mark the
    record deleted so the user isn't blocked.

    Returns True if the record was found and deleted, False if not found.
    """
    try:
        with Session(audit_engine) as session:
            stmt = select(Agent).where(
                Agent.agent_id == uuid.UUID(agent_id),
                Agent.tenant_id == tenant_id,
                Agent.is_deleted == False,  # noqa: E712
            )
            agent = session.exec(stmt).first()
            if agent is None:
                return False

            protocol = agent.protocol or "sdk"
            rc = agent.runtime_config or {}

            # Soft-delete first so the record is gone even if AWS cleanup is slow.
            agent.is_deleted = True
            agent.deleted_at = datetime.now(timezone.utc)
            agent.updated_at = datetime.now(timezone.utc)
            session.add(agent)
            session.commit()
    except Exception as exc:
        logger.error("Failed to soft-delete agent %s: %s", agent_id, exc)
        raise

    if protocol in ("http", "a2a"):
        deployment = rc.get("deployment", "lambda")
        http_agent_service.delete_http_server(agent_id, protocol=protocol, deployment=deployment)
        return True

    bedrock_agent_id = agent.build_id if hasattr(agent, 'build_id') else None
    if not bedrock_agent_id:
        logger.info("Delete [%s]: no build_id, skipping AWS cleanup", agent_id)
        return True

    sdk = rc.get("sdk_config") or {}
    region = sdk.get("region") or settings.aws_region
    sdk_agent_service.delete_bedrock_agent(agent_id, bedrock_agent_id, region)
    return True


_KF_PRESERVED_FIELDS = ("minio_bucket_name", "minio_object_path", "filename", "content_type", "size_bytes")


def _merge_knowledge_files(existing: list[dict], incoming: list[dict]) -> list[dict]:
    """Reconcile the stored knowledge_files list with a client-provided update.

    The incoming list is authoritative for membership (additions and deletions),
    but server-owned fields like minio_bucket_name/minio_object_path are
    preserved from the existing row when the client omits them — clients
    typically don't echo those back on update.

    Deletions trigger MinIO cleanup so dropped files don't leak storage.
    """
    by_id: dict[str, dict] = {
        kf["ingestion_id"]: kf
        for kf in existing
        if isinstance(kf, dict) and kf.get("ingestion_id")
    }

    incoming_ids: set[str] = set()
    merged: list[dict] = []
    for kf in incoming:
        if not isinstance(kf, dict):
            continue
        ing_id = kf.get("ingestion_id")
        prior = by_id.get(ing_id) if ing_id else None
        if prior:
            combined = dict(prior)
            for k, v in kf.items():
                if v is not None or k not in _KF_PRESERVED_FIELDS:
                    combined[k] = v
            merged.append(combined)
        else:
            merged.append(kf)
        if ing_id:
            incoming_ids.add(ing_id)

    removed = [kf for ing_id, kf in by_id.items() if ing_id not in incoming_ids]
    if removed:
        try:
            from app.services.agent_service import _get_canvas_minio_client
            minio_client = _get_canvas_minio_client()
            for kf in removed:
                bucket = kf.get("minio_bucket_name")
                path = kf.get("minio_object_path")
                if bucket and path:
                    try:
                        minio_client.delete_object(bucket, path)
                    except Exception as exc:
                        logger.warning("Failed to delete MinIO object %s/%s: %s", bucket, path, exc)
        except Exception as exc:
            logger.warning("MinIO cleanup skipped for removed knowledge files: %s", exc)

    return merged


def update_agent_fields(agent_id: str, tenant_id: str, payload: AgentUpdateRequest) -> dict | None:
    """Patch editable agent fields and return the updated record."""
    with Session(audit_engine) as session:
        agent = session.exec(
            select(Agent).where(
                Agent.agent_id == uuid.UUID(agent_id),
                Agent.tenant_id == tenant_id,
                Agent.is_deleted == False,  # noqa: E712
            )
        ).first()
        if agent is None:
            return None

        if payload.name is not None:
            agent.name = payload.name
        if payload.description is not None:
            agent.description = payload.description
        if payload.icon is not None:
            agent.icon = payload.icon
        # Extended metadata
        if payload.domain is not None:
            agent.domain = payload.domain
        if payload.environment is not None:
            agent.environment = payload.environment
        if payload.business_goal is not None:
            agent.business_goal = payload.business_goal
        if payload.target_audience is not None:
            agent.target_audience = payload.target_audience
        if payload.agent_pattern is not None:
            agent.agent_pattern = payload.agent_pattern
        if payload.agent_users is not None:
            agent.agent_users = [u.model_dump() for u in payload.agent_users]
        if payload.success_metrics is not None:
            agent.success_metrics = payload.success_metrics
        # Instructions
        if payload.instructions is not None:
            agent.instructions = payload.instructions
        if payload.instruction_template is not None:
            agent.instruction_template = payload.instruction_template
        # Prompt configuration
        if payload.tone is not None:
            agent.tone = payload.tone
        if payload.style is not None:
            agent.style = payload.style
        if payload.effective_instructions is not None:
            agent.effective_instructions = payload.effective_instructions
        if payload.prompt_health is not None:
            agent.prompt_health = payload.prompt_health
        # Runtime
        if payload.model is not None:
            agent.model = payload.model
        if payload.catalog_config is not None:
            agent.catalog_config = payload.catalog_config
        if payload.knowledge_files is not None:
            agent.knowledge_files = _merge_knowledge_files(
                existing=agent.knowledge_files or [],
                incoming=[kf.model_dump() for kf in payload.knowledge_files],
            )
        if payload.protocol is not None:
            agent.protocol = payload.protocol

        agent.updated_at = datetime.now(timezone.utc)
        session.add(agent)
        session.commit()
        session.refresh(agent)
        return agent.model_dump(mode="json")


def get_agent_by_id(agent_id: str, tenant_id: str) -> dict | None:
    """
    Fetch a single non-deleted agent scoped to tenant.

    If the stored status is still 'CREATING' but the agent already has a
    build_id, quietly ask AWS whether the agent is actually PREPARED.  If it
    is, create/find the live alias and flip the DB record to 'PREPARED' before
    returning — so the regular status-polling loop self-heals without any
    manual intervention.
    """
    try:
        with Session(audit_engine) as session:
            stmt = select(Agent).where(
                Agent.agent_id == uuid.UUID(agent_id),
                Agent.tenant_id == tenant_id,
                Agent.is_deleted == False,  # noqa: E712
            )
            agent = session.exec(stmt).first()
            if agent is None:
                return None

            data = agent.model_dump(mode="json")

            if data.get("status") == "CREATING" and data.get("build_id"):
                try:
                    bedrock_agent_id = data["build_id"]
                    rc = data.get("runtime_config") or {}
                    sdk = rc.get("sdk_config") or {}
                    region = sdk.get("region") or settings.aws_region

                    import boto3
                    bedrock = boto3.client(
                        "bedrock-agent", region_name=region, **sdk_agent_service._aws_credential_kwargs()
                    )
                    aws_agent = bedrock.get_agent(agentId=bedrock_agent_id)["agent"]
                    aws_status = aws_agent.get("agentStatus", "")

                    if aws_status in ("PREPARED", "VERSIONED"):
                        aliases = bedrock.list_agent_aliases(
                            agentId=bedrock_agent_id
                        ).get("agentAliasSummaries", [])
                        live_alias = next(
                            (a for a in aliases if a["agentAliasName"] == "live"), None
                        )

                        if live_alias:
                            alias_id = live_alias["agentAliasId"]
                        else:
                            resp = bedrock.create_agent_alias(
                                agentId=bedrock_agent_id, agentAliasName="live"
                            )
                            alias_id = resp["agentAlias"]["agentAliasId"]

                        runtime_config = sdk_agent_service._make_runtime_config(bedrock_agent_id, alias_id, region)
                        _update_agent(agent_id, {"status": "PREPARED", "runtime_config": runtime_config})
                        logger.info(
                            "Auto-sync [%s]: healed CREATING→PREPARED (alias=%s)", agent_id, alias_id
                        )
                        data["status"] = "PREPARED"
                        data["runtime_config"] = runtime_config
                except Exception as sync_exc:
                    # Non-fatal — DB value returned as-is; polling will retry.
                    logger.debug("Auto-sync check skipped for %s: %s", agent_id, sync_exc)

            return data
    except Exception as exc:
        logger.error("Failed to fetch agent %s: %s", agent_id, exc)
        return None


def _update_agent(agent_id: str, fields: dict) -> None:
    """Partial update to an Agent row; sets updated_at automatically."""
    try:
        with Session(audit_engine) as session:
            agent = session.get(Agent, uuid.UUID(agent_id))
            if agent:
                for key, value in fields.items():
                    setattr(agent, key, value)
                agent.updated_at = datetime.now(timezone.utc)
                session.add(agent)
                session.commit()
    except Exception as exc:
        logger.error("Failed to update agent %s with %s: %s", agent_id, list(fields), exc)


def _slugify(name: str) -> str:
    """Convert a display name to a Bedrock-safe agent name (lowercase, hyphens)."""
    slug = re.sub(r"[^a-z0-9-]", "-", name.lower().strip()).strip("-")
    return slug or "agent"
