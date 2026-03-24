# EPIC-001: Canvas Authoring — Document Creation & Management

> **Epic ID**: EPIC-001  
> **Status**: Draft  
> **Priority**: P0 - Critical (MVP)  
> **Owner**: Canvas Core Team  
> **Created**: January 2026  
> **Target Release**: MVP v1.0  
> **Estimated Effort**: 4 Sprints

---

## 1. Executive Summary

This epic covers the foundational authoring capabilities for Canvas — enabling users to create, edit, version, and restore canvas documents. This is the **core value proposition** of the Canvas product and must be rock-solid before any other feature can function.

---

## 2. Background & Context

### 2.1 Problem Statement

Users need a reliable, enterprise-grade document authoring system that:
- Supports structured content (text, code, tables, references)
- Maintains complete version history for compliance and recovery
- Enforces data classification and regional residency from creation
- Provides optimistic concurrency for safe multi-user environments

### 2.2 Business Value

| Value | Description |
|-------|-------------|
| **Core Product** | Without authoring, there is no Canvas product |
| **Compliance** | Version history required for audit trails |
| **Data Governance** | Classification enforcement from day one |
| **User Trust** | Never lose work — complete history preserved |

---

## 3. Goals & Objectives

### 3.1 Primary Goals

1. ✅ Users can create new canvas documents with required metadata
2. ✅ Users can edit canvas content using structured blocks
3. ✅ Users can view complete version history
4. ✅ Users can restore any previous version
5. ✅ All operations are auditable and comply with regional residency

### 3.2 Success Metrics

| Metric | Target |
|--------|--------|
| Canvas creation success rate | > 99.9% |
| Version save latency (P95) | < 500ms |
| Version history retrieval (P95) | < 200ms |
| Restore operation success rate | > 99.99% |
| Zero data loss incidents | 0 |

---

## 4. Scope

### 4.1 In Scope (MVP)

- ✅ Canvas CRUD operations (Create, Read, Update, Delete)
- ✅ Block types: Text/Markdown, Code, Table, Reference
- ✅ Immutable version graph with append-only history
- ✅ Version restore (creates new head, preserves history)
- ✅ Soft delete with tombstone (no destructive erasure)
- ✅ Optimistic concurrency control (If-Match/ETag)
- ✅ Required metadata enforcement (classification, region)
- ✅ Stable block IDs (CRDT-ready)

### 4.2 Out of Scope (Future)

- ❌ Real-time CRDT merge (GA)
- ❌ Binary file attachments (use Reference blocks)
- ❌ Advanced rich text formatting (beyond markdown)
- ❌ Canvas templates

---

## 5. Technical Architecture

### 5.1 System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                        Canvas Web / VSCode                       │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Canvas BFF                               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │ AuthN Gate  │  │ AuthZ Gate  │  │ Residency Validator     │ │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                       Canvas Core Service                        │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Block Manager   │  │ Version Graph   │  │ Restore Manager │ │
│  │                 │  │ Manager         │  │                 │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│  ┌─────────────────┐  ┌─────────────────┐                      │
│  │ Share/Perm Mgr  │  │ Tombstone Mgr   │                      │
│  └─────────────────┘  └─────────────────┘                      │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Data Layer                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │   CanvasDB      │  │   Audit Store   │  │   Cache (Redis) │ │
│  │   (PostgreSQL)  │  │   (WORM)        │  │                 │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Database Schema

#### 5.2.1 Primary Database: PostgreSQL

**Why PostgreSQL?**
- Strong ACID guarantees for document integrity
- JSONB support for flexible block content
- Excellent support for optimistic concurrency (ETags)
- Row-level security for multi-tenant isolation
- Mature ecosystem and operational tooling

#### 5.2.2 Core Tables

