import io
import json
import logging
import re
from pathlib import Path
from uuid import uuid4

import httpx
from fastapi import UploadFile
from sqlmodel import Session, select, desc

from app.api.exceptions import DatabaseError, ValidationError
from app.core.config import settings
from app.db.audit_engine import audit_engine
from app.db.models import Agent, Tenant, User
from app.helpers.agent_canvas_helpers import ensure_tenant_and_user_in_canvas
from app.models.agent import (
    AgentCreateRequest,
    AgentKnowledgeFileMetadata,
    AgentToolInput,
    AgentUserPermission,
)
from app.utils.file_validation import (
    read_upload_file_bytes,
    resolve_content_type_for_validation,
    validate_file_content,
    validate_file_count,
    validate_file_type_allowed,
)
from app.utils.keycloak import exchange_token_for_access
from app.utils.minio_client import MinioClient

logger = logging.getLogger(__name__)


def _normalize_optional_text(value: str | None) -> str | None:
    if value is None:
        return None

    normalized = value.strip()
    return normalized if normalized else None


def _parse_tools_payload(raw_tools: str | None) -> list[AgentToolInput]:
    normalized = _normalize_optional_text(raw_tools)
    if normalized is None:
        return []

    try:
        parsed = json.loads(normalized)
    except json.JSONDecodeError as e:
        raise ValidationError("tools must be a valid JSON array") from e

    if not isinstance(parsed, list):
        raise ValidationError("tools must be a JSON array")

    tools: list[AgentToolInput] = []
    for idx, tool in enumerate(parsed):
        if not isinstance(tool, dict):
            raise ValidationError(f"tools[{idx}] must be an object")

        tool_id = tool.get("tool_id")
        tool_name = tool.get("tool_name")
        if not isinstance(tool_id, str) or not tool_id.strip():
            raise ValidationError(f"tools[{idx}].tool_id is required")
        if not isinstance(tool_name, str) or not tool_name.strip():
            raise ValidationError(f"tools[{idx}].tool_name is required")

        tools.append(
            AgentToolInput(
                tool_id=tool_id.strip(),
                tool_name=tool_name.strip(),
            )
        )

    return tools


def _parse_agent_users_payload(raw_users: str | None) -> list[AgentUserPermission]:
    normalized = _normalize_optional_text(raw_users)
    if normalized is None:
        return []

    try:
        parsed = json.loads(normalized)
    except json.JSONDecodeError as e:
        raise ValidationError("agent_users must be a valid JSON array") from e

    if not isinstance(parsed, list):
        raise ValidationError("agent_users must be a JSON array")

    users: list[AgentUserPermission] = []
    for idx, user in enumerate(parsed):
        if not isinstance(user, dict):
            raise ValidationError(f"agent_users[{idx}] must be an object")

        user_id = user.get("user_id")
        permission = user.get("permission")
        if not isinstance(user_id, str) or not user_id.strip():
            raise ValidationError(f"agent_users[{idx}].user_id is required")
        if not isinstance(permission, str) or not permission.strip():
            raise ValidationError(f"agent_users[{idx}].permission is required")

        email = user.get("email")
        name = user.get("name")
        users.append(
            AgentUserPermission(
                user_id=user_id.strip(),
                permission=permission.strip(),
                email=email.strip() if isinstance(email, str) and email.strip() else None,
                name=name.strip() if isinstance(name, str) and name.strip() else None,
            )
        )

    return users


def _parse_success_metrics_payload(raw_metrics: str | None) -> list[str]:
    normalized = _normalize_optional_text(raw_metrics)
    if normalized is None:
        return []

    try:
        parsed = json.loads(normalized)
    except json.JSONDecodeError as e:
        raise ValidationError("success_metrics must be a valid JSON array") from e

    if not isinstance(parsed, list):
        raise ValidationError("success_metrics must be a JSON array")

    metrics: list[str] = []
    for idx, metric in enumerate(parsed):
        if not isinstance(metric, str) or not metric.strip():
            raise ValidationError(f"success_metrics[{idx}] must be a non-empty string")
        metrics.append(metric.strip())

    return metrics


def _get_canvas_minio_client() -> MinioClient:
    return MinioClient(
        endpoint=settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
    )


def _build_agent_knowledge_file_path(tenant_id: str, user_id: str, filename: str) -> str:
    normalized_filename = filename.replace("\\", "/").split("/")[-1].strip()
    base_name = Path(normalized_filename).name or "unnamed"
    stem = Path(base_name).stem or "file"
    suffix = Path(base_name).suffix

    safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._-") or "file"
    safe_suffix = re.sub(r"[^A-Za-z0-9.]", "", suffix)
    safe_filename = f"{safe_stem}{safe_suffix}" if safe_suffix else safe_stem

    unique_filename = f"{uuid4()}_{safe_filename}"
    return f"{tenant_id}/{user_id}/agents/{unique_filename}"


