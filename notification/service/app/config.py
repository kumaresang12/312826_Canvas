"""Application configuration via environment variables."""

import json
from typing import Any
from urllib.parse import quote_plus

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, EnvSettingsSource, PydanticBaseSettingsSource


class _SafeEnvSettingsSource(EnvSettingsSource):
    """EnvSettingsSource that returns raw string on JSON decode failure.

    pydantic-settings raises SettingsError when it cannot JSON-decode a complex
    field (e.g. list[str]) before field validators run.  By catching the error
    here and returning the raw value we allow our @field_validator to handle
    comma-separated strings produced by envsubst in Kubernetes configmaps.
    """

    def prepare_field_value(
        self, field_name: str, field: Any, value: Any, value_is_complex: bool
    ) -> Any:
        try:
            return super().prepare_field_value(field_name, field, value, value_is_complex)
        except Exception:
            return value  # fall back; field validators will parse the raw string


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
    db_host: str | None = None
    db_port: int | None = None
    db_user: str | None = None
    db_password: str | None = None
    db_name: str | None = None
    db_sslmode: str | None = None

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

    @model_validator(mode="after")
    def build_database_url(self) -> "Settings":
        """Build DB URL from parts when NOTIF_DB_* values are provided."""
        if self.db_host and self.db_user and self.db_password is not None:
            db_name = self.db_name or "notifications"
            db_port = self.db_port or 5432
            username = quote_plus(self.db_user)
            password = quote_plus(self.db_password)

            self.database_url = (
                f"postgresql+asyncpg://{username}:{password}@{self.db_host}:{db_port}/{db_name}"
            )
            if self.db_sslmode:
                self.database_url = f"{self.database_url}?sslmode={quote_plus(self.db_sslmode)}"
        return self


settings = Settings()
