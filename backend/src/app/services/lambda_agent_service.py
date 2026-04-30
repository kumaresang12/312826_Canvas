"""AWS Lambda deployment for HTTP agents."""

import base64
import json
import logging
import re
import subprocess
import zipfile
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

from app.core.config import settings

logger = logging.getLogger(__name__)


def _aws_credential_kwargs() -> dict:
    """Return explicit AWS credential kwargs only when env vars are set.
    Otherwise, boto3 uses default credential resolution: IAM roles, STS assumed roles, etc.
    """
    kwargs: dict = {}
    if settings.aws_access_key_id and settings.aws_secret_access_key:
        kwargs["aws_access_key_id"] = settings.aws_access_key_id
        kwargs["aws_secret_access_key"] = settings.aws_secret_access_key
    return kwargs


def _get_aws_clients():
    """Get AWS clients with proper credential handling (supports assumed roles, instance profiles, etc.)."""
    region = settings.aws_region or "us-east-1"
    return {
        "ecr": boto3.client("ecr", region_name=region, **_aws_credential_kwargs()),
        "lambda": boto3.client("lambda", region_name=region, **_aws_credential_kwargs()),
        "iam": boto3.client("iam", **_aws_credential_kwargs()),
    }


# AWS clients - created lazily to allow credential resolution at request time
_aws_clients_cache: dict = {}


def _get_ecr_client():
    """Get ECR client (cached, recreated on first call)."""
    if "ecr" not in _aws_clients_cache:
        _aws_clients_cache.update(_get_aws_clients())
    return _aws_clients_cache["ecr"]


def _get_lambda_client():
    """Get Lambda client (cached, recreated on first call)."""
    if "lambda" not in _aws_clients_cache:
        _aws_clients_cache.update(_get_aws_clients())
    return _aws_clients_cache["lambda"]


def _get_iam_client():
    """Get IAM client (cached, recreated on first call)."""
    if "iam" not in _aws_clients_cache:
        _aws_clients_cache.update(_get_aws_clients())
    return _aws_clients_cache["iam"]


def _extract_env_from_keycloak_url() -> str:
    """Extract environment name from keycloak_url (e.g., 'demo02' from 'https://demo02.riai-le.accenture.com')."""
    keycloak_url = settings.keycloak_url or ""
    match = re.search(r"://([a-z0-9]+)", keycloak_url)
    return match.group(1) if match else "dev"


def _push_to_github(build_dir: Path, agent_id: str, agent_name: str, tenant_id: str, is_update: bool = False) -> None:
    """Push build files to GitHub with branch {env}-build-{build_id}."""
    git_repo_url = (settings.github_url or "").strip()
    git_pat_token = (settings.git_pat_token or "").strip()

    if not git_repo_url or not git_pat_token:
        logger.warning("GitHub push skipped: GITHUB_URL or GIT_PAT_TOKEN not set in settings")
        return

    try:
        build_id = agent_id[:8]
        branch_name = f"feat/RIAI-1111-build-{build_id}"

        # Authenticate URL with PAT token
        authenticated_url = git_repo_url.replace("https://", f"https://x-access-token:{git_pat_token}@")

        logger.info("\n\n📤 PUSHING CODE TO GITHUB")
        logger.info("   Agent ID: %s", agent_id)
        logger.info("   Agent Name: %s", agent_name)
        logger.info("   Branch: %s", branch_name)
        logger.info("   Repository: %s\n", git_repo_url)

        # Initialize git repo
        subprocess.run(["git", "init"], cwd=str(build_dir), check=True, capture_output=True)
        subprocess.run(
            ["git", "config", "user.name", "Canvas Agent Builder"],
            cwd=str(build_dir),
            check=True,
            capture_output=True,
        )
        subprocess.run(
            ["git", "config", "user.email", "canvas@accenture.com"],
            cwd=str(build_dir),
            check=True,
            capture_output=True,
        )

        # Add only safe files (not .env, .env.example)
        safe_files = ["agent.py", "server.py", "Dockerfile", "requirements.txt", "instructions.md", "manifest.json"]
        if (build_dir / "em_tool.py").exists():
            safe_files.append("em_tool.py")

        for file in safe_files:
            file_path = build_dir / file
            if file_path.exists():
                subprocess.run(["git", "add", file], cwd=str(build_dir), check=True, capture_output=True)

        # Create commit message
        action = "Update agent" if is_update else "Create agent"
        commit_message = f"{action} by {tenant_id}"

        subprocess.run(
            ["git", "commit", "-m", commit_message],
            cwd=str(build_dir),
            check=True,
            capture_output=True,
        )

        # Add remote and push to branch
        subprocess.run(
            ["git", "remote", "add", "origin", authenticated_url],
            cwd=str(build_dir),
            capture_output=True,
        )

        # Force push to handle rebuilds (overwrites existing branch)
        subprocess.run(
            ["git", "push", "-u", "-f", "origin", f"HEAD:{branch_name}"],
            cwd=str(build_dir),
            check=True,
            capture_output=True,
        )

        logger.info("\n\n✅ CODE PUSHED TO GITHUB")
        logger.info("   Branch: %s", branch_name)
        logger.info("   Files Pushed: agent.py, server.py, Dockerfile, requirements.txt, instructions.md, manifest.json\n\n")

    except subprocess.CalledProcessError as e:
        logger.error("\n\n❌ GITHUB PUSH FAILED")
        logger.error("   Agent ID: %s", agent_id)
        logger.error("   Error: %s\n\n", e.stderr or str(e))
        raise
    except Exception as e:
        logger.error("\n\n❌ GITHUB PUSH ERROR")
        logger.error("   Agent ID: %s", agent_id)
        logger.error("   Error: %s\n\n", e, exc_info=True)
        raise


