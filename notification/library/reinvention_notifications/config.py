"""Configuration management for notifications."""

from __future__ import annotations

from pydantic import Field
from pydantic_settings import BaseSettings


class NotificationConfig(BaseSettings):
    """Configuration for the notification system via environment variables."""

    kafka_brokers: list[str] = Field(default=["localhost:29092"])
    kafka_topic: str = "notifications"
    kafka_dlq_topic: str = "notifications-dlq"
    kafka_security_protocol: str = "PLAINTEXT"
    kafka_sasl_mechanism: str | None = None
    kafka_sasl_username: str | None = None
    kafka_sasl_password: str | None = None
    producer_acks: str = "all"
    producer_retries: int = 3
    producer_retry_backoff_ms: int = 500
    consumer_group_id: str = "notification-service"
    consumer_auto_offset_reset: str = "earliest"

    model_config = {"env_prefix": "REINVENTION_NOTIF_"}
