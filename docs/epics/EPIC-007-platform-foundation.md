# EPIC-007: Platform Foundation — Security, Compliance & Infrastructure

> **Epic ID**: EPIC-007  
> **Status**: Draft  
> **Priority**: P0 - Critical (MVP)  
> **Owner**: Canvas Platform Team  
> **Created**: January 2026  
> **Target Release**: MVP v1.0  
> **Estimated Effort**: 5 Sprints (Parallel with other epics)

---

## 1. Executive Summary

This epic establishes the **foundational platform infrastructure** that all other Canvas components depend on. It covers multi-tenant isolation, regional residency enforcement, immutable audit logging, encryption, observability, and operational capabilities. This is not a user-facing feature but the **backbone of compliance, security, and reliability**.

---

## 2. Background & Context

### 2.1 Problem Statement

Enterprise software must meet stringent requirements:
- **Multi-tenancy**: Complete isolation between customers
- **Data Residency**: Data must stay in designated regions
- **Auditability**: Immutable trail of all sensitive operations
- **Security**: Encryption everywhere, no secrets in code
- **Operations**: Measurable SLOs, safe rollbacks, incident response

### 2.2 Business Value

| Value | Description |
|-------|-------------|
| **Compliance** | SOC2, ISO 27001, GDPR readiness |
| **Trust** | Enterprise customers require these guarantees |
| **Security** | Defense in depth, zero-trust architecture |
| **Operations** | Predictable reliability, fast incident response |
| **Cost Control** | Quotas prevent runaway costs |

### 2.3 Non-Functional Posture Summary

| Posture | Description |
|---------|-------------|
| **Multi-tenant Isolation** | AuthZ, storage partitioning, cache keys, quotas, audit separation |
| **Residency First** | Storage + processing + inference + export in tenant region |
| **Auditability** | Immutable event trail for access/share/actions/exports |
| **Operability** | Measurable SLOs, degrade modes, safe rollback |
| **Predictable Cost** | Quotas and budgets for exports and LLM actions |

---

## 3. Goals & Objectives

### 3.1 Primary Goals

1. ✅ Complete multi-tenant isolation at all layers
2. ✅ Regional data residency enforcement (deny cross-region)
3. ✅ Immutable audit log (WORM storage)
4. ✅ Encryption at rest and in transit
5. ✅ Redacted observability (no content in logs/traces)
6. ✅ Defined SLOs with monitoring
7. ✅ Safe deployment with rollback capabilities

### 3.2 Success Metrics

| Metric | Target |
|--------|--------|
| Tenant data isolation breaches | 0 |
| Cross-region data flows | 0 |
| Audit log completeness | 100% |
| Encryption coverage | 100% |
| PII/content leaks in telemetry | 0 |
| SLO attainment | > 99.5% |

---

## 4. Scope

### 4.1 In Scope (MVP)

**Security & Isolation:**
- ✅ Multi-tenant authentication (AuthN)
- ✅ Role-based authorization (AuthZ)
- ✅ Row-level security in databases
- ✅ Tenant-scoped cache keys
- ✅ Per-tenant quotas and budgets

**Residency:**
- ✅ Region pinning at tenant creation
- ✅ Residency validation at BFF ingress
- ✅ In-region storage (database, files, exports)
- ✅ In-region compute (inference, exports)

**Audit:**
- ✅ Immutable audit event store (WORM)
- ✅ Standardized event schema
- ✅ No content in audit logs

**Encryption:**
- ✅ TLS 1.3 for all traffic
- ✅ AES-256 encryption at rest
- ✅ Regional KMS key management
- ✅ Secrets in vault (no hardcoding)

**Observability:**
- ✅ Metrics, traces, logs with redaction
- ✅ No raw content in telemetry
- ✅ Least-privilege access to observability

**Operations:**
- ✅ Defined SLOs and SLIs
- ✅ Health checks and readiness probes
- ✅ Graceful degradation modes
- ✅ Safe rollback procedures
- ✅ Backup and restore testing

### 4.2 Out of Scope

- ❌ Custom compliance certifications (handled separately)
- ❌ Third-party security audits (separate process)
- ❌ Disaster recovery across regions (future)

---

## 5. Technical Architecture

