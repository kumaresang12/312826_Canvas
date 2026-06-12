"""Audit event emitter for immutable product audit logs."""

import json
import logging
from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from psycopg.rows import dict_row

from app.utils.otel_helper import current_otel_trace_hex

logger = logging.getLogger(__name__)

_CONFIGURATION_EVENT_TYPE_MARKERS = (
    "created",
    "updated",
    "deleted",
    "team_member",
    "role",
    "approval",
)

_CONFIGURATION_EVENT_DATA_KEYS = {
    "changed_fields",
    "fields_audited",
    "project_name",
    "execution_mode",
    "title",
    "description",
}

_EXECUTION_EVENT_TYPE_MARKERS = (
    "execution",
    "started",
    "completed",
    "failed",
    "blocked",
)

_EXECUTION_EVENT_DATA_KEYS = {
    "status",
    "output",
    "result",
    "response",
    "agent",
    "input_required",
}


def _json_default_serializer(value: Any) -> str:
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, UUID):
        return str(value)
    return str(value)


# Substring markers for keys whose values must never be persisted to the audit log.
# Matched case-insensitively against each key name (RIAI-6196, Phase 5).
_SENSITIVE_KEY_MARKERS = (
    "password",
    "passwd",
    "secret",
    "token",
    "api_key",
    "apikey",
    "access_key",
    "secret_key",
    "private_key",
    "key_hash",
    "credential",
    "authorization",
    "ssn",
    "credit_card",
    "creditcard",
)

_REDACTED = "[REDACTED]"


def _is_sensitive_key(key: Any) -> bool:
    name = str(key).strip().lower()
    return any(marker in name for marker in _SENSITIVE_KEY_MARKERS)


def _redact(value: Any) -> Any:
    """Recursively redact values under sensitive keys before they are stored."""
    if isinstance(value, dict):
        return {
            key: (_REDACTED if _is_sensitive_key(key) else _redact(val))
            for key, val in value.items()
        }
    if isinstance(value, list):
        return [_redact(item) for item in value]
    return value


def _event_data_contains_key(payload: Any, candidate_keys: set[str]) -> bool:
    if isinstance(payload, dict):
        for key, value in payload.items():
            if str(key).strip().lower() in candidate_keys:
                return True
            if _event_data_contains_key(value, candidate_keys):
                return True
        return False
    if isinstance(payload, list):
        return any(_event_data_contains_key(item, candidate_keys) for item in payload)
    return False


def _derive_event_category(
    *,
    event_type: str,
    event_data: dict[str, Any] | None,
) -> str | None:
    normalized_event_type = str(event_type or "").strip().lower()
    normalized_event_data = event_data or {}

    if any(marker in normalized_event_type for marker in _CONFIGURATION_EVENT_TYPE_MARKERS):
        return "configuration"
    if _event_data_contains_key(normalized_event_data, _CONFIGURATION_EVENT_DATA_KEYS):
        return "configuration"

    if any(marker in normalized_event_type for marker in _EXECUTION_EVENT_TYPE_MARKERS):
        return "execution"
    if _event_data_contains_key(normalized_event_data, _EXECUTION_EVENT_DATA_KEYS):
        return "execution"

    return None


def has_audit_event(
    *,
    event_type: str,
    tenant_id: str,
    user_id: str | None = None,
    journey_id: UUID | str | None = None,
    project_id: UUID | str | None = None,
    resource_id: UUID | str | None = None,
) -> bool:
    """Return True if at least one matching audit event exists.

    This helper is best-effort and never raises; False is returned on failures.
    """
    connection = None
    try:
        from app.db.postgres import get_connection

        connection = get_connection()
        with connection.cursor() as cursor:
            clauses = ["event_type = %s", "tenant_id = %s"]
            params: list[str | None] = [event_type, tenant_id]

            if user_id is not None:
                clauses.append("user_id = %s")
                params.append(user_id)
            if journey_id is not None:
                clauses.append("journey_id = %s::uuid")
                params.append(_to_uuid_text(journey_id))
            if project_id is not None:
                clauses.append("project_id = %s::uuid")
                params.append(_to_uuid_text(project_id))
            if resource_id is not None:
                clauses.append("resource_id = %s")
                params.append(str(resource_id))

            cursor.execute(
                f"SELECT 1 FROM audit_events WHERE {' AND '.join(clauses)} LIMIT 1",
                tuple(params),
            )
            return cursor.fetchone() is not None
    except Exception:
        logger.exception(
            "Failed to check audit event existence event_type=%s tenant_id=%s",
            event_type,
            tenant_id,
        )
        return False
    finally:
        if connection is not None:
            try:
                connection.close()
            except Exception:
                logger.exception("Failed to close audit DB connection")


