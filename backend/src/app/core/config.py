"""Application configuration with environment-based settings."""

from enum import Enum

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings


class Environment(str, Enum):
    """Environment types."""

    DEV = "dev"
    STAGING = "staging"
    PROD = "prod"


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # App settings
    app_name: str = Field(default="", description="Application name")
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
    keycloak_verify_ssl: bool = Field(
        default=True, description="Verify SSL when fetching Keycloak JWKS"
    )
    redirect_uri: str = Field(default="", description="OAuth redirect URI")
    post_logout_redirect_uri: str = Field(
        default="", description="Post-logout redirect URI"
    )

    # Integration Hub settings
    ih_url: str = Field(default="", description="Integration Hub API URL")
    ih_tenant_id: str = Field(default="", description="Integration Hub tenant ID")
    ih_api_key: str = Field(default="", description="Integration Hub API key")
    
    # MinIO settings
    minio_endpoint: str = Field(
        default="", description="MinIO server endpoint"
    )
    minio_access_key: str = Field(default="", description="MinIO access key")
    minio_secret_key: str = Field(default="", description="MinIO secret key")
    minio_secure: bool = Field(default=False, description="Use HTTPS for MinIO")
    minio_bucket_name: str = Field(default="", description="Default MinIO bucket name")

    # Upload limits
    max_upload_size_mb: int = Field(
        default=50,
        description="Maximum allowed upload file size in megabytes",
    )

    # Enterprise Memory settings
    em_api_url: str = Field(default="", description="Enterprise Memory API URL")
    em_tenant_id: str = Field(default="", description="Enterprise Memory tenant ID")

    # Tools settings
    tools_region: str = Field(default="", description="Tools region")
    tools_service_url: str = Field(default="", description="Tools service URL")
    tools_name: str = Field(default="", description="Tools name to invoke in MCP")
    tools_tenant_id: str = Field(default="", description="Tenant ID to pass in MCP execution context for tools")
    tools_classification_context: str = Field(default="", description="Classification context to pass in MCP execution context for tools")
    tool_temperature: str = Field(default="", description="Temperature setting for tools")
    tool_max_tokens: str = Field(default="", description="Max tokens setting for tools")
    tool_synthesis_model: str = Field(default="", description="Model to use for synthesis in tools")
    tool_extract_model: str = Field(default="", description="Model to use for information extraction in tools")
    tool_fallback_model: str = Field(default="", description="Fallback model to use in tools if primary models fail")

    # Canvas LLM layer — proxy backend (mirrors IH MCPConnector pattern)
    llm_proxy_url: str = Field(default="", description="LiteLLM proxy base URL e.g. http://litellm:4000")
    llm_proxy_api_key: str = Field(default="", description="Bearer token for the LiteLLM proxy")
    llm_model_name: str = Field(default="", description="Default model name sent to the proxy")
    llm_request_timeout: int = Field(default=60, description="HTTP timeout in seconds for LLM proxy requests")

    # Canvas LLM layer — backend selector
    # 'proxy' (default): call LiteLLM proxy via httpx  |  'azure': call Azure OpenAI via litellm
    # The primary backend automatically falls back to the other on failure.
    llm_backend: str = Field(default="proxy", description="Primary LLM backend: 'proxy' or 'azure'")

    # Canvas LLM layer — Azure OpenAI backend
    azure_openai_api_key: str = Field(default="", description="Azure OpenAI API key")
    azure_openai_endpoint: str = Field(default="", description="Azure OpenAI endpoint e.g. https://<resource>.openai.azure.com")
    azure_openai_deployment: str = Field(default="", description="Azure OpenAI deployment/model name")
    azure_openai_api_version: str = Field(default="2024-02-01", description="Azure OpenAI API version")

    class Config:
        env_file = ".env"
        case_sensitive = False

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


settings = Settings()