### 5.1 Multi-Tenant Isolation

```
┌─────────────────────────────────────────────────────────────────┐
│                    MULTI-TENANT ISOLATION LAYERS                 │
└─────────────────────────────────────────────────────────────────┘

Layer 1: Network (VPC)
├── Tenant traffic isolated via network policies
├── Internal services not exposed externally
└── BFF is the only ingress point

Layer 2: Authentication (AuthN)
├── JWT tokens with tenant_id claim
├── Token validation at BFF
└── Short-lived tokens (15 min access, 7 day refresh)

Layer 3: Authorization (AuthZ)
├── Role-based permissions (owner, editor, viewer)
├── Resource-level access control
└── Admin roles for tenant management

Layer 4: Database
├── Row-level security (RLS) policies
├── Tenant ID in every table
├── Connection pooling per tenant (future)

Layer 5: Cache
├── Tenant-prefixed cache keys
├── Separate Redis keyspaces (future)
└── No cross-tenant cache pollution

Layer 6: Storage
├── Bucket-per-tenant or prefix isolation
├── IAM policies restrict cross-tenant access
└── Encryption keys per tenant (future)

Layer 7: Compute
├── Tenant context propagated in requests
├── Resource quotas per tenant
└── Noisy neighbor protection
```

### 5.2 System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                     Platform Infrastructure                      │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                         Canvas BFF                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ AuthN Gate      │  │ AuthZ Policy    │  │ Residency       │ │
│  │ (JWT Validate)  │  │ Client          │  │ Validator       │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Rate Limiter    │  │ Telemetry       │  │ Request         │ │
│  │                 │  │ Redactor        │  │ Validator       │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Infrastructure Services                       │
│                                                                  │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Audit Service   │  │ KMS Client      │  │ Secrets         │ │
│  │                 │  │                 │  │ Manager         │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│                                                                  │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Metrics         │  │ Tracing         │  │ Logging         │ │
│  │ (Prometheus)    │  │ (OpenTelemetry) │  │ (Structured)    │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Data Stores                              │
│                                                                  │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ PostgreSQL      │  │ Redis           │  │ MinIO/S3        │ │
│  │ (Primary DB)    │  │ (Cache)         │  │ (Object Store)  │ │
│  │ [Encrypted]     │  │ [Encrypted]     │  │ [Encrypted]     │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│                                                                  │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Milvus          │  │ Audit Store     │  │ Backup Store    │ │
│  │ (Vector DB)     │  │ (WORM)          │  │                 │ │
│  │ [Encrypted]     │  │ [Immutable]     │  │ [Encrypted]     │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 5.3 Database Schema

#### 5.3.1 Audit Event Store (PostgreSQL + WORM)

