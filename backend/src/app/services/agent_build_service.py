import asyncio
import json
import logging
import re
import uuid
from datetime import datetime, timezone

import boto3
import botocore.exceptions
from sqlmodel import Session, select

from app.core.config import settings
from app.db.engine import engine
from app.db.models import Agent
from app.models.agent import AgentBuildRequest

logger = logging.getLogger(__name__)

# UI model key → AWS Bedrock foundation model ID
_MODEL_MAP: dict[str, str] = {
    "nova-pro":          "amazon.nova-pro-v1:0",
    "nova-premier":      "amazon.nova-premier-v1:0",
    "nova-lite":         "amazon.nova-lite-v1:0",
    "nova-micro":        "amazon.nova-micro-v1:0",
    "claude-3-sonnet":   "anthropic.claude-3-sonnet-20240229-v1:0",
    "claude-3-haiku":    "anthropic.claude-3-haiku-20240307-v1:0",
    "claude-3-7-sonnet": "anthropic.claude-3-7-sonnet-20250219-v1:0",
    "claude-3-5-haiku":  "anthropic.claude-3-5-haiku-20241022-v1:0",
}

# Status values returned by Bedrock get_agent / get_agent_alias
_READY_STATUSES = {"PREPARED", "VERSIONED"}
_FAILED_STATUSES = {"FAILED", "NOT_PREPARED"}
_ALIAS_READY_STATUSES = {"PREPARED"}

# Deterministic IAM role name reused across all Canvas-built agents
_CANVAS_AGENT_ROLE_NAME = "AmazonBedrockExecutionRoleForAgentsCanvas"

# How long to wait for agent preparation / alias activation (seconds)
_PREPARE_POLL_INTERVAL = 5
_PREPARE_TIMEOUT = 300
_ALIAS_POLL_INTERVAL = 3
_ALIAS_TIMEOUT = 120


def create_agent_building(
    tenant_id: str,
    user_id: str,
    payload: AgentBuildRequest,
) -> dict:
    """Insert an agent row with status='CREATING' and return its dict."""
    name = (payload.name or "").strip()
    if not name:
        from app.api.exceptions import ValidationError
        raise ValidationError("name is required")

    with Session(engine) as session:
        agent = Agent(
            tenant_id=tenant_id,
            user_id=user_id,
            name=name,
            icon=payload.icon,
            description=payload.description,
            instructions=payload.instructions,
            instruction_template=payload.instruction_template,
            protocol=payload.protocol,
            model=payload.model,
            tools=[t.model_dump() for t in payload.tools],
            status="CREATING",
        )
        session.add(agent)
        session.commit()
        session.refresh(agent)
        return agent.model_dump(mode="json")


async def run_build_deploy_test_pipeline(
    agent_id: str,
    payload: AgentBuildRequest,
) -> None:
    """
    Full AWS Bedrock agent creation pipeline.
    Runs via asyncio.create_task() — never blocks the request thread.

    Steps:
      1. Create (or reuse) Bedrock agent
      2. Prepare agent and wait until PREPARED
      3. Create 'live' alias and wait until PREPARED
      4. Mark status="ready"  ← user can now test via real invoke
         (publishing is a separate explicit action by the user)
    """
    try:
        region = payload.aws_region or settings.aws_region
        model_id = _MODEL_MAP.get(payload.model, payload.model)
        agent_slug = _slugify(payload.name)

        # boto3 client — blocking calls run in thread pool
        bedrock_agent = _make_bedrock_client("bedrock-agent", region, payload)

        # Resolve or auto-create the IAM execution role
        role_arn = payload.bedrock_agent_role_arn or settings.bedrock_agent_role_arn
        if not role_arn:
            logger.info("Pipeline [%s]: no role ARN configured — auto-creating IAM role", agent_id)
            role_arn = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: _ensure_agent_execution_role(region, model_id),
            )
            logger.info("Pipeline [%s]: using role %s", agent_id, role_arn)

        # Step 1: Create or reuse Bedrock agent
        logger.info("Pipeline [%s]: creating Bedrock agent '%s'", agent_id, agent_slug)
        bedrock_agent_id = await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: _create_or_reuse_bedrock_agent(
                bedrock_agent, agent_slug, payload, model_id, role_arn
            ),
        )
        _update_agent(agent_id, {"build_id": bedrock_agent_id})

        # Step 2: Prepare agent and wait until PREPARED
        logger.info("Pipeline [%s]: preparing Bedrock agent %s", agent_id, bedrock_agent_id)
        await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: _prepare_and_wait(bedrock_agent, bedrock_agent_id),
        )

        # Step 3: Create 'live' alias and wait until it is PREPARED
        logger.info("Pipeline [%s]: creating alias", agent_id)
        alias_id = await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: _create_or_reuse_alias(bedrock_agent, bedrock_agent_id),
        )
        runtime_config = _make_runtime_config(bedrock_agent_id, alias_id, region)

        # Step 4: Mark PREPARED — user can now test via real invoke
        _update_agent(agent_id, {"status": "PREPARED", "runtime_config": runtime_config})
        logger.info("Pipeline [%s]: PREPARED — ready for testing", agent_id)

        # Wait for alias PREPARED (non-blocking to DB; done after marking ready)
        await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: _wait_for_alias(bedrock_agent, bedrock_agent_id, alias_id),
        )

    except Exception as exc:
        logger.error("Pipeline [%s] failed: %s", agent_id, exc, exc_info=True)
        _update_agent(agent_id, {"status": "FAILED", "build_error": str(exc)})


