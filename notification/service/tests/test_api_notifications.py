"""Tests for notification API endpoints."""

from datetime import UTC, datetime
import json
from types import SimpleNamespace
from uuid import uuid4

import pytest
from httpx import AsyncClient

from app.api.v1 import notifications as notifications_api


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    """Test health check endpoint."""
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"


@pytest.mark.asyncio
async def test_root(client: AsyncClient):
    """Test root endpoint."""
    response = await client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "service" in data
    assert data["service"] == "notification-service"


def _build_notification(*, notification_id=None, notification_type="task.assigned", read=False):
    notification_id = notification_id or uuid4()
    created_at = datetime.now(UTC)
    return SimpleNamespace(
        id=notification_id,
        title="Task assigned: Review API Integration",
        description="You have been assigned a review task in Bluewave rollout.",
        priority="high",
        type=notification_type,
        source_product="canvas",
        org_id="org-001",
        org_name="Acme Org",
        recipient_user_id="user-042",
        actor_name="Sarah Chen",
        actor_id="user-017",
        action_url="/canvas/playground?project_id=proj-1001&journey_id=jour-88&step_id=step-11&task_id=task-1234",
        action_label="Open task",
        detail_body="Please review the latest API Integration output and approve or request changes.",
        notes="This task is part of the Q2 release cutover.",
        entity_id="task-1234",
        entity_type="task",
        tags=["task", "review", "canvas"],
        created_at=created_at,
        read=read,
        read_at=created_at if read else None,
        expires_at=None,
        key_details=[
            SimpleNamespace(label="Task Owner", value="Sarah Chen"),
            SimpleNamespace(label="Due Date", value="2026-04-12"),
            SimpleNamespace(label="Impact", value="Blocks release gating"),
        ],
        attachments=[
            SimpleNamespace(
                filename="api-integration-summary.pdf",
                url="https://storage.example.com/obj/123",
                size_bytes=5557248,
                mime_type="application/pdf",
            )
        ],
    )