```sql
-- ═══════════════════════════════════════════════════════════════
-- AUDIT EVENTS TABLE (Append-Only, Immutable)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE audit_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Event Identity
    event_type      VARCHAR(100) NOT NULL,  -- 'canvas.created', 'ai_action.applied', etc.
    event_version   VARCHAR(10) NOT NULL DEFAULT '1.0',
    
    -- Context
    tenant_id       UUID NOT NULL,
    user_id         UUID,                   -- NULL for system events
    region          VARCHAR(20) NOT NULL,
    
    -- Correlation
    trace_id        VARCHAR(64),
    span_id         VARCHAR(32),
    request_id      VARCHAR(64),
    idempotency_key VARCHAR(64),
    
    -- Resource
    resource_type   VARCHAR(50),            -- 'canvas', 'action', 'export', etc.
    resource_id     UUID,
    
    -- Event Data (Metadata only, NO content)
    event_data      JSONB NOT NULL,
    
    -- Timestamps
    occurred_at     TIMESTAMPTZ NOT NULL,
    recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Classification
    classification  VARCHAR(50) NOT NULL DEFAULT 'RESTRICTED',
    
    -- Integrity
    event_hash      VARCHAR(64) NOT NULL,   -- SHA-256 of event data
    prev_hash       VARCHAR(64),            -- Hash chain for tamper detection
    
    CONSTRAINT valid_classification CHECK (classification IN ('PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED'))
);

-- Append-only: Prevent UPDATE and DELETE
CREATE RULE audit_no_update AS ON UPDATE TO audit_events DO INSTEAD NOTHING;
CREATE RULE audit_no_delete AS ON DELETE TO audit_events DO INSTEAD NOTHING;

-- Indexes for efficient queries
CREATE INDEX idx_audit_tenant_time ON audit_events(tenant_id, occurred_at DESC);
CREATE INDEX idx_audit_resource ON audit_events(resource_type, resource_id, occurred_at DESC);
CREATE INDEX idx_audit_event_type ON audit_events(event_type, occurred_at DESC);
CREATE INDEX idx_audit_trace ON audit_events(trace_id);

-- Partition by month for efficient retention and archival
CREATE TABLE audit_events_2026_01 PARTITION OF audit_events
    FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE audit_events_2026_02 PARTITION OF audit_events
    FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
-- ... more partitions

-- ═══════════════════════════════════════════════════════════════
-- AUDIT EVENT TYPES
-- ═══════════════════════════════════════════════════════════════
-- Canvas Events:
--   canvas.created, canvas.updated, canvas.shared, canvas.deleted, canvas.restored
--
-- Collaboration Events:
--   collaboration.session_started, collaboration.session_ended
--   collaboration.conflict_detected, collaboration.conflict_resolved
--
-- AI Action Events:
--   ai_action.requested, ai_action.completed, ai_action.applied
--   ai_action.cancelled, ai_action.failed
--
-- Export Events:
--   export.requested, export.started, export.completed
--   export.failed, export.cancelled, export.downloaded, export.expired
--
-- Admin Events:
--   admin.settings_viewed, admin.settings_updated, admin.key_rotated
--   admin.usage_viewed
--   support.diagnostics_requested, support.diagnostics_downloaded
--
-- Security Events:
--   auth.login, auth.logout, auth.token_refreshed
--   auth.failed_attempt, auth.suspicious_activity
```

#### 5.3.2 Request Headers Schema

```sql
-- ═══════════════════════════════════════════════════════════════
-- REQUIRED HEADERS FOR WRITE OPERATIONS
-- ═══════════════════════════════════════════════════════════════

-- All mutating requests MUST include:
--
-- Header                | Description                    | Validation
-- ---------------------|--------------------------------|------------------
-- Authorization        | Bearer JWT token               | Valid, not expired
-- X-Tenant-ID          | UUID of tenant                 | Must match JWT claim
-- X-Region             | Region code (us-east-1)        | Must match tenant region
-- X-Idempotency-Key    | UUID for idempotency           | Unique per request
-- X-Trace-ID           | Distributed trace ID           | Required for tracing
-- Content-Type         | application/json               | Required for POST/PATCH
-- If-Match             | ETag for OCC (updates only)    | Required for updates

-- Optional headers:
-- X-Client-Version     | Client app version             | For skew shim selection
-- X-Request-ID         | Client-generated request ID    | For correlation
```

### 5.4 Residency Enforcement

```
┌─────────────────────────────────────────────────────────────────┐
│                    RESIDENCY ENFORCEMENT FLOW                    │
└─────────────────────────────────────────────────────────────────┘

                        Request arrives at BFF
                                │
                                ▼
                    ┌───────────────────────┐
                    │ Extract X-Tenant-ID   │
                    │ Extract X-Region      │
                    └───────────────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │ Lookup tenant config  │
                    │ Get tenant.region     │
                    └───────────────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │ X-Region ==           │
                    │ tenant.region?        │
                    └───────────────────────┘
                           │         │
                    Yes ───┘         └─── No
                           │                │
                           ▼                ▼
                    ┌────────────┐   ┌────────────────────────┐
                    │ ALLOW      │   │ DENY (403 Forbidden)   │
                    │            │   │                        │
                    │ Route to   │   │ "Cross-region access   │
                    │ in-region  │   │  denied"               │
                    │ services   │   │                        │
                    └────────────┘   │ Log security event     │
                                     └────────────────────────┘


Residency applies to:
├── Database writes (all data stored in-region)
├── AI inference (LLM calls route to regional endpoints)
├── Export generation (rendered in-region)
├── Export storage (files stored in-region)
├── Cache storage (Redis cluster in-region)
└── Background jobs (processed in-region)
```