def _make_bedrock_client(service: str, region: str, payload: AgentBuildRequest):
    """Build a boto3 client, using explicit credentials only when provided."""
    return boto3.client(service, region_name=region, **_aws_credential_kwargs())


def _ensure_agent_execution_role(region: str, model_id: str) -> str:
    """
    Return the ARN of the Canvas Bedrock agent execution role, creating it if
    it does not yet exist.

    The role follows the pattern from the official AWS code examples:
      • Trust policy  → bedrock.amazonaws.com can sts:AssumeRole
      • Inline policy → bedrock:InvokeModel on the foundation-model ARN

    Requires the caller's credentials to have iam:CreateRole / iam:PutRolePolicy
    (and iam:GetRole to check existence).
    """
    iam = boto3.client("iam", **_aws_credential_kwargs())
    role_name = _CANVAS_AGENT_ROLE_NAME

    # Try to reuse an existing role with this name
    try:
        existing = iam.get_role(RoleName=role_name)
        role_arn = existing["Role"]["Arn"]
        logger.info("Reusing existing IAM role '%s': %s", role_name, role_arn)
        return role_arn
    except iam.exceptions.NoSuchEntityException:
        pass

    # Model ARN pattern used in official AWS examples
    model_arn = f"arn:aws:bedrock:{region}::foundation-model/*"

    logger.info("Creating IAM role '%s' with bedrock:InvokeModel on %s", role_name, model_arn)

    role = iam.create_role(
        RoleName=role_name,
        AssumeRolePolicyDocument=json.dumps({
            "Version": "2012-10-17",
            "Statement": [{
                "Effect": "Allow",
                "Principal": {"Service": "bedrock.amazonaws.com"},
                "Action": "sts:AssumeRole",
            }],
        }),
        Description="Execution role for Canvas-built Bedrock agents",
    )
    role_arn = role["Role"]["Arn"]

    iam.put_role_policy(
        RoleName=role_name,
        PolicyName="BedrockInvokeModel",
        PolicyDocument=json.dumps({
            "Version": "2012-10-17",
            "Statement": [{
                "Effect": "Allow",
                "Action": "bedrock:InvokeModel",
                "Resource": model_arn,
            }],
        }),
    )

    # IAM is eventually consistent — short wait before using the role
    import time
    time.sleep(10)

    logger.info("Created IAM role '%s': %s", role_name, role_arn)
    return role_arn


def _wait_for_alias(client, bedrock_agent_id: str, alias_id: str) -> None:
    """Poll until the alias reaches PREPARED status or times out."""
    import time

    elapsed = 0
    while elapsed < _ALIAS_TIMEOUT:
        try:
            response = client.get_agent_alias(
                agentId=bedrock_agent_id,
                agentAliasId=alias_id,
            )
            status = response["agentAlias"]["agentAliasStatus"]
            logger.debug("Alias %s status: %s", alias_id, status)
            if status in _ALIAS_READY_STATUSES:
                return
            if status in ("FAILED",):
                raise RuntimeError(f"Alias {alias_id} reached FAILED status")
        except botocore.exceptions.ClientError as e:
            logger.warning("Error checking alias status: %s", e)

        time.sleep(_ALIAS_POLL_INTERVAL)
        elapsed += _ALIAS_POLL_INTERVAL

    # Timeout is non-fatal — alias may still work; log and continue
    logger.warning(
        "Alias %s did not confirm PREPARED within %ds — proceeding anyway",
        alias_id,
        _ALIAS_TIMEOUT,
    )


