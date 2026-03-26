# STORY-005: Emit Audit Event on canvas.created

> **Story ID**: STORY-005  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P0 - Critical  
> **Story Points**: 2  
> **Assignee**: TBD  
> **Sprint**: Sprint 2

---

## 1. User Story

**As a** compliance auditor / security administrator,  
**I want** an audit event emitted whenever a canvas is created,  
**So that** I have a complete, immutable record of all document creation for regulatory compliance and security investigations.

---

## 2. Description

Audit logging is a **critical compliance requirement**. Every canvas creation must emit a structured audit event that is:

- **Immutable**: Written to append-only audit store (WORM-compliant)
- **Complete**: Contains all relevant context about the operation
- **Timely**: Emitted synchronously as part of the creation transaction
- **Tamper-evident**: Includes integrity signatures
- **Queryable**: Indexed for efficient compliance reporting

### Compliance Standards Addressed

| Standard | Requirement | How We Comply |
|----------|-------------|---------------|
| **SOC 2** | Activity logging | Complete audit trail |
| **GDPR** | Data processing records | Who, what, when, where |
| **HIPAA** | Access audit | User, resource, action |
| **SOX** | Financial system audit | Immutable, timestamped |

---

## 3. Acceptance Criteria

### AC-1: Audit event is emitted on successful creation

```gherkin
Given I create a canvas successfully
Then an audit event should be emitted with:
  | field          | value                    |
  | event_type     | canvas.created           |
  | occurred_at    | <timestamp>              |
  | tenant_id      | <user's tenant ID>       |
  | user_id        | <user's ID>              |
  | resource_type  | canvas                   |
  | resource_id    | <created canvas ID>      |
```

### AC-2: Audit event contains all required metadata

```gherkin
Given I create a canvas with title "Q4 Report", classification "CONFIDENTIAL", tags ["finance"]
Then the audit event should contain in event_data:
  | field          | value                    |
  | title          | Q4 Report                |
  | classification | CONFIDENTIAL             |
  | region         | <tenant region>          |
  | tags           | ["finance"]              |
  | owners         | [<user_id>]              |
```

### AC-3: Audit event is NOT emitted on failure

```gherkin
Given I try to create a canvas with invalid data
When the creation fails with a validation error
Then NO audit event should be emitted
```

### AC-4: Audit event includes request context

```gherkin
Given I create a canvas
Then the audit event should include request context:
  | field          | value                    |
  | request_id     | <unique request ID>      |
  | trace_id       | <distributed trace ID>   |
  | ip_address     | <client IP, anonymized>  |
  | user_agent     | <client user agent>      |
```

### AC-5: Audit event is written to immutable store

```gherkin
Given a canvas.created audit event is emitted
Then the event should be written to the audit store
And the event should be immutable (no updates/deletes)
And the event should be queryable by tenant_id, user_id, resource_id
```

### AC-6: Audit event has integrity signature

```gherkin
Given an audit event is emitted
Then the event should include:
  | field          | value                    |
  | signature      | <HMAC-SHA256 signature>  |
  | previous_hash  | <hash of previous event> |
And tampering should be detectable via signature verification
```

### AC-7: Audit events are queryable for compliance reports