@pytest.mark.asyncio
async def test_list_notifications_supports_type_filter(client: AsyncClient, monkeypatch):
    """List endpoint should forward type filter and serialize list items."""
    captured = {}
    notification = _build_notification(notification_type="task.assigned")

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def list_notifications(self, **kwargs):
            captured.update(kwargs)
            return [notification], 1

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.get(
        "/api/v1/notifications",
        params={"X-User-ID": "user-042", "type": "task.assigned"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["type"] == "task.assigned"
    assert captured["notification_type"] == ["task.assigned"]


@pytest.mark.asyncio
async def test_list_notifications_can_return_event_envelope_format(client: AsyncClient, monkeypatch):
    """List endpoint should support format=event envelope output."""
    notification = _build_notification(notification_type="canvas.document.updated")
    notification.priority = "low"
    notification.description = "Existing document saved or edited"
    notification.org_id = "acme-corp"
    notification.recipient_user_id = "user-abc-123"
    notification.entity_type = "document"
    notification.entity_id = "doc-xyz-001"
    notification.key_details = [
        SimpleNamespace(label="Schema version", value="1.0"),
        SimpleNamespace(label="Region", value="us-east-1"),
        SimpleNamespace(label="Actor type", value="user"),
        SimpleNamespace(label="Trace ID", value="550e8400-e29b-41d4-a716-446655440001"),
        SimpleNamespace(label="Run ID", value="6ba7b810-9dad-11d1-80b4-00c04fd430c8"),
        SimpleNamespace(label="JWT", value="token-123"),
        SimpleNamespace(label="Connector ID", value="conn-1"),
        SimpleNamespace(label="Tool ID", value="tool-1"),
        SimpleNamespace(label="Artifact ID", value="artifact-1"),
        SimpleNamespace(label="Workflow ID", value="wf-1"),
        SimpleNamespace(label="Step ID", value="step-1"),
        SimpleNamespace(label="Memory ID", value="mem-1"),
        SimpleNamespace(label="Asset ID", value="asset-1"),
        SimpleNamespace(label="Latency (ms)", value="842"),
        SimpleNamespace(label="Token count", value="3160"),
        SimpleNamespace(label="Status", value="success"),
        SimpleNamespace(label="Document ID", value="doc-xyz-001"),
        SimpleNamespace(label="Version", value="v3"),
        SimpleNamespace(
            label="Payload JSON",
            value=json.dumps(
                {
                    "version": "v3",
                    "document_type": "workflow",
                    "document_name": "Migration Plan",
                }
            ),
        ),
    ]

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def list_notifications(self, **kwargs):
            return [notification], 1

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.get(
        "/api/v1/notifications",
        params={"X-User-ID": "user-abc-123", "format": "event"},
    )

    assert response.status_code == 200
    payload = response.json()
    item = payload["items"][0]
    assert item["event_type"] == "canvas.document.updated"
    assert item["description"] == "Existing document saved or edited"
    assert item["severity"] == "info"
    assert item["context"]["schema_version"] == "1.0"
    assert item["context"]["tenant_id"] == "acme-corp"
    assert item["context"]["region"] == "us-east-1"
    assert item["context"]["user_id"] == "user-abc-123"
    assert item["context"]["jwt"] == "token-123"
    assert item["context"]["actor_type"] == "user"
    assert item["context"]["connector_id"] == "conn-1"
    assert item["context"]["tool_id"] == "tool-1"
    assert item["context"]["artifact_id"] == "artifact-1"
    assert item["context"]["workflow_id"] == "wf-1"
    assert item["context"]["step_id"] == "step-1"
    assert item["context"]["memory_id"] == "mem-1"
    assert item["context"]["asset_id"] == "asset-1"
    assert item["context"]["document_id"] == "doc-xyz-001"
    assert item["context"]["trace_id"] == "550e8400-e29b-41d4-a716-446655440001"
    assert item["context"]["run_id"] == "6ba7b810-9dad-11d1-80b4-00c04fd430c8"
    assert item["context"]["status"] == "success"
    assert item["context"]["latency_ms"] == 842
    assert item["context"]["token_count"] == 3160
    assert item["payload"]["version"] == "v3"
    assert item["payload"]["document_type"] == "workflow"
    assert item["payload"]["document_name"] == "Migration Plan"


@pytest.mark.asyncio
async def test_get_notification_serializes_nested_relationships(client: AsyncClient, monkeypatch):
    """Detail endpoint should serialize key details and attachments from ORM-like objects."""
    notification = _build_notification()

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def get_notification(self, notification_id):
            return notification

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.get(f"/api/v1/notifications/{notification.id}")

    assert response.status_code == 200
    payload = response.json()
    assert len(payload["key_details"]) == 3
    assert payload["key_details"][0]["label"] == "Task Owner"
    assert len(payload["attachments"]) == 1
    assert payload["attachments"][0]["filename"] == "api-integration-summary.pdf"


@pytest.mark.asyncio
async def test_mark_notification_as_read_returns_detail_payload(client: AsyncClient, monkeypatch):
    """Mark-as-read should return the updated notification detail payload."""
    notification = _build_notification(read=True)

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def mark_as_read(self, notification_id):
            return notification

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.patch(f"/api/v1/notifications/{notification.id}/read")

    assert response.status_code == 200
    payload = response.json()
    assert payload["read"] is True
    assert payload["read_at"] is not None


@pytest.mark.asyncio
async def test_mark_notification_as_unread_returns_detail_payload(client: AsyncClient, monkeypatch):
    """Mark-as-unread should return the updated notification detail payload."""
    notification = _build_notification(read=False)

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def mark_as_unread(self, notification_id):
            return notification

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.patch(f"/api/v1/notifications/{notification.id}/unread")

    assert response.status_code == 200
    payload = response.json()
    assert payload["read"] is False
    assert payload["read_at"] is None


@pytest.mark.asyncio
async def test_mark_all_read_returns_count(client: AsyncClient, monkeypatch):
    """Mark-all-read should return the number of updated notifications."""
    captured = {}

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def mark_all_read(self, user_id):
            captured["user_id"] = user_id
            return 2

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.post("/api/v1/notifications/mark-all-read", params={"X-User-ID": "user-042"})

    assert response.status_code == 200
    assert response.json() == {"count": 2}
    assert captured["user_id"] == "user-042"


@pytest.mark.asyncio
async def test_get_unread_count_returns_count(client: AsyncClient, monkeypatch):
    """Unread-count endpoint should return the service count."""
    captured = {}

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def get_unread_count(self, user_id):
            captured["user_id"] = user_id
            return 3

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.get("/api/v1/notifications/unread-count", params={"X-User-ID": "user-042"})

    assert response.status_code == 200
    assert response.json() == {"count": 3}
    assert captured["user_id"] == "user-042"


@pytest.mark.asyncio
async def test_get_unread_count_uses_header_user_id(client: AsyncClient, monkeypatch):
    """Unread-count endpoint should honor X-User-ID request header."""
    captured = {}

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def get_unread_count(self, user_id):
            captured["user_id"] = user_id
            return 1

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.get(
        "/api/v1/notifications/unread-count",
        headers={"X-User-ID": "header-user-123"},
    )

    assert response.status_code == 200
    assert response.json() == {"count": 1}
    assert captured["user_id"] == "header-user-123"


@pytest.mark.asyncio
async def test_mark_all_read_uses_header_user_id(client: AsyncClient, monkeypatch):
    """Mark-all-read endpoint should honor X-User-ID request header."""
    captured = {}

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def mark_all_read(self, user_id):
            captured["user_id"] = user_id
            return 4

    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.post(
        "/api/v1/notifications/mark-all-read",
        headers={"X-User-ID": "header-user-456"},
    )

    assert response.status_code == 200
    assert response.json() == {"count": 4}
    assert captured["user_id"] == "header-user-456"


@pytest.mark.asyncio
async def test_delete_notification_returns_deleted_true(client: AsyncClient, monkeypatch):
    """Delete endpoint should return deleted=true when service succeeds."""

    class FakeNotificationService:
        def __init__(self, db):
            self.db = db

        async def delete_notification(self, notification_id):
            return True

    notification_id = uuid4()
    monkeypatch.setattr(notifications_api, "NotificationService", FakeNotificationService)

    response = await client.delete(f"/api/v1/notifications/{notification_id}")

    assert response.status_code == 200
    assert response.json() == {"deleted": True}
