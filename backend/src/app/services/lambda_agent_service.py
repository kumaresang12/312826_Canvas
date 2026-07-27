"""AWS Lambda deployment for HTTP agents."""

import base64
import io
import json
import logging
import os
import re
import shutil
import subprocess
import time
import zipfile
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

from app.core.config import settings

logger = logging.getLogger(__name__)


def _aws_credential_kwargs() -> dict:
    """
    Return boto3 credential kwargs.

    Priority:
      1. Use explicit AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (if set).
      2. Fall back to the default boto3 chain (IRSA, instance profile, env vars, etc.).

    Note: AssumeRole is intentionally skipped — the pod already runs with the
    correct IAM role via IRSA (Kubernetes Service Account annotation), so
    assuming the same role again causes an AccessDenied error.
    """
    if settings.aws_access_key_id and settings.aws_secret_access_key:
        return {
            "aws_access_key_id": settings.aws_access_key_id,
            "aws_secret_access_key": settings.aws_secret_access_key,
        }

    return {}


# Module-level boto3 client cache — avoids re-initialising credentials on every poll.
_ecr_client = None
_lambda_client = None
_codebuild_client = None
_s3_client = None


def _reset_aws_clients() -> None:
    """Invalidate cached boto3 clients so the next call gets fresh credentials."""
    global _ecr_client, _lambda_client, _codebuild_client, _s3_client
    _ecr_client = _lambda_client = _codebuild_client = _s3_client = None


def _is_aws_credential_error(exc: Exception) -> bool:
    """Return True if the exception is an AWS credential/auth failure."""
    exc_type = type(exc).__name__
    msg = str(exc)
    return exc_type in ("LoginRefreshRequired", "NoCredentialsError", "PartialCredentialsError") or (
        exc_type == "AccessDeniedException" and "refresh token" in msg.lower()
    ) or "LoginRefreshRequired" in msg or "Please reauthenticate" in msg


def _get_ecr_client():
    """Return a cached boto3 ECR client."""
    global _ecr_client
    if _ecr_client is None:
        region = settings.aws_region or "us-east-1"
        _ecr_client = boto3.client("ecr", region_name=region, **_aws_credential_kwargs())
    return _ecr_client


def _get_lambda_client():
    """Return a cached boto3 Lambda client."""
    global _lambda_client
    if _lambda_client is None:
        region = settings.aws_region or "us-east-1"
        _lambda_client = boto3.client("lambda", region_name=region, **_aws_credential_kwargs())
    return _lambda_client


def _get_codebuild_client():
    """Return a cached boto3 CodeBuild client."""
    global _codebuild_client
    if _codebuild_client is None:
        region = settings.aws_region or "us-east-1"
        _codebuild_client = boto3.client("codebuild", region_name=region, **_aws_credential_kwargs())
    return _codebuild_client


def _get_s3_client():
    """Return a cached boto3 S3 client."""
    global _s3_client
    if _s3_client is None:
        region = settings.aws_region or "us-east-1"
        _s3_client = boto3.client("s3", region_name=region, **_aws_credential_kwargs())
    return _s3_client


def _get_aws_account_id() -> str:
    """
    Resolve the AWS account ID without an API call where possible.

    On EKS pods, AWS_ROLE_ARN is injected automatically by IRSA
    (e.g. arn:aws:iam::123456789012:role/my-role). The account ID is
    parsed directly from that ARN. Falls back to sts:GetCallerIdentity
    only when the env var is absent (local development).
    """
    role_arn = os.environ.get("AWS_ROLE_ARN", "").strip()
    if role_arn:
        parts = role_arn.split(":")
        if len(parts) >= 5 and parts[4]:
            return parts[4]
    try:
        return boto3.client("sts", **_aws_credential_kwargs()).get_caller_identity()["Account"]
    except Exception:
        return ""


_VALID_EM_CLASSIFICATION_CONTEXTS = frozenset({
    "sop", "rfp", "policy", "contract", "manual",
    "procedure", "guidelines", "report", "method1", "arc",
})


def _sanitize_classification_context(value: str | None) -> str:
    """Return value if it is a valid EM classification context, otherwise 'sop'."""
    v = (value or "").strip().lower()
    return v if v in _VALID_EM_CLASSIFICATION_CONTEXTS else "sop"


def _parse_environment_from_keycloak_url(keycloak_url: str) -> str:
    """
    Extract the environment prefix from the Keycloak URL.
    Falls back to 'build' if the URL is missing or unparseable.
    """
    try:
        from urllib.parse import urlparse
        hostname = urlparse(keycloak_url).hostname or ""
        subdomain = hostname.split(".")[0]
        if subdomain:
            return subdomain
    except Exception:
        pass
    return "build"


