# EPIC-006: Admin & Ops — Control Plane for Tenant Management

> **Epic ID**: EPIC-006  
> **Status**: Draft  
> **Priority**: P0 - Critical (MVP)  
> **Owner**: Canvas Platform Team  
> **Created**: January 2026  
> **Target Release**: MVP v1.0  
> **Estimated Effort**: 3 Sprints

---

## 1. Executive Summary

This epic delivers the **administrative control plane** for Canvas, enabling tenant administrators to configure policies, monitor usage, manage budgets, retrieve diagnostics, and respond to incidents. This is a **metadata and configuration layer only** — no live document content is accessible.

---

## 2. Background & Context

### 2.1 Problem Statement

Enterprise administrators need to:
- Configure tenant-level policies (region, AI, export)
- Monitor usage and costs across their organization
- Respond to incidents and retrieve diagnostics
- Control security settings (key rotation, cache policies)

### 2.2 Business Value

| Value | Description |
|-------|-------------|
| **Governance** | Centralized policy management |
| **Cost Control** | Usage monitoring and budget enforcement |
| **Security** | Remote key rotation, cache invalidation |
| **Operations** | Diagnostics and incident response |
| **Compliance** | Audit trail visibility |

### 2.3 Admin vs User Scope

| Capability | User | Admin |
|------------|------|-------|
| Create/Edit canvases | ✅ | ❌ (no content access) |
| View usage metrics | Own only | Tenant-wide |
| Configure policies | ❌ | ✅ |
| Access diagnostics | ❌ | ✅ (break-glass) |
| Trigger key rotation | ❌ | ✅ |

---

## 3. Goals & Objectives

### 3.1 Primary Goals

1. ✅ Admins can configure tenant region and residency policies
2. ✅ Admins can set AI model allow/deny lists
3. ✅ Admins can configure token and cost budgets
4. ✅ Admins can monitor aggregated usage metrics
5. ✅ Support engineers can retrieve redacted diagnostics (break-glass)
6. ✅ Admins can trigger cache key rotation
7. ✅ All admin actions are fully audited

### 3.2 Success Metrics

| Metric | Target |
|--------|--------|
| Policy update latency (P95) | < 500ms |
| Usage data freshness | < 5 minutes |
| Diagnostics retrieval (P95) | < 10s |
| Admin audit coverage | 100% |
| Zero content exposure | Mandatory |

---

## 4. Scope

### 4.1 In Scope (MVP)

- ✅ Tenant settings API (GET/PUT)
- ✅ Region pinning configuration
- ✅ AI model allow/deny lists
- ✅ Token and cost budgets
- ✅ Export format allowlists
- ✅ Cache policy version and rotation epoch
- ✅ Usage aggregation API
- ✅ Diagnostics bundle API (redacted)
- ✅ Break-glass access logging
- ✅ Admin action audit trail

### 4.2 Out of Scope

- ❌ User management (external identity provider)
- ❌ Billing integration (separate system)
- ❌ Canvas content access (never)
- ❌ Real-time dashboards (future)

---

## 5. Technical Architecture

### 5.1 System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                     Admin Portal (Web UI)                        │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Tenant Settings │  │ Usage Dashboard │  │ Diagnostics     │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Canvas BFF                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Admin AuthZ     │  │ Break-glass     │  │ Audit Logger    │ │
│  │ (Role Check)    │  │ Access Control  │  │                 │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Admin/Ops Service                            │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Tenant Settings │  │ Usage           │  │ Diagnostics     │ │
│  │ Manager         │  │ Aggregator      │  │ Bundler         │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│  ┌─────────────────┐  ┌─────────────────┐                      │
│  │ Cache Policy    │  │ Break-glass     │                      │
│  │ Manager         │  │ Access Logger   │                      │
│  └─────────────────┘  └─────────────────┘                      │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Data Layer                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Tenant Config   │  │ Usage Metrics   │  │ Audit Store     │ │
│  │ (PostgreSQL)    │  │ (TimescaleDB)   │  │ (WORM)          │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Database Schema

#### 5.2.1 Tenant Configuration: PostgreSQL

