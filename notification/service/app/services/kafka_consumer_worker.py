"""Kafka consumer worker for processing notifications."""

import asyncio
import logging
from typing import Any
from uuid import uuid4

from ..config import settings
from ..db.session import AsyncSessionLocal
from ..models.notification import (
    Notification,
    NotificationAttachment,
    NotificationKeyDetail,
)
from .tools_event_adapter import convert_tools_event_to_notification
from ..ws.notifications import broadcast_notification

logger = logging.getLogger(__name__)


class KafkaConsumerWorker:
    """Background worker that consumes notifications from Kafka."""

    def __init__(self) -> None:
        """Initialize the worker."""
        self.consumer: Any | None = None
        self.running = False

    async def start(self) -> None:
        """Start the Kafka consumer worker."""
        try:
            from reinvention_notifications import NotificationConfig, NotificationConsumer
        except Exception as exc:
            logger.warning(
                "reinvention_notifications library unavailable; Kafka consumer worker disabled: %s",
                exc,
            )
            return

        self.consumer = NotificationConsumer(
            topics=[settings.kafka_topic],
            config=NotificationConfig(
                kafka_brokers=settings.kafka_brokers,
                kafka_topic=settings.kafka_topic,
                consumer_group_id=settings.kafka_consumer_group,
            ),
        )
        try:
            await self.consumer.start()
        except Exception:
            # Do not crash API startup if Kafka is unavailable; the service can still serve reads.
            self.consumer = None
            self.running = False
            logger.exception("KafkaConsumerWorker startup failed; worker disabled")
            return

        self.running = True
        logger.info("KafkaConsumerWorker started")

        # Start consuming in background
        asyncio.create_task(self._consume_loop())

    async def stop(self) -> None:
        """Stop the Kafka consumer worker."""
        self.running = False
        if self.consumer:
            await self.consumer.stop()
        logger.info("KafkaConsumerWorker stopped")

    async def _consume_loop(self) -> None:
        """Main consumption loop."""
        if not self.consumer:
            return

        try:
            async for incoming_message in self.consumer.listen():
                try:
                    notification = incoming_message
                    if isinstance(incoming_message, dict):
                        notification = convert_tools_event_to_notification(incoming_message)
                        if notification is None:
                            logger.warning(
                                "Skipping unsupported Kafka message shape with keys=%s",
                                sorted(incoming_message.keys()),
                            )
                            await self.consumer.commit()
                            continue

                    await self._persist_notification(notification)
                    await self.consumer.commit()

                    # WebSocket delivery is best-effort and must not block Kafka offset commits.
                    if hasattr(notification, "model_dump"):
                        try:
                            await broadcast_notification(notification.model_dump(mode="json"))
                        except Exception:
                            logger.exception(
                                "Failed websocket broadcast for notification %s",
                                getattr(notification, "id", "?"),
                            )
                except Exception:
                    logger.exception(
                        "Failed to persist consumed message id=%s",
                        getattr(notification, "id", "?"),
                    )
        except Exception:
            logger.exception("Kafka consumer loop failed")
            if self.running:
                # Reconnect after a delay
                await asyncio.sleep(5)
                await self.start()

    async def _persist_notification(self, notification: object) -> None:
        """Persist a notification to the database."""
        async with AsyncSessionLocal() as session:
            # Use the notification object from the lib
            try:
                from reinvention_notifications import Notification as LibNotification
            except Exception:
                logger.warning("reinvention_notifications.Notification unavailable")
                return

            if not isinstance(notification, LibNotification):
                logger.warning("Unexpected notification type: %s", type(notification))
                return

            # Convert to ORM model
            db_notif = Notification(
                id=notification.id,
                title=notification.title,
                description=notification.description,
                priority=notification.priority,
                type=notification.type,
                source_product=notification.source_product,
                org_id=notification.org_id,
                org_name=notification.org_name,
                recipient_user_id=notification.recipient_user_id,
                action_url=notification.action_url,
                action_label=notification.action_label,
                detail_body=notification.detail_body,
                notes=notification.notes,
                actor_name=notification.actor_name,
                actor_id=notification.actor_id,
                entity_id=notification.entity_id,
                entity_type=notification.entity_type,
                tags=notification.tags or [],
                expires_at=notification.expires_at,
                created_at=notification.created_at,
            )

            # Add key details
            for i, detail in enumerate(notification.key_details):
                key_detail = NotificationKeyDetail(
                    id=uuid4(),
                    notification_id=notification.id,
                    label=detail.label,
                    value=detail.value,
                    sort_order=i,
                )
                db_notif.key_details.append(key_detail)

            # Add attachments
            for j, attachment in enumerate(notification.attachments or []):
                attach = NotificationAttachment(
                    id=uuid4(),
                    notification_id=notification.id,
                    filename=attachment.filename,
                    url=attachment.url,
                    size_bytes=attachment.size_bytes,
                    mime_type=attachment.mime_type,
                )
                db_notif.attachments.append(attach)

            session.add(db_notif)
            await session.commit()
            logger.info("Persisted notification %s to database", notification.id)


# Global worker instance
worker: KafkaConsumerWorker | None = None


async def get_worker() -> KafkaConsumerWorker:
    """Get or create the global worker."""
    global worker
    if worker is None:
        worker = KafkaConsumerWorker()
    return worker