def _push_to_github(
    build_dir: Path,
    agent_id: str,
    agent_name: str,
    tenant_id: str,
    is_update: bool = False,
    protocol: str = "http",
) -> dict | None:
    """Push build files to the agent branch on GitHub using the REST API.

    Returns source metadata dict: {repo, branch, commit_sha, github_url, pushed_at},
    or None if GitHub is not configured.
    """
    import httpx

    git_repo_url = (settings.github_url or "").strip()
    git_pat_token = (settings.git_pat_token or "").strip()

    if not git_repo_url or not git_pat_token:
        logger.warning("GitHub push skipped: GITHUB_URL or GIT_PAT_TOKEN not configured")
        return

    match = re.search(r"github\.com[/:](.+?)(?:\.git)?$", git_repo_url)
    if not match:
        raise ValueError(f"Cannot parse owner/repo from GITHUB_URL: {git_repo_url!r}")
    owner_repo = match.group(1).rstrip("/")

    build_id = agent_id[:8]
    env_prefix = _parse_environment_from_keycloak_url(settings.keycloak_url or "")
    branch_name = f"feat/RIAI-1111-{env_prefix}-{protocol}-build-{build_id}"
    api_base = "https://api.github.com"
    headers = {
        "Authorization": f"Bearer {git_pat_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    safe_files = [
        "agent.py", "agent_executor.py", "server.py", "guardrail_client.py", "Dockerfile", "requirements.txt",
        "instructions.md", "manifest.json", ".gitignore",
    ]
    if (build_dir / "em_tool.py").exists():
        safe_files.append("em_tool.py")
    if (build_dir / "web_search_tool.py").exists():
        safe_files.append("web_search_tool.py")

    logger.info("GitHub push starting — agent: %s, branch: %s, repo: %s", agent_id, branch_name, owner_repo)

    try:
        with httpx.Client(headers=headers, timeout=30) as gh:
            repo_resp = gh.get(f"{api_base}/repos/{owner_repo}")
            repo_resp.raise_for_status()
            default_branch = repo_resp.json().get("default_branch", "main")

            # Base on existing branch HEAD if present, otherwise default branch HEAD.
            branch_ref_resp = gh.get(
                f"{api_base}/repos/{owner_repo}/git/refs/heads/{branch_name}"
            )
            if branch_ref_resp.status_code == 200:
                base_commit_sha = branch_ref_resp.json()["object"]["sha"]
                logger.debug("Branch %s exists — basing commit on branch HEAD %s", branch_name, base_commit_sha[:7])
            else:
                ref_resp = gh.get(f"{api_base}/repos/{owner_repo}/git/refs/heads/{default_branch}")
                ref_resp.raise_for_status()
                base_commit_sha = ref_resp.json()["object"]["sha"]
                logger.debug("Branch %s is new — basing commit on %s HEAD %s", branch_name, default_branch, base_commit_sha[:7])

            commit_resp = gh.get(f"{api_base}/repos/{owner_repo}/git/commits/{base_commit_sha}")
            commit_resp.raise_for_status()
            base_tree_sha = commit_resp.json()["tree"]["sha"]

            tree_items: list[dict] = []
            staged: list[str] = []

            for file_name in safe_files:
                file_path = build_dir / file_name
                if not file_path.exists():
                    logger.debug("Skipping missing file: %s", file_name)
                    continue

                blob_resp = gh.post(
                    f"{api_base}/repos/{owner_repo}/git/blobs",
                    json={
                        "content": base64.b64encode(file_path.read_bytes()).decode(),
                        "encoding": "base64",
                    },
                )
                blob_resp.raise_for_status()
                blob_sha = blob_resp.json()["sha"]

                tree_items.append({"path": file_name, "mode": "100644", "type": "blob", "sha": blob_sha})
                staged.append(file_name)
                logger.debug("Blob created: %s (%s)", file_name, blob_sha[:7])

            tree_resp = gh.post(
                f"{api_base}/repos/{owner_repo}/git/trees",
                json={"base_tree": base_tree_sha, "tree": tree_items},
            )
            tree_resp.raise_for_status()
            new_tree_sha = tree_resp.json()["sha"]

            action = "Update" if is_update else "Create"
            commit_resp = gh.post(
                f"{api_base}/repos/{owner_repo}/git/commits",
                json={
                    "message": f"{action} agent {agent_name} [{build_id}]",
                    "tree": new_tree_sha,
                    "parents": [base_commit_sha],
                    "author": {"name": "Canvas Agent Builder", "email": "canvas@accenture.com"},
                },
            )
            commit_resp.raise_for_status()
            new_commit_sha = commit_resp.json()["sha"]

            patch_resp = gh.patch(
                f"{api_base}/repos/{owner_repo}/git/refs/heads/{branch_name}",
                json={"sha": new_commit_sha, "force": True},
            )
            if patch_resp.status_code == 422:
                # Branch doesn't exist yet — create it
                create_resp = gh.post(
                    f"{api_base}/repos/{owner_repo}/git/refs",
                    json={"ref": f"refs/heads/{branch_name}", "sha": new_commit_sha},
                )
                create_resp.raise_for_status()
            else:
                patch_resp.raise_for_status()

        logger.info(
            "GitHub push complete — repo: %s, branch: %s, commit: %s, files: [%s]",
            owner_repo, branch_name, new_commit_sha[:7], ", ".join(staged),
        )

        from datetime import datetime, timezone
        return {
            "repo": owner_repo,
            "branch": branch_name,
            "commit_sha": new_commit_sha,
            "github_url": f"https://github.com/{owner_repo}/tree/{branch_name}",
            "pushed_at": datetime.now(timezone.utc).isoformat(),
        }

    except httpx.HTTPStatusError as exc:
        logger.error(
            "GitHub push failed — HTTP %s on %s: %s",
            exc.response.status_code, exc.request.url, exc.response.text[:500],
        )
        raise
    except Exception as exc:
        logger.error("GitHub push failed — agent: %s, error: %s", agent_id, exc, exc_info=True)
        raise