def _get_or_create_ecr_repository(repo_name: str) -> str:
    """Get or create ECR repository and return the URI."""
    try:
        response = _get_ecr_client().describe_repositories(repositoryNames=[repo_name])
        repo_uri = response["repositories"][0]["repositoryUri"]
        logger.info("Using existing ECR repository: %s", repo_uri)
        return repo_uri
    except ClientError as e:
        if e.response["Error"]["Code"] == "RepositoryNotFoundException":
            logger.info("Creating new ECR repository: %s", repo_name)
            response = _get_ecr_client().create_repository(repositoryName=repo_name)
            repo_uri = response["repository"]["repositoryUri"]
            logger.info("Created ECR repository: %s", repo_uri)
            return repo_uri
        raise


def _build_and_push_to_ecr(build_dir: Path, image_name: str, repo_uri: str) -> str:
    """Build Docker image and push to ECR. Returns image URI."""
    import subprocess

    image_tag = f"{repo_uri}:latest"

    # Build image
    logger.info("Building Docker image: %s", image_tag)
    build_result = subprocess.run(
        ["docker", "build", "-t", image_tag, "."],
        cwd=str(build_dir),
        capture_output=True,
        text=True,
    )
    if build_result.returncode != 0:
        logger.error("Docker build failed: %s", build_result.stderr)
        raise RuntimeError(f"Docker build failed: {build_result.stderr}")

    # Get ECR login token
    logger.info("Getting ECR login token...")
    auth_response = _get_ecr_client().get_authorization_token()
    auth_data = auth_response["authorizationData"][0]
    token = auth_data["authorizationToken"]
    registry = auth_data["proxyEndpoint"].replace("https://", "")

    # Decode token
    username, password = base64.b64decode(token).decode().split(":")

    # Login to ECR
    logger.info("Logging in to ECR: %s", registry)
    login_result = subprocess.run(
        ["docker", "login", "-u", username, "-p", password, registry],
        capture_output=True,
        text=True,
    )
    if login_result.returncode != 0:
        logger.error("Docker login failed: %s", login_result.stderr)
        raise RuntimeError(f"Docker login failed: {login_result.stderr}")

    # Push image
    logger.info("Pushing image to ECR: %s", image_tag)
    push_result = subprocess.run(
        ["docker", "push", image_tag],
        capture_output=True,
        text=True,
    )
    if push_result.returncode != 0:
        logger.error("Docker push failed: %s", push_result.stderr)
        raise RuntimeError(f"Docker push failed: {push_result.stderr}")

    logger.info("Image pushed successfully: %s", image_tag)
    return image_tag


