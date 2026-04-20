"""Application configuration via environment variables."""

import json

from pydantic import field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings."""

    # API
    api_title: str = "Notification Service API"
    api_version: str = "0.1.0"
    debug: bool = False
    port: int = 8000  # Port for production (8001 in local dev to avoid conflict with backend on 8000)

    # Database
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5433/notifications"
    database_echo: bool = False

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Kafka
    kafka_brokers: list[str] = ["localhost:29092"]
    kafka_topic: str = "notifications"
    kafka_consumer_group: str = "notification-service"

    # Keycloak / token validation
    keycloak_url: str = ""
    keycloak_realm: str = ""
    keycloak_client_id: str = ""
    keycloak_client_audience: str = ""
    keycloak_verify_ssl: bool = True

    # Notification settings
    notification_retention_days: int = 7
    notification_page_size: int = 20

    # CORS
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:5173"]

    model_config = {"env_file": ".env", "env_prefix": "NOTIF_"}

    @field_validator("kafka_brokers", "cors_origins", mode="before")
    @classmethod
    def parse_string_list(cls, value: object) -> list[str] | object:
        """Accept list settings as JSON arrays or comma-separated strings."""
        if isinstance(value, str):
            normalized = value.strip()
            if not normalized:
                return []
            try:
                parsed_value = json.loads(normalized)
            except json.JSONDecodeError:
                return [item.strip() for item in normalized.split(",") if item.strip()]
            if isinstance(parsed_value, list):
                return [str(item).strip() for item in parsed_value if str(item).strip()]
            return [str(parsed_value).strip()] if str(parsed_value).strip() else []
        if isinstance(value, (list, tuple, set)):
            return [str(item).strip() for item in value if str(item).strip()]
        return value


settings = Settings()