def _get_or_create_ecr_repository(repo_name: str) -> str:
    """Return the URI for the named ECR repository, creating it if absent."""
    try:
        response = _get_ecr_client().describe_repositories(repositoryNames=[repo_name])
        repo_uri = response["repositories"][0]["repositoryUri"]
        logger.info("ECR repository resolved: %s", repo_uri)
        return repo_uri
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "RepositoryNotFoundException":
            response = _get_ecr_client().create_repository(repositoryName=repo_name)
            repo_uri = response["repository"]["repositoryUri"]
            logger.info("ECR repository created: %s", repo_uri)
            return repo_uri
        raise


def _get_docker_command() -> list[str] | None:
    """Return the Docker CLI command prefix, or None if Docker is unavailable."""
    return ["docker"] if shutil.which("docker") else None


def _docker_available() -> bool:
    """Return True if Docker is reachable via the native CLI."""
    return _get_docker_command() is not None


def _build_and_push_local(build_dir: Path, repo_uri: str, image_tag: str) -> str:
    """Build a Docker image from build_dir and push it to ECR using the local Docker daemon."""
    if not (build_dir / "Dockerfile").exists():
        raise RuntimeError(f"Dockerfile not found in {build_dir}")

    docker_cmd = _get_docker_command()
    if not docker_cmd:
        raise RuntimeError("Docker is not available")

    build_context = str(build_dir)

    ecr_response = _get_ecr_client().get_authorization_token()
    auth_data = ecr_response["authorizationData"][0]
    username, password = base64.b64decode(auth_data["authorizationToken"]).decode().split(":", 1)
    registry = auth_data["proxyEndpoint"]

    logger.info("Authenticating with ECR: %s", registry)
    subprocess.run(
        docker_cmd + ["login", "--username", username, "--password-stdin", registry],
        input=password.encode(),
        check=True,
        capture_output=True,
    )

    image_ref = f"{repo_uri}:{image_tag}"

    logger.info("Building Docker image: %s (context: %s)", image_ref, build_context)
    subprocess.run(docker_cmd + ["build", "-t", image_ref, build_context], check=True)

    logger.info("Pushing image to ECR: %s", image_ref)
    subprocess.run(docker_cmd + ["push", image_ref], check=True)

    logger.info("Local Docker build complete: %s", image_ref)
    return image_ref


def _upload_source_to_s3(build_dir: Path, agent_id: str) -> str:
    """
    Zip the build directory and upload it to S3.

    Returns the S3 location string in the format CodeBuild expects:
    bucket-name/path/to/file.zip
    """
    bucket = settings.s3_build_bucket
    key = f"builds_canvas_agent/build-{agent_id}.zip"

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for file_path in build_dir.iterdir():
            if file_path.is_file():
                zf.write(file_path, file_path.name)
    buf.seek(0)

    _get_s3_client().put_object(Bucket=bucket, Key=key, Body=buf.getvalue())
    logger.info("Source uploaded to S3: s3://%s/%s", bucket, key)

    return f"{bucket}/{key}"


def _build_and_push_via_codebuild(
    build_dir: Path,
    repo_uri: str,
    image_tag: str,
    agent_id: str,
    env_vars: dict | None = None,
) -> str:
    """Trigger AWS CodeBuild to build and push the agent Docker image to ECR."""
    project_name = settings.codebuild_project_name
    account_id = repo_uri.split(".")[0]
    region = settings.aws_region or "us-east-1"

    s3_location = _upload_source_to_s3(build_dir, agent_id)

    codebuild_env_vars = [
        {"name": "IMAGE_TAG", "value": image_tag, "type": "PLAINTEXT"},
        {"name": "IMAGE_REPO_NAME", "value": repo_uri.split("/", 1)[-1] if "/" in repo_uri else repo_uri, "type": "PLAINTEXT"},
        {"name": "AWS_ACCOUNT_ID", "value": account_id, "type": "PLAINTEXT"},
    ]
    if env_vars:
        for key, value in env_vars.items():
            codebuild_env_vars.append({"name": f"AGENT_{key}", "value": str(value), "type": "PLAINTEXT"})

    inline_buildspec = (
        "version: 0.2\n"
        "phases:\n"
        "  pre_build:\n"
        "    commands:\n"
        f"      - aws ecr get-login-password --region {region}"
        f" | docker login --username AWS --password-stdin {account_id}.dkr.ecr.{region}.amazonaws.com\n"
        "  build:\n"
        "    commands:\n"
        f"      - docker build -t {repo_uri}:{image_tag} .\n"
        "  post_build:\n"
        "    commands:\n"
        f"      - docker push {repo_uri}:{image_tag}\n"
    )

    logger.info("CodeBuild starting — project: %s, image: %s:%s", project_name, repo_uri, image_tag)

    try:
        response = _get_codebuild_client().start_build(
            projectName=project_name,
            sourceTypeOverride="S3",
            sourceLocationOverride=s3_location,
            buildspecOverride=inline_buildspec,
            environmentVariablesOverride=codebuild_env_vars,
        )

        build_id = response["build"]["id"]
        logger.info("CodeBuild build started: %s", build_id)

        max_wait = 1800
        start_time = time.time()

        while time.time() - start_time < max_wait:
            build_response = _get_codebuild_client().batch_get_builds(ids=[build_id])
            build = build_response["builds"][0]
            status = build["buildStatus"]

            if status == "SUCCEEDED":
                image_uri = f"{repo_uri}:{image_tag}"
                logger.info("CodeBuild succeeded — image: %s", image_uri)
                bucket, key = s3_location.split("/", 1)
                try:
                    _get_s3_client().delete_object(Bucket=bucket, Key=key)
                    logger.info("S3 source zip deleted: s3://%s/%s", bucket, key)
                except Exception as exc:
                    logger.warning("Failed to delete S3 source zip: %s", exc)
                return image_uri

            if status in ("FAILED", "FAULT", "TIMED_OUT", "STOPPED"):
                failure_msg = build.get("failureDetails", {}).get("message", "")
                logs = build.get("logs", {})
                cw_link = logs.get("deepLink", "")
                cw_group = logs.get("groupName", "")
                cw_stream = logs.get("streamName", "")

                detail_parts = [f"CodeBuild status: {status}"]
                if failure_msg:
                    detail_parts.append(f"Reason: {failure_msg}")
                if cw_link:
                    detail_parts.append(f"Logs: {cw_link}")
                elif cw_group and cw_stream:
                    region = settings.aws_region or "us-east-1"
                    detail_parts.append(
                        f"Logs: https://{region}.console.aws.amazon.com/cloudwatch/home"
                        f"#logsV2:log-groups/log-group/{cw_group}/log-events/{cw_stream}"
                    )

                raise RuntimeError(" | ".join(detail_parts))

            logger.debug("CodeBuild in progress — status: %s", status)
            time.sleep(5)

        raise RuntimeError(f"CodeBuild timed out after {max_wait}s")

    except Exception as exc:
        logger.error("CodeBuild failed — project: %s, error: %s", project_name, exc, exc_info=True)
        raise


