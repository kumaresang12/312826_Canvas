"""Publish a Tools-format Control Tower event to the notifications Kafka topic.

Usage
-----
Run from the notification/library directory using its venv:

    # Default (task_assigned):
    python publish_tools_event.py

    # Override event template via --event argument:
    python publish_tools_event.py --event task_unassigned
    python publish_tools_event.py --event team_member_added
    python publish_tools_event.py --event project_archived
    python publish_tools_event.py --event document_created
    python publish_tools_event.py --event document_updated

    # Override Kafka broker (default: localhost:29092):
    python publish_tools_event.py --broker kafka:9092

    # Override recipient (default: user-target-1):
    python publish_tools_event.py --recipient user-abc-123

Environment variables (all optional, override values below):
    REINVENTION_NOTIF_KAFKA_BROKERS   e.g. '["localhost:29092"]'
    REINVENTION_NOTIF_KAFKA_TOPIC     e.g. 'notifications'
"""

from __future__ import annotations

import argparse
import asyncio
import json
import uuid
from datetime import datetime, timezone


# ---------------------------------------------------------------------------
# Sample event templates - mirrors every supported Control Tower action
# ---------------------------------------------------------------------------

TRACE_ID = str(uuid.uuid4())
RUN_ID = str(uuid.uuid4())

# Minimal well-formed JWT for local testing (header.payload.signature - not cryptographically valid).
# In production, the calling service passes the real Bearer token obtained from Keycloak.
SAMPLE_JWT = (
    "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9"
    ".eyJzdWIiOiJ1c2VyLWFjdG9yLTEiLCJ0ZW5hbnRJZCI6ImFjbWUtY29ycCIsImlhdCI6MTc0NjAwMDAwMH0"
    ".SAMPLE_SIGNATURE_NOT_VALID"
)

EVENTS: dict[str, dict] = {
    "task_assigned": {
        "event_type": "tools.control_tower_task.task_assigned",
        "description": "Worklist task assigned from Control Tower",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "recipient_user_id": "user-target-1",
            "actor_name": "Anita",
            "project_name": "Bluewave",
            "task_type": "Review",
            "phase_name": "Discovery & Assessment",
            "step_name": "Oracle Database Assessment",
            "workflow_id": "wf-" + str(uuid.uuid4()),
            "step_id": "step-" + str(uuid.uuid4()),
        },
    },
    "task_unassigned": {
        "event_type": "tools.control_tower_task.task_unassigned",
        "description": "Worklist task removed from user",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "recipient_user_id": "user-target-1",
            "unassigned_user_id": "user-target-1",
            "actor_name": "Anita",
            "project_name": "Bluewave",
            "task_type": "Approve",
            "phase_name": "Migration Execution",
            "step_name": "Data Validation",
        },
    },
    "details_updated": {
        "event_type": "tools.control_tower_project.details_updated",
        "description": "Project metadata updated via Control Tower",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "recipient_user_id": "user-target-1",
            "actor_name": "Anita",
            "project_name": "Bluewave",
        },
    },
    "team_member_added": {
        "event_type": "tools.control_tower_project.team_member_added",
        "description": "Team member added to project",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "recipient_user_id": "user-new-member",
            "actor_name": "Anita",
            "project_name": "Bluewave",
            "added_user_name": "Carlos",
        },
    },
    "team_member_removed": {
        "event_type": "tools.control_tower_project.team_member_removed",
        "description": "Team member removed from project",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "recipient_user_id": "user-removed-member",
            "actor_name": "Anita",
            "project_name": "Bluewave",
            "removed_user_name": "Carlos",
        },
    },
    "project_archived": {
        "event_type": "tools.control_tower_project.project_archived",
        "description": "Project archived via Control Tower",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "recipient_user_id": "user-target-1",
            "actor_name": "Anita",
            "project_name": "Bluewave",
        },
    },
    "project_restored": {
        "event_type": "tools.control_tower_project.project_restored",
        "description": "Project restored via Control Tower",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "recipient_user_id": "user-target-1",
            "actor_name": "Anita",
            "project_name": "Bluewave",
        },
    },
    # canvas.document events - document_id lives in context, recipient falls back to context.user_id
    "document_created": {
        "event_type": "canvas.document.created",
        "description": "New Canvas document created",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-abc-123",
            "document_id": "doc-xyz-001",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "document_type": "workflow",
        },
    },
    "document_updated": {
        "event_type": "canvas.document.updated",
        "description": "Existing document saved or edited",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-abc-123",
            "document_id": "doc-xyz-001",
            "trace_id": TRACE_ID,
            "run_id": RUN_ID,
            "actor_type": "user",
            "status": "success",
            "jwt": SAMPLE_JWT,
        },
        "payload": {
            "version": "v3",
        },
    },
}


