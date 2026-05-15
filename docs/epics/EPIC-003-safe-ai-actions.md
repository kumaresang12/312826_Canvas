# EPIC-003: Safe AI Actions — Human-in-the-Loop LLM Integration

> **Epic ID**: EPIC-003  
> **Status**: Draft  
> **Priority**: P0 - Critical (MVP)  
> **Owner**: Canvas AI Team  
> **Created**: January 2026  
> **Target Release**: MVP v1.0  
> **Estimated Effort**: 4 Sprints

---

## 1. Executive Summary

This epic delivers a **safe, auditable AI integration** for Canvas. The core principle is **"diff-only"** — AI suggestions are previewed as diffs that users explicitly approve before applying. AI never directly mutates document state. Every AI interaction is logged for compliance and cost tracking.

---

## 2. Background & Context

### 2.1 Problem Statement

Integrating LLMs into enterprise documents creates risks:
- **Data leakage**: Sensitive content sent to external models
- **Uncontrolled mutations**: AI changing documents without approval
- **Prompt injection**: Malicious content manipulating AI behavior
- **Cost overruns**: Uncontrolled token consumption
- **Compliance gaps**: No audit trail of AI interactions

### 2.2 Business Value

| Value | Description |
|-------|-------------|
| **Productivity** | AI assists with writing, coding, analysis |
| **Trust** | Human approval required for all changes |
| **Compliance** | Complete audit trail for AI actions |
| **Cost Control** | Budget enforcement per tenant |
| **Security** | Guardrails prevent prompt injection |

### 2.3 Core Principle: Diff-Only

> 🔒 **Non-negotiable**: AI **NEVER** mutates state directly. Humans apply diffs.

```
User Request → AI Processing → Diff Generated → User Preview → Explicit Apply → Canvas Updated
```

---

## 3. Goals & Objectives

### 3.1 Primary Goals

1. ✅ Users can request AI actions on canvas content
2. ✅ AI generates diff previews (not direct mutations)
3. ✅ Users explicitly approve/reject AI suggestions
4. ✅ All AI interactions are logged for audit
5. ✅ Per-tenant budgets control AI costs
6. ✅ AI inference stays within tenant's region

### 3.2 Success Metrics

| Metric | Target |
|--------|--------|
| AI action success rate | > 95% |
| User approval rate (diff quality) | > 80% |
| Zero uncontrolled mutations | 0 |
| Audit coverage | 100% |
| Budget violation rate | 0% |
| Prompt injection blocked | 100% |

---

## 4. Scope

### 4.1 In Scope (MVP)

- ✅ AI action request/response lifecycle
- ✅ Diff generation (shadow blocks)
- ✅ Human-in-the-loop approval (apply/cancel)
- ✅ Action status tracking
- ✅ Context minimization (send only relevant blocks)
- ✅ Prompt injection defense (allowlists)
- ✅ Per-tenant model allow/deny lists
- ✅ Token budgets and QPS limits
- ✅ Region-pinned inference
- ✅ Audit logging (no raw content)

### 4.2 Out of Scope

- ❌ Custom model fine-tuning
- ❌ Multi-turn conversations (future)
- ❌ AI-generated images (future)
- ❌ Autonomous agents (never for MVP)

---

## 5. Technical Architecture

### 5.1 System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                   Canvas Web / VSCode Client                     │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ AI Action UI    │  │ Diff Preview    │  │ Apply/Cancel    │ │
│  │ Trigger         │  │ Component       │  │ Controls        │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Canvas BFF                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Rate Limiter    │  │ Budget Enforcer │  │ Region Validator│ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     AI Actions Service                           │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Context         │  │ Redaction       │  │ Policy/Budget   │ │
│  │ Selector        │  │ Layer           │  │ Gate            │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Diff Generator  │  │ Apply Committer │  │ Audit Emitter   │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                │
              ┌─────────────────┼─────────────────┐
              ▼                 ▼                 ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐
│   LLM Gateway   │  │   Actions DB    │  │   Audit Store       │
│   (In-Region)   │  │   (PostgreSQL)  │  │   (WORM)            │
└─────────────────┘  └─────────────────┘  └─────────────────────┘
```

### 5.2 Database Schema

#### 5.2.1 Actions Database: PostgreSQL

```sql
-- ═══════════════════════════════════════════════════════════════
-- AI ACTIONS TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE ai_actions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canvas_id       UUID NOT NULL REFERENCES canvases(id),
    tenant_id       UUID NOT NULL,
    user_id         UUID NOT NULL,
    
    -- Action Details
    action_type     VARCHAR(50) NOT NULL,      -- 'summarize', 'expand', 'fix_grammar', 'generate_code', etc.
    status          VARCHAR(20) NOT NULL,      -- 'pending', 'processing', 'completed', 'applied', 'cancelled', 'failed'
    
    -- Context (what was sent to AI)
    context_block_ids   UUID[] NOT NULL,       -- Blocks included in context
    context_token_count INTEGER,               -- Tokens sent
    
    -- Model Info
    model_id        VARCHAR(100) NOT NULL,     -- 'gpt-4', 'claude-3', etc.
    model_region    VARCHAR(20) NOT NULL,      -- Must match tenant region
    
    -- Timestamps
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at    TIMESTAMPTZ,
    applied_at      TIMESTAMPTZ,
    cancelled_at    TIMESTAMPTZ,
    
    -- Cost Tracking
    prompt_tokens   INTEGER,
    completion_tokens INTEGER,
    total_tokens    INTEGER,
    estimated_cost_usd DECIMAL(10, 6),
    
    -- Error Info
    error_code      VARCHAR(50),
    error_message   TEXT,
    
    CONSTRAINT valid_status CHECK (status IN ('pending', 'processing', 'completed', 'applied', 'cancelled', 'failed'))
);

-- Indexes for efficient queries
CREATE INDEX idx_actions_canvas ON ai_actions(canvas_id, created_at DESC);
CREATE INDEX idx_actions_tenant ON ai_actions(tenant_id, created_at DESC);
CREATE INDEX idx_actions_status ON ai_actions(status) WHERE status IN ('pending', 'processing');

-- ═══════════════════════════════════════════════════════════════
-- AI ACTION DIFFS TABLE (Shadow Blocks)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE ai_action_diffs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_id       UUID NOT NULL REFERENCES ai_actions(id) ON DELETE CASCADE,
    
    -- Diff Details
    block_id        UUID NOT NULL,             -- Target block ID
    diff_type       VARCHAR(20) NOT NULL,      -- 'add', 'modify', 'delete'
    
    -- Content (stored temporarily until applied/cancelled)
    original_content    JSONB,                 -- Original block content
    suggested_content   JSONB,                 -- AI-suggested content
    
    -- Rendering
    diff_html       TEXT,                      -- Pre-rendered diff for UI
    
    CONSTRAINT valid_diff_type CHECK (diff_type IN ('add', 'modify', 'delete'))
);

-- Index for efficient diff retrieval
CREATE INDEX idx_diffs_action ON ai_action_diffs(action_id);