def _build_and_push_to_ecr(
    build_dir: Path,
    image_name: str,
    repo_uri: str,
    image_tag: str,
    env_vars: dict | None = None,
) -> tuple[str, str]:
    """
    Build and push the agent Docker image to ECR.

    Uses local Docker when available, otherwise falls back to AWS CodeBuild.
    Returns (image_uri, build_method).

    image_tag must be unique per build (e.g. build-<id>-<epoch>) so that
    rebuilds after code changes always produce a fresh image.
    """
    image_uri = f"{repo_uri}:{image_tag}"
    agent_id = build_dir.name.split("-")[-1][:8] if "-" in build_dir.name else "unknown"

    # Skip only if this exact tag was already pushed (e.g. Lambda deploy failed
    # after a successful ECR push in the same build run).
    if _ecr_image_exists(repo_uri, image_tag):
        logger.info("ECR image already exists for this build — skipping Docker build: %s", image_uri)
        return image_uri, "ecr-cached"

    docker_cmd = _get_docker_command()
    if docker_cmd:
        logger.info("Docker detected — building image locally")
        image_uri = _build_and_push_local(build_dir, repo_uri, image_tag)
        return image_uri, "local"

    logger.info("Docker not available — falling back to AWS CodeBuild")
    image_uri = _build_and_push_via_codebuild(build_dir, repo_uri, image_tag, agent_id, env_vars)
    return image_uri, "codebuild"


def _ecr_image_exists(repo_uri: str, image_tag: str) -> bool:
    """Return True if the image tag already exists in ECR — allows skipping Docker rebuild on retry."""
    try:
        repo_name = repo_uri.split("/", 1)[-1]
        _get_ecr_client().describe_images(
            repositoryName=repo_name,
            imageIds=[{"imageTag": image_tag}],
        )
        return True
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "ImageNotFoundException":
            return False
        logger.warning("ECR describe_images failed: %s", exc)
        return False


def _is_agent_already_deployed(agent_id: str) -> bool:
    """Return True if the agent already has a deploy_url recorded in the database."""
    try:
        from uuid import UUID
        from sqlmodel import Session
        from app.db.audit_engine import audit_engine
        from app.db.models import Agent
        with Session(audit_engine) as session:
            agent = session.get(Agent, UUID(agent_id))
            return bool(agent and getattr(agent, "deploy_url", None))
    except Exception:
        return False


def _get_lambda_role_arn() -> str:
    """Construct the Lambda execution role ARN from the current account ID."""
    account_id = _get_aws_account_id()
    return f"arn:aws:iam::{account_id}:role/lambdaExecutionRole"


def _wait_for_lambda_last_update(function_name: str, timeout: int = 120) -> None:
    """
    Wait until Lambda LastUpdateStatus is no longer InProgress.
    Call this between update_function_code and update_function_configuration
    to avoid ResourceConflictException.
    """
    # Brief initial sleep — Lambda may not have flipped to InProgress yet.
    time.sleep(3)

    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            config = _get_lambda_client().get_function(FunctionName=function_name)["Configuration"]
        except ClientError as exc:
            logger.warning("get_function failed while waiting for last update: %s", exc)
            time.sleep(3)
            continue

        status = config.get("LastUpdateStatus", "Successful")
        if status != "InProgress":
            return
        logger.debug("Lambda %s LastUpdateStatus=InProgress — waiting…", function_name)
        time.sleep(3)

    raise RuntimeError(f"Lambda {function_name} LastUpdateStatus did not complete within {timeout}s")


def _lambda_op_with_retry(fn, *args, max_retries: int = 5, **kwargs):
    """
    Call a Lambda mutating operation, retrying on ResourceConflictException.
    Uses linear back-off: waits 15s, 30s, 45s, … between attempts.
    """
    for attempt in range(max_retries):
        try:
            return fn(*args, **kwargs)
        except ClientError as exc:
            code = exc.response["Error"]["Code"]
            if code == "ResourceConflictException" and attempt < max_retries - 1:
                wait = 15 * (attempt + 1)
                logger.warning(
                    "ResourceConflictException on attempt %d/%d — retrying in %ds",
                    attempt + 1, max_retries, wait,
                )
                time.sleep(wait)
            else:
                raise