### 5.5 Encryption Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    ENCRYPTION ARCHITECTURE                       │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    IN-TRANSIT ENCRYPTION                         │
├─────────────────────────────────────────────────────────────────┤
│  Client ◄──────── TLS 1.3 ─────────► BFF                       │
│  BFF ◄───────── mTLS ──────────────► Internal Services         │
│  Services ◄──── TLS ───────────────► Databases                 │
│  Services ◄──── TLS ───────────────► Redis                     │
│  Services ◄──── TLS ───────────────► MinIO/S3                  │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    AT-REST ENCRYPTION                            │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL:                                                    │
│  ├── Transparent Data Encryption (TDE)                         │
│  ├── Algorithm: AES-256                                        │
│  └── Key: Regional KMS                                         │
│                                                                  │
│  Redis:                                                         │
│  ├── Encryption at rest (Redis Enterprise or encrypted volume) │
│  └── In-memory data protected by TLS in-transit                │
│                                                                  │
│  MinIO/S3:                                                      │
│  ├── Server-side encryption (SSE-KMS)                          │
│  ├── Algorithm: AES-256                                        │
│  └── Key: Regional KMS                                         │
│                                                                  │
│  Milvus:                                                        │
│  ├── Encrypted storage backend (MinIO)                         │
│  └── In-memory vectors protected by network isolation          │
│                                                                  │
│  VSCode Cache:                                                  │
│  ├── SQLCipher (SQLite with AES-256)                          │
│  └── Key derived from user + rotation_epoch                    │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    KEY MANAGEMENT (KMS)                          │
├─────────────────────────────────────────────────────────────────┤
│  Regional KMS:                                                  │
│  ├── One KMS per region (us-east-1, eu-west-1, etc.)          │
│  ├── Keys never leave region                                   │
│  └── Automatic rotation supported                              │
│                                                                  │
│  Key Hierarchy:                                                 │
│  ├── Master Key (KMS) → Data Encryption Keys (DEKs)           │
│  ├── DEKs cached locally, envelope encrypted                   │
│  └── Rotation: New DEK generated, old data re-encrypted        │
│                                                                  │
│  Secrets Management:                                            │
│  ├── HashiCorp Vault or AWS Secrets Manager                    │
│  ├── No secrets in code or environment variables              │
│  └── Dynamic secret generation where possible                  │
└─────────────────────────────────────────────────────────────────┘
```

### 5.6 Observability (Redacted)

```
┌─────────────────────────────────────────────────────────────────┐
│                    OBSERVABILITY STACK                           │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                         METRICS                                  │
├─────────────────────────────────────────────────────────────────┤
│  Collection: Prometheus                                         │
│  Storage: Prometheus/Thanos                                     │
│  Visualization: Grafana                                         │
│                                                                  │
│  Key Metrics:                                                   │
│  ├── Request latency (P50, P95, P99)                           │
│  ├── Request rate (by endpoint, by status)                     │
│  ├── Error rate (4xx, 5xx)                                     │
│  ├── Database query latency                                    │
│  ├── Cache hit/miss rate                                       │
│  ├── Queue depth and processing time                           │
│  ├── Resource utilization (CPU, memory, disk)                  │
│  └── Business metrics (canvases created, exports, etc.)        │
│                                                                  │
│  Labels include: tenant_id (hashed), region, service, endpoint │
│  Labels NEVER include: user_id, content, prompts               │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                         TRACING                                  │
├─────────────────────────────────────────────────────────────────┤
│  Protocol: OpenTelemetry                                        │
│  Backend: Jaeger / Tempo                                        │
│                                                                  │
│  Trace Attributes (ALLOWED):                                    │
│  ├── trace_id, span_id, parent_span_id                         │
│  ├── service_name, operation_name                              │
│  ├── status_code, duration_ms                                  │
│  ├── tenant_id (hashed), region                                │
│  └── resource_type, resource_id (hashed)                       │
│                                                                  │
│  Trace Attributes (FORBIDDEN):                                  │
│  ├── Canvas content                                            │
│  ├── AI prompts or responses                                   │
│  ├── User names or emails                                      │
│  ├── IP addresses (last octet masked)                          │
│  └── Any PII                                                    │
│                                                                  │
│  Sampling: 10% production, 100% errors                         │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                         LOGGING                                  │
├─────────────────────────────────────────────────────────────────┤
│  Format: Structured JSON                                        │
│  Transport: Fluentd → Elasticsearch                            │
│                                                                  │
│  Log Fields (ALLOWED):                                          │
│  ├── timestamp, level, message                                 │
│  ├── service, version, instance_id                             │
│  ├── trace_id, span_id, request_id                             │
│  ├── tenant_id (hashed), region                                │
│  ├── endpoint, method, status_code                             │
│  └── duration_ms, error_code                                   │
│                                                                  │
│  Log Fields (FORBIDDEN - Auto-Redacted):                        │
│  ├── request_body, response_body                               │
│  ├── authorization headers                                     │
│  ├── User content of any kind                                  │
│  └── Any PII                                                    │
│                                                                  │
│  Retention: 30 days hot, 90 days cold, 1 year archive          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. User Stories