```gherkin
Given multiple canvases have been created
When I query audit events with filter:
  | filter        | value                    |
  | event_type    | canvas.created           |
  | tenant_id     | tenant-123               |
  | date_range    | 2026-01-01 to 2026-01-31 |
Then I should receive a list of matching audit events
And the events should be ordered by occurred_at descending
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Create AuditEvent model | 1 |
| T2 | Implement AuditEmitter service | 2 |
| T3 | Integrate audit emission into canvas creation | 1 |
| T4 | Add integrity signature generation | 1 |
| T5 | Create audit store repository (PostgreSQL/dedicated) | 2 |
| T6 | Add audit query endpoint for compliance | 2 |
| T7 | Write unit tests | 2 |
| T8 | Write integration tests | 2 |

---

## 5. API Specification

### 5.1 Audit Event Schema

```json
{
  "id": {
    "type": "string",
    "format": "uuid",
    "description": "Unique audit event ID"
  },
  "event_type": {
    "type": "string",
    "enum": ["canvas.created", "canvas.updated", "canvas.deleted", "canvas.restored", "canvas.shared"],
    "description": "Type of audit event"
  },
  "occurred_at": {
    "type": "string",
    "format": "date-time",
    "description": "ISO 8601 timestamp of when the event occurred"
  },
  "tenant_id": {
    "type": "string",
    "format": "uuid",
    "description": "Tenant where the event occurred"
  },
  "user_id": {
    "type": "string",
    "format": "uuid",
    "description": "User who triggered the event"
  },
  "resource_type": {
    "type": "string",
    "description": "Type of resource affected"
  },
  "resource_id": {
    "type": "string",
    "format": "uuid",
    "description": "ID of the affected resource"
  },
  "event_data": {
    "type": "object",
    "description": "Event-specific data"
  },
  "request_context": {
    "type": "object",
    "properties": {
      "request_id": { "type": "string" },
      "trace_id": { "type": "string" },
      "ip_address": { "type": "string" },
      "user_agent": { "type": "string" }
    }
  },
  "integrity": {
    "type": "object",
    "properties": {
      "signature": { "type": "string" },
      "previous_hash": { "type": "string" },
      "algorithm": { "type": "string" }
    }
  }
}
```

### 5.2 canvas.created Event Example

```json
{
  "id": "audit-uuid-12345",
  "event_type": "canvas.created",
  "occurred_at": "2026-01-07T10:30:00.000Z",
  "tenant_id": "tenant-uuid-abc",
  "user_id": "user-uuid-def",
  "resource_type": "canvas",
  "resource_id": "canvas-uuid-789",
  "event_data": {
    "title": "Q4 Financial Report",
    "classification": "CONFIDENTIAL",
    "region": "us-east-1",
    "tags": ["finance", "quarterly", "2026"],
    "owners": ["user-uuid-def"],
    "version_id": "version-uuid-001"
  },
  "request_context": {
    "request_id": "req-uuid-xyz",
    "trace_id": "trace-1234567890",
    "ip_address": "192.168.x.x",
    "user_agent": "Mozilla/5.0 (Canvas Web Client)"
  },
  "integrity": {
    "signature": "HMAC-SHA256:abc123def456...",
    "previous_hash": "sha256:prev-event-hash...",
    "algorithm": "HMAC-SHA256"
  }
}
```

### 5.3 Query Audit Events Endpoint

```http
GET /v1/audit/events
Authorization: Bearer {admin_token}
X-Tenant-ID: {tenant_id}
```

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `event_type` | string | No | Filter by event type |
| `user_id` | uuid | No | Filter by user |
| `resource_id` | uuid | No | Filter by resource |
| `start_date` | date | No | Start of date range |
| `end_date` | date | No | End of date range |
| `limit` | integer | No | Max results (default 100) |
| `cursor` | string | No | Pagination cursor |

**Response:**

```json
{
  "events": [
    { /* audit event */ },
    { /* audit event */ }
  ],
  "pagination": {
    "total": 1234,
    "has_more": true,
    "next_cursor": "cursor-abc123"
  }
}
```

---

## 6. Database Operations

### 6.1 Audit Events Table

```sql
-- Audit events table (append-only, no UPDATE/DELETE)
CREATE TABLE audit_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type      VARCHAR(50) NOT NULL,
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    tenant_id       UUID NOT NULL,
    user_id         UUID NOT NULL,
    resource_type   VARCHAR(50) NOT NULL,
    resource_id     UUID NOT NULL,
    event_data      JSONB NOT NULL,
    request_context JSONB,
    
    -- Integrity fields
    signature       VARCHAR(256) NOT NULL,
    previous_hash   VARCHAR(64),
    sequence_number BIGSERIAL,
    
    -- Partitioning support
    created_month   DATE GENERATED ALWAYS AS (DATE_TRUNC('month', occurred_at)) STORED
);