```sql
-- ═══════════════════════════════════════════════════════════════
-- TENANTS TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE tenants (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    slug            VARCHAR(100) NOT NULL UNIQUE,
    
    -- Region (Immutable after creation)
    region          VARCHAR(20) NOT NULL,
    
    -- Status
    status          VARCHAR(20) NOT NULL DEFAULT 'active',  -- 'active', 'suspended', 'deleted'
    
    -- Timestamps
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT valid_status CHECK (status IN ('active', 'suspended', 'deleted'))
);

-- ═══════════════════════════════════════════════════════════════
-- TENANT SETTINGS TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE tenant_settings (
    tenant_id           UUID PRIMARY KEY REFERENCES tenants(id),
    
    -- AI Settings
    ai_enabled          BOOLEAN NOT NULL DEFAULT true,
    ai_allowed_models   TEXT[] DEFAULT ARRAY['gpt-4', 'gpt-4-turbo', 'claude-3-sonnet'],
    ai_denied_models    TEXT[] DEFAULT ARRAY[],
    ai_allowed_actions  TEXT[] DEFAULT ARRAY['summarize', 'expand', 'fix_grammar', 'generate_code', 'explain'],
    ai_denied_actions   TEXT[] DEFAULT ARRAY[],
    
    -- AI Budgets
    ai_monthly_token_limit  BIGINT NOT NULL DEFAULT 1000000,
    ai_monthly_cost_limit   DECIMAL(10, 2) NOT NULL DEFAULT 100.00,
    ai_requests_per_minute  INTEGER NOT NULL DEFAULT 60,
    ai_tokens_per_minute    INTEGER NOT NULL DEFAULT 10000,
    
    -- Export Settings
    export_enabled          BOOLEAN NOT NULL DEFAULT true,
    export_allowed_formats  TEXT[] DEFAULT ARRAY['pdf', 'png', 'docx', 'pptx', 'zip'],
    export_max_pages        INTEGER NOT NULL DEFAULT 100,
    export_max_file_size_mb INTEGER NOT NULL DEFAULT 50,
    
    -- Cache Settings (for VSCode)
    cache_policy_version    VARCHAR(20) NOT NULL DEFAULT '1.0.0',
    rotation_epoch          BIGINT NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
    cache_max_size_mb       INTEGER NOT NULL DEFAULT 500,
    cache_max_canvases      INTEGER NOT NULL DEFAULT 50,
    cache_ttl_days          INTEGER NOT NULL DEFAULT 30,
    
    -- Collaboration Settings
    collab_max_concurrent_users INTEGER NOT NULL DEFAULT 50,
    collab_session_timeout_sec  INTEGER NOT NULL DEFAULT 60,
    
    -- General Limits
    max_canvases_per_user   INTEGER NOT NULL DEFAULT 1000,
    max_versions_per_canvas INTEGER NOT NULL DEFAULT 1000,
    max_blocks_per_canvas   INTEGER NOT NULL DEFAULT 500,
    
    -- Timestamps
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by          UUID
);

-- ═══════════════════════════════════════════════════════════════
-- TENANT ADMINS TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE tenant_admins (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       UUID NOT NULL REFERENCES tenants(id),
    user_id         UUID NOT NULL,
    role            VARCHAR(20) NOT NULL,  -- 'owner', 'admin', 'viewer'
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by      UUID NOT NULL,
    
    CONSTRAINT unique_tenant_admin UNIQUE (tenant_id, user_id),
    CONSTRAINT valid_role CHECK (role IN ('owner', 'admin', 'viewer'))
);

CREATE INDEX idx_tenant_admins_user ON tenant_admins(user_id);
```

#### 5.2.2 Usage Metrics: TimescaleDB (PostgreSQL Extension)

```sql
-- ═══════════════════════════════════════════════════════════════
-- USAGE METRICS (Time-series data)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE usage_metrics (
    time            TIMESTAMPTZ NOT NULL,
    tenant_id       UUID NOT NULL,
    metric_type     VARCHAR(50) NOT NULL,
    metric_value    BIGINT NOT NULL,
    
    -- Dimensions
    user_id         UUID,
    canvas_id       UUID,
    action_type     VARCHAR(50),
    format          VARCHAR(20)
);

-- Convert to hypertable (TimescaleDB)
SELECT create_hypertable('usage_metrics', 'time');

-- Retention policy: Keep 90 days of raw data
SELECT add_retention_policy('usage_metrics', INTERVAL '90 days');

-- Continuous aggregates for fast queries
CREATE MATERIALIZED VIEW usage_daily
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 day', time) AS day,
    tenant_id,
    metric_type,
    SUM(metric_value) AS total_value,
    COUNT(*) AS event_count
FROM usage_metrics
GROUP BY day, tenant_id, metric_type
WITH NO DATA;

-- Refresh policy
SELECT add_continuous_aggregate_policy('usage_daily',
    start_offset => INTERVAL '3 days',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour'
);

-- ═══════════════════════════════════════════════════════════════
-- METRIC TYPES
-- ═══════════════════════════════════════════════════════════════
-- 'active_users'         - Count of unique users
-- 'canvases_created'     - New canvases
-- 'canvases_edited'      - Canvas updates
-- 'ai_tokens_used'       - AI token consumption
-- 'ai_cost_cents'        - AI cost in cents
-- 'export_count'         - Exports generated
-- 'export_size_bytes'    - Export file sizes
-- 'collab_sessions'      - Collaboration sessions
-- 'collab_conflicts'     - Conflict occurrences
```