def _find_existing_bedrock_agent(client, agent_name: str) -> str | None:
    """Return existing Bedrock agent ID by name, or None."""
    try:
        paginator = client.get_paginator("list_agents")
        for page in paginator.paginate():
            for summary in page.get("agentSummaries", []):
                if summary["agentName"] == agent_name:
                    return summary["agentId"]
    except botocore.exceptions.ClientError as e:
        logger.warning("Could not list Bedrock agents: %s", e)
    return None


def _create_or_reuse_bedrock_agent(
    client,
    agent_name: str,
    payload: AgentBuildRequest,
    model_id: str,
    role_arn: str,
) -> str:
    """Create a new Bedrock agent or reuse an existing one with the same name."""
    instructions = payload.instructions or f"You are {payload.name}. {payload.description or ''}"
    description = payload.description or ""

    existing_id = _find_existing_bedrock_agent(client, agent_name)
    if existing_id:
        logger.info("Reusing existing Bedrock agent '%s' (%s)", agent_name, existing_id)
        try:
            client.update_agent(
                agentId=existing_id,
                agentName=agent_name,
                description=description,
                instruction=instructions,
                foundationModel=model_id,
                agentResourceRoleArn=role_arn,
            )
        except botocore.exceptions.ClientError as e:
            logger.warning("Could not update existing agent (using as-is): %s", e)
        return existing_id

    response = client.create_agent(
        agentName=agent_name,
        description=description,
        instruction=instructions,
        foundationModel=model_id,
        agentResourceRoleArn=role_arn,
        idleSessionTTLInSeconds=600,
    )
    bedrock_agent_id = response["agent"]["agentId"]
    logger.info("Created Bedrock agent: %s", bedrock_agent_id)
    return bedrock_agent_id


def _prepare_and_wait(client, bedrock_agent_id: str) -> None:
    """Call prepare_agent() then poll until status reaches PREPARED or times out."""
    import time

    # Wait for agent to leave CREATING state before preparing
    elapsed = 0
    while elapsed < _PREPARE_TIMEOUT:
        current_status = client.get_agent(agentId=bedrock_agent_id)["agent"]["agentStatus"]
        if current_status not in ("CREATING",):
            break
        time.sleep(_PREPARE_POLL_INTERVAL)
        elapsed += _PREPARE_POLL_INTERVAL

    client.prepare_agent(agentId=bedrock_agent_id)
    logger.info("prepare_agent() called for %s — waiting for PREPARED", bedrock_agent_id)

    # Wait for PREPARED
    elapsed = 0
    while elapsed < _PREPARE_TIMEOUT:
        time.sleep(_PREPARE_POLL_INTERVAL)
        elapsed += _PREPARE_POLL_INTERVAL
        agent_status = client.get_agent(agentId=bedrock_agent_id)["agent"]["agentStatus"]
        logger.debug("Bedrock agent %s status: %s", bedrock_agent_id, agent_status)
        if agent_status in _READY_STATUSES:
            return
        if agent_status in _FAILED_STATUSES:
            raise RuntimeError(f"Bedrock agent preparation failed with status: {agent_status}")

    raise TimeoutError(
        f"Bedrock agent {bedrock_agent_id} did not reach PREPARED within {_PREPARE_TIMEOUT}s"
    )


def _create_or_reuse_alias(client, bedrock_agent_id: str) -> str:
    """Create a 'live' alias for the agent, or reuse if it already exists."""
    try:
        response = client.create_agent_alias(
            agentId=bedrock_agent_id,
            agentAliasName="live",
        )
        alias_id = response["agentAlias"]["agentAliasId"]
        logger.info("Created alias 'live': %s", alias_id)
        return alias_id
    except client.exceptions.ConflictException:
        # Alias already exists — find and reuse it
        aliases = client.list_agent_aliases(agentId=bedrock_agent_id).get("agentAliasSummaries", [])
        for alias in aliases:
            if alias["agentAliasName"] == "live":
                logger.info("Reusing existing alias 'live': %s", alias["agentAliasId"])
                return alias["agentAliasId"]
        raise RuntimeError("Alias 'live' conflict but could not find it in list_agent_aliases")


def _invoke_agent_test(
    runtime_client,
    bedrock_agent_id: str,
    alias_id: str,
    test_query: str,
) -> dict:
    """Invoke the Bedrock agent with a test query and return the result dict."""
    response = runtime_client.invoke_agent(
        agentId=bedrock_agent_id,
        agentAliasId=alias_id,
        sessionId="canvas-build-test",
        inputText=test_query,
    )
    completion = ""
    for event in response.get("completion", []):
        chunk = event.get("chunk", {})
        if "bytes" in chunk:
            completion += chunk["bytes"].decode("utf-8")

    return {"query": test_query, "response": completion, "passed": True}