-- Indexes for efficient querying
CREATE INDEX idx_audit_tenant_time 
    ON audit_events(tenant_id, occurred_at DESC);

CREATE INDEX idx_audit_user_time 
    ON audit_events(tenant_id, user_id, occurred_at DESC);

CREATE INDEX idx_audit_resource 
    ON audit_events(tenant_id, resource_type, resource_id, occurred_at DESC);

CREATE INDEX idx_audit_event_type 
    ON audit_events(tenant_id, event_type, occurred_at DESC);

-- GIN index for JSONB queries
CREATE INDEX idx_audit_event_data 
    ON audit_events USING GIN (event_data);

-- Prevent modifications (WORM compliance)
CREATE OR REPLACE FUNCTION audit_immutable()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit events are immutable and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_events_immutable_update
BEFORE UPDATE ON audit_events
FOR EACH ROW
EXECUTE FUNCTION audit_immutable();

CREATE TRIGGER audit_events_immutable_delete
BEFORE DELETE ON audit_events
FOR EACH ROW
EXECUTE FUNCTION audit_immutable();

-- Table partitioning by month for performance
-- (Example - actual implementation may use pg_partman)
CREATE TABLE audit_events_2026_01 PARTITION OF audit_events
    FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
```

### 6.2 Insert Audit Event

```sql
-- Insert new audit event
INSERT INTO audit_events (
    id,
    event_type,
    occurred_at,
    tenant_id,
    user_id,
    resource_type,
    resource_id,
    event_data,
    request_context,
    signature,
    previous_hash
) VALUES (
    $1,                          -- id
    $2,                          -- event_type
    NOW(),                       -- occurred_at
    $3,                          -- tenant_id
    $4,                          -- user_id
    $5,                          -- resource_type
    $6,                          -- resource_id
    $7,                          -- event_data (JSONB)
    $8,                          -- request_context (JSONB)
    $9,                          -- signature
    $10                          -- previous_hash
)
RETURNING *;
```

---

## 7. Service Implementation

### 7.1 Audit Event Model

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/models/audit.py

from uuid import UUID
from datetime import datetime
from typing import Optional, Any
from pydantic import BaseModel, Field


class RequestContext(BaseModel):
    """Request context for audit events."""
    request_id: str
    trace_id: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None


class IntegrityInfo(BaseModel):
    """Integrity information for tamper detection."""
    signature: str
    previous_hash: Optional[str] = None
    algorithm: str = "HMAC-SHA256"


class AuditEvent(BaseModel):
    """Audit event model."""
    id: UUID
    event_type: str
    occurred_at: datetime
    tenant_id: UUID
    user_id: UUID
    resource_type: str
    resource_id: UUID
    event_data: dict[str, Any]
    request_context: Optional[RequestContext] = None
    integrity: IntegrityInfo
    sequence_number: Optional[int] = None


class CanvasCreatedEventData(BaseModel):
    """Event data for canvas.created events."""
    title: str
    classification: str
    region: str
    tags: list[str]
    owners: list[UUID]
    version_id: UUID
```

### 7.2 Audit Emitter Service

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/services/audit_emitter.py

import hashlib
import hmac
from uuid import UUID, uuid4
from datetime import datetime, timezone
from typing import Any, Optional

from ..models.audit import AuditEvent, IntegrityInfo, RequestContext
from ..repositories.audit_repository import AuditRepository
from ..config import settings