#### 5.2.3 Break-glass Access Log

```sql
-- ═══════════════════════════════════════════════════════════════
-- BREAK-GLASS ACCESS LOG (Support access audit)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE breakglass_access_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Who
    support_user_id UUID NOT NULL,
    support_email   VARCHAR(200) NOT NULL,
    
    -- What
    tenant_id       UUID NOT NULL REFERENCES tenants(id),
    access_type     VARCHAR(50) NOT NULL,  -- 'diagnostics', 'settings_view', 'settings_edit'
    
    -- Why
    ticket_id       VARCHAR(100) NOT NULL,  -- Support ticket reference
    justification   TEXT NOT NULL,
    
    -- When
    accessed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL,
    
    -- Result
    data_accessed   TEXT[],  -- List of data types accessed (no content)
    
    CONSTRAINT valid_access_type CHECK (access_type IN ('diagnostics', 'settings_view', 'settings_edit'))
);

CREATE INDEX idx_breakglass_tenant ON breakglass_access_log(tenant_id, accessed_at DESC);
CREATE INDEX idx_breakglass_support ON breakglass_access_log(support_user_id, accessed_at DESC);
```

### 5.3 Diagnostics Bundle Content

```
┌─────────────────────────────────────────────────────────────────┐
│                 DIAGNOSTICS BUNDLE STRUCTURE                     │
└─────────────────────────────────────────────────────────────────┘

diagnostics_bundle_{tenant_id}_{timestamp}.zip
├── manifest.json           # Bundle metadata
├── config/
│   ├── tenant_settings.json    # Current tenant configuration
│   └── feature_flags.json      # Active feature flags
├── traces/
│   └── recent_traces.json      # Last 24h traces (REDACTED)
│       - trace_id
│       - span_id
│       - operation
│       - duration_ms
│       - status_code
│       - NO content/prompts/responses
├── metrics/
│   ├── usage_summary.json      # Aggregated usage last 7 days
│   └── error_rates.json        # Error rates by endpoint
├── errors/
│   └── recent_errors.json      # Error logs (REDACTED)
│       - timestamp
│       - error_code
│       - error_category
│       - correlation_id
│       - NO stack traces with content
└── audit/
    └── recent_events.json      # Audit events last 7 days
        - event_type
        - timestamp
        - user_id (hashed)
        - action
        - NO content

REDACTION RULES:
├── User IDs → Hashed (SHA-256, salted)
├── Canvas IDs → Hashed
├── Email addresses → First char + *** + @domain
├── IP addresses → Last octet masked (x.x.x.0)
├── All content fields → REMOVED
├── Prompts/Responses → REMOVED
└── PII fields → REMOVED
```

---

## 6. User Stories

### 6.1 Tenant Settings

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-103 | As an admin, I want to view my tenant's current settings | 3 | P0 |
| STORY-104 | As an admin, I want to update AI model allow/deny lists | 3 | P0 |
| STORY-105 | As an admin, I want to set AI token and cost budgets | 3 | P0 |
| STORY-106 | As an admin, I want to configure export format allowlists | 2 | P1 |
| STORY-107 | As an admin, I want to trigger cache key rotation | 3 | P0 |

### 6.2 Usage Monitoring

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-108 | As an admin, I want to see active user count | 3 | P0 |
| STORY-109 | As an admin, I want to see AI token usage and costs | 3 | P0 |
| STORY-110 | As an admin, I want to see export volume by format | 2 | P1 |
| STORY-111 | As an admin, I want to see collaboration metrics | 2 | P1 |
| STORY-112 | As an admin, I want to see usage trends over time | 5 | P2 |

