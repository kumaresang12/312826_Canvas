"""Application configuration via environment variables."""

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


settings = Settings()