def _make_runtime_config(bedrock_agent_id: str, alias_id: str, region: str) -> dict:
    return {
        "type": "bedrock_agentcore",
        "protocol": "sdk",
        "sdk_config": {
            "agent_id": bedrock_agent_id,
            "agent_alias_id": alias_id,
            "region": region,
        },
    }


def invoke_bedrock_agent_sync(
    bedrock_agent_id: str,
    alias_id: str,
    region: str,
    message: str,
    session_id: str,
) -> dict:
    """
    Invoke a published Bedrock agent synchronously.
    Returns {"output": str, "elapsed": float}.
    Blocking — call via run_in_executor in async contexts.
    """
    import time

    runtime_client = boto3.client(
        "bedrock-agent-runtime",
        region_name=region,
        **_aws_credential_kwargs(),
    )

    start = time.perf_counter()
    response = runtime_client.invoke_agent(
        agentId=bedrock_agent_id,
        agentAliasId=alias_id,
        sessionId=session_id,
        inputText=message,
    )
    output = ""
    for event in response.get("completion", []):
        if "chunk" in event and "bytes" in event["chunk"]:
            output += event["chunk"]["bytes"].decode("utf-8")
        elif "accessDeniedException" in event:
            raise PermissionError(event["accessDeniedException"]["message"])
        elif "resourceNotFoundException" in event:
            raise LookupError(event["resourceNotFoundException"]["message"])
        elif "throttlingException" in event:
            raise RuntimeError(f"Throttled: {event['throttlingException']['message']}")
        elif "badGatewayException" in event:
            raise RuntimeError(f"Bad gateway: {event['badGatewayException']['message']}")
        elif "internalServerException" in event:
            raise RuntimeError(f"Bedrock internal error: {event['internalServerException']['message']}")
    return {"output": output, "elapsed": time.perf_counter() - start}


def invoke_bedrock_agent_streaming(
    bedrock_agent_id: str,
    alias_id: str,
    region: str,
    message: str,
    session_id: str,
    result_queue,
) -> None:
    """
    Invoke a Bedrock agent and push text chunks to result_queue.
    Sentinel: None signals completion; Exception signals error.
    Runs in a daemon thread — never call from the event loop directly.
    """
    try:
        runtime_client = boto3.client(
            "bedrock-agent-runtime",
            region_name=region,
            **_aws_credential_kwargs(),
        )
        response = runtime_client.invoke_agent(
            agentId=bedrock_agent_id,
            agentAliasId=alias_id,
            sessionId=session_id,
            inputText=message,
        )
        for event in response.get("completion", []):
            if "chunk" in event and "bytes" in event["chunk"]:
                result_queue.put(event["chunk"]["bytes"].decode("utf-8"))
            elif "accessDeniedException" in event:
                result_queue.put(PermissionError(event["accessDeniedException"]["message"]))
                return
            elif "resourceNotFoundException" in event:
                result_queue.put(LookupError(event["resourceNotFoundException"]["message"]))
                return
            elif "throttlingException" in event:
                result_queue.put(RuntimeError(f"Throttled: {event['throttlingException']['message']}"))
                return
            elif "badGatewayException" in event:
                result_queue.put(RuntimeError(f"Bad gateway: {event['badGatewayException']['message']}"))
                return
            elif "internalServerException" in event:
                result_queue.put(RuntimeError(f"Bedrock internal error: {event['internalServerException']['message']}"))
                return
    except Exception as exc:
        result_queue.put(exc)
    finally:
        result_queue.put(None)  # sentinel


def get_agent_runtime_config(agent_id: str, tenant_id: str) -> dict | None:
    """
    Return the agent's runtime_config if it is published and has sdk_config.
    Returns None if agent not found, wrong tenant, or not yet published.
    """
    agent = get_agent_by_id(agent_id=agent_id, tenant_id=tenant_id)
    if not agent:
        return None
    rc = agent.get("runtime_config") or {}
    sdk = rc.get("sdk_config") or {}
    if not sdk.get("agent_id") or not sdk.get("agent_alias_id"):
        return None
    return {
        "bedrock_agent_id": sdk["agent_id"],
        "alias_id": sdk["agent_alias_id"],
        "region": sdk.get("region") or settings.aws_region,
    }


def _aws_credential_kwargs() -> dict:
    """Return explicit AWS credential kwargs only when env vars are set."""
    kwargs: dict = {}
    if settings.aws_access_key_id and settings.aws_secret_access_key:
        kwargs["aws_access_key_id"] = settings.aws_access_key_id
        kwargs["aws_secret_access_key"] = settings.aws_secret_access_key
    return kwargs