# ---------------------------------------------------------------------------
# Publisher
# ---------------------------------------------------------------------------


async def publish(broker: str, topic: str, event: dict, recipient: str | None) -> None:
    from aiokafka import AIOKafkaProducer

    if recipient:
        event = {**event, "payload": {**event.get("payload", {}), "recipient_user_id": recipient}}

    tenant_id = event["context"]["tenant_id"]
    raw = json.dumps(event, default=str).encode("utf-8")

    producer = AIOKafkaProducer(bootstrap_servers=broker)
    await producer.start()
    try:
        await producer.send_and_wait(
            topic=topic,
            value=raw,
            key=tenant_id.encode("utf-8"),
        )
        print(f"[{datetime.now(timezone.utc).isoformat()}] Published to topic '{topic}'")
        print(f"  event_type : {event['event_type']}")
        print(f"  trace_id   : {event['context'].get('trace_id')}")
        print(f"  run_id     : {event['context'].get('run_id')}")
        print(f"  recipient  : {event['payload'].get('recipient_user_id')}")
    finally:
        await producer.stop()


def main() -> None:
    from reinvention_notifications.config import NotificationConfig

    parser = argparse.ArgumentParser(description="Publish a Tools-format Control Tower event")
    parser.add_argument(
        "--event",
        choices=list(EVENTS),
        default=None,
        help="Event template to publish",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        dest="all_events",
        help="Publish every event template in sequence",
    )
    parser.add_argument(
        "--broker",
        default=None,
        help="Kafka broker address (default: from env or localhost:29092)",
    )
    parser.add_argument(
        "--topic",
        default=None,
        help="Kafka topic (default: from env or 'notifications')",
    )
    parser.add_argument(
        "--recipient",
        default=None,
        help="Override recipient_user_id in payload",
    )
    args = parser.parse_args()

    if not args.all_events and not args.event:
        parser.error("Provide --event <name> or --all to publish every template.")

    cfg = NotificationConfig()
    broker = args.broker or ",".join(cfg.kafka_brokers)
    topic = args.topic or cfg.kafka_topic

    names_to_run = list(EVENTS) if args.all_events else [args.event]

    for name in names_to_run:
        event = EVENTS[name]
        print(f"Publishing event template: '{name}'")
        print(f"  Kafka broker : {broker}")
        print(f"  Topic        : {topic}")
        print()
        asyncio.run(publish(broker, topic, event, args.recipient))
        print()

    print("Done. Verify at:")
    # Use the last event's recipient for the hint (or the override)
    last_event = EVENTS[names_to_run[-1]]
    recipient = args.recipient or last_event.get("payload", {}).get("recipient_user_id") or last_event.get("context", {}).get("user_id", "user-target-1")
    print(f"  curl http://localhost:8001/api/v1/notifications?X-User-ID={recipient}")
    print(f"  curl http://localhost:8001/api/v1/notifications/unread-count?X-User-ID={recipient}")


if __name__ == "__main__":
    main()
