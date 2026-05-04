"""Tests for mixed schema parsing in notification consumer."""

from reinvention_notifications.consumer import parse_consumer_message
from reinvention_notifications.models import Notification


def test_parse_consumer_message_returns_tools_envelope_dict() -> None:
    payload = {
        "event_type": "tools.control_tower_task.assigned",
        "description": "Task assigned event",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-abc-123",
            "trace_id": "550e8400-e29b-41d4-a716-446655440000",
            "run_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
            "status": "success",
        },
        "payload": {
            "project_name": "Bluewave",
            "task_type": "Review",
            "phase_name": "Discovery",
            "step_name": "Plan",
        },
    }

    parsed = parse_consumer_message(payload)

    assert isinstance(parsed, dict)
    assert parsed["event_type"] == "tools.control_tower_task.assigned"


def test_parse_consumer_message_returns_notification_for_canonical_payload() -> None:
    payload = {
        "title": "Task Ready for Review",
        "description": "Review requested.",
        "priority": "high",
        "type": "task_review",
        "source_product": "integration_hub",
        "org_id": "org-001",
        "org_name": "Acme Org",
        "recipient_user_id": "user-042",
    }

    parsed = parse_consumer_message(payload)

    assert isinstance(parsed, Notification)
    assert parsed.type == "task_review"