class AuditEmitter:
    """Service for emitting audit events."""
    
    def __init__(self, audit_repo: AuditRepository):
        self.audit_repo = audit_repo
        self._signing_key = settings.AUDIT_SIGNING_KEY.encode()
    
    async def emit(
        self,
        event_type: str,
        tenant_id: UUID,
        user_id: UUID,
        resource_type: str,
        resource_id: UUID,
        event_data: dict[str, Any],
        request_context: Optional[RequestContext] = None,
    ) -> AuditEvent:
        """
        Emit an audit event to the immutable audit store.
        
        Args:
            event_type: Type of event (e.g., "canvas.created")
            tenant_id: Tenant where event occurred
            user_id: User who triggered the event
            resource_type: Type of resource (e.g., "canvas")
            resource_id: ID of affected resource
            event_data: Event-specific data
            request_context: Optional request context
            
        Returns:
            The created AuditEvent
        """
        event_id = uuid4()
        occurred_at = datetime.now(timezone.utc)
        
        # Get previous event hash for chain integrity
        previous_hash = await self._get_previous_hash(tenant_id)
        
        # Generate integrity signature
        signature = self._generate_signature(
            event_id=event_id,
            event_type=event_type,
            occurred_at=occurred_at,
            tenant_id=tenant_id,
            user_id=user_id,
            resource_id=resource_id,
            event_data=event_data,
            previous_hash=previous_hash,
        )
        
        # Anonymize IP address for privacy
        if request_context and request_context.ip_address:
            request_context.ip_address = self._anonymize_ip(request_context.ip_address)
        
        # Create event
        event = AuditEvent(
            id=event_id,
            event_type=event_type,
            occurred_at=occurred_at,
            tenant_id=tenant_id,
            user_id=user_id,
            resource_type=resource_type,
            resource_id=resource_id,
            event_data=event_data,
            request_context=request_context,
            integrity=IntegrityInfo(
                signature=signature,
                previous_hash=previous_hash,
                algorithm="HMAC-SHA256",
            ),
        )
        
        # Persist to audit store
        await self.audit_repo.create(event)
        
        return event
    
    def _generate_signature(
        self,
        event_id: UUID,
        event_type: str,
        occurred_at: datetime,
        tenant_id: UUID,
        user_id: UUID,
        resource_id: UUID,
        event_data: dict,
        previous_hash: Optional[str],
    ) -> str:
        """Generate HMAC-SHA256 signature for the event."""
        import json
        
        # Create deterministic message
        message = json.dumps({
            "event_id": str(event_id),
            "event_type": event_type,
            "occurred_at": occurred_at.isoformat(),
            "tenant_id": str(tenant_id),
            "user_id": str(user_id),
            "resource_id": str(resource_id),
            "event_data": event_data,
            "previous_hash": previous_hash,
        }, sort_keys=True)
        
        # Generate HMAC
        signature = hmac.new(
            self._signing_key,
            message.encode(),
            hashlib.sha256
        ).hexdigest()
        
        return f"HMAC-SHA256:{signature}"
    
    async def _get_previous_hash(self, tenant_id: UUID) -> Optional[str]:
        """Get hash of the previous event in the tenant's audit chain."""
        previous_event = await self.audit_repo.get_latest(tenant_id)
        
        if previous_event is None:
            return None
        
        # Hash of previous event's signature
        return hashlib.sha256(
            previous_event.integrity.signature.encode()
        ).hexdigest()
    
    def _anonymize_ip(self, ip_address: str) -> str:
        """Anonymize IP address for privacy (last octet)."""
        parts = ip_address.split('.')
        if len(parts) == 4:
            parts[-1] = 'x'
            return '.'.join(parts)
        return ip_address
    
    async def verify_integrity(self, event: AuditEvent) -> bool:
        """Verify the integrity signature of an audit event."""
        expected_signature = self._generate_signature(
            event_id=event.id,
            event_type=event.event_type,
            occurred_at=event.occurred_at,
            tenant_id=event.tenant_id,
            user_id=event.user_id,
            resource_id=event.resource_id,
            event_data=event.event_data,
            previous_hash=event.integrity.previous_hash,
        )
        
        return hmac.compare_digest(
            event.integrity.signature,
            expected_signature
        )