```sql
-- ═══════════════════════════════════════════════════════════════
-- CANVAS DOCUMENT TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE canvases (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       UUID NOT NULL,
    title           VARCHAR(500) NOT NULL,
    classification  VARCHAR(50) NOT NULL,  -- 'PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED'
    region          VARCHAR(20) NOT NULL,  -- Immutable after creation
    created_by      UUID NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ,           -- Soft delete tombstone
    head_version_id UUID,                  -- Points to current version
    etag            VARCHAR(64) NOT NULL,  -- For optimistic concurrency
    
    -- Metadata
    tags            TEXT[] DEFAULT '{}',
    owners          UUID[] NOT NULL,
    
    CONSTRAINT fk_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT valid_classification CHECK (classification IN ('PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED'))
);

-- Row-level security for multi-tenant isolation
ALTER TABLE canvases ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON canvases
    USING (tenant_id = current_setting('app.tenant_id')::UUID);

-- ═══════════════════════════════════════════════════════════════
-- VERSION TABLE (Immutable, Append-Only)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE canvas_versions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id       UUID NOT NULL REFERENCES canvases(id),
    parent_id       UUID REFERENCES canvas_versions(id),  -- Forms version graph
    version_number  INTEGER NOT NULL,
    author_id       UUID NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reason          VARCHAR(50),  -- 'edit', 'restore', 'auto-save'
    source_version  UUID,         -- If restored, points to source version
    
    -- Integrity
    content_hash    VARCHAR(64) NOT NULL,
    
    CONSTRAINT unique_version UNIQUE (canvas_id, version_number)
);

-- Index for efficient version history queries
CREATE INDEX idx_versions_canvas_id ON canvas_versions(canvas_id, version_number DESC);

-- ═══════════════════════════════════════════════════════════════
-- BLOCK TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE blocks (
    id              UUID PRIMARY KEY,      -- Stable ID (never changes)
    version_id      UUID NOT NULL REFERENCES canvas_versions(id),
    block_type      VARCHAR(20) NOT NULL,  -- 'text', 'code', 'table', 'reference'
    position        INTEGER NOT NULL,      -- Order within canvas
    content         JSONB NOT NULL,        -- Block-specific content
    metadata        JSONB DEFAULT '{}',    -- Additional metadata
    
    CONSTRAINT valid_block_type CHECK (block_type IN ('text', 'code', 'table', 'reference'))
);

-- Index for efficient block retrieval
CREATE INDEX idx_blocks_version_id ON blocks(version_id, position);

-- ═══════════════════════════════════════════════════════════════
-- BLOCK CONTENT SCHEMAS (stored in JSONB)
-- ═══════════════════════════════════════════════════════════════

-- Text/Markdown block content:
-- {
--   "markdown": "# Heading\n\nParagraph text...",
--   "plain_text": "Heading Paragraph text..."
-- }

-- Code block content:
-- {
--   "code": "def hello():\n    print('world')",
--   "language": "python",
--   "line_numbers": true,
--   "highlight_lines": [1, 3]
-- }

-- Table block content:
-- {
--   "columns": [{"id": "col1", "name": "Name", "type": "text"}],
--   "rows": [{"col1": "Value"}],
--   "schema_version": 1
-- }

-- Reference block content:
-- {
--   "reference_id": "uuid-of-asset",
--   "reference_type": "image|file|link",
--   "display_name": "Screenshot.png"
-- }
```

### 5.3 Caching Strategy

#### 5.3.1 Cache Database: Redis

**Why Redis?**
- Sub-millisecond read latency
- Excellent for session and canvas state caching
- Built-in TTL management
- Cluster support for horizontal scaling

```
Cache Keys:
├── canvas:{tenant_id}:{canvas_id}           → Full canvas document (JSON)
├── canvas:{tenant_id}:{canvas_id}:meta      → Metadata only
├── canvas:{tenant_id}:{canvas_id}:versions  → Version list
└── user:{tenant_id}:{user_id}:recent        → Recent canvases list
```

**Cache Policies:**
| Key Pattern | TTL | Invalidation |
|-------------|-----|--------------|
| Full canvas | 5 min | On any update |
| Metadata | 15 min | On metadata update |
| Version list | 10 min | On new version |
| Recent list | 30 min | On canvas access |

---

## 6. User Stories

### 6.1 Canvas Creation

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-001 | As a user, I want to create a new canvas with a title | 3 | P0 |
| STORY-002 | As a user, I want to add tags when creating a canvas | 2 | P1 |
| STORY-003 | As a system, I must enforce classification on canvas creation | 5 | P0 |
| STORY-004 | As a system, I must enforce region selection on canvas creation | 3 | P0 |
| STORY-005 | As a system, I must generate audit event on canvas.created | 2 | P0 |

