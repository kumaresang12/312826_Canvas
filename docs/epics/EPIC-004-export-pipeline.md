# EPIC-004: Export Pipeline — Multi-Format Compliance Export

> **Epic ID**: EPIC-004  
> **Status**: Draft  
> **Priority**: P0 - Critical (MVP)  
> **Owner**: Canvas Export Team  
> **Created**: January 2026  
> **Target Release**: MVP v1.0  
> **Estimated Effort**: 3 Sprints

---

## 1. Executive Summary

This epic delivers an **asynchronous, compliance-first export system** that generates PDF, PNG, DOCX, PPTX, and ZIP bundles from canvas documents. Every export includes mandatory classification banners and watermarks. Exports are delivered via short-lived signed URLs and all downloads are audited.

---

## 2. Background & Context

### 2.1 Problem Statement

Enterprise users need to export canvas content for:
- Sharing with external stakeholders (PDF/DOCX)
- Presentations (PPTX)
- Archival and compliance (ZIP bundles)
- Screenshots and embeds (PNG)

However, exports must:
- Apply classification banners and watermarks
- Stay within regional data residency
- Be fully auditable
- Not block the UI during generation

### 2.2 Business Value

| Value | Description |
|-------|-------------|
| **Productivity** | Share canvas content in standard formats |
| **Compliance** | Automatic classification + watermarks |
| **Security** | In-region export, short-lived URLs |
| **Auditability** | Track who exported what, when |
| **Scalability** | Async processing handles large documents |

---

## 3. Goals & Objectives

### 3.1 Primary Goals

1. ✅ Users can request multi-format exports (PDF, PNG, DOCX, PPTX, ZIP)
2. ✅ Exports include mandatory classification banners
3. ✅ Exports include watermarks on every page
4. ✅ ZIP bundles include manifest with hashes
5. ✅ Secure download via signed URLs (short TTL)
6. ✅ All export requests and downloads are audited
7. ✅ Export generation stays in tenant's region

### 3.2 Success Metrics

| Metric | Target |
|--------|--------|
| Export success rate | > 99% |
| Export generation time (P95) | < 30s |
| Compliance banner accuracy | 100% |
| Watermark coverage | 100% |
| Zero cross-region exports | 0 |
| Audit coverage | 100% |

---

## 4. Scope

### 4.1 In Scope (MVP)

- ✅ Export request API (async queue)
- ✅ Status tracking API
- ✅ Cancel export API
- ✅ PDF export with banners + watermarks
- ✅ PNG export (screenshot)
- ✅ DOCX export with governed templates
- ✅ PPTX export with governed templates
- ✅ ZIP bundle with manifest.json + hashes
- ✅ Signed URL download (5-min TTL)
- ✅ In-region export store (MinIO/S3)
- ✅ Compliance enforcement (banners, watermarks)
- ✅ Audit logging

### 4.2 Out of Scope

- ❌ Video exports
- ❌ Custom templates (future)
- ❌ Bulk export of multiple canvases
- ❌ Scheduled/recurring exports

---

## 5. Technical Architecture

### 5.1 System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                   Canvas Web / VSCode Client                     │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Export Dialog   │  │ Progress UI     │  │ Download Btn    │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Canvas BFF                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Format Validator│  │ Region Validator│  │ Rate Limiter    │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                       Export Service                             │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Job Enqueuer    │  │ Status Tracker  │  │ Cancel Handler  │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                        Job Queue (Redis)                         │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                       Worker Pool                                │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ HTML/PDF        │  │ Office Template │  │ Compliance      │ │
│  │ Renderer        │  │ Renderer        │  │ Stamping        │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│  ┌─────────────────┐  ┌─────────────────┐                      │
│  │ Signed URL      │  │ Export TTL      │                      │
│  │ Issuer          │  │ Sweeper         │                      │
│  └─────────────────┘  └─────────────────┘                      │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Data Layer                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Export Store    │  │ Export DB       │  │ Audit Store     │ │
│  │ (MinIO/S3)      │  │ (PostgreSQL)    │  │ (WORM)          │ │
│  │ [In-Region]     │  │                 │  │                 │  │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Database Schema

#### 5.2.1 Export Jobs Table: PostgreSQL

