"""Adapters for Tools-format events consumed from Kafka.

This module converts the shared Tools envelope format into the canonical
`reinvention_notifications.Notification` model used by the notification
service storage layer.
"""

from __future__ import annotations

import json
import re
from importlib import import_module
from typing import Any

_EVENT_TYPE_PATTERN = re.compile(r"^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$")
_ALLOWED_CATEGORIES = {"hub", "tools", "connectors", "memory", "canvas", "marketplace"}
_ALLOWED_STATUSES = {
    "success",
    "failed",
    "pending",
    "in_progress",
    "started",
    "completed",
    "warning",
    "error",
}


def _to_text(value: Any, default: str = "") -> str:
    if value is None:
        return default
    return str(value)


def _priority_from_severity(severity: str | None):
    priority_enum = import_module("reinvention_notifications").Priority
    normalized = _to_text(severity, "info").strip().lower()
    if normalized in {"critical", "high", "error"}:
        return priority_enum.HIGH
    if normalized in {"warning", "warn", "medium"}:
        return priority_enum.MEDIUM
    return priority_enum.LOW


def _is_tools_envelope(payload: Any) -> bool:
    return (
        isinstance(payload, dict)
        and isinstance(payload.get("event_type"), str)
        and isinstance(payload.get("context", {}), dict)
    )


def _template_for_action(action: str) -> tuple[str, str, str] | None:
    templates: dict[str, tuple[str, str, str]] = {
        "details_updated": (
            "Project details updated",
            "Project details have been updated.",
            '{actor_name} updated project details for "{project_name}". Review the latest project metadata, policy, and team configuration.',
        ),
        "team_member_added": (
            "Team member added",
            "A new team member was added.",
            '{actor_name} added {added_user_name} to project "{project_name}". Permissions and project visibility were updated for the new member.',
        ),
        "team_member_removed": (
            "Team member removed",
            "A team member was removed.",
            '{actor_name} removed {removed_user_name} from project "{project_name}". Project access and assignment visibility were updated accordingly.',
        ),
        "project_archived": (
            "Project archived",
            "The project has been archived.",
            '{actor_name} archived project "{project_name}". The project is now read-only in active views and moved under archived projects.',
        ),
        "project_restored": (
            "Project restored",
            "The project has been restored.",
            '{actor_name} restored project "{project_name}". The project is active again and available in normal project listings.',
        ),
        "task_assigned": (
            "Task assigned",
            "You have been assigned a new task.",
            '{actor_name} assigned you a "{task_type}" worklist task in phase "{phase_name}" for step "{step_name}" under project "{project_name}".',
        ),
        "task_unassigned": (
            "Task unassigned",
            "You have been removed from a task.",
            '{actor_name} removed your "{task_type}" worklist assignment in phase "{phase_name}" for step "{step_name}" under project "{project_name}".',
        ),
        # canvas.document events
        "document.created": (
            "New Canvas document created",
            "New Canvas document created",
            "{actor_name} created a new {document_type} Canvas document (ID: {document_id}).",
        ),
        "document.updated": (
            "Canvas document updated",
            "Existing document saved or edited",
            "{actor_name} updated Canvas document (ID: {document_id}). Version: {version}.",
        ),
    }
    return templates.get(action)