### 6.3 Diagnostics

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-113 | As support, I want to retrieve diagnostics bundle | 5 | P0 |
| STORY-114 | As support, I must provide ticket ID and justification | 2 | P0 |
| STORY-115 | As a system, I must log all break-glass access | 2 | P0 |
| STORY-116 | As a system, I must redact all PII from diagnostics | 5 | P0 |
| STORY-117 | As an admin, I want to see who accessed my tenant data | 3 | P1 |

### 6.4 Incident Response

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-118 | As an admin, I want to suspend a user's access | 3 | P1 |
| STORY-119 | As an admin, I want to force-logout all sessions | 3 | P1 |
| STORY-120 | As an admin, I want to immediately rotate cache keys | 2 | P0 |

---

## 7. API Specifications

### 7.1 Get Tenant Settings

```http
GET /v1/tenants/{tenant_id}/settings
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Admin-Role: admin
```

**Response (200 OK):**
```json
{
  "tenant_id": "tenant-uuid",
  "region": "us-east-1",
  "ai": {
    "enabled": true,
    "allowed_models": ["gpt-4", "gpt-4-turbo", "claude-3-sonnet"],
    "denied_models": [],
    "allowed_actions": ["summarize", "expand", "fix_grammar", "generate_code"],
    "budgets": {
      "monthly_token_limit": 1000000,
      "monthly_tokens_used": 450000,
      "monthly_cost_limit_usd": 100.00,
      "monthly_cost_used_usd": 45.00,
      "requests_per_minute": 60,
      "tokens_per_minute": 10000
    }
  },
  "export": {
    "enabled": true,
    "allowed_formats": ["pdf", "png", "docx", "pptx", "zip"],
    "max_pages": 100,
    "max_file_size_mb": 50
  },
  "cache": {
    "policy_version": "1.0.0",
    "rotation_epoch": 1704713999,
    "max_size_mb": 500,
    "max_canvases": 50,
    "ttl_days": 30
  },
  "collaboration": {
    "max_concurrent_users": 50,
    "session_timeout_sec": 60
  },
  "limits": {
    "max_canvases_per_user": 1000,
    "max_versions_per_canvas": 1000,
    "max_blocks_per_canvas": 500
  },
  "updated_at": "2026-01-07T10:00:00Z"
}
```

### 7.2 Update Tenant Settings

```http
PUT /v1/tenants/{tenant_id}/settings
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Admin-Role: admin

{
  "ai": {
    "allowed_models": ["gpt-4", "claude-3-sonnet"],
    "budgets": {
      "monthly_token_limit": 2000000,
      "monthly_cost_limit_usd": 200.00
    }
  },
  "cache": {
    "rotation_epoch": 1704800399
  }
}
```

**Response (200 OK):**
```json
{
  "message": "Settings updated successfully",
  "changes": [
    "ai.allowed_models",
    "ai.budgets.monthly_token_limit",
    "ai.budgets.monthly_cost_limit_usd",
    "cache.rotation_epoch"
  ],
  "updated_at": "2026-01-07T12:00:00Z"
}
```

### 7.3 Get Usage Metrics

```http
GET /v1/tenants/{tenant_id}/usage?period=30d&metrics=active_users,ai_tokens,export_count
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Admin-Role: admin
```

**Response (200 OK):**
```json
{
  "tenant_id": "tenant-uuid",
  "period": {
    "start": "2025-12-08T00:00:00Z",
    "end": "2026-01-07T23:59:59Z"
  },
  "metrics": {
    "active_users": {
      "total": 145,
      "daily_average": 89,
      "peak": 132
    },
    "ai_tokens": {
      "total": 450000,
      "prompt_tokens": 300000,
      "completion_tokens": 150000,
      "cost_usd": 45.00
    },
    "export_count": {
      "total": 523,
      "by_format": {
        "pdf": 312,
        "docx": 156,
        "png": 45,
        "pptx": 10
      }
    }
  },
  "trends": {
    "daily": [
      { "date": "2026-01-07", "active_users": 95, "ai_tokens": 15000 },
      { "date": "2026-01-06", "active_users": 88, "ai_tokens": 12000 }
    ]
  }
}
```

### 7.4 Get Diagnostics (Break-glass)