### 6.1 Multi-Tenant Isolation

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-121 | As a system, I must validate tenant_id on every request | 3 | P0 |
| STORY-122 | As a system, I must enforce row-level security in databases | 5 | P0 |
| STORY-123 | As a system, I must prefix all cache keys with tenant_id | 2 | P0 |
| STORY-124 | As a system, I must isolate file storage by tenant | 3 | P0 |
| STORY-125 | As a system, I must enforce per-tenant rate limits | 3 | P0 |

### 6.2 Residency

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-126 | As a system, I must validate region on every write request | 3 | P0 |
| STORY-127 | As a system, I must deny cross-region requests | 2 | P0 |
| STORY-128 | As a system, I must route AI inference to in-region endpoints | 3 | P0 |
| STORY-129 | As a system, I must store exports in tenant's region | 2 | P0 |
| STORY-130 | As a system, I must process background jobs in-region | 3 | P0 |

### 6.3 Audit

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-131 | As a system, I must log all canvas CRUD operations | 3 | P0 |
| STORY-132 | As a system, I must log all AI action events | 2 | P0 |
| STORY-133 | As a system, I must log all export events | 2 | P0 |
| STORY-134 | As a system, I must log all admin operations | 2 | P0 |
| STORY-135 | As a system, audit logs must be immutable (WORM) | 5 | P0 |
| STORY-136 | As a system, I must never log content in audit events | 3 | P0 |

### 6.4 Encryption

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-137 | As a system, I must use TLS 1.3 for all external traffic | 3 | P0 |
| STORY-138 | As a system, I must encrypt all databases at rest | 3 | P0 |
| STORY-139 | As a system, I must use regional KMS for key management | 5 | P0 |
| STORY-140 | As a system, I must never store secrets in code | 2 | P0 |

### 6.5 Observability

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-141 | As a system, I must collect metrics for all endpoints | 3 | P0 |
| STORY-142 | As a system, I must enable distributed tracing | 5 | P0 |
| STORY-143 | As a system, I must redact all PII from logs/traces | 5 | P0 |
| STORY-144 | As ops, I want dashboards for key SLIs | 5 | P1 |

### 6.6 Operations

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-145 | As ops, I want health check endpoints | 2 | P0 |
| STORY-146 | As ops, I want readiness probes for deployments | 2 | P0 |
| STORY-147 | As ops, I want safe rollback procedures documented | 3 | P0 |
| STORY-148 | As ops, I want automated backup verification | 5 | P1 |
| STORY-149 | As ops, I want graceful degradation modes | 8 | P1 |

---

## 7. Service Level Objectives (SLOs)

### 7.1 Availability SLOs

| Service | SLO | Measurement |
|---------|-----|-------------|
| Canvas API | 99.9% | Successful requests / Total requests |
| Collaboration WebSocket | 99.5% | Connected time / Total time |
| Export Pipeline | 99.0% | Successful exports / Total exports |
| Admin API | 99.9% | Successful requests / Total requests |

### 7.2 Latency SLOs

| Endpoint Category | P50 | P95 | P99 |
|-------------------|-----|-----|-----|
| Canvas read | 50ms | 100ms | 200ms |
| Canvas write | 100ms | 300ms | 500ms |
| AI action initiate | 100ms | 200ms | 500ms |
| Export request | 100ms | 200ms | 500ms |
| Admin settings | 50ms | 100ms | 200ms |