```sql
-- ═══════════════════════════════════════════════════════════════
-- EXPORT JOBS TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE export_jobs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id       UUID NOT NULL REFERENCES canvases(id),
    canvas_version  INTEGER NOT NULL,       -- Snapshot version for export
    tenant_id       UUID NOT NULL,
    user_id         UUID NOT NULL,
    
    -- Export Details
    format          VARCHAR(10) NOT NULL,   -- 'pdf', 'png', 'docx', 'pptx', 'zip'
    status          VARCHAR(20) NOT NULL,   -- 'queued', 'processing', 'completed', 'failed', 'cancelled'
    
    -- Options
    options         JSONB DEFAULT '{}',     -- Format-specific options
    
    -- Compliance
    classification  VARCHAR(50) NOT NULL,   -- From canvas
    watermark_text  VARCHAR(200),           -- Custom watermark or default
    
    -- Storage
    storage_bucket  VARCHAR(100),
    storage_key     VARCHAR(500),
    file_size_bytes BIGINT,
    content_hash    VARCHAR(64),            -- SHA-256 of output file
    
    -- Timestamps
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    expires_at      TIMESTAMPTZ,            -- When file will be deleted
    
    -- Error Info
    error_code      VARCHAR(50),
    error_message   TEXT,
    retry_count     INTEGER DEFAULT 0,
    
    CONSTRAINT valid_format CHECK (format IN ('pdf', 'png', 'docx', 'pptx', 'zip')),
    CONSTRAINT valid_status CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'cancelled'))
);

-- Indexes for efficient queries
CREATE INDEX idx_export_jobs_canvas ON export_jobs(canvas_id, created_at DESC);
CREATE INDEX idx_export_jobs_tenant ON export_jobs(tenant_id, created_at DESC);
CREATE INDEX idx_export_jobs_status ON export_jobs(status) WHERE status IN ('queued', 'processing');
CREATE INDEX idx_export_jobs_expires ON export_jobs(expires_at) WHERE status = 'completed';

-- ═══════════════════════════════════════════════════════════════
-- EXPORT DOWNLOAD LOGS TABLE (for audit)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE export_downloads (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    export_id       UUID NOT NULL REFERENCES export_jobs(id),
    user_id         UUID NOT NULL,
    tenant_id       UUID NOT NULL,
    downloaded_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    client_ip       INET,
    user_agent      TEXT,
    
    -- Signed URL Info
    url_issued_at   TIMESTAMPTZ NOT NULL,
    url_expires_at  TIMESTAMPTZ NOT NULL
);

-- Index for download audit queries
CREATE INDEX idx_export_downloads_export ON export_downloads(export_id);
CREATE INDEX idx_export_downloads_user ON export_downloads(user_id, downloaded_at DESC);

-- ═══════════════════════════════════════════════════════════════
-- ZIP BUNDLE MANIFEST TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE export_manifests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    export_id       UUID NOT NULL REFERENCES export_jobs(id) UNIQUE,
    
    -- Manifest Content
    manifest_json   JSONB NOT NULL,
    
    -- Included Files
    files           JSONB NOT NULL,         -- Array of { path, hash, size }
    
    -- Applied Policies
    policies        JSONB NOT NULL,         -- Array of policy names applied
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 5.2.2 Redis Queue Structure

```
Job Queue (Redis List):
───────────────────────

Queue: export_queue:{region}

Job Entry:
{
  "job_id": "uuid",
  "canvas_id": "uuid",
  "tenant_id": "uuid",
  "format": "pdf",
  "priority": 1,
  "enqueued_at": "2026-01-07T10:00:00Z"
}

Job State (Redis Hash):
───────────────────────

export_job:{job_id} = {
  "status": "processing",
  "progress": 50,
  "stage": "rendering",
  "worker_id": "worker-1"
}
TTL: 1 hour
```

### 5.3 Export Storage (MinIO/S3)

```
Bucket Structure (Per Region):
──────────────────────────────

s3://canvas-exports-{region}/
├── {tenant_id}/
│   ├── {year}/
│   │   ├── {month}/
│   │   │   ├── {export_id}.pdf
│   │   │   ├── {export_id}.png
│   │   │   ├── {export_id}.docx
│   │   │   ├── {export_id}.pptx
│   │   │   └── {export_id}.zip