```http
GET /v1/support/diagnostics?tenant_id={tenant_id}
Authorization: Bearer {support_token}
X-Support-Ticket: TICKET-12345
X-Justification: "Investigating slow export issue reported by customer"
```

**Response (200 OK):**
```json
{
  "bundle_id": "diag-uuid",
  "tenant_id": "tenant-uuid",
  "generated_at": "2026-01-07T12:00:00Z",
  "download_url": "/v1/support/diagnostics/diag-uuid/download",
  "expires_at": "2026-01-07T13:00:00Z",
  "access_logged": true,
  "redaction_applied": true,
  "contents": [
    "config/tenant_settings.json",
    "traces/recent_traces.json",
    "metrics/usage_summary.json",
    "errors/recent_errors.json"
  ]
}
```

---

## 8. Audit Events

| Event | Trigger | Required Fields |
|-------|---------|-----------------|
| `admin.settings_viewed` | GET /v1/tenants/{id}/settings | tenant_id, admin_user_id |
| `admin.settings_updated` | PUT /v1/tenants/{id}/settings | tenant_id, admin_user_id, changes |
| `admin.key_rotated` | rotation_epoch updated | tenant_id, admin_user_id, old_epoch, new_epoch |
| `admin.usage_viewed` | GET /v1/tenants/{id}/usage | tenant_id, admin_user_id, metrics_requested |
| `support.diagnostics_requested` | GET /v1/support/diagnostics | tenant_id, support_user_id, ticket_id, justification |
| `support.diagnostics_downloaded` | Download bundle | tenant_id, support_user_id, bundle_id |

---

## 9. Non-Functional Requirements

### 9.1 Performance

| Metric | Target |
|--------|--------|
| Settings read (P95) | < 100ms |
| Settings update (P95) | < 500ms |
| Usage query (P95) | < 2s |
| Diagnostics generation (P95) | < 10s |

### 9.2 Security

| Requirement | Implementation |
|-------------|----------------|
| Admin authorization | Role-based (owner, admin, viewer) |
| Break-glass access | Ticket ID + justification required |
| PII redaction | Mandatory in diagnostics |
| No content access | Never expose canvas content |
| Audit trail | All admin actions logged |

---

## 10. Dependencies

### 10.1 Internal Dependencies

| Dependency | Type | Description |
|------------|------|-------------|
| EPIC-007 | Required | Platform Foundation (Auth, Multi-tenancy) |
| EPIC-001 | Data Source | Canvas usage metrics |
| EPIC-003 | Data Source | AI usage metrics |
| EPIC-004 | Data Source | Export usage metrics |

### 10.2 External Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| PostgreSQL | 15+ | Tenant configuration |
| TimescaleDB | 2.x | Usage time-series data |
| Identity Provider | - | Admin authentication |

---

## 11. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Admin privilege escalation | High | Low | Strict role checks, audit logging |
| Diagnostics data leak | High | Low | Strict redaction, no content |
| Support access abuse | High | Low | Ticket requirement, time-bounded access |
| Usage data accuracy | Medium | Medium | Real-time aggregation, reconciliation jobs |

---

## 12. Acceptance Criteria

### 12.1 Must Have (MVP)

- [ ] Admin can view tenant settings
- [ ] Admin can update AI budgets and allowlists
- [ ] Admin can trigger key rotation
- [ ] Admin can view usage metrics
- [ ] Support can retrieve diagnostics (with ticket)
- [ ] All admin actions are audited
- [ ] Diagnostics are fully redacted

### 12.2 Should Have

- [ ] Usage trend charts
- [ ] Break-glass access log visibility for admins

### 12.3 Could Have

- [ ] Real-time usage dashboard
- [ ] Budget alerts/notifications

---

## 13. Timeline

| Milestone | Target Date | Status |
|-----------|-------------|--------|
| Tenant Settings API | Sprint 3 | ⏳ |
| Usage Aggregation | Sprint 4 | ⏳ |
| Diagnostics Bundle | Sprint 5 | ⏳ |
| Break-glass Access | Sprint 5 | ⏳ |
| Admin Portal UI | Sprint 6 | ⏳ |
| Integration Testing | Sprint 6 | ⏳ |

---

## 14. Related Documents

- [PRD - Canvas Backend](../requirements/functional/prd.md)
- [EPIC-007 - Platform Foundation](./EPIC-007-platform-foundation.md)

---

*End of Epic*

