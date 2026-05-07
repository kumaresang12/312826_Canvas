"""AWS Lambda deployment for HTTP agents."""

import base64
import io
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
      1. Assume the role at AWS_ROLE_ARN (if set).
      2. Use explicit AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (if set).
      3. Fall back to the default boto3 chain (instance profile, IRSA, env vars, etc.).
    """
    if settings.aws_role_arn:
        try:
            response = boto3.client("sts").assume_role(
                RoleArn=settings.aws_role_arn,
                RoleSessionName="canvas-agent-builder",
                DurationSeconds=3600,
            )
            creds = response["Credentials"]
            logger.info("Assumed role: %s", settings.aws_role_arn)
            return {
                "aws_access_key_id": creds["AccessKeyId"],
                "aws_secret_access_key": creds["SecretAccessKey"],
                "aws_session_token": creds["SessionToken"],
            }
        except Exception as exc:
            logger.warning(
                "Could not assume role %s (%s). Falling back to default credential chain.",
                settings.aws_role_arn, exc,
            )

    if settings.aws_access_key_id and settings.aws_secret_access_key:
        return {
            "aws_access_key_id": settings.aws_access_key_id,
            "aws_secret_access_key": settings.aws_secret_access_key,
        }

    return {}


def _get_ecr_client():
    """Return a boto3 ECR client using the resolved credentials."""
    region = settings.aws_region or "us-east-1"
    return boto3.client("ecr", region_name=region, **_aws_credential_kwargs())


def _get_lambda_client():
    """Return a boto3 Lambda client using the resolved credentials."""
    region = settings.aws_region or "us-east-1"
    return boto3.client("lambda", region_name=region, **_aws_credential_kwargs())


def _get_codebuild_client():
    """Return a boto3 CodeBuild client using the resolved credentials."""
    region = settings.aws_region or "us-east-1"
    return boto3.client("codebuild", region_name=region, **_aws_credential_kwargs())


def _get_s3_client():
    """Return a boto3 S3 client using the resolved credentials."""
    region = settings.aws_region or "us-east-1"
    return boto3.client("s3", region_name=region, **_aws_credential_kwargs())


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
    branch_name = f"feat/RIAI-1111-{env_prefix}-build-{build_id}"
    api_base = "https://api.github.com"
    headers = {
        "Authorization": f"Bearer {git_pat_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    safe_files = [
        "agent.py", "server.py", "Dockerfile", "requirements.txt",
        "instructions.md", "manifest.json", ".gitignore",
    ]
    if (build_dir / "em_tool.py").exists():
        safe_files.append("em_tool.py")

    logger.info("GitHub push starting — agent: %s, branch: %s, repo: %s", agent_id, branch_name, owner_repo)

    try:
        with httpx.Client(headers=headers, timeout=30) as gh:
            repo_resp = gh.get(f"{api_base}/repos/{owner_repo}")
            repo_resp.raise_for_status()
            default_branch = repo_resp.json().get("default_branch", "main")

            # If the agent branch already exists, base the new commit on its HEAD
            # so the push is always a clean fast-forward (no delete/recreate needed).
            # Fall back to main's HEAD for the very first push.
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
    """
    Return the Docker CLI command prefix, or None if Docker is unavailable.

    Checks native Docker first, then WSL Docker for Windows machines
    where Docker Desktop runs inside WSL2.
    """
    if shutil.which("docker"):
        return ["docker"]
    try:
        result = subprocess.run(
            ["wsl", "docker", "--version"],
            capture_output=True,
            timeout=5,
        )
        if result.returncode == 0:
            logger.debug("WSL Docker detected")
            return ["wsl", "docker"]
    except (FileNotFoundError, subprocess.TimeoutExpired):
        pass
    return None


def _docker_available() -> bool:
    """Return True if Docker is reachable via native CLI or WSL."""
    return _get_docker_command() is not None


def _to_wsl_path(path: Path) -> str:
    """Convert a Windows absolute path to a WSL /mnt/... path."""
    drive, rest = os.path.splitdrive(str(path))
    if drive:
        drive_letter = drive[0].lower()
        return f"/mnt/{drive_letter}{rest.replace(chr(92), '/')}"
    return str(path).replace("\\", "/")


def _build_and_push_local(build_dir: Path, repo_uri: str, image_tag: str) -> str:
    """Build a Docker image from build_dir and push it to ECR using the local Docker daemon."""
    if not (build_dir / "Dockerfile").exists():
        raise RuntimeError(f"Dockerfile not found in {build_dir}")

    docker_cmd = _get_docker_command()
    if not docker_cmd:
        raise RuntimeError("Docker is not available (checked native CLI and WSL)")

    is_wsl = docker_cmd[0] == "wsl"
    build_context = _to_wsl_path(build_dir) if is_wsl else str(build_dir)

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
    project_name = "dev01-canvas-agent-builder"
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
                error_msg = build.get("failureDetails", {}).get("message", status)
                raise RuntimeError(f"CodeBuild {status}: {error_msg}")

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
    env_vars: dict | None = None,
) -> tuple[str, str]:
    """
    Build and push the agent Docker image to ECR.

    Uses local Docker (native or WSL) when available, otherwise falls back
    to AWS CodeBuild. Returns (image_uri, build_method).
    """
    agent_id = build_dir.name.split("-")[-1][:8] if "-" in build_dir.name else "unknown"
    image_tag = f"build-{agent_id}"

    docker_cmd = _get_docker_command()
    if docker_cmd:
        method = "wsl-docker" if docker_cmd[0] == "wsl" else "local"
        logger.info(
            "%s detected — building image locally",
            "WSL Docker" if method == "wsl-docker" else "Docker",
        )
        image_uri = _build_and_push_local(build_dir, repo_uri, image_tag)
        return image_uri, method

    logger.info("Docker not available — falling back to AWS CodeBuild")
    image_uri = _build_and_push_via_codebuild(build_dir, repo_uri, image_tag, agent_id, env_vars)
    return image_uri, "codebuild"


def _is_agent_already_deployed(agent_id: str) -> bool:
    """Return True if the agent already has a deploy_url recorded in the database."""
    try:
        from uuid import UUID
        from sqlmodel import Session
        from app.db.engine import engine
        from app.db.models import Agent
        with Session(engine) as session:
            agent = session.get(Agent, UUID(agent_id))
            return bool(agent and getattr(agent, "deploy_url", None))
    except Exception:
        return False


def _get_lambda_role_arn() -> str:
    """Construct the Lambda execution role ARN from the current account ID."""
    account_id = _get_aws_account_id()
    return f"arn:aws:iam::{account_id}:role/lambdaExecutionRole"


async def deploy_http_agent_to_lambda(
    agent_id: str,
    build_dir: Path,
    agent_name: str,
    tenant_id: str = "",
    em_config: dict | None = None,
) -> tuple[str, dict]:
    """Deploy an HTTP agent to AWS Lambda via ECR. Returns (function_url, source_metadata)."""
    import asyncio

    function_name = f"canvas-agent-{agent_id[:8]}"
    image_name = f"canvas-agent-{agent_name.lower().replace(' ', '-')}"

    env_variables = {
        "LLM_PROXY_URL": settings.llm_proxy_url or "http://localhost:4000",
        "LLM_PROXY_API_KEY": settings.llm_proxy_api_key or "",
        "PORT": "8001",
        "AGENT_ID": agent_id,
        "AGENT_NAME": agent_name,
        "DEPLOYMENT_TYPE": "lambda",
        "DEPLOYMENT_METHOD": "ecr",
    }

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
            "KEYCLOAK_URL": settings.keycloak_url or "",
            "KEYCLOAK_REALM": settings.keycloak_realm or "",
            "KEYCLOAK_CLIENT_ID": settings.keycloak_client_id or "",
            "KEYCLOAK_CLIENT_SECRET": settings.keycloak_client_secret or "",
            "KEYCLOAK_VERIFY_SSL": "true" if settings.keycloak_verify_ssl else "false",
            "KEYCLOAK_ENABLED": "true",
        })

    loop = asyncio.get_event_loop()
    is_update = _is_agent_already_deployed(agent_id)
    docker_cmd = _get_docker_command()
    build_label = (
        "wsl-docker" if (docker_cmd and docker_cmd[0] == "wsl")
        else "local-docker" if docker_cmd
        else "codebuild"
    )

    logger.info(
        "Lambda deployment starting — function: %s, build: %s, mode: %s",
        function_name, build_label, "update" if is_update else "create",
    )

    logger.info("[1/4] Pushing source code to GitHub")
    try:
        source_meta = await loop.run_in_executor(
            None,
            lambda: _push_to_github(build_dir, agent_id, agent_name, tenant_id, is_update=is_update),
        )
    except Exception as gh_exc:
        logger.warning(
            "GitHub push failed for agent %s (%s) — continuing with ECR deployment",
            agent_id, gh_exc,
        )
        source_meta = None

    logger.info("[2/4] Resolving ECR repository")
    repo_uri = _get_or_create_ecr_repository("reinvention-ai/agent-source-code")

    logger.info("[3/4] Building Docker image (%s)", build_label)
    image_uri, _ = await loop.run_in_executor(
        None,
        lambda: _build_and_push_to_ecr(build_dir, image_name, repo_uri, env_vars=env_variables),
    )

    logger.info("[4/4] Deploying to Lambda")
    role_arn = _get_lambda_role_arn()

    try:
        _get_lambda_client().update_function_code(FunctionName=function_name, ImageUri=image_uri)
        _get_lambda_client().update_function_configuration(
            FunctionName=function_name,
            Environment={"Variables": env_variables},
        )
        logger.info("Lambda function updated: %s", function_name)
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "ResourceNotFoundException":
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

    try:
        url_response = _get_lambda_client().get_function_url_config(FunctionName=function_name)
        function_url = url_response["FunctionUrl"]
        logger.debug("Function URL retrieved: %s", function_url)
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
            function_url = url_response["FunctionUrl"]
            logger.info("Function URL created: %s", function_url)
        else:
            raise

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

    logger.info(
        "Lambda deployment complete — agent: %s, function: %s, url: %s",
        agent_id, function_name, function_url,
    )
    return function_url, source_meta


def delete_lambda_function(agent_id: str) -> None:
    """Delete the Lambda function for the given agent."""
    function_name = f"canvas-agent-{agent_id[:8]}"
    try:
        _get_lambda_client().delete_function(FunctionName=function_name)
        logger.info("Lambda function deleted: %s", function_name)
    except ClientError as exc:
        if exc.response["Error"]["Code"] != "ResourceNotFoundException":
            logger.error("Failed to delete Lambda function %s: %s", function_name, exc)
            raise