### 6.2 Block Editing

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-006 | As a user, I want to add a text/markdown block | 3 | P0 |
| STORY-007 | As a user, I want to add a code block with syntax highlighting | 5 | P0 |
| STORY-008 | As a user, I want to add a table block | 8 | P1 |
| STORY-009 | As a user, I want to add a reference block (links to assets) | 5 | P1 |
| STORY-010 | As a user, I want to reorder blocks via drag-and-drop | 5 | P1 |
| STORY-011 | As a user, I want to delete a block | 2 | P0 |
| STORY-012 | As a system, I must maintain stable block IDs across edits | 5 | P0 |

### 6.3 Version History

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-013 | As a user, I want to view the version history of a canvas | 3 | P0 |
| STORY-014 | As a user, I want to see who made each version | 2 | P0 |
| STORY-015 | As a user, I want to see what changed between versions | 8 | P1 |
| STORY-016 | As a system, I must auto-save versions periodically | 5 | P0 |
| STORY-017 | As a system, I must never delete version history | 2 | P0 |

### 6.4 Version Restore

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-018 | As a user, I want to restore a canvas to a previous version | 5 | P0 |
| STORY-019 | As a system, restore must create a new head version | 3 | P0 |
| STORY-020 | As a system, I must audit canvas.restored events | 2 | P0 |
| STORY-021 | As a user, I want to preview a version before restoring | 5 | P1 |

### 6.5 Concurrency Control

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-022 | As a system, I must use If-Match/ETag for optimistic concurrency | 5 | P0 |
| STORY-023 | As a user, I want to see a conflict error if someone else edited | 3 | P0 |
| STORY-024 | As a user, I want guidance on how to resolve a conflict | 5 | P1 |

---

## 7. API Specifications

### 7.1 Create Canvas

```http
POST /v1/canvases
Content-Type: application/json
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Region: {region}
X-Idempotency-Key: {uuid}

{
  "title": "Q4 Planning Document",
  "tags": ["planning", "2026", "quarterly"],
  "classification": "INTERNAL",
  "owners": ["user-uuid-1", "user-uuid-2"]
}
```

**Response (201 Created):**
```json
{
  "id": "canvas-uuid",
  "title": "Q4 Planning Document",
  "classification": "INTERNAL",
  "region": "us-east-1",
  "created_at": "2026-01-07T10:00:00Z",
  "created_by": "user-uuid",
  "version": {
    "id": "version-uuid",
    "number": 1
  },
  "etag": "abc123def456"
}
```

### 7.2 Update Canvas (Add/Edit Blocks)

```http
PATCH /v1/canvases/{canvas_id}
Content-Type: application/json
Authorization: Bearer {token}
If-Match: "abc123def456"
X-Tenant-ID: {tenant_id}
X-Idempotency-Key: {uuid}

{
  "blocks": [
    {
      "id": "block-uuid-1",
      "type": "text",
      "position": 0,
      "content": {
        "markdown": "# Introduction\n\nThis document outlines..."
      }
    },
    {
      "id": "block-uuid-2",
      "type": "code",
      "position": 1,
      "content": {
        "code": "const config = { ... }",
        "language": "javascript"
      }
    }
  ]
}
```

**Response (200 OK):**
```json
{
  "id": "canvas-uuid",
  "version": {
    "id": "new-version-uuid",
    "number": 2,
    "parent_id": "previous-version-uuid"
  },
  "etag": "new-etag-789"
}
```

**Response (409 Conflict):**
```json
{
  "error": "CONFLICT",
  "message": "Canvas was modified by another user",
  "current_version": {
    "id": "other-version-uuid",
    "number": 3,
    "author": "other-user-uuid"
  },
  "your_base_version": 2,
  "resolution": "Fetch latest version and reapply your changes"
}
```

### 7.3 List Versions

```http
GET /v1/canvases/{canvas_id}/versions?limit=20&offset=0
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response (200 OK):**
```json
{
  "versions": [
    {
      "id": "version-uuid-3",
      "number": 3,
      "author": {
        "id": "user-uuid",
        "name": "John Doe"
      },
      "created_at": "2026-01-07T12:00:00Z",
      "reason": "edit",
      "parent_id": "version-uuid-2"
    },
    {
      "id": "version-uuid-2",
      "number": 2,
      "author": {
        "id": "user-uuid",
        "name": "John Doe"
      },
      "created_at": "2026-01-07T11:30:00Z",
      "reason": "edit",
      "parent_id": "version-uuid-1"
    }
  ],
  "total": 3,
  "has_more": false
}
```

### 7.4 Restore Version

```http
POST /v1/canvases/{canvas_id}:restore
Content-Type: application/json
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Idempotency-Key: {uuid}

