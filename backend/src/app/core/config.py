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
    app_name: str = Field(description="Application name")
    environment: Environment = Field(description="Environment type")
    debug: bool = Field(default=False, description="Enable debug mode")
    version: str = Field(description="Application version")

    # Server settings
    server_host: str = Field(description="Server host address")
    server_port: int = Field(description="Server port number")

    # Logging
    log_level: str = Field(description="Logging level")

    # Database settings
    db_host: str = Field(description="Database host")
    db_port: int = Field(description="Database port")
    db_name: str = Field(description="Database name")
    db_user: str = Field(description="Database user")
    db_password: str = Field(description="Database password")
    db_sslmode: str = Field(description="Database SSL mode")

    # Keycloak settings
    keycloak_url: str = Field(description="Keycloak server URL")
    keycloak_realm: str = Field(description="Keycloak realm name")
    keycloak_client_id: str = Field(description="Keycloak client ID")
    redirect_uri: str = Field(description="OAuth redirect URI")
    post_logout_redirect_uri: str = Field(description="Post-logout redirect URI")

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
