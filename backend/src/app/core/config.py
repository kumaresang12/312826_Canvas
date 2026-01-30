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
    app_name: str = "Canvas BFF"
    environment: Environment = Environment.DEV
    debug: bool = Field(default=False, description="Enable debug mode")
    version: str = "0.1.0"

    # Server settings
    server_host: str = "127.0.0.1"
    server_port: int = 8000

    # Logging
    log_level: str = "INFO"

    # AbNoSQL / DynamoDB settings
    abnosql_db: str = "dynamodb"
    abnosql_key_attrs: str = "pk,sk"
    abnosql_table: str = "canvas_data"

    aws_access_key_id: str | None = None
    aws_secret_access_key: str | None = None
    aws_default_region: str = "us-east-1"
    aws_endpoint_url: str | None = None

    keycloak_url: str = ""
    keycloak_realm: str = ""
    keycloak_client_id: str = ""
    keycloak_client_secret: str = ""
    redirect_uri: str = ""
    post_logout_redirect_uri: str = ""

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