async def _ingest_file_to_em(
    file_bytes: bytes,
    filename: str,
    content_type: str,
    access_token: str,
) -> str | None:
    """Upload a file to Enterprise Memory and return the ingestion_id, or None on failure."""
    em_api_url = getattr(settings, "em_api_url", "") or ""
    em_tenant_id = getattr(settings, "em_tenant_id", "") or ""
    em_audience = getattr(settings, "em_audience", "") or ""
    if not em_api_url or not em_tenant_id:
        logger.debug("EM not configured — skipping EM ingestion for %s", filename)
        return None
    try:
        em_token = await exchange_token_for_access(access_token, audience=em_audience)
        if not em_token:
            logger.warning("OBO exchange returned no token — skipping EM ingestion for %s", filename)
            return None
        headers = {
            "authorization": f"Bearer {em_token}",
            "tenant-id": em_tenant_id,
            "classification-context": "sop",
            "language": "en",
            "x-productCaller": "canvas-backend",
        }
        files = {"files": (filename, io.BytesIO(file_bytes), content_type)}
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{em_api_url.rstrip('/')}/v1/ingestions",
                files=files,
                headers=headers,
            )
        resp.raise_for_status()
        ingestion_id = resp.json().get("ingestion_id")
        if ingestion_id:
            logger.info("EM ingestion created for %s: ingestion_id=%s", filename, ingestion_id)
        return ingestion_id
    except Exception as exc:
        logger.warning("EM ingestion failed for %s (non-fatal): %s", filename, exc)
        return None


async def _upload_knowledge_files_to_minio(
    tenant_id: str,
    user_id: str,
    uploaded_files: list[UploadFile],
    expected_count: int,
    access_token: str | None = None,
) -> list[AgentKnowledgeFileMetadata]:
    if expected_count < 0:
        raise ValidationError("kf_count must be zero or greater")

    if expected_count != len(uploaded_files):
        raise ValidationError("kf_count must match the number of uploaded knowledge_files")

    try:
        validate_file_count(len(uploaded_files))
    except ValueError as e:
        raise ValidationError(str(e)) from e

    if not settings.minio_bucket_name:
        raise ValidationError("minio_bucket_name is not configured")

    minio_client = _get_canvas_minio_client()
    uploaded_metadata: list[AgentKnowledgeFileMetadata] = []

    try:
        for uploaded_file in uploaded_files:
            filename = _normalize_optional_text(uploaded_file.filename)
            if filename is None:
                raise ValidationError("Each knowledge file must include a filename")

            content_type = (uploaded_file.content_type or "application/octet-stream").strip()

            try:
                validate_file_type_allowed(filename, content_type)
                file_bytes = await read_upload_file_bytes(uploaded_file)
                validation_content_type = resolve_content_type_for_validation(filename, content_type)
                validate_file_content(file_bytes, validation_content_type)
            except ValueError as e:
                raise ValidationError(str(e)) from e

            object_path = _build_agent_knowledge_file_path(tenant_id, user_id, filename)
            try:
                minio_client.upload_stream(
                    bucket_name=settings.minio_bucket_name,
                    object_name=object_path,
                    data=file_bytes,
                    content_type=content_type,
                )
            except Exception as e:
                logger.error("Failed to upload agent knowledge file '%s': %s", filename, e, exc_info=True)
                raise DatabaseError(message="Failed to upload agent knowledge files", details=str(e)) from e

            ingestion_id: str | None = None
            if access_token:
                ingestion_id = await _ingest_file_to_em(file_bytes, filename, content_type, access_token)

            uploaded_metadata.append(
                AgentKnowledgeFileMetadata(
                    filename=filename,
                    content_type=content_type,
                    size_bytes=len(file_bytes),
                    minio_bucket_name=settings.minio_bucket_name,
                    minio_object_path=object_path,
                    ingestion_id=ingestion_id,
                )
            )
    except Exception:
        for file_info in uploaded_metadata:
            try:
                minio_client.delete_object(file_info.minio_bucket_name, file_info.minio_object_path)
            except Exception as cleanup_error:
                logger.warning(
                    "Failed to clean up agent knowledge file '%s' after upload error: %s",
                    file_info.minio_object_path,
                    cleanup_error,
                )
        raise

    return uploaded_metadata


