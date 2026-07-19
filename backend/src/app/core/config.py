"""Application configuration with environment-based settings."""

from enum import Enum
from typing import Any

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, EnvSettingsSource, PydanticBaseSettingsSource


class _SafeEnvSettingsSource(EnvSettingsSource):
    """EnvSettingsSource that returns raw string on JSON decode failure.

    pydantic-settings v2 raises SettingsError when it cannot JSON-decode a
    complex field (e.g. list[str]) before field validators run.  Returning the
    raw value here lets @field_validator handle comma-separated strings that
    come from SSM via envsubst in Kubernetes configmaps.
    """

    def prepare_field_value(
        self, field_name: str, field: Any, value: Any, value_is_complex: bool
    ) -> Any:
        try:
            return super().prepare_field_value(field_name, field, value, value_is_complex)
        except Exception:
            return value  # fall back; field validators will parse the raw string


class Environment(str, Enum):
    """Environment types."""

    DEV = "dev"
    STAGING = "staging"
    PROD = "prod"


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # App settings
    app_name: str = Field(default="", description="Application name")
    agentcore_qa_client_id: str = Field(default="", description="OAuth client ID for AgentCore QA environment")
    agentcore_qa_client_secret: str = Field(default="", description="OAuth client secret for AgentCore QA environment")
    environment: Environment = Field(
        default=Environment.DEV, description="Environment type"
    )
    debug: bool = Field(default=False, description="Enable debug mode")
    version: str = Field(default="", description="Application version")

    # Server settings
    server_host: str = Field(default="", description="Server host address")
    server_port: int = Field(default=0, description="Server port number")

    # Logging
    log_level: str = Field(default="", description="Logging level")

    # Database settings
    db_host: str = Field(default="", description="Database host")
    db_port: int = Field(default=0, description="Database port")
    db_name: str = Field(default="", description="Database name")
    db_user: str = Field(default="", description="Database user")
    db_password: str = Field(default="", description="Database password")
    db_sslmode: str = Field(default="", description="Database SSL mode")

    # Keycloak settings
    keycloak_url: str = Field(default="", description="Keycloak server URL")
    keycloak_realm: str = Field(default="", description="Keycloak realm name")
    keycloak_client_id: str = Field(default="", description="Keycloak client ID")
    keycloak_admin_client_id: str = Field(default="", description="Keycloak admin client ID used for admin API calls")
    keycloak_admin_client_secret: str = Field(default="", description="Keycloak admin client secret used for admin API calls")
    keycloak_client_secret: str = Field(default="", description="Keycloak client secret")
    keycloak_bff_client_id: str = Field(
        default="",
        description="Keycloak client ID used only for browser login/code exchange in the BFF",
    )
    keycloak_bff_client_secret: str = Field(
        default="",
        description="Optional Keycloak client secret used only for BFF login/code exchange",
    )
    keycloak_identity_provider: str = Field(
        default="",
        description="Optional Keycloak broker IdP alias passed as kc_idp_hint",
    )
    keycloak_verify_ssl: bool = Field(
        default=True, description="Verify SSL when fetching Keycloak JWKS"
    )
    redirect_uri: str = Field(default="", description="OAuth redirect URI")
    post_logout_redirect_uri: str = Field(
        default="", description="Post-logout redirect URI"
    )
    frontend_app_url: str = Field(
        default="http://localhost:3000",
        description="Frontend base URL used after successful login/logout redirects",
    )
    redis_url: str = Field(
        default="",
        description="Optional Redis URL for server-side auth session storage",
    )
    auth_session_store_backend: str = Field(
        default="memory",
        description="Auth session store backend: memory or redis",
    )
    auth_session_cookie_name: str = Field(
        default="canvas_bff_session",
        description="HttpOnly cookie name for the BFF session",
    )
    auth_session_cookie_secure: bool = Field(
        default=False,
        description="Set true for HTTPS deployments so the session cookie is Secure",
    )
    auth_session_cookie_samesite: str = Field(
        default="lax",
        description="SameSite policy for the BFF session cookie",
    )
    auth_session_cookie_domain: str | None = Field(
        default=None,
        description="Optional cookie domain override",
    )
    auth_session_cookie_path: str = Field(
        default="/",
        description="Cookie path for the BFF session cookie (must match root_path in deployment)",
    )
    auth_pre_auth_ttl_seconds: int = Field(
        default=600,
        description="TTL for pre-auth PKCE/state transactions",
    )

    # Integration Hub settings
    ih_url: str = Field(default="", description="Integration Hub API URL")
    ih_tenant_id: str = Field(default="", description="Integration Hub tenant ID")
    ih_audience: str = Field(default="", description="Audience for Integration Hub access tokens")
    # Docs/OpenAPI protection settings
    valid_api_keys: str = Field(
        default="",
        description="Comma-separated API keys allowed for docs and OpenAPI access",
    )

    # OPA (Open Policy Agent) settings
    opa_url: str = Field(
        default="",
        description=(
            "Base URL of the OPA server (e.g. http://opa:8181). "
            "Leave empty to disable OPA and use the in-process fallback policy."
        ),
    )
    opa_project_decision_path: str = Field(
        default="v1/policies/decide",
        description=(
            "Authorization decision path appended to opa_url. Use "
            "v1/policies/decide for the security-api BFF "
            "(/api/security-api/v1/policies/decide). For direct OPA, set "
            "authz/v1/decision/decision (the /v1/data/ prefix is added "
            "automatically)."
        ),
    )
    opa_request_timeout_seconds: float = Field(
        default=1.5,
        description="HTTP timeout when calling OPA for an authorization decision.",
    )
    opa_project_roles_path: str = Field(
        default="v1/tenants/{tenant_id}/product_rules/canvas",
        description=(
            "OPA data path appended to opa_url for Canvas product policy data "
            "that contains access_context.project.roles definitions. "
            "Supports {tenant_id} placeholder substitution."
        ),
    )
    opa_project_roles_cache_ttl_seconds: float = Field(
        default=300.0,
        description="In-memory cache TTL for OPA project role catalog lookups.",
    )
    # MinIO settings
    minio_endpoint: str = Field(
        default="", description="MinIO server endpoint"
    )
    minio_access_key: str = Field(default="", description="MinIO access key")
    minio_secret_key: str = Field(default="", description="MinIO secret key")
    minio_secure: bool = Field(default=False, description="Use HTTPS for MinIO")
    minio_bucket_name: str = Field(default="", description="Default MinIO bucket name")

    # Help & Support asset storage (S3/MinIO compatible)
    help_s3_endpoint_url: str = Field(
        default="",
        description="S3-compatible endpoint URL (optional, e.g. MinIO or AWS S3 endpoint)",
    )
    help_s3_region: str = Field(
        default="us-east-1",
        description="S3 region for Help & Support assets",
    )
    help_s3_access_key: str = Field(
        default="",
        description="Access key for Help & Support S3 storage (optional when using IAM role/IRSA)",
    )
    help_s3_secret_key: str = Field(
        default="",
        description="Secret key for Help & Support S3 storage (optional when using IAM role/IRSA)",
    )
    help_s3_verify_ssl: bool = Field(
        default=True,
        description="Whether to verify SSL certificates for Help & Support storage endpoint",
    )
    help_bucket_name: str = Field(
        default="",
        description="Bucket name for Help & Support assets",
    )
    help_thumbnails_bucket_name: str = Field(
        default="",
        description="Bucket name for Help & Support thumbnails",
    )
    help_presigned_default_hours: int = Field(
        default=24,
        description="Default presigned URL lifetime in hours for Help & Support assets",
    )
    help_presigned_max_hours: int = Field(
        default=168,
        description="Maximum presigned URL lifetime in hours for Help & Support assets (max 7 days)",
    )

    gitlab_private_token: str = Field(
        default="",
        description="GitLab private token for repository API access",
    )

    # GitHub settings for Canvas agent code repository
    github_url: str = Field(
        default="",
        description="GitHub repository URL for pushing agent builds",
    )
    git_pat_token: str = Field(
        default="",
        description="GitHub Personal Access Token for repository authentication",
    )

    # ECS deployment via GitHub Actions (used when agent_deployment_target == "ecs")
    agent_deployment_target: str = Field(
        default="ecs",
        pattern="^(ecs|lambda)$",
        description="Deployment backend for built agents: 'ecs' or 'lambda'",
    )
    github_owner: str = Field(
        default="",
        description="GitHub organisation/user that owns the CI/CD repo",
    )
    github_cicd_repo: str = Field(
        default="",
        description="GitHub repo containing ecs-deploy.yml and ecs-activate.yml",
    )
    github_cicd_ref: str = Field(
        default="dev",
        description="Branch in the CI/CD repo to dispatch workflows against",
    )
    github_ssl_verify: bool = Field(
        default=True,
        description="Verify SSL certificates for GitHub API calls. Set false when a corporate proxy intercepts TLS.",
    )
    ecs_base_domain: str = Field(
        default="",
        description="Domain suffix for live ECS agent URLs e.g. codegen.example.com",
    )
    ecs_environment: str = Field(
        default="",
        description="Target ECS environment name e.g. devops18",
    )
    ecs_container_port: int = Field(
        default=8000,
        description="Port the agent container listens on",
    )
    ecs_cpu: int = Field(
        default=1024,
        description="ECS task CPU units (1024 = 1 vCPU)",
    )
    ecs_memory: int = Field(
        default=2048,
        description="ECS task memory in MiB",
    )
    ecs_desired_count: int = Field(
        default=1,
        description="Desired number of ECS task replicas",
    )

    # Upload limits
    upload_max_files: int = Field(
        default=10,
        description="Maximum number of files allowed in a single upload request",
    )
    upload_allow_all_file_types: bool = Field(
        default=False,
        description="Allow all file types when true; otherwise enforce upload_allowed_file_types",
    )
    upload_allowed_file_types: str = Field(
        default=(
            "application/pdf,application/msword,"
            "application/vnd.ms-excel,"
            "application/vnd.ms-excel.sheet.macroenabled.12,"
            "application/vnd.ms-excel.sheet.binary.macroenabled.12,"
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,"
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document,"
            "application/vnd.ms-powerpoint,"
            "application/vnd.openxmlformats-officedocument.presentationml.presentation,"
            "application/xml,text/xml,"
            "text/csv,text/plain,text/html,"
            ".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.xlsb,.csv,.ppt,.pptx,.html,.htm,.bpmn,.txt"
        ),
        description="Comma-separated allowed MIME types and/or extensions (e.g. application/pdf,.pdf)",
    )
    max_upload_size_mb: int = Field(
        default=50,
        description="Maximum allowed upload file size in megabytes",
    )
    max_upload_size_bytes: int | None = Field(
        default=None,
        description="Optional max upload size in bytes. If set, overrides max_upload_size_mb.",
    )

    # Enterprise Memory settings
    em_api_url: str = Field(default="", description="Enterprise Memory API URL")
    em_tenant_id: str = Field(default="", description="Enterprise Memory tenant ID")
    em_api_key: str = Field(default="",description="Enterprise Memory API key")
    em_audience: str = Field(default="", description="Audience for Enterprise Memory access tokens")
    
    # AWS Agent Build & Deployment settings
    s3_build_bucket: str = Field(default="riai-dev01-builder-agent-artifacts", description="S3 bucket name for CodeBuild agent source zips")
    codebuild_project_name: str = Field(default="dev01-canvas-agent-builder", description="AWS CodeBuild project name for building agent Docker images")
    
    # Tools settings
    tools_region: str = Field(default="", description="Tools region")
    tools_service_url: str = Field(default="", description="Tools service URL")
    tools_audience: str = Field(default="", description="Audience for tools access tokens")
    tools_name: str = Field(default="tools.rfp.generatePresentationClaudeSkills", description="Tools name to invoke in MCP")
    tools_tenant_id: str = Field(default="", description="Tenant ID to pass in MCP execution context for tools")
    tools_classification_context: str = Field(default="sop", description="Classification context to pass in MCP execution context for tools")
    tool_temperature: str = Field(default="1", description="Temperature setting for tools")
    tool_max_tokens: str = Field(default="20000", description="Max tokens setting for tools")
    tool_synthesis_model: str = Field(default="gpt-5.1-chat", description="Model to use for synthesis in tools")
    tool_extract_model: str = Field(default="gpt-5.1-chat", description="Model to use for information extraction in tools")
    tool_fallback_model: str = Field(default="gpt-5.1-chat", description="Fallback model to use in tools if primary models fail")

    web_search_provider: str = Field(default="parallel", description="Web search provider for generated agents: 'tavily' or 'parallel'")
    tavily_api_key: str = Field(default="", description="Tavily API key for agent web search (from SSM via the k8s ConfigMap)")
    parallel_api_key: str = Field(default="", description="Parallel.ai API key for agent web search (from SSM via the k8s ConfigMap)")
    agent_invoke_timeout: int = Field(default=300, description="Read timeout (s) when the backend invokes a deployed HTTP/A2A agent; also the floor applied to existing agents")
    # Canvas LLM layer — LiteLLM proxy (mirrors IH MCPConnector pattern)
    llm_proxy_url: str = Field(default="", description="LiteLLM proxy base URL e.g. http://litellm:4000")
    llm_proxy_api_key: str = Field(default="", description="Bearer token for the LiteLLM proxy")
    llm_model_name: str = Field(default="bedrock-claude-sonnet-4-5", description="Default model name sent to the proxy")
    llm_request_timeout: int = Field(default=60, description="HTTP timeout in seconds for LLM proxy requests")

    keep_build_dir: bool = Field(default=False, description="Preserve agent build directory on disk after deploy (local dev only)")

    # AWS Bedrock agent creation settings
    aws_region: str = Field(default="us-east-1", description="AWS region for Bedrock agent operations")
    bedrock_agent_role_arn: str = Field(
        default="",
        description="IAM role ARN with bedrock:InvokeModel permission for creating Bedrock agents",
    )
    # Amazon Bedrock AgentCore Runtime (LangGraph http/a2a hosting)
    agentcore_execution_role_arn: str = Field(
        default="",
        description=(
            "IAM role ARN for Bedrock AgentCore Runtime execution "
            "(ecr:BatchGetImage, logs, bedrock invoke). Falls back to bedrock_agent_role_arn when blank."
        ),
    )
    agentcore_network_mode: str = Field(
        default="PUBLIC",
        pattern="^(PUBLIC|VPC)$",
        description="AgentCore Runtime network mode",
    )
    aws_access_key_id: str = Field(default="", description="AWS access key ID (leave blank to use instance role)")
    aws_secret_access_key: str = Field(default="", description="AWS secret access key (leave blank to use instance role)")
    aws_role_arn: str = Field(default="", description="IAM role ARN to assume for AWS operations (e.g., arn:aws:iam::ACCOUNT:role/RoleName)")

    # Azure AI Foundry Hosted Agents (parallel to AgentCore — do not share AWS paths)
    azure_foundry_project_endpoint: str = Field(
        default="",
        description=(
            "Foundry project endpoint, e.g. "
            "https://{account}.services.ai.azure.com/api/projects/{project}"
        ),
    )
    azure_foundry_api_version: str = Field(
        default="v1",
        description="Foundry Agents API version query param",
    )
    azure_tenant_id: str = Field(default="", description="Microsoft Entra tenant ID for Foundry client credentials")
    azure_client_id: str = Field(default="", description="App registration client ID for Foundry deploy/invoke")
    azure_client_secret: str = Field(default="", description="App registration client secret for Foundry deploy/invoke")
    azure_acr_login_server: str = Field(
        default="",
        description="Azure Container Registry login server, e.g. myregistry.azurecr.io",
    )
    azure_acr_repository: str = Field(
        default="canvas-foundry-agents",
        description="ACR repository name for Foundry agent images",
    )
    azure_foundry_cpu: str = Field(default="1", description="Hosted agent CPU allocation")
    azure_foundry_memory: str = Field(default="2Gi", description="Hosted agent memory allocation")
    azure_foundry_prebuilt_image: str = Field(
        default="",
        description="Optional full image URI to skip local Docker build/push (register-only)",
    )

    # Marketplace settings
    marketplace_service_url: str = Field(default="", description="Marketplace MCP endpoint URL")

    # ServiceNow settings
    servicenow_instance_url: str = Field(default="",description="ServiceNow instance base URL (e.g. https://<instance>.service-now.com)",)
    servicenow_username: str = Field(default="",description="ServiceNow username for Basic authentication",)
    servicenow_password: str = Field(default="",description="ServiceNow password for Basic authentication",)

    # Notification settings
    notification_enabled: bool = Field(
        default=False,
        description="Enable project event notifications",
    )
    notification_service_base_url: str = Field(
        default="http://notification-service:8001",
        description="Notification service base URL used by the notification publisher",
    )

    class Config:
        env_file = ".env"
        case_sensitive = False

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        return (
            init_settings,
            _SafeEnvSettingsSource(settings_cls),
            dotenv_settings,
            file_secret_settings,
        )

    @field_validator("environment", mode="before")
    @classmethod
    def validate_environment(cls, v: str) -> Environment:
        """Validate and normalize environment."""
        if isinstance(v, Environment):
            return v
        return Environment(v.lower())

    @property
    def is_prod(self) -> bool:
        """Check if running in production."""
        return self.environment == Environment.PROD

    @property
    def is_dev(self) -> bool:
        """Check if running in development."""
        return self.environment == Environment.DEV

    @property
    def effective_max_upload_size_bytes(self) -> int:
        """Return effective max upload size in bytes."""
        if self.max_upload_size_bytes is not None and self.max_upload_size_bytes > 0:
            return self.max_upload_size_bytes
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def allowed_upload_file_types_set(self) -> set[str]:
        """Return normalized allowed MIME types/extensions from settings."""
        entries = [item.strip().lower() for item in self.upload_allowed_file_types.split(",")]
        normalized: set[str] = set()
        for entry in entries:
            if not entry:
                continue
            if "/" in entry:
                normalized.add(entry)
                continue
            normalized.add(entry if entry.startswith(".") else f".{entry}")
        return normalized


settings = Settings()