def _wait_for_lambda_active(function_name: str, timeout: int = 600) -> None:
    """
    Poll Lambda until the function State=Active and LastUpdateStatus=Successful.
    Container image Lambdas spend time in Pending while ECR image is pulled.
    Raises RuntimeError if the function enters Failed state or timeout is exceeded.
    """
    deadline = time.time() + timeout
    poll_interval = 5

    while time.time() < deadline:
        try:
            config = _get_lambda_client().get_function(FunctionName=function_name)["Configuration"]
        except ClientError as exc:
            logger.warning("get_function failed while waiting for active: %s", exc)
            time.sleep(poll_interval)
            continue

        state = config.get("State", "")
        last_update_status = config.get("LastUpdateStatus", "Successful")

        logger.debug(
            "Lambda %s — State: %s, LastUpdateStatus: %s",
            function_name, state, last_update_status,
        )

        if state == "Active" and last_update_status in ("Successful", ""):
            logger.info("Lambda function is Active: %s", function_name)
            return

        if state == "Failed" or last_update_status == "Failed":
            reason = config.get("StateReason") or config.get("LastUpdateStatusReason") or "unknown"
            raise RuntimeError(f"Lambda function failed to activate: {reason}")

        time.sleep(poll_interval)

    raise RuntimeError(
        f"Lambda function {function_name} did not become Active within {timeout}s"
    )