def _to_uuid_text(value: UUID | str | None) -> str | None:
    if value is None:
        return None
    return str(value)


def emit_audit_event(
    *,
    event_type: str,
    resource_type: str,
    resource_id: UUID | str,
    tenant_id: str,
    user_id: str | None,
    event_data: dict[str, Any] | None = None,
    project_id: UUID | str | None = None,
    journey_id: UUID | str | None = None,
    step_id: UUID | str | None = None,
    occurred_at: datetime | None = None,
    classification: str = "RESTRICTED",
    trace_id: str | None = None,
    request_id: str | None = None,
) -> dict[str, Any] | None:
    """Insert one immutable audit event row.

    Never raises to callers; returns inserted row metadata on success, otherwise None.
    """
    connection = None
    try:
        _caller_trace_id = trace_id
        if trace_id is None:
            trace_id = current_otel_trace_hex()
        logger.info(
            "OTEL-TRACE site=audit_service event_type=%s resource_type=%s "
            "resource_id=%s | caller_trace_id=%s | final_trace_id=%s",
            event_type,
            resource_type,
            str(resource_id),
            _caller_trace_id or "<none>",
            trace_id or "<none>",
        )
        normalized_event_data = dict(event_data or {})
        event_category = _derive_event_category(
            event_type=event_type,
            event_data=normalized_event_data,
        )
        if event_category is not None:
            normalized_event_data["event_category"] = event_category

        from app.db.postgres import get_connection

        connection = get_connection()
        with connection.cursor(row_factory=dict_row) as cursor:
            audit_event_id = str(uuid4())
            cursor.execute(
                """
                INSERT INTO audit_events (
                    id,
                    event_type,
                    event_version,
                    tenant_id,
                    user_id,
                    resource_type,
                    resource_id,
                    project_id,
                    journey_id,
                    step_id,
                    event_data,
                    occurred_at,
                    classification,
                    trace_id,
                    request_id
                )
                VALUES (%s::uuid, %s, '1.0', %s, %s, %s, %s, %s::uuid, %s::uuid, %s::uuid, %s::jsonb, %s, %s, %s, %s)
                RETURNING id::text AS id, event_type, occurred_at
                """,
                (
                    audit_event_id,
                    event_type,
                    tenant_id,
                    user_id,
                    resource_type,
                    str(resource_id),
                    _to_uuid_text(project_id),
                    _to_uuid_text(journey_id),
                    _to_uuid_text(step_id),
                    json.dumps(_redact(normalized_event_data), default=_json_default_serializer),
                    occurred_at or datetime.now(timezone.utc),
                    classification,
                    trace_id,
                    request_id,
                ),
            )
            row = cursor.fetchone()
        connection.commit()
        return row
    except Exception:
        logger.exception(
            "Failed to emit audit event event_type=%s resource_type=%s resource_id=%s tenant_id=%s",
            event_type,
            resource_type,
            resource_id,
            tenant_id,
        )
        if connection is not None:
            try:
                connection.rollback()
            except Exception:
                logger.exception("Failed to rollback audit event transaction")
        return None
    finally:
        if connection is not None:
            try:
                connection.close()
            except Exception:
                logger.exception("Failed to close audit DB connection")