Bucket Policies:
├── Server-side encryption (AES-256)
├── No public access
├── Versioning disabled (files are immutable)
├── Lifecycle rule: Delete after 7 days (configurable per tenant)
└── CORS restricted to canvas domains
```

### 5.4 Export Pipeline Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     Export Pipeline Flow                         │
└─────────────────────────────────────────────────────────────────┘

1. REQUEST PHASE
   ┌──────────┐
   │  Client  │─── POST /v1/canvases/{id}:export ───▶ BFF
   └──────────┘
        │
        │ Validate format, region, permissions
        ▼
   ┌──────────────┐
   │ Export Service│─── Create Job Record ───▶ PostgreSQL
   └──────────────┘
        │
        │ Enqueue job
        ▼
   ┌──────────────┐
   │ Redis Queue  │
   └──────────────┘


2. PROCESSING PHASE (Worker)
   ┌──────────────┐
   │ Worker Pool  │◀── Dequeue Job ─── Redis Queue
   └──────────────┘
        │
        │ 2a. Fetch canvas content
        ▼
   ┌──────────────┐
   │ Canvas Core  │─── GET /v1/canvases/{id} ───▶ Get blocks
   └──────────────┘
        │
        │ 2b. Render to intermediate format
        ▼
   ┌───────────────────────────────────────────────────────────┐
   │                    RENDERING PIPELINE                      │
   ├───────────────────────────────────────────────────────────┤
   │  PDF/PNG:                                                 │
   │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐     │
   │  │ Blocks  │→│ HTML/CSS│→│ Chromium│→│ PDF/PNG │     │
   │  │ to HTML │  │ Sanitize│  │ Headless│  │ Output  │     │
   │  └─────────┘  └─────────┘  └─────────┘  └─────────┘     │
   │                                                          │
   │  DOCX/PPTX:                                              │
   │  ┌─────────┐  ┌─────────┐  ┌─────────┐                  │
   │  │ Blocks  │→│ Template│→│ DOCX/   │                  │
   │  │ to JSON │  │ Engine  │  │ PPTX    │                  │
   │  └─────────┘  └─────────┘  └─────────┘                  │
   └───────────────────────────────────────────────────────────┘
        │
        │ 2c. Apply compliance stamping
        ▼
   ┌───────────────────────────────────────────────────────────┐
   │                  COMPLIANCE STAMPING                       │
   ├───────────────────────────────────────────────────────────┤
   │  ┌─────────────────────────────────────────────────────┐ │
   │  │ CLASSIFICATION: INTERNAL                            │ │
   │  │ ═══════════════════════════════════════════════════ │ │
   │  │                                                     │ │
   │  │              [Document Content]                     │ │
   │  │                                                     │ │
   │  │ ═══════════════════════════════════════════════════ │ │
   │  │ Watermark: user@company.com • 2026-01-07 • Canvas  │ │
   │  └─────────────────────────────────────────────────────┘ │
   │                                                          │
   │  Banner: Classification level (top & bottom)            │
   │  Watermark: User email + timestamp (diagonal overlay)   │
   └───────────────────────────────────────────────────────────┘
        │
        │ 2d. Upload to in-region storage
        ▼
   ┌──────────────┐
   │ Export Store │─── PUT file ───▶ MinIO/S3 (in-region)
   └──────────────┘


3. DOWNLOAD PHASE
   ┌──────────┐
   │  Client  │─── GET /v1/exports/{id}/download ───▶ BFF
   └──────────┘
        │
        │ Generate signed URL (5-min TTL)
        ▼
   ┌──────────────┐
   │ Signed URL   │─── Presigned URL ───▶ Client
   │ Issuer       │
   └──────────────┘
        │
        │ Client fetches directly from storage
        ▼
   ┌──────────────┐
   │ Export Store │─── GET file ───▶ Client
   └──────────────┘
        │
        │ Log download for audit
        ▼
   ┌──────────────┐
   │ Audit Store  │
   └──────────────┘
```

### 5.5 Compliance Stamping Details

#### Classification Banner

```
┌───────────────────────────────────────────────────────────────┐
│  CLASSIFICATION: CONFIDENTIAL                                  │
│  Handle according to Confidential Data Handling Policy        │
└───────────────────────────────────────────────────────────────┘

Banner Colors by Classification:
├── PUBLIC:       Green   (#28a745)
├── INTERNAL:     Blue    (#007bff)
├── CONFIDENTIAL: Orange  (#fd7e14)
└── RESTRICTED:   Red     (#dc3545)
```