async def deploy_http_agent_to_lambda(
    agent_id: str,
    build_dir: Path,
    agent_name: str,
    tenant_id: str = "",
    em_config: dict | None = None,
    protocol: str = "http",
) -> tuple[str, dict]:
    """Deploy an agent to AWS Lambda via ECR. Returns (function_url, source_metadata)."""
    import asyncio

    function_name = f"canvas-{protocol}-agent-{agent_id[:8]}"
    image_name = f"canvas-{protocol}-agent-{agent_name.lower().replace(' ', '-')}"

    keycloak_url = (settings.keycloak_url or "").strip()
    keycloak_realm = (settings.keycloak_realm or "").strip()

    if not keycloak_url or not keycloak_realm:
        raise RuntimeError(
            "Keycloak settings (keycloak_url/keycloak_realm) must be configured to deploy authenticated agent endpoints"
        )

    auth_audiences = [
        item for item in {
            (settings.keycloak_client_id or "").strip(),
            (settings.keycloak_bff_client_id or "").strip(),
            (settings.agentcore_qa_client_id or "").strip(),
        } if item
    ]

    if not auth_audiences:
        raise RuntimeError(
            "No auth audiences configured (keycloak_client_id/keycloak_bff_client_id/agentcore_qa_client_id)"
        )

    env_variables = {
        "LLM_PROXY_URL": settings.llm_proxy_url or "http://localhost:4000",
        "LLM_PROXY_API_KEY": settings.llm_proxy_api_key or "",
        "PORT": "8001",
        "AGENT_ID": agent_id,
        "AGENT_NAME": agent_name,
        "DEPLOYMENT_TYPE": "lambda",
        "DEPLOYMENT_METHOD": "ecr",
        "KEYCLOAK_URL": keycloak_url,
        "KEYCLOAK_REALM": keycloak_realm,
        "KEYCLOAK_CLIENT_ID": settings.keycloak_client_id or "",
        "KEYCLOAK_CLIENT_SECRET": settings.keycloak_client_secret or "",
        "KEYCLOAK_VERIFY_SSL": "true" if settings.keycloak_verify_ssl else "false",
        "AGENT_AUTH_AUDIENCES": ",".join(auth_audiences),
        "GUARDRAIL_ENABLED": "true" if settings.guardrail_enabled else "false",
        # Audit logging — host shared with canvas; user/password/name are separate.
        "CANVAS_AGENT_ID": agent_id,
        "CANVAS_TENANT_ID": tenant_id or "",
        "AGENT_ENVIRONMENT": "production",
        "DB_HOST": settings.db_host or "",
        "DB_PORT": str(settings.db_port or 5432),
        "AUDIT_DB_NAME": settings.audit_db_name or "agent_registry",
        "AUDIT_DB_USER": settings.audit_db_user or "",
        "AUDIT_DB_PASSWORD": settings.audit_db_password or "",
    }
    if settings.guardrail_url:
        env_variables["GUARDRAIL_URL"] = settings.guardrail_url
    if settings.guardrail_token_url:
        env_variables["GUARDRAIL_TOKEN_URL"] = settings.guardrail_token_url
    if settings.guardrail_client_id:
        env_variables["GUARDRAIL_CLIENT_ID"] = settings.guardrail_client_id
    if settings.guardrail_client_secret:
        env_variables["GUARDRAIL_CLIENT_SECRET"] = settings.guardrail_client_secret

    # Web search — the web_search tool is bundled into every generated agent.
    # Provider selected by WEB_SEARCH_PROVIDER ("parallel" default, or "tavily").
    web_search_provider = settings.web_search_provider or "parallel"
    effective_web_search_provider = (
        "tavily" if web_search_provider.strip().lower() == "tavily" else "parallel"
    )
    env_variables.update({
        "WEB_SEARCH_PROVIDER": web_search_provider,
        "WEB_SEARCH_NUM_RESULTS": "5",
        "TAVILY_API_KEY": settings.tavily_api_key or "",
        "PARALLEL_API_KEY": settings.parallel_api_key or "",
    })
    logger.info(
        "Lambda agent web search — configured=%r effective=%s",
        web_search_provider,
        effective_web_search_provider,
    )

    if em_config:
        env_variables.update({
            "EM_BASE_URL": em_config.get("base_url", ""),
            "EM_TENANT_ID": em_config.get("tenant_id", ""),
            "EM_CLASSIFICATION_CONTEXT": _sanitize_classification_context(em_config.get("classification_context")),
            "EM_LANGUAGE": em_config.get("language", "en"),
            "EM_SIMILARITY_PERCENTAGE": str(em_config.get("similarity_percentage", 60)),
            "EM_CHUNK_LIMIT": str(em_config.get("chunk_limit", 10)),
            "EM_INGESTION_IDS": ",".join(em_config.get("ingestion_ids", [])),
            "EM_TOKEN_AUDIENCE": em_config.get("em_token_audience", "enterprise-memory-backend-core"),
            "KEYCLOAK_CLIENT_SECRET": settings.keycloak_client_secret or "",
            "KEYCLOAK_ENABLED": "true",
        })

    loop = asyncio.get_event_loop()
    is_update = _is_agent_already_deployed(agent_id)
    docker_cmd = _get_docker_command()
    build_label = "local-docker" if docker_cmd else "codebuild"
    # Unique per-build tag — ensures rebuilds after code changes never reuse a stale ECR image.
    image_tag = f"build-{agent_id[:8]}-{int(time.time())}"

    from app.services import build_events as _build_events

    logger.info(
        "Lambda deployment starting — function: %s, build: %s, mode: %s",
        function_name, build_label, "update" if is_update else "create",
    )

    from app.services.agent_build_service import set_build_progress

    logger.info("[1/4] Pushing source code to GitHub")
    _build_events.emit(agent_id, {"type": "status", "step": "1/4", "message": "Preparing your agent…"})
    set_build_progress(agent_id, "1/4", "Preparing your agent…")
    try:
        source_meta = await loop.run_in_executor(
            None,
            lambda: _push_to_github(build_dir, agent_id, agent_name, tenant_id, is_update=is_update, protocol=protocol),
        )
    except Exception as gh_exc:
        logger.warning(
            "GitHub push failed for agent %s (%s) — continuing with ECR deployment",
            agent_id, gh_exc,
        )
        source_meta = None

    logger.info("[2/4] Resolving ECR repository")
    _build_events.emit(agent_id, {"type": "status", "step": "2/4", "message": "Getting things ready…"})
    set_build_progress(agent_id, "2/4", "Getting things ready…")
    # Run in executor — boto3 ECR call is blocking I/O.
    repo_uri = await loop.run_in_executor(
        None, lambda: _get_or_create_ecr_repository("reinvention-ai/agent-source-code")
    )

    logger.info("[3/4] Building Docker image (%s)", build_label)
    _build_events.emit(agent_id, {"type": "status", "step": "3/4", "message": "Building your agent…"})
    set_build_progress(agent_id, "3/4", "Building your agent…")
    image_uri, build_method = await loop.run_in_executor(
        None,
        lambda: _build_and_push_to_ecr(build_dir, image_name, repo_uri, image_tag, env_vars=env_variables),
    )
    if build_method == "ecr-cached":
        _build_events.emit(agent_id, {"type": "status", "step": "3/4", "message": "Using cached build…"})
        set_build_progress(agent_id, "3/4", "Using cached build…")

    logger.info("[4/4] Deploying to Lambda")
    _build_events.emit(agent_id, {"type": "status", "step": "4/4", "message": "Deploying your agent…"})
    set_build_progress(agent_id, "4/4", "Deploying your agent…")

    # -----------------------------------------------------------------------
    # All remaining Lambda operations are synchronous blocking calls (boto3 +
    # time.sleep polling loops).  Run the whole block in a single thread-pool
    # executor so the event loop stays free to flush SSE queues and send
    # heartbeats while we wait for Lambda to settle.
    # -----------------------------------------------------------------------
    def _do_lambda_deploy() -> str:
        """Create/update Lambda function and return its public function URL."""
        role_arn = _get_lambda_role_arn()

        try:
            _lambda_op_with_retry(
                _get_lambda_client().update_function_code,
                FunctionName=function_name,
                ImageUri=image_uri,
            )
            # Wait for code update before updating config — avoids ResourceConflictException.
            _wait_for_lambda_last_update(function_name)
            _lambda_op_with_retry(
                _get_lambda_client().update_function_configuration,
                FunctionName=function_name,
                Environment={"Variables": env_variables},
            )
            logger.info("Lambda function updated: %s", function_name)
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ResourceNotFoundException":
                # First deploy — create_function is atomic, no pre-wait needed.
                _get_lambda_client().create_function(
                    FunctionName=function_name,
                    Role=role_arn,
                    Code={"ImageUri": image_uri},
                    PackageType="Image",
                    Timeout=900,
                    MemorySize=512,
                    Description=f"Canvas agent: {agent_name}",
                    Environment={"Variables": env_variables},
                )
                logger.info("Lambda function created: %s", function_name)
            else:
                raise

        logger.info("Waiting for Lambda function to become Active: %s", function_name)
        _wait_for_lambda_active(function_name)

        # Get or create function URL.
        try:
            url_response = _get_lambda_client().get_function_url_config(FunctionName=function_name)
            _function_url = url_response["FunctionUrl"]
            logger.debug("Function URL retrieved: %s", _function_url)
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ResourceNotFoundException":
                url_response = _get_lambda_client().create_function_url_config(
                    FunctionName=function_name,
                    AuthType="NONE",
                    Cors={
                        "AllowOrigins": ["*"],
                        "AllowMethods": ["*"],
                        "AllowHeaders": ["*"],
                    },
                )
                _function_url = url_response["FunctionUrl"]
                logger.info("Function URL created: %s", _function_url)
            else:
                raise

        # Add invoke permissions (idempotent — ignore ResourceConflictException).
        for statement_id, action, kwargs in [
            ("FunctionURLAllowPublicAccess", "lambda:InvokeFunctionUrl", {"FunctionUrlAuthType": "NONE"}),
            ("FunctionAllowPublicInvoke", "lambda:InvokeFunction", {}),
        ]:
            try:
                _get_lambda_client().add_permission(
                    FunctionName=function_name,
                    StatementId=statement_id,
                    Action=action,
                    Principal="*",
                    **kwargs,
                )
                logger.info("Permission '%s' added for: %s", statement_id, function_name)
            except ClientError as perm_exc:
                if perm_exc.response["Error"]["Code"] == "ResourceConflictException":
                    logger.debug("Permission '%s' already exists for: %s", statement_id, function_name)
                else:
                    raise

        return _function_url

    _build_events.emit(agent_id, {"type": "status", "step": "4/4", "message": "Almost there…"})
    set_build_progress(agent_id, "4/4", "Almost there…")
    function_url = await loop.run_in_executor(None, _do_lambda_deploy)

    logger.info(
        "Lambda deployment complete — agent: %s, function: %s, url: %s",
        agent_id, function_name, function_url,
    )
    return function_url, source_meta