def _update_agent(agent_id: str, fields: dict) -> None:
    """Partial update to an Agent row; sets updated_at automatically."""
    try:
        with Session(engine) as session:
            agent = session.get(Agent, uuid.UUID(agent_id))
            if agent:
                for key, value in fields.items():
                    setattr(agent, key, value)
                agent.updated_at = datetime.now(timezone.utc)
                session.add(agent)
                session.commit()
    except Exception as exc:
        logger.error("Failed to update agent %s with %s: %s", agent_id, list(fields), exc)


def mark_agent_published(agent_id: str) -> None:
    """Flip a PREPARED agent to PUBLISHED status. Called by the explicit Publish action."""
    _update_agent(agent_id, {"status": "PUBLISHED"})


def delete_agent(agent_id: str, tenant_id: str) -> bool:
    """
    Soft-delete the Canvas DB record and remove the agent from AWS Bedrock.

    AWS deletion order (required by Bedrock):
      1. Delete all agent aliases
      2. Delete the agent itself

    The DB record is soft-deleted regardless of whether the AWS cleanup
    succeeds — if AWS deletion fails we log the error but still mark the
    record deleted so the user isn't blocked.

    Returns True if the record was found and deleted, False if not found.
    """
    try:
        with Session(engine) as session:
            stmt = select(Agent).where(
                Agent.agent_id == uuid.UUID(agent_id),
                Agent.tenant_id == tenant_id,
                Agent.is_deleted == False,  # noqa: E712
            )
            agent = session.exec(stmt).first()
            if agent is None:
                return False
            bedrock_agent_id = agent.build_id
            rc = agent.runtime_config or {}
            sdk = rc.get("sdk_config") or {}
            region = sdk.get("region") or settings.aws_region

            # Soft-delete now — do this before the AWS call so the record is
            # gone from the user's perspective even if AWS cleanup is slow.
            agent.is_deleted = True
            agent.deleted_at = datetime.now(timezone.utc)
            agent.updated_at = datetime.now(timezone.utc)
            session.add(agent)
            session.commit()
    except Exception as exc:
        logger.error("Failed to soft-delete agent %s: %s", agent_id, exc)
        raise

    if not bedrock_agent_id:
        logger.info("Delete [%s]: no build_id, skipping AWS cleanup", agent_id)
        return True

    try:
        bedrock = boto3.client(
            "bedrock-agent", region_name=region, **_aws_credential_kwargs()
        )

        aliases = bedrock.list_agent_aliases(agentId=bedrock_agent_id).get(
            "agentAliasSummaries", []
        )
        for alias in aliases:
            try:
                bedrock.delete_agent_alias(
                    agentId=bedrock_agent_id,
                    agentAliasId=alias["agentAliasId"],
                )
                logger.info(
                    "Delete [%s]: removed alias %s", agent_id, alias["agentAliasId"]
                )
            except Exception as alias_exc:
                logger.warning(
                    "Delete [%s]: failed to remove alias %s: %s",
                    agent_id, alias["agentAliasId"], alias_exc,
                )

        bedrock.delete_agent(agentId=bedrock_agent_id)
        logger.info("Delete [%s]: Bedrock agent %s removed", agent_id, bedrock_agent_id)

    except Exception as aws_exc:
        # Non-fatal — DB is already soft-deleted; log for ops visibility
        logger.error(
            "Delete [%s]: AWS cleanup failed (agent may need manual removal): %s",
            agent_id, aws_exc,
        )

    return True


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
        with Session(engine) as session:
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

                    bedrock = boto3.client(
                        "bedrock-agent", region_name=region, **_aws_credential_kwargs()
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

                        runtime_config = _make_runtime_config(bedrock_agent_id, alias_id, region)
                        _update_agent(agent_id, {"status": "PREPARED", "runtime_config": runtime_config})
                        logger.info(
                            "Auto-sync [%s]: healed CREATING→PREPARED (alias=%s)", agent_id, alias_id
                        )
                        data["status"] = "PREPARED"
                        data["runtime_config"] = runtime_config
                except Exception as sync_exc:
                    # Non-fatal — return whatever is in DB; polling will retry next tick
                    logger.debug("Auto-sync check skipped for %s: %s", agent_id, sync_exc)
            
            return data
    except Exception as exc:
        logger.error("Failed to fetch agent %s: %s", agent_id, exc)
        return None


def _slugify(name: str) -> str:
    """Convert a display name to a Bedrock-safe agent name (lowercase, hyphens)."""
    slug = re.sub(r"[^a-z0-9-]", "-", name.lower().strip()).strip("-")
    return slug or "agent"