#### Watermark

```
Watermark Content:
├── User email: "john.doe@company.com"
├── Export timestamp: "2026-01-07T10:30:00Z"
├── Canvas ID (last 8 chars): "a1b2c3d4"
├── Product name: "Canvas"

Watermark Style:
├── Position: Diagonal across page (45°)
├── Opacity: 10%
├── Font: 12pt, light gray
├── Repeat: Every 200px vertically
```

#### ZIP Bundle Manifest

```json
{
  "manifest_version": "1.0",
  "export_id": "export-uuid",
  "canvas_id": "canvas-uuid",
  "canvas_version": 5,
  "exported_at": "2026-01-07T10:30:00Z",
  "exported_by": "user-uuid",
  "classification": "CONFIDENTIAL",
  "files": [
    {
      "path": "canvas.pdf",
      "format": "pdf",
      "size_bytes": 245678,
      "sha256": "abc123..."
    },
    {
      "path": "canvas.docx",
      "format": "docx",
      "size_bytes": 189234,
      "sha256": "def456..."
    }
  ],
  "policies_applied": [
    "classification_banner",
    "watermark",
    "in_region_storage"
  ],
  "compliance": {
    "banner_applied": true,
    "watermark_applied": true,
    "region": "us-east-1"
  }
}
```

---

## 6. User Stories

### 6.1 Export Request

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-062 | As a user, I want to export a canvas as PDF | 5 | P0 |
| STORY-063 | As a user, I want to export a canvas as PNG (screenshot) | 3 | P0 |
| STORY-064 | As a user, I want to export a canvas as DOCX | 8 | P0 |
| STORY-065 | As a user, I want to export a canvas as PPTX | 8 | P1 |
| STORY-066 | As a user, I want to export a canvas as ZIP bundle | 5 | P1 |

### 6.2 Export Status

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-067 | As a user, I want to see export progress while processing | 3 | P0 |
| STORY-068 | As a user, I want to cancel an in-progress export | 2 | P1 |
| STORY-069 | As a user, I want to see my recent exports | 3 | P1 |
| STORY-070 | As a user, I want to be notified when export completes | 3 | P1 |

### 6.3 Download

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-071 | As a user, I want to download a completed export | 3 | P0 |
| STORY-072 | As a system, I must generate short-lived signed URLs | 3 | P0 |
| STORY-073 | As a system, I must log every download for audit | 2 | P0 |

### 6.4 Compliance

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-074 | As a system, I must add classification banners to all exports | 5 | P0 |
| STORY-075 | As a system, I must add watermarks to all export pages | 5 | P0 |
| STORY-076 | As a system, ZIP bundles must include manifest with hashes | 3 | P0 |
| STORY-077 | As a system, exports must be stored in tenant's region | 3 | P0 |

---

## 7. API Specifications

### 7.1 Request Export

```http
POST /v1/canvases/{canvas_id}:export
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Region: {region}
X-Idempotency-Key: {uuid}

{
  "format": "pdf",
  "options": {
    "page_size": "A4",
    "orientation": "portrait",
    "include_metadata": true
  }
}
```

**Response (202 Accepted):**
```json
{
  "export_id": "export-uuid",
  "status": "queued",
  "format": "pdf",
  "canvas_version": 5,
  "estimated_completion_ms": 15000,
  "poll_url": "/v1/exports/export-uuid"
}
```

### 7.2 Get Export Status

```http
GET /v1/exports/{export_id}
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response (200 OK - Processing):**
```json
{
  "export_id": "export-uuid",
  "status": "processing",
  "format": "pdf",
  "progress_percent": 60,
  "stage": "rendering",
  "created_at": "2026-01-07T10:00:00Z"
}
```

**Response (200 OK - Completed):**
```json
{
  "export_id": "export-uuid",
  "status": "completed",
  "format": "pdf",
  "file_size_bytes": 245678,
  "created_at": "2026-01-07T10:00:00Z",
  "completed_at": "2026-01-07T10:00:12Z",
  "expires_at": "2026-01-14T10:00:12Z",
  "download_url": "/v1/exports/export-uuid/download"
}
```

### 7.3 Download Export

```http
GET /v1/exports/{export_id}/download?format=pdf
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response (302 Found):**
```
Location: https://canvas-exports-us-east-1.s3.amazonaws.com/tenant-uuid/2026/01/export-uuid.pdf?X-Amz-Signature=...&X-Amz-Expires=300
```

