# Canvas Backend - Product Requirements Document

> **Version**: 1.0  
> **Status**: Draft  
> **Last Updated**: January 2026

---

## Table of Contents

1. [Overview](#1-overview)
2. [Interface Layer ??? Canvas BFF](#2-interface-layer--canvas-bff-backend-for-frontend)
3. [Core Service ??? Document Engine](#3-core-service--document-engine-canvas-core)
4. [Collaboration Engine ??? Lite Mode](#4-collaboration-engine--lite-mode-mvp)
5. [AI Actions Service](#5-ai-actions-service--diff-only-safe-ai-integration)
6. [Export Subsystem](#6-export-subsystem--async-pipeline)
7. [Admin & Ops Backend](#7-admin--ops-backend--control-plane)
8. [Infrastructure & Security Hooks](#8-infrastructure--security-hooks--horizontal-enforcement-layer)
9. [Architecture Truth Table](#9-architecture-truth-table)
10. [C4 Model Components](#10-c4-model--components)

---

## 1. Overview

This document details the 7 Canvas Backend architectural components, organized by their role, API contracts, and compliance requirements.

---

## 2. Interface Layer ??? Canvas BFF (Backend for Frontend)

### 2.1 Role & Responsibility

The Canvas BFF is the **primary gateway** between all client surfaces (Web + VSCode Desktop) and internal Canvas services. It centralizes cross-cutting concerns:

| Concern | Description |
|---------|-------------|
| **Policy Enforcement** | AuthN/AuthZ, quotas, budgets |
| **Multi-tenancy** | Tenant isolation |
| **Region Residency** | Deny cross-region enforcement |
| **Audit & Tracing** | Trace propagation |
| **Collaboration** | Access controls |
| **Export Governance** | Export policy enforcement |
| **LLM Safety** | LLM-safe action enforcement |
| **Rate Limiting** | Platform rate limiting & abuse protection |
| **Observability** | Redacted observability (no raw content in logs/traces) |

> **Ownership Principle**: Strictly owned by the Canvas squad so internal services remain insulated from client volatility.

---

### 2.2 API Gateway & Request Routing

The BFF is the **unified entry point** and boundary.

#### 2.2.1 Routing Targets

| Target | Purpose |
|--------|---------|
| **Canvas Core** | Document state & persistence |
| **Canvas Collaboration** | Sessions, presence |
| **Canvas Actions** | LLM and deterministic actions |
| **Canvas Export** | Export orchestration & pipelines |
| **Admin/Ops Control Plane** | Tenant config, diagnostics, usage |

#### 2.2.2 Service Boundary Enforcement

- ??? Clients **NEVER** call internal services directly
- ??? Client compatibility logic lives **ONLY** in the BFF
- ??? Internal services stay client-agnostic

---

### 2.3 Version Skew Management ??? "Skew Shims"

Hybrid authoring creates version skew:
- **Web**: Updates continuously
- **VSCode**: Updates via rings ??? may lag

#### Mandatory Policy

| Rule | Requirement |
|------|-------------|
| **Version Support** | BFF **SHALL** support `N = 3` client versions |
| **Shim Functions** | Normalization, backfill, rename, semantic mapping |

---

### 2.4 Client Policy Endpoint (Sprint-1 MVP)

#### API

```
GET /v1/client/policy
```

#### Response Schema

| Field | Description |
|-------|-------------|
| `cache_policy_version` | Cache version identifier |
| `rotation_epoch` | Key rotation epoch for VSCode encrypted local cache |
| `export_formats` | Supported formats (pdf/docx/pptx/png/zip) |
| `export_constraints` | Constraints/limits by format |

---

### 2.5 Unified Auth & Policy Enforcement (Region Pinning)

BFF is the **enforcement point** for Residency-First architecture.

#### 2.5.1 Tenant Region Pinning

- Tenants pinned at creation
- All compute **MUST** occur strictly in-region:
  - Writes
  - Inference
  - Exports
  - Background processing

#### 2.5.2 Required Headers (Write/Mutating Operations)

| Header | Required | Notes |
|--------|----------|-------|
| `idempotency_key` | ??? Always | Required for all writes |
| `tenant_id` | ??? Always | Tenant identifier |
| `region` | ??? Always | Must match tenant region |
| `trace_id` | ??? Always | For distributed tracing |
| `classification` | ??? Create only | Cannot be downgraded on updates |

> **Note**: Classification is required on create. For updates, server reads stored classification and enforces policy (clients cannot "downgrade"/fake it).

#### 2.5.3 Global Residency Gate

- **Deny-by-default** cross-region policy
- Any cross-region attempt **blocked at ingress**

---

### 2.6 Contract Governance (Public API Discipline)

- SemVer for public contracts + explicit deprecation windows
- Breaking changes avoided by skew shims + gradual rollout

---

### 2.7 Platform Controls (SOC2/ISO Compliance)

| Control | Implementation |
|---------|----------------|
| **Rate Limits** | Per tenant + per user + per endpoint |
| **Idempotency** | Required for all mutating endpoints |
| **Request Validation** | Schema validation, size limits |
| **Abuse Protection** | QPS caps, anomaly flags, circuit breakers |
| **Content Privacy** | No raw content logging (metadata only) |

#### Mutating Endpoints Requiring Idempotency

- `create` / `update` / `share` / `export` / `actions` / `apply` / `cancel`

---

## 3. Core Service ??? Document Engine (Canvas Core)

### 3.1 Role & Responsibility

**Canonical source of truth:**
- Owns document object model + block model
- Owns immutable version graph
- Guarantees integrity and consistency

> ?????? **No policy enforcement, skew logic, or client behavior here.**

---

### 3.2 API Contracts (CRUD + Governance)

#### 3.2.1 Create Canvas

```http
POST /v1/canvases
```

**Required Metadata:**

| Field | Required | Notes |
|-------|----------|-------|
| `title` | ??? | Canvas title |
| `tags` | ??? | Categorization tags |
| `owners` | ??? | Owner identifiers |
| `classification` | ??? **MANDATORY** | Data classification |
| `region` | ??? **MANDATORY** | Immutable after creation |

---

#### 3.2.2 Read Canvas

```http
GET /v1/canvases/{id}
```

**Response includes:**
- Current head version
- Ordered blocks
- Metadata
- Version identifiers

---

#### 3.2.3 Update Canvas

```http
PATCH /v1/canvases/{id}
```

**Optimistic Concurrency Required:**

| Requirement | Implementation |
|-------------|----------------|
| Client Header | `If-Match: <ETag>` |
| Mismatch Response | `409 Conflict` with rebase guidance |

---

#### 3.2.4 List Versions

```http
GET /v1/canvases/{id}/versions
```

**Response:** Append-only history list with:
- Version IDs
- Parent references
- Authors
- Timestamps

---

#### 3.2.5 Share Canvas

```http
POST /v1/canvases/{id}:share
```

**Audit Event:** `canvas.shared`

---

#### 3.2.6 Get Permissions

```http
GET /v1/canvases/{id}/permissions
```

---

#### 3.2.7 Restore Canvas

```http
POST /v1/canvases/{id}:restore
```

**Request Body:**
```json
{
  "version_id": "..."
}
```

**Policy:**
- Restore creates a **new head version**
- Does **NOT** delete history

**Audit Event:** `canvas.restored` (or `canvas.updated` with `reason=restore`)

---

#### 3.2.8 Delete Canvas

```http
DELETE /v1/canvases/{id}
```

**Policy:**
- Soft delete/tombstone only
- No destructive erasure without retention/legal hold policy

**Audit Event:** `canvas.deleted`

---

### 3.3 Block Manager

Enforces schema, integrity, and CRDT future compatibility.

#### 3.3.1 Block Types

| Type | Description |
|------|-------------|
| **Text/Markdown** | Rich text content |
| **Code** | Content + language + formatting metadata |
| **Table** | Typed cells + validation |
| **Reference** | Stores **ONLY** `reference_id` (no binary artifacts) |

#### 3.3.2 Block ID Requirements

> **MANDATORY**: Stable block IDs ??? Immutable IDs across edits/reorders/restores

---

### 3.4 Version Graph (Immutable History)

| Principle | Implementation |
|-----------|----------------|
| **Append-only** | Versions are immutable nodes in a graph |
| **No overwrites** | No destructive edits allowed |
| **Restore behavior** | Creates a new head version (copy forward) |

---

## 4. Collaboration Engine ??? Lite Mode (MVP)

### 4.1 Role & Scope

**Sprint 1???7: Safe co-editing only**
- Presence awareness
- Session lifecycle
- Optimistic concurrency + explicit conflicts

> ?????? **CRDT real-time merge deferred to GA.**

---

### 4.2 Session APIs

#### 4.2.1 Register Active Session

```http
POST /v1/canvases/{id}/sessions
```

#### 4.2.2 Presence Stream (WebSocket)

```
WS /v1/canvases/{id}/stream
```

#### 4.2.3 Leave Session (Optional)

```http
DELETE /v1/canvases/{id}/sessions/{sessionId}
```

#### 4.2.4 Session Expiry

- Heartbeat timeout removes presence
- WebSocket disconnect removes presence

---

### 4.3 Conflict Policy (Mandatory)

| Rule | Implementation |
|------|----------------|
| **Write Path** | Writes go through Core update with `If-Match` |
| **Mismatch** | Returns `409 Conflict` |
| **No silent overwrite** | ??? Never allowed |
| **No implicit merge** | ??? Never allowed |

---

### 4.4 Future-Proofing Constraints

- ??? Stable block IDs
- ??? Deterministic block ordering (CRDT-ready)

---

## 5. AI Actions Service ??? Diff-Only (Safe AI Integration)

### 5.1 Role & Responsibility

**Safe airlock to LLMs.**

> ???? **Non-negotiable**: AI **NEVER** mutates state directly. Humans apply diffs.

---

### 5.2 Actions APIs

#### 5.2.1 Initiate Action

```http
POST /v1/canvases/{id}/actions
```

#### 5.2.2 Get Action Status

```http
GET /v1/actions/{actionId}
```

> Read-only fetch/status ??? does **not** imply approval

#### 5.2.3 Apply Action

```http
POST /v1/actions/{actionId}:apply
```

> Explicit commit; **idempotent** + **auditable**

#### 5.2.4 Cancel Action

```http
POST /v1/actions/{actionId}:cancel
```

---

### 5.3 Diff Engine (Shadow Block)

| Feature | Description |
|---------|-------------|
| **Output** | Generates diff preview only |
| **UI Rendering** | Renders suggested changes for HITL approval |

---

### 5.4 Guardrails & Redaction

| Guardrail | Implementation |
|-----------|----------------|
| **Context Minimization** | Send minimal blocks to LLM |
| **Prompt Injection Defense** | Allowlists for prompts |
| **Content Privacy** | No raw content logging **EVER** |
| **Audit Logs** | Store metadata only |

---

### 5.5 Policy Gate & Budget Enforcement

| Control | Description |
|---------|-------------|
| **Model Access** | Per-tenant allow/deny for models and action types |
| **Token Budgets** | Token/QPS budgets per tenant |
| **Noisy-Neighbor Protection** | Prevent resource abuse |
| **Region Pinning** | Inference **MUST** be region-pinned |

---

## 6. Export Subsystem ??? Async Pipeline

### 6.1 Role & Responsibility

Compute-heavy rendering via queue + worker pools; decoupled from sync APIs.

---

### 6.2 Export APIs

#### 6.2.1 Enqueue Export Job

```http
POST /v1/canvases/{id}:export
```

#### 6.2.2 Get Export Status

```http
GET /v1/exports/{id}
```

**States:**

| State | Description |
|-------|-------------|
| `queued` | Job in queue |
| `processing` | Currently rendering |
| `completed` | Successfully completed |
| `failed` | Export failed |
| `cancelled` | Cancelled by user |

#### 6.2.3 Download Export

```http
GET /v1/exports/{exportId}/download?format=pdf|png|docx|pptx|zip
```

> Returns signed URL

#### 6.2.4 Cancel Export

```http
POST /v1/exports/{exportId}:cancel
```

---

### 6.3 Worker Pools

| Format | Implementation |
|--------|----------------|
| **PDF/PNG** | Sanitized HTML/CSS intermediate |
| **DOCX/PPTX** | Governed templates (deterministic output) |

---

### 6.4 Compliance Enforcers (Mandatory)

| Requirement | Description |
|-------------|-------------|
| **Classification Banners** | Required on all exports |
| **Watermarks** | Required on every page |
| **ZIP Bundles** | Must include `manifest.json` + hashes + applied policy list |

---

### 6.5 Secure Delivery & Residency

| Control | Implementation |
|---------|----------------|
| **Signed URLs** | Short TTL (e.g., 5 minutes) |
| **Export Store** | **MUST** be in-region |
| **Cross-Region** | Deny cross-region egress |

---

## 7. Admin & Ops Backend ??? Control Plane

### 7.1 Role & Responsibility

**Control plane only:**
- Configuration
- Metadata
- Aggregated signals

> ?????? **No live document content.**

---

### 7.2 Tenant Settings APIs

#### 7.2.1 Get Tenant Settings

```http
GET /v1/tenants/{tenantId}/settings
```

#### 7.2.2 Update Tenant Settings

```http
PUT /v1/tenants/{tenantId}/settings
```

**Settings Include:**

| Setting | Description |
|---------|-------------|
| `region` | Region pinning (effectively immutable) |
| `llm_allowlist` | LLM allow/deny lists |
| `budgets` | Budgets/quotas |
| `cache_policy_version` | Cache version |
| `rotation_epoch` | Key rotation epoch |
| `export_formats` | Export format allowlists |

---

### 7.3 Diagnostics (Redacted)

```http
GET /v1/support/diagnostics
```

**Bundle MUST include:**
- Config snapshot
- Redacted traces (no PII, no canvas content, no prompts)
- Correlation identifiers (audit event IDs, trace IDs)

#### Support Access Policy

| Requirement | Implementation |
|-------------|----------------|
| **Access Type** | Break-glass access only |
| **Audit** | Fully audited (who/when/why) |
| **Token Lifetime** | Time-bounded access tokens |

---

### 7.4 Usage Aggregator

```http
GET /v1/tenants/{tenantId}/usage
```

**Aggregated metrics only:**
- Active users
- Export volume by format
- LLM spend (token totals)
- Collaboration metrics

---

## 8. Infrastructure & Security Hooks ??? Horizontal Enforcement Layer

### 8.1 Role & Responsibility

**Non-optional, always-on cross-cutting controls:**
- Auditability
- Residency
- Tamper resistance
- Privacy

---

### 8.2 Audit Sink ??? Immutable Event Trail

| Requirement | Implementation |
|-------------|----------------|
| **Classification** | Audit logs classified `Restricted` |
| **Retention** | Long retention |
| **Storage** | WORM / append-only storage |

#### 8.2.1 Minimum Event Schema

| Domain | Events |
|--------|--------|
| **Canvas** | `created` / `updated` / `shared` / `deleted` / `restored` |
| **Actions** | `requested` / `completed` / `applied` / `failed` |
| **Exports** | `requested` / `completed` / `failed` / `downloaded` / `cancelled` |

> ???? **Critical constraint**: No raw prompts/responses/content in audit

---

### 8.3 Residency Enforcer ??? Sovereign Boundary Gate

| Rule | Implementation |
|------|----------------|
| **Default Policy** | Deny-by-default cross-region |
| **Scope** | Storage + compute + inference + export + background jobs |

#### Mandatory Request Contract

| Header | Required |
|--------|----------|
| `idempotency_key` | ??? |
| `tenant_id` | ??? |
| `region` | ??? |
| `trace_id` | ??? |

> Region mismatch ??? **Reject at ingress**

---

### 8.4 Encryption & Key Management (SOC2/ISO Required)

| Requirement | Implementation |
|-------------|----------------|
| **In-Transit** | TLS for all traffic (HTTP + WS) |
| **At-Rest** | Encryption for CanvasDB, ExportStore, Audit store |
| **KMS** | Regional KMS keys; rotation supported |
| **Secrets** | Managed via secure vault (no secrets in code) |
| **Desktop Cache** | Encrypted; rotation controlled via `rotation_epoch` |

---

### 8.5 Observability & Redaction

| Requirement | Implementation |
|-------------|----------------|
| **Default State** | Metrics/traces/logs are **redacted by default** |
| **Content Privacy** | No raw canvas content, prompts, or model outputs |
| **Access Control** | Least-privilege access to observability systems |
| **Retention** | Defined retention policies for logs/traces |

---

### 8.6 Backup / DR / Retention

| Requirement | Implementation |
|-------------|----------------|
| **CanvasDB** | Backups + restore tests |
| **Export Artifacts** | Short TTL, configurable per tenant policy |
| **Audit Logs** | Retained per compliance policy (years), immutable |
| **Deletion** | Tombstone/soft delete unless governed purge exists |

---

## 9. Architecture Truth Table

### Layer ?? Responsibility ?? API ?? Policy

| Layer | Primary Responsibilities | Minimum/Key APIs | Non-Negotiable Policies |
|-------|-------------------------|------------------|------------------------|
| **1. Canvas BFF** | Gateway, routing, AuthN/Z enforcement, tenant isolation, skew shims, residency gate, audit/trace propagation, contract governance, rate limits | `GET /v1/client/policy` | Skew N=3, deny cross-region, rate limits, required headers for writes, idempotency on mutating ops, no direct client???internal svc, SemVer + deprecation, redacted telemetry |
| **2. Canvas Core** | Canonical block model, immutable version graph, CRUD, restore-by-new-head, schema enforcement, share/perm | `POST /v1/canvases`, `GET /v1/canvases/{id}`, `PATCH /v1/canvases/{id}`, `GET /versions`, `POST :share`, `GET /permissions`, `POST :restore`, `DELETE (soft)` | Append-only versions, OCC If-Match + 409, stable block IDs, no blob storage (refs only), auditable sharing, restore creates new head, delete is tombstone |
| **3. Collaboration (Lite)** | Presence + sessions, safe co-editing without merges, explicit conflict signaling | `POST /sessions`, `WS /stream`, `DELETE /sessions/{sid}` (optional) | No silent overwrites, explicit conflicts, heartbeat expiry, stable IDs + deterministic ordering |
| **4. AI Actions** | Diff-only airlock, HITL apply, guardrails, budgets, in-region inference | `POST /actions`, `GET /actions/{id}`, `POST :apply`, `POST :cancel` | Diff-only, apply explicit + idempotent, context minimization, prompt injection allowlists, tenant model/action allow/deny, budgets/QPS, no raw content logging, in-region inference |
| **5. Exports** | Async rendering: queue + workers, compliance stamping, secure egress | `POST :export`, `GET /exports/{id}`, `GET /download?format=`, `POST /exports/{id}:cancel` | Async queue, PDF/PNG via sanitized HTML, DOCX/PPTX templates, banners+watermarks mandatory, ZIP manifest+hashes, signed URL short TTL, in-region export store, deny cross-region egress |
| **6. Admin/Ops** | Tenant settings, cache rotation, quotas/budgets, diagnostics, usage aggregation | `GET/PUT /tenants/{id}/settings`, `GET /support/diagnostics`, `GET /tenants/{id}/usage` | Residency knobs, LLM allow/deny, quotas, cache rotation epoch, diagnostics redacted, usage aggregated only, break-glass support access audited |
| **7. Hooks** | Audit immutability, residency enforcement, encryption/KMS, redacted observability, DR/retention | Internal libs/services + enforced headers | WORM audit, mandatory event schema, no raw prompts/responses, deny cross-region for storage+compute+inference+exports, TLS+at-rest encryption, KMS rotation, redaction everywhere, backup/restore testing |

---

## 10. C4 Model ??? Components

### 10.1 BFF Components

| Component | Responsibility |
|-----------|---------------|
| **Skew Shims** | Version compatibility translation |
| **AuthN Gate** | Authentication enforcement |
| **AuthZ Policy Client** | Authorization policy evaluation |
| **Residency Gate** | Region pinning enforcement |
| **Rate Limiter** | Request throttling |
| **Routing Layer** | Service routing |
| **Telemetry Redactor** | PII/content redaction |

### 10.2 Core Components

| Component | Responsibility |
|-----------|---------------|
| **Block Manager** | Block schema and integrity |
| **Version Graph Manager** | Immutable version history |
| **Restore Manager** | Version restoration |
| **Share/Permissions Manager** | Access control |
| **Tombstone Manager** | Soft delete handling |

### 10.3 Collaboration Components

| Component | Responsibility |
|-----------|---------------|
| **Session Registry** | Active session tracking |
| **Presence Stream** | Real-time presence events |
| **Heartbeat Expirer** | Session timeout handling |

### 10.4 Actions Components

| Component | Responsibility |
|-----------|---------------|
| **Context Selector** | Minimal context extraction |
| **Redaction Layer** | Content redaction |
| **Policy/Budget Gate** | Budget enforcement |
| **Diff Generator** | Change diff creation |
| **Apply Committer** | Diff application |
| **Audit Emitter** | Action auditing |

### 10.5 Exports Components

| Component | Responsibility |
|-----------|---------------|
| **Job Enqueuer** | Export job queuing |
| **Status Tracker** | Job status management |
| **Cancel Handler** | Job cancellation |
| **HTML/PDF Renderer** | PDF/PNG generation |
| **Office Template Renderer** | DOCX/PPTX generation |
| **Compliance Stamping** | Banner/watermark application |
| **Signed URL Issuer** | Secure download URLs |
| **Export TTL Sweeper** | Artifact cleanup |

### 10.6 Admin/Ops Components

| Component | Responsibility |
|-----------|---------------|
| **Tenant Settings** | Configuration management |
| **Cache Policy Manager** | Cache rotation |
| **Diagnostics Bundler** | Support bundle creation |
| **Usage Aggregator** | Metrics aggregation |
| **Break-glass Access Logger** | Emergency access audit |

### 10.7 Hooks Components

| Component | Responsibility |
|-----------|---------------|
| **Audit Event Emitter** | Event emission |
| **WORM Writer** | Immutable storage |
| **Residency Validator** | Region validation |
| **KMS/Secrets Client** | Key management |
| **Telemetry Redaction Library** | Observability redaction |

---

## Appendix A: API Quick Reference

### Canvas Core APIs

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/canvases` | Create canvas |
| `GET` | `/v1/canvases/{id}` | Get canvas |
| `PATCH` | `/v1/canvases/{id}` | Update canvas |
| `DELETE` | `/v1/canvases/{id}` | Delete canvas (soft) |
| `GET` | `/v1/canvases/{id}/versions` | List versions |
| `POST` | `/v1/canvases/{id}:share` | Share canvas |
| `GET` | `/v1/canvases/{id}/permissions` | Get permissions |
| `POST` | `/v1/canvases/{id}:restore` | Restore version |

### Collaboration APIs

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/canvases/{id}/sessions` | Register session |
| `WS` | `/v1/canvases/{id}/stream` | Presence stream |
| `DELETE` | `/v1/canvases/{id}/sessions/{sid}` | Leave session |

### Actions APIs

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/canvases/{id}/actions` | Initiate action |
| `GET` | `/v1/actions/{actionId}` | Get action status |
| `POST` | `/v1/actions/{actionId}:apply` | Apply action |
| `POST` | `/v1/actions/{actionId}:cancel` | Cancel action |

### Export APIs

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/canvases/{id}:export` | Enqueue export |
| `GET` | `/v1/exports/{id}` | Get export status |
| `GET` | `/v1/exports/{id}/download` | Download export |
| `POST` | `/v1/exports/{id}:cancel` | Cancel export |

### Admin APIs

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/client/policy` | Get client policy |
| `GET` | `/v1/tenants/{id}/settings` | Get tenant settings |
| `PUT` | `/v1/tenants/{id}/settings` | Update tenant settings |
| `GET` | `/v1/support/diagnostics` | Get diagnostics |
| `GET` | `/v1/tenants/{id}/usage` | Get usage metrics |

---

*End of Document*