async def create_agent_from_multipart(
    tenant_id: str,
    user_id: str,
    *,
    name: str,
    description: str,
    icon: str,
    instructions: str,
    instruction_template: str,
    protocol: str,
    model: str,
    kf_count: int,
    raw_tools: str | None,
    knowledge_files: list[UploadFile],
    access_token: str | None = None,
    domain: str | None = None,
    environment: str | None = None,
    business_goal: str | None = None,
    target_audience: str | None = None,
    agent_pattern: str | None = None,
    raw_agent_users: str | None = None,
    raw_success_metrics: str | None = None,
    tone: str | None = None,
    style: str | None = None,
) -> dict:
    normalized_name = _normalize_optional_text(name)
    if normalized_name is None:
        raise ValidationError("name is required")

    parsed_tools = _parse_tools_payload(raw_tools)
    parsed_users = _parse_agent_users_payload(raw_agent_users)
    parsed_metrics = _parse_success_metrics_payload(raw_success_metrics)

    uploaded_paths: list[AgentKnowledgeFileMetadata] = await _upload_knowledge_files_to_minio(
        tenant_id=tenant_id,
        user_id=user_id,
        uploaded_files=knowledge_files,
        expected_count=kf_count,
        access_token=access_token,
    )

    payload = AgentCreateRequest(
        name=normalized_name,
        description=description.strip(),
        icon=icon.strip(),
        instructions=instructions.strip(),
        instruction_template=instruction_template.strip(),
        protocol=protocol.strip(),
        model=model.strip(),
        knowledge_files=uploaded_paths,
        tools=parsed_tools,
        domain=_normalize_optional_text(domain),
        environment=_normalize_optional_text(environment),
        business_goal=_normalize_optional_text(business_goal),
        target_audience=_normalize_optional_text(target_audience),
        agent_pattern=_normalize_optional_text(agent_pattern),
        agent_users=parsed_users,
        success_metrics=parsed_metrics,
        tone=_normalize_optional_text(tone),
        style=_normalize_optional_text(style),
    )

    try:
        return create_agent_for_user(tenant_id=tenant_id, user_id=user_id, payload=payload)
    except Exception:
        if uploaded_paths:
            minio_client = _get_canvas_minio_client()
            for file_info in uploaded_paths:
                try:
                    minio_client.delete_object(file_info.minio_bucket_name, file_info.minio_object_path)
                except Exception as cleanup_error:
                    logger.warning(
                        "Failed to clean up agent knowledge file '%s' after DB error: %s",
                        file_info.minio_object_path,
                        cleanup_error,
                    )
        raise


def create_agent_for_user(
    tenant_id: str,
    user_id: str,
    payload: AgentCreateRequest,
) -> dict:
    """Create an agent record for a given tenant and user."""
    try:
        logger.info("\n\n✅ IDENTITY STEP COMPLETED\n")
        logger.info("   Name: %s", payload.name)
        logger.info("   Icon: %s", payload.icon)
        logger.info("   Description: %s", payload.description)
        logger.info("   Protocol: %s", payload.protocol)
        logger.info("   Model: %s", payload.model)
        logger.info("   Status: Saved to Database\n\n")

        ensure_tenant_and_user_in_canvas(tenant_id=tenant_id, user_id=user_id)
        with Session(audit_engine) as session:
            agent = Agent(
                tenant_id=tenant_id,
                user_id=user_id,
                name=payload.name,
                icon=payload.icon,
                description=payload.description,
                domain=payload.domain,
                environment=payload.environment,
                business_goal=payload.business_goal,
                target_audience=payload.target_audience,
                agent_pattern=payload.agent_pattern,
                agent_users=[u.model_dump() for u in payload.agent_users] if payload.agent_users else None,
                success_metrics=payload.success_metrics if payload.success_metrics else None,
                instructions=payload.instructions,
                instruction_template=payload.instruction_template,
                tone=payload.tone,
                style=payload.style,
                protocol=payload.protocol,
                model=payload.model,
                knowledge_files=[file.model_dump() for file in payload.knowledge_files],
                tools=[tool.model_dump() for tool in payload.tools],
            )
            session.add(agent)
            session.commit()
            session.refresh(agent)
            return agent.model_dump(mode="json")
    except Exception as e:
        logger.error(
            "Error creating agent for tenant=%s user=%s: %s",
            tenant_id,
            user_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to create agent", details=str(e)) from e


def list_agents_for_tenant(tenant_id: str, user_id: str | None = None) -> list[dict]:
    """Return all non-deleted agents for a given tenant and user, ordered by created_at desc."""
    try:
        with Session(audit_engine) as session:
            stmt = (
                select(Agent)
                .where(Agent.tenant_id == tenant_id)
                .where(Agent.is_deleted == False)  # noqa: E712
            )
            if user_id:
                stmt = stmt.where(Agent.user_id == user_id)
            stmt = stmt.order_by(desc(Agent.created_at))
            agents = session.exec(stmt).all()
            return [agent.model_dump(mode="json") for agent in agents]
    except Exception as e:
        logger.error(
            "Error listing agents for tenant=%s: %s",
            tenant_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(message="Failed to list agents", details=str(e)) from e