def _get_or_create_lambda_role() -> str:
    """Get or create IAM role for Lambda. Returns role ARN."""
    role_name = "CanvasLambdaAgentRole"

    try:
        response = _get_iam_client().get_role(RoleName=role_name)
        role_arn = response["Role"]["Arn"]
        logger.info("Using existing IAM role: %s", role_arn)
        return role_arn
    except ClientError as e:
        if e.response["Error"]["Code"] == "NoSuchEntity":
            logger.info("Creating new IAM role: %s", role_name)

            assume_role_policy = {
                "Version": "2012-10-17",
                "Statement": [
                    {
                        "Effect": "Allow",
                        "Principal": {"Service": "lambda.amazonaws.com"},
                        "Action": "sts:AssumeRole",
                    }
                ],
            }

            response = _get_iam_client().create_role(
                RoleName=role_name,
                AssumeRolePolicyDocument=json.dumps(assume_role_policy),
                Description="Role for Canvas Lambda agents",
            )
            role_arn = response["Role"]["Arn"]

            # Attach ECR read policy
            _get_iam_client().attach_role_policy(
                RoleName=role_name,
                PolicyArn="arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly",
            )

            logger.info("Created IAM role: %s", role_arn)
            return role_arn
        raise


def _load_env_file(env_file_path: Path) -> dict:
    """Load .env file and return as dict of environment variables."""
    env_vars = {}
    if env_file_path.exists():
        with open(env_file_path, "r") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#"):
                    if "=" in line:
                        key, value = line.split("=", 1)
                        env_vars[key.strip()] = value.strip()
    return env_vars


def _create_deployment_zip(build_dir: Path, zip_path: Path) -> None:
    """Create a ZIP deployment package with agent code and dependencies."""
    import zipfile

    logger.info("Creating ZIP deployment package: %s", zip_path)

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        # Add safe files only (no .env with secrets)
        safe_files = [
            "agent.py",
            "server.py",
            "requirements.txt",
            "instructions.md",
            "manifest.json",
        ]
        if (build_dir / "em_tool.py").exists():
            safe_files.append("em_tool.py")

        for file_name in safe_files:
            file_path = build_dir / file_name
            if file_path.exists():
                zf.write(file_path, arcname=file_name)

    logger.info("ZIP package created: %s", zip_path)


def _deploy_to_lambda_zip(
    function_name: str,
    zip_path: Path,
    role_arn: str,
    agent_name: str,
    env_variables: dict,
) -> None:
    """Deploy code to Lambda using ZIP file (without Docker/ECR)."""
    with open(zip_path, "rb") as f:
        zip_content = f.read()

    logger.info("Deploying to Lambda [%s] using ZIP: %s bytes", function_name, len(zip_content))

    try:
        # Try to update existing function
        _get_lambda_client().update_function_code(
            FunctionName=function_name,
            ZipFile=zip_content,
        )
        # Also update environment variables
        _get_lambda_client().update_function_configuration(
            FunctionName=function_name,
            Environment={"Variables": env_variables},
        )
        logger.info("Updated existing Lambda function with ZIP: %s", function_name)
    except ClientError as e:
        if e.response["Error"]["Code"] == "ResourceNotFoundException":
            # Create new function
            _get_lambda_client().create_function(
                FunctionName=function_name,
                Role=role_arn,
                Code={"ZipFile": zip_content},
                Handler="server.app",
                Runtime="python3.11",
                Timeout=900,  # 15 minutes
                MemorySize=512,
                Description=f"Canvas agent: {agent_name}",
                Environment={"Variables": env_variables},
            )
            logger.info("Created new Lambda function with ZIP: %s", function_name)
        else:
            raise