{
  "version_id": "version-uuid-1"
}
```

**Response (200 OK):**
```json
{
  "id": "canvas-uuid",
  "version": {
    "id": "new-version-uuid-4",
    "number": 4,
    "reason": "restore",
    "source_version": "version-uuid-1"
  },
  "message": "Canvas restored to version 1. A new version (4) was created."
}
```

---

## 8. Audit Events

All operations emit audit events to the immutable audit store.

| Event | Trigger | Required Fields |
|-------|---------|-----------------|
| `canvas.created` | POST /v1/canvases | canvas_id, title, classification, region, created_by |
| `canvas.updated` | PATCH /v1/canvases/{id} | canvas_id, version_id, author_id, blocks_modified |
| `canvas.restored` | POST /v1/canvases/{id}:restore | canvas_id, source_version, new_version, restored_by |
| `canvas.deleted` | DELETE /v1/canvases/{id} | canvas_id, deleted_by, reason |
| `canvas.shared` | POST /v1/canvases/{id}:share | canvas_id, shared_with, permission_level |

---

## 9. Non-Functional Requirements

### 9.1 Performance

| Metric | Target |
|--------|--------|
| Create canvas latency (P95) | < 300ms |
| Update canvas latency (P95) | < 500ms |
| Read canvas latency (P95) | < 100ms |
| Version list latency (P95) | < 200ms |
| Restore latency (P95) | < 500ms |

### 9.2 Reliability

| Metric | Target |
|--------|--------|
| Availability | 99.9% |
| Data durability | 99.999999999% (11 nines) |
| Zero data loss | Mandatory |
| RPO (Recovery Point Objective) | < 1 minute |
| RTO (Recovery Time Objective) | < 15 minutes |

### 9.3 Security

- ✅ All data encrypted at rest (AES-256)
- ✅ All data encrypted in transit (TLS 1.3)
- ✅ Row-level security for tenant isolation
- ✅ Classification enforced at API layer
- ✅ No raw content in logs/traces

---

## 10. Dependencies

### 10.1 Internal Dependencies

| Dependency | Type | Description |
|------------|------|-------------|
| EPIC-007 | Blocking | Platform Foundation (Auth, Residency, Audit) |
| Canvas BFF | Required | API Gateway for routing and policy |

### 10.2 External Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| PostgreSQL | 15+ | Primary data store |
| Redis | 7+ | Caching layer |
| OpenTelemetry | 1.x | Distributed tracing |

---

## 11. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Version graph grows too large | High | Medium | Implement version pruning policy (keep N versions, archive older) |
| ETag collisions | High | Low | Use SHA-256 hash of version content |
| Block ID conflicts | High | Low | Use UUIDv7 (time-ordered) for new blocks |
| Cache invalidation race conditions | Medium | Medium | Use Redis transactions + version stamps |

---

## 12. Acceptance Criteria

### 12.1 Must Have (MVP)

- [ ] User can create a canvas with title, tags, classification, region
- [ ] User can add/edit/delete text, code, table, reference blocks
- [ ] User can view complete version history
- [ ] User can restore any previous version
- [ ] All operations emit audit events
- [ ] Optimistic concurrency prevents data loss
- [ ] Region residency is enforced

### 12.2 Should Have

- [ ] Version diff visualization
- [ ] Auto-save every 30 seconds
- [ ] Block reordering via drag-and-drop

### 12.3 Could Have

- [ ] Bulk block operations
- [ ] Canvas duplication

---

## 13. Timeline

| Milestone | Target Date | Status |
|-----------|-------------|--------|
| Design Review Complete | Sprint 1, Week 1 | ⏳ |
| Database Schema Finalized | Sprint 1, Week 2 | ⏳ |
| Core CRUD APIs Complete | Sprint 2 | ⏳ |
| Block Manager Complete | Sprint 3 | ⏳ |
| Version History & Restore | Sprint 3 | ⏳ |
| Integration Testing | Sprint 4 | ⏳ |
| MVP Release | Sprint 4, End | ⏳ |

---

## 14. Related Documents

- [PRD - Canvas Backend](../requirements/functional/prd.md)
- [EPIC-002 - Collaboration](./EPIC-002-collaboration.md)
- [EPIC-007 - Platform Foundation](./EPIC-007-platform-foundation.md)

---

*End of Epic*