### 7.3 Error Budget

| SLO | Monthly Error Budget |
|-----|---------------------|
| 99.9% | 43.2 minutes downtime |
| 99.5% | 3.6 hours downtime |
| 99.0% | 7.2 hours downtime |

---

## 8. Backup & Disaster Recovery

### 8.1 Backup Strategy

| Data Store | Frequency | Retention | Tested |
|------------|-----------|-----------|--------|
| PostgreSQL | Daily full, hourly incremental | 30 days | Weekly |
| Redis | Hourly RDB | 7 days | Monthly |
| MinIO/S3 | Cross-region replication | Indefinite | Monthly |
| Audit Store | Daily archive | 7 years | Quarterly |

### 8.2 Recovery Objectives

| Metric | Target |
|--------|--------|
| RPO (Recovery Point Objective) | < 1 hour |
| RTO (Recovery Time Objective) | < 4 hours |
| Backup verification frequency | Weekly |
| DR drill frequency | Quarterly |

---

## 9. Non-Functional Requirements

### 9.1 Security

| Requirement | Implementation |
|-------------|----------------|
| Authentication | JWT (RS256), 15-min access tokens |
| Authorization | RBAC, resource-level permissions |
| Encryption in transit | TLS 1.3, mTLS internal |
| Encryption at rest | AES-256, regional KMS |
| Secrets management | Vault, no hardcoded secrets |
| Vulnerability scanning | Weekly automated scans |

### 9.2 Compliance

| Standard | Status |
|----------|--------|
| SOC2 Type II | Preparing |
| ISO 27001 | Preparing |
| GDPR | Ready |
| CCPA | Ready |

---

## 10. Dependencies

### 10.1 External Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| PostgreSQL | 15+ | Primary database |
| Redis | 7+ | Cache, sessions, queues |
| MinIO | Latest | Object storage |
| Milvus | 2.4+ | Vector database |
| HashiCorp Vault | 1.x | Secrets management |
| Prometheus | 2.x | Metrics |
| OpenTelemetry | 1.x | Tracing |
| Elasticsearch | 8.x | Log aggregation |

---

## 11. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Tenant isolation breach | Critical | Low | Defense in depth, regular audits |
| Cross-region data leak | Critical | Low | Strict validation, network policies |
| Audit log tampering | High | Low | WORM storage, hash chains |
| PII leak in logs | High | Medium | Automated redaction, code review |
| KMS key compromise | Critical | Low | Key rotation, HSM backing |
| Backup corruption | High | Low | Verification tests, multiple copies |

---

## 12. Acceptance Criteria

### 12.1 Must Have (MVP)

- [ ] Multi-tenant isolation at all layers
- [ ] Regional residency enforcement (deny cross-region)
- [ ] Immutable audit log (WORM)
- [ ] TLS 1.3 for all traffic
- [ ] AES-256 encryption at rest
- [ ] No secrets in code
- [ ] Redacted observability (no content in logs/traces)
- [ ] Health checks for all services
- [ ] Documented rollback procedures

### 12.2 Should Have

- [ ] Automated backup verification
- [ ] SLO dashboards
- [ ] Graceful degradation modes

### 12.3 Could Have

- [ ] Per-tenant encryption keys
- [ ] Real-time compliance dashboard

---

## 13. Timeline

| Milestone | Target Date | Status |
|-----------|-------------|--------|
| AuthN/AuthZ infrastructure | Sprint 1 | ⏳ |
| Row-level security | Sprint 1 | ⏳ |
| Residency validation | Sprint 2 | ⏳ |
| Audit event infrastructure | Sprint 2 | ⏳ |
| Encryption setup | Sprint 3 | ⏳ |
| Observability (redacted) | Sprint 3 | ⏳ |
| SLO monitoring | Sprint 4 | ⏳ |
| Backup/DR testing | Sprint 5 | ⏳ |

---

## 14. Related Documents

- [PRD - Canvas Backend](../requirements/functional/prd.md)
- All other epics depend on this foundation

---

*End of Epic*