async def deploy_http_agent_to_lambda(
    agent_id: str,
    build_dir: Path,
    agent_name: str,
    tenant_id: str = "",
    use_ecr: bool = False,
    em_config: dict | None = None,
) -> str:
    """
    Deploy agent to Lambda using ZIP (default) or ECR (optional).

    ZIP deployment: Fast, no Docker needed (development/testing)
    ECR deployment: Containerized, full control (production)

    Returns:
        HTTPS endpoint URL for the Lambda function
    """
    import asyncio

    # Setup
    function_name = f"canvas-agent-{agent_id[:8]}"
    image_name = f"canvas-agent-{agent_name.lower().replace(' ', '-')}"

    # Build environment variables from backend settings (no secrets from files)
    env_variables = {
        "LLM_PROXY_URL": settings.llm_proxy_url or "http://localhost:4000",
        "LLM_PROXY_API_KEY": settings.llm_proxy_api_key or "",
        "PORT": "8001",
        "AGENT_ID": agent_id,
        "AGENT_NAME": agent_name,
        "DEPLOYMENT_TYPE": "lambda",
        "DEPLOYMENT_METHOD": "ecr" if use_ecr else "zip",
    }

    # Add Enterprise Memory configuration if knowledge files are used
    if em_config:
        env_variables.update({
            "EM_BASE_URL": em_config.get("base_url", ""),
            "EM_TENANT_ID": em_config.get("tenant_id", ""),
            "EM_CLASSIFICATION_CONTEXT": em_config.get("classification_context", "sop"),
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

    logger.info("\n\n⚙️  CONFIGURING LAMBDA DEPLOYMENT")
    logger.info("   Function Name: %s", function_name)
    logger.info("   Environment Variables: %d\n", len(env_variables))

    # Get or create Lambda role
    role_arn = _get_or_create_lambda_role()

    loop = asyncio.get_event_loop()

    if use_ecr:
        # ECR deployment: Build Docker image and push to ECR
        repo_name = "canvas-agents"
        repo_uri = _get_or_create_ecr_repository(repo_name)

        image_uri = await loop.run_in_executor(
            None,
            lambda: _build_and_push_to_ecr(build_dir, image_name, repo_uri),
        )
    else:
        # ZIP deployment: Create ZIP and deploy directly
        zip_path = build_dir / "deployment.zip"
        await loop.run_in_executor(None, lambda: _create_deployment_zip(build_dir, zip_path))

        image_uri = None  # Not used for ZIP deployment

    # Check if this is an update or create
    is_update = False
    try:
        _get_lambda_client().get_function(FunctionName=function_name)
        is_update = True
    except ClientError as e:
        if e.response["Error"]["Code"] != "ResourceNotFoundException":
            raise

    # Deploy to Lambda based on method
    if use_ecr:
        logger.info("Creating/updating Lambda function [%s] with ECR image", function_name)
        try:
            _get_lambda_client().update_function_code(
                FunctionName=function_name,
                ImageUri=image_uri,
            )
            _get_lambda_client().update_function_configuration(
                FunctionName=function_name,
                Environment={"Variables": env_variables},
            )
            logger.info("Updated existing Lambda function: %s", function_name)
        except ClientError as e:
            if e.response["Error"]["Code"] == "ResourceNotFoundException":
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
                logger.info("Created new Lambda function: %s", function_name)
            else:
                raise
    else:
        # ZIP deployment
        logger.info("Creating/updating Lambda function [%s] with ZIP file", function_name)
        await loop.run_in_executor(
            None,
            lambda: _deploy_to_lambda_zip(function_name, zip_path, role_arn, agent_name, env_variables),
        )

    # Push code to GitHub (after successful deployment)
    await loop.run_in_executor(
        None,
        lambda: _push_to_github(build_dir, agent_id, agent_name, tenant_id, is_update=is_update),
    )

    # Create or get Function URL
    logger.info("Creating/getting Function URL for: %s", function_name)
    try:
        url_response = _get_lambda_client().get_function_url_config(
            FunctionName=function_name
        )
        function_url = url_response["FunctionUrl"]
        logger.info("Using existing Function URL: %s", function_url)
    except ClientError as e:
        if e.response["Error"]["Code"] == "ResourceNotFoundException":
            url_response = _get_lambda_client().create_function_url_config(
                FunctionName=function_name,
                AuthType="NONE",  # Public endpoint
                Cors={
                    "AllowOrigins": ["*"],
                    "AllowMethods": ["GET", "POST", "OPTIONS"],
                    "AllowHeaders": ["*"],
                },
            )
            function_url = url_response["FunctionUrl"]
            logger.info("Created Function URL: %s", function_url)
        else:
            raise

    logger.info("\n\n🎯 LAMBDA DEPLOYMENT COMPLETE")
    logger.info("   Agent ID: %s", agent_id)
    logger.info("   Function URL: %s", function_url)
    logger.info("   Status: Ready for Testing\n\n")
    return function_url


def delete_lambda_function(agent_id: str) -> None:
    """Delete Lambda function for the agent."""
    function_name = f"canvas-agent-{agent_id[:8]}"

    try:
        logger.info("Deleting Lambda function: %s", function_name)
        _get_lambda_client().delete_function(FunctionName=function_name)
        logger.info("Deleted Lambda function: %s", function_name)
    except ClientError as e:
        if e.response["Error"]["Code"] != "ResourceNotFoundException":
            logger.error("Failed to delete Lambda function: %s", e)
            raise