### 7.4 Cancel Export

```http
POST /v1/exports/{export_id}:cancel
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}

{}
```

**Response (200 OK):**
```json
{
  "export_id": "export-uuid",
  "status": "cancelled",
  "cancelled_at": "2026-01-07T10:00:05Z"
}
```

---

## 8. Audit Events

| Event | Trigger | Required Fields |
|-------|---------|-----------------|
| `export.requested` | POST /v1/canvases/{id}:export | export_id, canvas_id, format, user_id, classification |
| `export.started` | Worker begins processing | export_id, worker_id |
| `export.completed` | Export successfully generated | export_id, file_size, duration_ms, compliance_applied |
| `export.failed` | Export generation failed | export_id, error_code, error_category |
| `export.cancelled` | POST /v1/exports/{id}:cancel | export_id, user_id |
| `export.downloaded` | User downloads export | export_id, user_id, client_ip |
| `export.expired` | File deleted after TTL | export_id, expired_at |

---

## 9. Non-Functional Requirements

### 9.1 Performance

| Metric | Target |
|--------|--------|
| Queue latency (P95) | < 1s |
| PDF generation (10 pages, P95) | < 10s |
| PNG generation (P95) | < 5s |
| DOCX generation (P95) | < 15s |
| Signed URL generation (P95) | < 100ms |

### 9.2 Reliability

| Metric | Target |
|--------|--------|
| Export success rate | > 99% |
| Compliance stamp accuracy | 100% |
| Zero cross-region exports | Mandatory |
| File integrity (hash validation) | 100% |

### 9.3 Scalability

| Metric | Target |
|--------|--------|
| Concurrent exports per tenant | 10 |
| Max file size | 50MB |
| Worker pool auto-scaling | Yes |

---

## 10. Dependencies

### 10.1 Internal Dependencies

| Dependency | Type | Description |
|------------|------|-------------|
| EPIC-001 | Required | Canvas Authoring (content retrieval) |
| EPIC-007 | Required | Platform Foundation (Auth, Audit, Residency) |

### 10.2 External Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| PostgreSQL | 15+ | Export jobs database |
| Redis | 7+ | Job queue |
| MinIO/S3 | - | Export file storage |
| Chromium | Headless | PDF/PNG rendering |
| python-docx | 0.8+ | DOCX generation |
| python-pptx | 0.6+ | PPTX generation |

---

## 11. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Large document rendering timeout | Medium | Medium | Chunked rendering, progress tracking |
| Storage costs grow rapidly | Medium | High | Aggressive TTL, tenant quotas |
| Compliance stamps missing | High | Low | Pre-flight validation, integration tests |
| Cross-region data leakage | High | Low | Region validation at every layer |

---

## 12. Acceptance Criteria

### 12.1 Must Have (MVP)

- [ ] User can request PDF export
- [ ] User can request PNG export
- [ ] User can request DOCX export
- [ ] Classification banners on all exports
- [ ] Watermarks on all export pages
- [ ] Download via signed URL (5-min TTL)
- [ ] All exports/downloads audited
- [ ] Exports stored in tenant's region

### 12.2 Should Have

- [ ] PPTX export
- [ ] ZIP bundle with manifest
- [ ] Export cancellation
- [ ] Progress tracking UI

### 12.3 Could Have

- [ ] Export notification (email/in-app)
- [ ] Custom watermark text

---

## 13. Timeline

| Milestone | Target Date | Status |
|-----------|-------------|--------|
| Export Queue Infrastructure | Sprint 4 | ⏳ |
| PDF/PNG Renderer | Sprint 4 | ⏳ |
| DOCX Renderer | Sprint 5 | ⏳ |
| Compliance Stamping | Sprint 5 | ⏳ |
| Signed URL & Download | Sprint 5 | ⏳ |
| Integration Testing | Sprint 6 | ⏳ |
| MVP Release | Sprint 6 | ⏳ |

---

## 14. Related Documents

- [PRD - Canvas Backend](../requirements/functional/prd.md)
- [EPIC-001 - Canvas Authoring](./EPIC-001-canvas-authoring.md)
- [EPIC-007 - Platform Foundation](./EPIC-007-platform-foundation.md)

---

*End of Epic*

