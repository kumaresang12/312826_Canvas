"""Tests for Tools envelope to notification conversion."""

from app.services.tools_event_adapter import convert_tools_event_to_notification


def test_convert_tools_event_maps_control_tower_task_template_and_trace_id() -> None:
    event = {
        "event_type": "tools.control_tower_task.task_assigned",
        "description": "Task assigned from control tower",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-actor-1",
            "trace_id": "550e8400-e29b-41d4-a716-446655440000",
            "run_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
            "status": "success",
        },
        "payload": {
            "recipient_user_id": "user-target-1",
            "actor_name": "Anita",
            "project_name": "Bluewave",
            "task_type": "Review",
            "phase_name": "Discovery",
            "step_name": "Scope",
        },
    }

    notification = convert_tools_event_to_notification(event)

    assert notification is not None
    assert notification.title == "Task assigned"
    assert notification.type == "tools.control_tower_task.task_assigned"
    assert notification.recipient_user_id == "user-target-1"
    assert 'assigned you a "Review"' in (notification.detail_body or "")

    details_by_label = {detail.label: detail.value for detail in notification.key_details}
    assert details_by_label["Trace ID"] == "550e8400-e29b-41d4-a716-446655440000"
    assert details_by_label["Run ID"] == "6ba7b810-9dad-11d1-80b4-00c04fd430c8"


def test_convert_tools_event_rejects_missing_identity_context() -> None:
    event = {
        "event_type": "tools.control_tower_project.details_updated",
        "description": "Project details changed",
        "severity": "info",
        "context": {
            "trace_id": "550e8400-e29b-41d4-a716-446655440000",
        },
        "payload": {},
    }

    notification = convert_tools_event_to_notification(event)

    assert notification is None


def test_convert_canvas_document_created_uses_context_document_id() -> None:
    """canvas.document.created: document_id from context, recipient falls back to context.user_id."""
    event = {
        "event_type": "canvas.document.created",
        "description": "New Canvas document created",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-abc-123",
            "document_id": "doc-xyz-001",
            "trace_id": "550e8400-e29b-41d4-a716-446655440000",
            "run_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
            "actor_type": "user",
            "status": "success",
        },
        "payload": {
            "document_type": "workflow",
        },
    }

    notification = convert_tools_event_to_notification(event)

    assert notification is not None
    assert notification.title == "New Canvas document created"
    assert notification.type == "canvas.document.created"
    # recipient falls back to context.user_id when not in payload
    assert notification.recipient_user_id == "user-abc-123"
    assert notification.entity_type == "document"
    assert notification.entity_id == "doc-xyz-001"
    # source_product must be canvas, not tools
    assert notification.source_product == "canvas"
    assert "doc-xyz-001" in (notification.detail_body or "")
    assert "workflow" in (notification.detail_body or "")

    details = {d.label: d.value for d in notification.key_details}
    assert details["Trace ID"] == "550e8400-e29b-41d4-a716-446655440000"
    assert details["Run ID"] == "6ba7b810-9dad-11d1-80b4-00c04fd430c8"
    assert details["Document ID"] == "doc-xyz-001"
    assert "canvas" in notification.tags
    assert "document" in notification.tags


def test_convert_canvas_document_updated_carries_version() -> None:
    """canvas.document.updated: version from payload is included in detail_body."""
    event = {
        "event_type": "canvas.document.updated",
        "description": "Existing document saved or edited",
        "severity": "info",
        "context": {
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-abc-123",
            "document_id": "doc-xyz-001",
            "trace_id": "550e8400-e29b-41d4-a716-446655440001",
            "run_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
            "actor_type": "user",
            "status": "success",
        },
        "payload": {
            "version": "v3",
        },
    }

    notification = convert_tools_event_to_notification(event)

    assert notification is not None
    assert notification.title == "Canvas document updated"
    assert notification.type == "canvas.document.updated"
    assert notification.recipient_user_id == "user-abc-123"
    assert notification.entity_type == "document"
    assert notification.source_product == "canvas"
    assert "v3" in (notification.detail_body or "")
    assert "doc-xyz-001" in (notification.detail_body or "")

    details = {d.label: d.value for d in notification.key_details}
    assert details["Trace ID"] == "550e8400-e29b-41d4-a716-446655440001"
    assert details["Document ID"] == "doc-xyz-001"


def test_convert_tools_event_persists_full_context_matrix() -> None:
    event = {
        "event_type": "tools.control_tower_task.task_assigned",
        "description": "Task assigned from control tower",
        "severity": "info",
        "context": {
            "schema_version": "1.0",
            "tenant_id": "acme-corp",
            "region": "us-east-1",
            "user_id": "user-target-1",
            "JWT": "token-123",
            "actor_type": "user",
            "trace_id": "550e8400-e29b-41d4-a716-446655440009",
            "run_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c9",
            "connector_id": "conn-1",
            "tool_id": "tool-1",
            "artifact_id": "artifact-1",
            "workflow_id": "wf-1",
            "step_id": "step-1",
            "memory_id": "mem-1",
            "asset_id": "asset-1",
            "document_id": "doc-1",
            "latency_ms": 42,
            "token_count": 1234,
            "status": "success",
        },
        "payload": {
            "recipient_user_id": "user-target-1",
            "actor_name": "Anita",
            "project_name": "Bluewave",
            "task_type": "Review",
            "phase_name": "Discovery",
            "step_name": "Scope",
            "version": "v3",
        },
    }

    notification = convert_tools_event_to_notification(event)

    assert notification is not None
    details = {d.label: d.value for d in notification.key_details}
    assert details["Schema version"] == "1.0"
    assert details["Region"] == "us-east-1"
    assert details["Actor type"] == "user"
    assert details["JWT"] == "token-123"
    assert details["Connector ID"] == "conn-1"
    assert details["Tool ID"] == "tool-1"
    assert details["Artifact ID"] == "artifact-1"
    assert details["Workflow ID"] == "wf-1"
    assert details["Step ID"] == "step-1"
    assert details["Memory ID"] == "mem-1"
    assert details["Asset ID"] == "asset-1"
    assert details["Document ID"] == "doc-1"
    assert details["Latency (ms)"] == "42"
    assert details["Token count"] == "1234"
    assert details["Version"] == "v3"
    assert details["Payload JSON"].startswith("{")