def convert_tools_event_to_notification(event: dict[str, Any]):
    """Convert a Tools-format event envelope into a notification.

    Returns ``None`` when the payload does not match the expected shape
    or is missing mandatory routing identity fields.
    """
    if not _is_tools_envelope(event):
        return None

    notifications_lib = import_module("reinvention_notifications")
    KeyDetail = notifications_lib.KeyDetail
    Notification = notifications_lib.Notification
    SourceProduct = notifications_lib.SourceProduct

    event_type = _to_text(event.get("event_type")).strip().lower()
    if not _EVENT_TYPE_PATTERN.match(event_type):
        return None

    category = event_type.split(".", 1)[0]
    if category not in _ALLOWED_CATEGORIES:
        return None

    context = event.get("context") or {}
    payload = event.get("payload") if isinstance(event.get("payload"), dict) else {}

    tenant_id = _to_text(context.get("tenant_id")).strip()
    user_id = _to_text(context.get("user_id")).strip()
    jwt = _to_text(context.get("jwt") or context.get("JWT")).strip()

    # Validation rule from the tools envelope: either tenant/user/region or jwt.
    has_identity_triplet = bool(tenant_id and user_id and _to_text(context.get("region")).strip())
    if not has_identity_triplet and not jwt:
        return None
    if not tenant_id:
        tenant_id = "unknown-tenant"

    _parts = event_type.split(".")
    entity = _parts[1] if len(_parts) >= 3 else ""
    action = _parts[-1]
    actor_name = _to_text(payload.get("actor_name") or user_id or "System")
    project_name = _to_text(payload.get("project_name") or "Unknown project")
    template = _template_for_action(f"{entity}.{action}") or _template_for_action(action)

    if template:
        title, description, detail_tpl = template
        document_id_val = _to_text(
            context.get("document_id") or payload.get("document_id") or "N/A"
        )
        detail_body = detail_tpl.format(
            actor_name=actor_name,
            project_name=project_name,
            added_user_name=_to_text(payload.get("added_user_name") or "the user"),
            removed_user_name=_to_text(payload.get("removed_user_name") or "the user"),
            task_type=_to_text(payload.get("task_type") or "task"),
            phase_name=_to_text(payload.get("phase_name") or "N/A"),
            step_name=_to_text(payload.get("step_name") or "N/A"),
            document_id=document_id_val,
            document_name=_to_text(payload.get("document_name") or document_id_val),
            document_type=_to_text(payload.get("document_type") or "document"),
            version=_to_text(payload.get("version") or "N/A"),
        )
    else:
        title = _to_text(payload.get("title") or event_type)
        description = _to_text(event.get("description") or "Tools event received")
        detail_body = _to_text(payload.get("detail_body") or description)

    recipient_user_id = _to_text(
        payload.get("recipient_user_id")
        or payload.get("assigned_user_id")
        or payload.get("unassigned_user_id")
        or user_id
    ).strip()
    if not recipient_user_id:
        return None

    status = _to_text(context.get("status")).strip().lower()
    if status and status not in _ALLOWED_STATUSES:
        status = ""

    key_details = []
    payload_json = json.dumps(payload, separators=(",", ":"), ensure_ascii=True)
    for label, value in (
        ("Event type", event_type),
        ("Schema version", context.get("schema_version")),
        ("Region", context.get("region")),
        ("Actor type", context.get("actor_type")),
        ("Trace ID", context.get("trace_id")),
        ("Run ID", context.get("run_id")),
        ("JWT", context.get("jwt") or context.get("JWT")),
        ("Connector ID", context.get("connector_id") or payload.get("connector_id")),
        ("Workflow ID", context.get("workflow_id") or payload.get("workflow_id")),
        ("Step ID", context.get("step_id") or payload.get("step_id")),
        ("Tool ID", context.get("tool_id") or payload.get("tool_id")),
        ("Artifact ID", context.get("artifact_id") or payload.get("artifact_id")),
        ("Memory ID", context.get("memory_id") or payload.get("memory_id")),
        ("Asset ID", context.get("asset_id") or payload.get("asset_id")),
        ("Document ID", context.get("document_id") or payload.get("document_id")),
        ("Latency (ms)", context.get("latency_ms") or payload.get("latency_ms")),
        ("Token count", context.get("token_count") or payload.get("token_count")),
        ("Version", payload.get("version")),
        ("Payload JSON", payload_json),
        ("Status", status or None),
    ):
        if value is not None and _to_text(value).strip():
            key_details.append(KeyDetail(label=label, value=_to_text(value)))

    entity_id = _to_text(
        context.get("workflow_id")
        or payload.get("workflow_id")
        or context.get("document_id")
        or payload.get("project_id")
        or payload.get("task_id")
    ).strip() or None

    entity_type = (
        "task"
        if action in {"task_assigned", "task_unassigned"}
        else "document"
        if entity == "document"
        else "project"
        if action in {"details_updated", "project_archived", "project_restored"}
        else "tools_event"
    )

    _source_product_map = {
        "canvas": SourceProduct.CANVAS,
        "hub": SourceProduct.INTEGRATION_HUB,
        "memory": SourceProduct.ENTERPRISE_MEMORY,
        "tools": SourceProduct.TOOLS,
        "connectors": SourceProduct.CONNECTORS,
    }
    source_product = _source_product_map.get(category, SourceProduct.TOOLS)

    return Notification(
        title=title,
        description=description,
        priority=_priority_from_severity(_to_text(event.get("severity") or "info")),
        type=event_type,
        source_product=source_product,
        org_id=tenant_id,
        org_name=tenant_id,
        recipient_user_id=recipient_user_id,
        action_url=_to_text(payload.get("action_url")) or None,
        action_label=_to_text(payload.get("action_label")) or None,
        detail_body=detail_body,
        key_details=key_details,
        actor_name=actor_name,
        actor_id=user_id or None,
        entity_id=entity_id,
        entity_type=entity_type,
        tags=[tag for tag in [category, entity, status or None] if tag],
    )