```

### 7.3 Integration in Canvas Service

```python
# In canvas_service.py - create_canvas method

async def create_canvas(
    self,
    request: CreateCanvasRequest,
    tenant_id: UUID,
    user_id: UUID,
    region: str,
    request_context: Optional[RequestContext] = None,
) -> CreateCanvasResponse:
    """Create a new canvas with audit logging."""
    
    # ... canvas creation logic ...
    
    async with self.canvas_repo.transaction():
        # Create canvas
        await self.canvas_repo.create(canvas)
        await self.version_repo.create(version)
        await self.canvas_repo.set_head_version(canvas.id, version.id)
        
        # Emit audit event (within transaction for consistency)
        await self.audit_emitter.emit(
            event_type="canvas.created",
            tenant_id=tenant_id,
            user_id=user_id,
            resource_type="canvas",
            resource_id=canvas.id,
            event_data={
                "title": canvas.title,
                "classification": canvas.classification,
                "region": canvas.region,
                "tags": canvas.tags,
                "owners": [str(o) for o in canvas.owners],
                "version_id": str(version.id),
            },
            request_context=request_context,
        )
    
    return CreateCanvasResponse(...)
```

---

## 8. Test Cases

### 8.1 Unit Tests

```python
# packages/canvas/backend/tests/unit/test_audit_emitter.py

import pytest
from uuid import uuid4
from unittest.mock import AsyncMock

from src.services.audit_emitter import AuditEmitter
from src.models.audit import RequestContext


class TestAuditEmitter:
    """Unit tests for AuditEmitter."""
    
    @pytest.fixture
    def emitter(self):
        audit_repo = AsyncMock()
        audit_repo.get_latest.return_value = None
        return AuditEmitter(audit_repo)
    
    @pytest.mark.asyncio
    async def test_emit_creates_event(self, emitter):
        """Test audit event is created with correct fields."""
        event = await emitter.emit(
            event_type="canvas.created",
            tenant_id=uuid4(),
            user_id=uuid4(),
            resource_type="canvas",
            resource_id=uuid4(),
            event_data={"title": "Test Canvas"},
        )
        
        assert event.event_type == "canvas.created"
        assert event.event_data["title"] == "Test Canvas"
        assert event.integrity.signature.startswith("HMAC-SHA256:")
    
    @pytest.mark.asyncio
    async def test_emit_includes_request_context(self, emitter):
        """Test request context is included."""
        context = RequestContext(
            request_id="req-123",
            trace_id="trace-456",
            ip_address="192.168.1.100",
            user_agent="Test Agent",
        )
        
        event = await emitter.emit(
            event_type="canvas.created",
            tenant_id=uuid4(),
            user_id=uuid4(),
            resource_type="canvas",
            resource_id=uuid4(),
            event_data={},
            request_context=context,
        )
        
        assert event.request_context.request_id == "req-123"
        assert event.request_context.ip_address == "192.168.1.x"  # Anonymized
    
    @pytest.mark.asyncio
    async def test_signature_verification(self, emitter):
        """Test signature can be verified."""
        event = await emitter.emit(
            event_type="canvas.created",
            tenant_id=uuid4(),
            user_id=uuid4(),
            resource_type="canvas",
            resource_id=uuid4(),
            event_data={"title": "Test"},
        )
        
        is_valid = await emitter.verify_integrity(event)
        assert is_valid is True
    
    @pytest.mark.asyncio
    async def test_tampered_event_fails_verification(self, emitter):
        """Test tampered events fail verification."""
        event = await emitter.emit(
            event_type="canvas.created",
            tenant_id=uuid4(),
            user_id=uuid4(),
            resource_type="canvas",
            resource_id=uuid4(),
            event_data={"title": "Test"},
        )
        
        # Tamper with event data
        event.event_data["title"] = "Tampered"
        
        is_valid = await emitter.verify_integrity(event)
        assert is_valid is False
    
    @pytest.mark.asyncio
    async def test_ip_anonymization(self, emitter):
        """Test IP address is anonymized."""
        result = emitter._anonymize_ip("192.168.1.100")
        assert result == "192.168.1.x"
