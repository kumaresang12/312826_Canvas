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

    db_host: str = "localhost"
    db_port: int = 5432
    db_name: str = "canvas_db"

    db_user: str = "admin"
    db_password: str = "admin"  # noqa: S105 - default for local development only; MUST be overridden in production
    db_sslmode: str = "disable"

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