-- ═══════════════════════════════════════════════════════════════
-- TENANT AI BUDGETS TABLE
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE tenant_ai_budgets (
    tenant_id           UUID PRIMARY KEY,
    
    -- Monthly Limits
    monthly_token_limit BIGINT NOT NULL DEFAULT 1000000,
    monthly_tokens_used BIGINT NOT NULL DEFAULT 0,
    monthly_cost_limit  DECIMAL(10, 2) NOT NULL DEFAULT 100.00,
    monthly_cost_used   DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    
    -- Rate Limits
    requests_per_minute INTEGER NOT NULL DEFAULT 60,
    tokens_per_minute   INTEGER NOT NULL DEFAULT 10000,
    
    -- Current Period
    period_start        DATE NOT NULL DEFAULT CURRENT_DATE,
    
    -- Model Access
    allowed_models      TEXT[] DEFAULT ARRAY['gpt-4', 'gpt-4-turbo', 'claude-3-sonnet'],
    denied_models       TEXT[] DEFAULT ARRAY[],
    allowed_actions     TEXT[] DEFAULT ARRAY['summarize', 'expand', 'fix_grammar', 'generate_code', 'explain'],
    denied_actions      TEXT[] DEFAULT ARRAY[],
    
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════
-- PROMPT ALLOWLIST TABLE (Injection Defense)
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE prompt_allowlist (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_type     VARCHAR(50) NOT NULL,
    prompt_template TEXT NOT NULL,
    version         INTEGER NOT NULL DEFAULT 1,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by      UUID NOT NULL,
    
    CONSTRAINT unique_action_version UNIQUE (action_type, version)
);
```

#### 5.2.2 Redis Cache (Rate Limiting & State)

```
Rate Limiting Keys:
───────────────────

rate_limit:{tenant_id}:requests = {
  count: 45,
  window_start: timestamp
}
TTL: 60 seconds

rate_limit:{tenant_id}:tokens = {
  count: 8500,
  window_start: timestamp
}
TTL: 60 seconds

Action State (for status polling):
──────────────────────────────────

action_state:{action_id} = {
  status: "processing",
  progress: 50,
  started_at: timestamp
}
TTL: 1 hour
```

### 5.3 Action Lifecycle Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     AI Action Lifecycle                          │
└─────────────────────────────────────────────────────────────────┘

    ┌──────────────┐
    │   PENDING    │  User initiates action
    └──────┬───────┘
           │ Budget check passes
           │ Rate limit OK
           ▼
    ┌──────────────┐
    │  PROCESSING  │  Context sent to LLM (in-region)
    └──────┬───────┘
           │ LLM returns response
           │ Diff generated
           ▼
    ┌──────────────┐
    │  COMPLETED   │  Diff ready for user review
    └──────┬───────┘
           │
     ┌─────┴─────┐
     │           │
     ▼           ▼
┌──────────┐ ┌──────────┐
│ APPLIED  │ │CANCELLED │
│          │ │          │
│ User     │ │ User     │
│ approves │ │ rejects  │
│ diff     │ │ diff     │
└──────────┘ └──────────┘

                    │
    ┌───────────────┤ (At any point before APPLIED/CANCELLED)
    ▼
┌──────────────┐
│   FAILED     │  Error occurred
│              │  - LLM timeout
│              │  - Budget exceeded
│              │  - Rate limited
│              │  - Model unavailable
└──────────────┘
```

### 5.4 Guardrails Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                       GUARDRAILS LAYERS                          │
└─────────────────────────────────────────────────────────────────┘

Layer 1: BFF (Pre-request)
├── AuthN/AuthZ validation
├── Tenant region validation
├── Rate limit check (requests/min)
└── Basic input validation

Layer 2: Actions Service (Pre-LLM)
├── Budget check (tokens & cost)
├── Model allowlist check
├── Action type allowlist check
├── Context minimization
│   └── Only include selected blocks
│   └── Strip unnecessary metadata
├── Prompt injection defense
│   └── Use allowlisted templates only
│   └── Sanitize user content
└── Region-pinned LLM selection

Layer 3: LLM Gateway (During request)
├── Request signing & authentication
├── Timeout enforcement (30s default)
├── Response validation
└── Token counting

Layer 4: Post-LLM Processing
├── Output sanitization
├── Diff generation
├── Cost calculation
└── Audit emission (metadata only)

Layer 5: Apply Phase
├── Version check (OCC)
├── Idempotency enforcement
├── Canvas update via Core APIs
└── Final audit event
```

---

## 6. User Stories

### 6.1 Action Request

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-041 | As a user, I want to select text and request AI to summarize it | 5 | P0 |
| STORY-042 | As a user, I want to request AI to expand a paragraph | 5 | P0 |
| STORY-043 | As a user, I want to request AI to fix grammar/spelling | 3 | P0 |
| STORY-044 | As a user, I want to request AI to generate code from description | 8 | P0 |
| STORY-045 | As a user, I want to request AI to explain complex content | 5 | P1 |

### 6.2 Diff Preview

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-046 | As a user, I want to see AI suggestions as highlighted diffs | 5 | P0 |
| STORY-047 | As a user, I want to see additions in green, deletions in red | 2 | P0 |
| STORY-048 | As a user, I want to compare original vs suggested side-by-side | 5 | P1 |
| STORY-049 | As a user, I want to see the AI action status while processing | 3 | P0 |

### 6.3 Apply/Cancel

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-050 | As a user, I want to explicitly apply AI suggestions | 3 | P0 |
| STORY-051 | As a user, I want to cancel/reject AI suggestions | 2 | P0 |
| STORY-052 | As a user, I want applied changes to create a new version | 3 | P0 |
| STORY-053 | As a user, I want to undo an applied AI action via restore | 2 | P1 |

### 6.4 Budget & Limits

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-054 | As a system, I must enforce per-tenant token budgets | 5 | P0 |
| STORY-055 | As a system, I must enforce rate limits (requests/min) | 3 | P0 |
| STORY-056 | As a user, I want to see remaining AI budget | 3 | P1 |
| STORY-057 | As an admin, I want to set AI budgets for my tenant | 5 | P1 |

### 6.5 Security & Compliance

| ID | Story | Points | Priority |
|----|-------|--------|----------|
| STORY-058 | As a system, I must use allowlisted prompt templates only | 5 | P0 |
| STORY-059 | As a system, I must never log raw prompts or responses | 3 | P0 |
| STORY-060 | As a system, I must run inference in tenant's region | 5 | P0 |
| STORY-061 | As a system, I must audit all AI actions (metadata only) | 3 | P0 |

---

## 7. API Specifications

### 7.1 Initiate Action

```http
POST /v1/canvases/{canvas_id}/actions
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Region: {region}
X-Idempotency-Key: {uuid}

{
  "action_type": "summarize",
  "context": {
    "block_ids": ["block-uuid-1", "block-uuid-2"],
    "selection": {
      "start": { "block_id": "block-uuid-1", "offset": 0 },
      "end": { "block_id": "block-uuid-2", "offset": 150 }
    }
  },
  "options": {
    "tone": "professional",
    "max_length": 200
  }
}
```

**Response (202 Accepted):**
```json
{
  "action_id": "action-uuid",
  "status": "pending",
  "estimated_completion_ms": 5000,
  "poll_url": "/v1/actions/action-uuid"
}
```

**Response (429 Too Many Requests):**
```json
{
  "error": "RATE_LIMITED",
  "message": "Rate limit exceeded",
  "retry_after_ms": 30000,
  "limits": {
    "requests_per_minute": 60,
    "current_requests": 62
  }
}
```

**Response (402 Payment Required):**
```json
{
  "error": "BUDGET_EXCEEDED",
  "message": "Monthly AI budget exceeded",
  "budget": {
    "monthly_limit_tokens": 1000000,
    "used_tokens": 1000234,
    "resets_at": "2026-02-01T00:00:00Z"
  }
}
```

### 7.2 Get Action Status

```http
GET /v1/actions/{action_id}
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response (200 OK - Processing):**
```json
{
  "action_id": "action-uuid",
  "status": "processing",
  "action_type": "summarize",
  "created_at": "2026-01-07T10:00:00Z",
  "progress_percent": 60
}
```

**Response (200 OK - Completed):**
```json
{
  "action_id": "action-uuid",
  "status": "completed",
  "action_type": "summarize",
  "created_at": "2026-01-07T10:00:00Z",
  "completed_at": "2026-01-07T10:00:05Z",
  "diffs": [
    {
      "block_id": "block-uuid-1",
      "diff_type": "modify",
      "preview": {
        "additions": 45,
        "deletions": 120,
        "diff_html": "<span class='del'>Original long text...</span><span class='add'>Summarized text...</span>"
      }
    }
  ],
  "tokens_used": {
    "prompt": 500,
    "completion": 150,
    "total": 650
  }
}
```

### 7.3 Apply Action

```http
POST /v1/actions/{action_id}:apply
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Idempotency-Key: {uuid}
If-Match: "{canvas_etag}"

{}
```

**Response (200 OK):**
```json
{
  "action_id": "action-uuid",
  "status": "applied",
  "applied_at": "2026-01-07T10:01:00Z",
  "canvas_version": {
    "id": "new-version-uuid",
    "number": 5,
    "reason": "ai_action_applied"
  }
}
```

**Response (409 Conflict):**
```json
{
  "error": "CONFLICT",
  "message": "Canvas was modified since action was created",
  "action_base_version": 3,
  "current_version": 4,
  "resolution": "Cancel action and re-request with updated context"
}
```

### 7.4 Cancel Action

```http
POST /v1/actions/{action_id}:cancel
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}

{}
```

**Response (200 OK):**
```json
{
  "action_id": "action-uuid",
  "status": "cancelled",
  "cancelled_at": "2026-01-07T10:01:00Z"
}
```

---

## 8. Supported Action Types (MVP)

| Action Type | Description | Context Required |
|-------------|-------------|------------------|
| `summarize` | Condense selected content | Selected blocks |
| `expand` | Elaborate on selected content | Selected blocks |
| `fix_grammar` | Fix grammar and spelling | Selected blocks |
| `generate_code` | Generate code from description | Selected text block |
| `explain` | Explain complex content simply | Selected blocks |
| `translate` | Translate to specified language | Selected blocks + target language |
| `format` | Improve formatting/structure | Selected blocks |

---

## 9. Audit Events

| Event | Trigger | Required Fields |
|-------|---------|-----------------|
| `ai_action.requested` | POST /v1/canvases/{id}/actions | action_id, action_type, user_id, model_id, context_block_count |
| `ai_action.completed` | LLM returns response | action_id, tokens_used, duration_ms |
| `ai_action.applied` | POST /v1/actions/{id}:apply | action_id, user_id, canvas_version_id, blocks_modified |
| `ai_action.cancelled` | POST /v1/actions/{id}:cancel | action_id, user_id, reason |
| `ai_action.failed` | Error during processing | action_id, error_code, error_category |

> 🔒 **Critical**: No raw prompts, responses, or content in audit logs

---

## 10. Non-Functional Requirements

### 10.1 Performance

| Metric | Target |
|--------|--------|
| Action initiation latency (P95) | < 200ms |
| LLM response time (P95) | < 10s |
| Diff generation latency (P95) | < 500ms |
| Apply latency (P95) | < 500ms |

### 10.2 Reliability

| Metric | Target |
|--------|--------|
| Action success rate | > 95% |
| Zero uncontrolled mutations | Mandatory |
| Idempotent apply | 100% |
| Budget accuracy | 100% |

### 10.3 Security

- ✅ Allowlisted prompt templates only
- ✅ Context minimization (minimal blocks)
- ✅ No raw content in logs/traces
- ✅ In-region inference only
- ✅ Model access controlled per tenant

---

## 11. Dependencies

### 11.1 Internal Dependencies

| Dependency | Type | Description |
|------------|------|-------------|
| EPIC-001 | Required | Canvas Authoring (OCC, versioning) |
| EPIC-007 | Required | Platform Foundation (Auth, Audit, Residency) |

### 11.2 External Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| PostgreSQL | 15+ | Actions database |
| Redis | 7+ | Rate limiting, state cache |
| LLM Gateway | Regional | AI inference (GPT-4, Claude, etc.) |

---

## 12. Risks & Mitigations

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Prompt injection attacks | High | Medium | Strict allowlist templates, input sanitization |
| LLM hallucinations | Medium | High | Human review required, diff preview |
| Cost overruns | High | Medium | Per-tenant budgets, real-time tracking |
| LLM provider outages | Medium | Low | Multi-provider fallback, graceful degradation |
| Token estimation errors | Low | Medium | Conservative estimates, buffer in budgets |

---

## 13. Acceptance Criteria

### 13.1 Must Have (MVP)

- [ ] User can request AI actions (summarize, expand, fix_grammar, generate_code)
- [ ] AI suggestions displayed as diff previews
- [ ] User must explicitly apply or cancel diffs
- [ ] AI never directly mutates canvas state
- [ ] Per-tenant token budgets enforced
- [ ] Rate limiting enforced
- [ ] All actions audited (metadata only)
- [ ] Inference runs in tenant's region

### 13.2 Should Have

- [ ] User can see remaining AI budget
- [ ] Admin can configure AI budgets
- [ ] Side-by-side diff view

### 13.3 Could Have

- [ ] Action history view
- [ ] Partial diff acceptance

---

## 14. Timeline

| Milestone | Target Date | Status |
|-----------|-------------|--------|
| Action Request API | Sprint 3 | ⏳ |
| Diff Generation Engine | Sprint 3 | ⏳ |
| Apply/Cancel Flow | Sprint 4 | ⏳ |
| Budget & Rate Limiting | Sprint 4 | ⏳ |
| Guardrails (Prompt Templates) | Sprint 5 | ⏳ |
| Integration Testing | Sprint 5-6 | ⏳ |
| MVP Release | Sprint 6 | ⏳ |

---

## 15. Related Documents

- [PRD - Canvas Backend](../requirements/functional/prd.md)
- [EPIC-001 - Canvas Authoring](./EPIC-001-canvas-authoring.md)
- [EPIC-007 - Platform Foundation](./EPIC-007-platform-foundation.md)

---

*End of Epic*