def delete_lambda_function(agent_id: str, protocol: str = "http") -> None:
    """Delete the Lambda function for the given agent."""
    function_name = f"canvas-{protocol}-agent-{agent_id[:8]}"
    try:
        _get_lambda_client().delete_function(FunctionName=function_name)
        logger.info("Lambda function deleted: %s", function_name)
    except ClientError as exc:
        if exc.response["Error"]["Code"] != "ResourceNotFoundException":
            logger.error("Failed to delete Lambda function %s: %s", function_name, exc)
            raise


async def deploy_http_agent_to_ecs(
    agent_id: str,
    build_dir: Path,
    agent_name: str,
    tenant_id: str = "",
    em_config: dict | None = None,
    protocol: str = "http",
) -> tuple[str, dict | None]:
    """Deploy an agent to ECS via GitHub Actions workflows.

    Called when settings.agent_deployment_target == 'ecs'.
    Steps: push source to GitHub assets repo → dispatch ecs-deploy.yml → poll → activate.
    Returns (deployed_url, source_metadata).
    """
    import asyncio
    from app.services.github_deployer_service import GithubDeployer, GithubPushError  # noqa: F401
    from app.services.agent_build_service import set_build_progress
    from app.services import build_events as _build_events

    loop = asyncio.get_running_loop()
    is_update = _is_agent_already_deployed(agent_id)

    application = f"{protocol}-{agent_id[:8]}"
    user = (tenant_id or "default").lower().replace(" ", "-")
    logger.info(
        "ECS deploy [%s]: starting — protocol=%s application=%s user=%s environment=%s is_update=%s",
        agent_id, protocol, application, user, settings.ecs_environment, is_update,
    )

    github_token = settings.git_pat_token.strip()
    if not github_token:
        raise RuntimeError("GIT_PAT_TOKEN must be configured for ECS deployment")
    if not settings.github_owner:
        raise RuntimeError("GITHUB_OWNER must be configured for ECS deployment")
    if not settings.github_cicd_repo:
        raise RuntimeError("GITHUB_CICD_REPO must be configured for ECS deployment")
    if not settings.ecs_environment:
        raise RuntimeError("ECS_ENVIRONMENT must be configured for ECS deployment")

    # Step 1/4 — push source files to GitHub assets repo (mandatory for ECS; CI/CD checks it out)
    _build_events.emit(agent_id, {"type": "status", "step": "1/4", "message": "Preparing your agent…"})
    set_build_progress(agent_id, "1/4", "Preparing your agent…")

    source_meta = await loop.run_in_executor(
        None,
        lambda: _push_to_github(
            build_dir, agent_id, agent_name, tenant_id,
            is_update=is_update, protocol=protocol,
        ),
    )
    if not source_meta or not source_meta.get("branch"):
        raise RuntimeError(
            "GitHub push did not return a branch ref — cannot dispatch ECS deploy workflow"
        )
    assets_ref = source_meta["branch"]
    logger.info("ECS deploy [%s]: source pushed to branch %s", agent_id, assets_ref)

    # Steps 2/4–3/4 — dispatch ecs-deploy.yml, poll to completion, dispatch ecs-activate.yml
    # Intermediate progress (2/4 deploy running, 3/4 routing) is fired via
    # progress_callback from inside deploy_and_wait so the SSE stream stays live.
    def _ecs_progress(step: str, message: str) -> None:
        loop.call_soon_threadsafe(
            _build_events.emit, agent_id, {"type": "status", "step": step, "message": message}
        )
        set_build_progress(agent_id, step, message)

    ecs_keycloak_url = (settings.keycloak_url or "").strip()
    ecs_keycloak_realm = (settings.keycloak_realm or "").strip()
    ecs_auth_audiences = [
        item for item in {
            (settings.keycloak_client_id or "").strip(),
            (settings.keycloak_bff_client_id or "").strip(),
            (settings.agentcore_qa_client_id or "").strip(),
        } if item
    ]

    ecs_env: dict = {
        "LOG_LEVEL": "INFO",
        "LLM_PROXY_URL": settings.llm_proxy_url or "http://localhost:4000",
        "LLM_PROXY_API_KEY": settings.llm_proxy_api_key or "",
        "PORT": str(settings.ecs_container_port),
        "AGENT_ID": agent_id,
        "AGENT_NAME": agent_name,
        "DEPLOYMENT_TYPE": "ecs",
        "DEPLOYMENT_METHOD": "github-actions",
        "KEYCLOAK_URL": ecs_keycloak_url,
        "KEYCLOAK_REALM": ecs_keycloak_realm,
        "KEYCLOAK_CLIENT_ID": settings.keycloak_client_id or "",
        "KEYCLOAK_VERIFY_SSL": "true" if settings.keycloak_verify_ssl else "false",
        "AGENT_AUTH_AUDIENCES": ",".join(ecs_auth_audiences),
        "KEYCLOAK_CLIENT_SECRET": settings.keycloak_client_secret or "",
        "WEB_SEARCH_PROVIDER": settings.web_search_provider or "parallel",
        "WEB_SEARCH_NUM_RESULTS": "5",
        "TAVILY_API_KEY": settings.tavily_api_key or "",
        "PARALLEL_API_KEY": settings.parallel_api_key or "",
        # Audit logging
        "CANVAS_AGENT_ID": agent_id,
        "CANVAS_TENANT_ID": tenant_id or "",
        "AGENT_ENVIRONMENT": "production",
        "DB_HOST": settings.db_host or "",
        "DB_PORT": str(settings.db_port or 5432),
        "AUDIT_DB_NAME": settings.audit_db_name or "agent_registry",
        "AUDIT_DB_USER": settings.audit_db_user or "",
        "AUDIT_DB_PASSWORD": settings.audit_db_password or "",
    }

    if em_config:
        ecs_env.update({
            "EM_BASE_URL": em_config.get("base_url", ""),
            "EM_TENANT_ID": em_config.get("tenant_id", ""),
            "EM_CLASSIFICATION_CONTEXT": _sanitize_classification_context(em_config.get("classification_context")),
            "EM_LANGUAGE": em_config.get("language", "en"),
            "EM_SIMILARITY_PERCENTAGE": str(em_config.get("similarity_percentage", 60)),
            "EM_CHUNK_LIMIT": str(em_config.get("chunk_limit", 10)),
            "EM_INGESTION_IDS": ",".join(em_config.get("ingestion_ids") or []),
            "EM_TOKEN_AUDIENCE": em_config.get("em_token_audience", "enterprise-memory-backend-core"),
            "KEYCLOAK_ENABLED": "true",
        })

    if settings.guardrail_enabled:
        ecs_env.update({
            "GUARDRAIL_ENABLED": "true",
            **({"GUARDRAIL_URL": settings.guardrail_url} if settings.guardrail_url else {}),
            **({"GUARDRAIL_TOKEN_URL": settings.guardrail_token_url} if settings.guardrail_token_url else {}),
            **({"GUARDRAIL_CLIENT_ID": settings.guardrail_client_id} if settings.guardrail_client_id else {}),
            **({"GUARDRAIL_CLIENT_SECRET": settings.guardrail_client_secret} if settings.guardrail_client_secret else {}),
        })

    if protocol == "a2a" and settings.ecs_base_domain:
        ecs_env["AGENT_BASE_URL"] = f"https://{settings.ecs_base_domain}/{user}/{application}"

    config_json = json.dumps({
        "image": {
            "dockerfile": "Dockerfile",
            "context": ".",
        },
        "service": {
            "container_port": settings.ecs_container_port,
            "cpu": settings.ecs_cpu,
            "memory": settings.ecs_memory,
            "desired_count": settings.ecs_desired_count,
            "health_check_path": "/health",
            "command": ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", str(settings.ecs_container_port)],
        },
        "env": ecs_env,
    })

    deployer = GithubDeployer(
        token=github_token,
        owner=settings.github_owner,
        cicd_repo=settings.github_cicd_repo,
        cicd_ref=settings.github_cicd_ref or "dev",
        ssl_verify=settings.github_ssl_verify,
    )

    result = await loop.run_in_executor(
        None,
        lambda: deployer.deploy_and_wait(
            assets_ref=assets_ref,
            environment=settings.ecs_environment,
            application=application,
            user=user,
            config_json=config_json,
            auto_activate=True,
            base_domain=settings.ecs_base_domain,
            progress_callback=_ecs_progress,
        ),
    )

    if result.conclusion != "success":
        raise RuntimeError(
            f"ECS deployment workflow concluded '{result.conclusion}' — see: {result.run_url}"
        )

    _build_events.emit(agent_id, {"type": "status", "step": "4/4", "message": "Almost there…"})
    set_build_progress(agent_id, "4/4", "Almost there…")

    if not result.deployed_url:
        raise RuntimeError(
            f"ECS deployment succeeded (run {result.run_id}) but no deployed URL was returned. "
            "Ensure ECS_BASE_DOMAIN is configured."
        )

    logger.info(
        "ECS deployment complete — agent: %s, url: %s, run: %s",
        agent_id, result.deployed_url, result.run_url,
    )
    return result.deployed_url, source_meta