```

### 8.2 Integration Tests

```python
# packages/canvas/backend/tests/integration/test_audit_api.py

import pytest
from httpx import AsyncClient


class TestAuditIntegration:
    """Integration tests for audit functionality."""
    
    @pytest.mark.asyncio
    async def test_canvas_creation_emits_audit(
        self, client: AsyncClient, auth_headers: dict, audit_repo
    ):
        """Test canvas creation emits audit event."""
        response = await client.post(
            "/v1/canvases",
            json={
                "title": "Audit Test Canvas",
                "classification": "INTERNAL",
            },
            headers=auth_headers,
        )
        
        assert response.status_code == 201
        canvas_id = response.json()["id"]
        
        # Verify audit event was created
        events = await audit_repo.query(
            resource_id=canvas_id,
            event_type="canvas.created",
        )
        
        assert len(events) == 1
        event = events[0]
        assert event.event_type == "canvas.created"
        assert event.event_data["title"] == "Audit Test Canvas"
        assert event.event_data["classification"] == "INTERNAL"
    
    @pytest.mark.asyncio
    async def test_failed_creation_no_audit(
        self, client: AsyncClient, auth_headers: dict, audit_repo
    ):
        """Test failed creation does not emit audit event."""
        initial_count = await audit_repo.count()
        
        # Invalid request (missing classification)
        response = await client.post(
            "/v1/canvases",
            json={"title": "Test"},
            headers=auth_headers,
        )
        
        assert response.status_code == 400
        
        # No new audit event
        final_count = await audit_repo.count()
        assert final_count == initial_count
    
    @pytest.mark.asyncio
    async def test_audit_query_endpoint(
        self, client: AsyncClient, admin_headers: dict
    ):
        """Test audit query endpoint."""
        response = await client.get(
            "/v1/audit/events",
            params={
                "event_type": "canvas.created",
                "limit": 10,
            },
            headers=admin_headers,
        )
        
        assert response.status_code == 200
        data = response.json()
        assert "events" in data
        assert "pagination" in data
```

---

## 9. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-001 | Required | Canvas creation triggers audit |
| EPIC-007 | Required | Audit infrastructure |

---

## 10. Notes & Considerations

### 10.1 Audit Store Options

| Option | Pros | Cons |
|--------|------|------|
| **PostgreSQL** | Transactional consistency, existing infra | May need partitioning for scale |
| **TimescaleDB** | Time-series optimized | Additional complexity |
| **S3 + Athena** | Infinite scale, cheap | Query latency |
| **OpenSearch** | Fast queries, dashboards | Operational overhead |

**Recommendation**: Start with PostgreSQL with table partitioning, migrate to dedicated audit service if needed.

### 10.2 Retention Policy

- **Hot storage**: Last 90 days (queryable)
- **Warm storage**: 1 year (archived, queryable with delay)
- **Cold storage**: 7+ years (compliance archive)

### 10.3 Performance Considerations

- Audit writes should not slow down canvas operations
- Consider async write with guaranteed delivery (outbox pattern)
- Batch writes for high-volume operations

### 10.4 Privacy (GDPR)

- IP addresses are anonymized
- PII in event_data should be flagged
- Support for data subject access requests (DSAR)

---

## 11. Related Stories

- [STORY-001](./STORY-001-create-canvas.md) - Create canvas triggers this audit
- [STORY-020](./STORY-020-audit-restore-event.md) - Audit for canvas.restored
- [EPIC-007](../epics/EPIC-007-platform-foundation.md) - Platform audit infrastructure

---

*End of Story*

