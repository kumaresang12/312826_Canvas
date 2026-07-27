# Guardrails Service — Design Overview

**Status:** Proposal  
**Author:** Yogesh Dutt  
**Date:** 2026-06-15

---

## 1. Problem

Guardrails logic is currently **embedded inside Canvas BFF**. IH and EM have no way to use it. We need it to be a **shared, independently deployable service**.

---

## 2. What It Becomes

A standalone **FastAPI microservice** (Python 3.11/3.12) that any module backend calls over HTTP before processing user input or documents.

```
guardrails-service/
├── api/v1/
│   ├── check.py          ← prompt + document check endpoints
│   └── admin.py          ← config CRUD (admin only)
├── config/
│   └── callers.yaml      ← per-module rule configuration
├── auth/
│   └── api_key.py        ← API key validation middleware
├── state/
│   └── redis.py          ← session violation state
└── guardrails/
    ├── runner.py          ← existing NeMo orchestration logic
    ├── prompt/            ← existing NeMo prompt bundle
    └── doc/               ← existing NeMo doc bundle
```

---

## 3. AI Stack Inside the Service

The Guardrails Service uses **NeMo Guardrails (v0.17)** as its rule engine. NeMo does not apply rules using pattern matching or regex — it runs LLM classifiers.

```
User message / Document
        │
        ▼
  NeMo Guardrails (rule orchestration)
        │
        │  calls LLM for each classifier
        ▼
  LiteLLM Proxy  ──────────────────────► Underlying LLM Model
                                          (e.g. Azure OpenAI GPT-4o,
                                           Bedrock Claude, etc.)
```

| Component | What it is |
|-----------|-----------|
| **NeMo Guardrails 0.17** | Rule engine — defines flows, classifiers, Colang rules |
| **LiteLLM Proxy** | Unified LLM gateway — handles routing, retries, cost tracking |
| **Underlying LLM** | Configured via LiteLLM — can be Azure OpenAI, AWS Bedrock, etc. |

> **Python requirement:** `>=3.11, <3.14` — NeMo Guardrails 0.17+ does not support Python 3.14.

---

## 4. Who Calls the API and From Where

**The API is called only from backends — never from any frontend.**

Each module's **backend** calls the Guardrails Service before processing a request. The frontend only talks to its own backend, exactly as today.

```
Canvas UI (React)
    │  existing calls, no change
    ▼
Canvas BFF (Python backend)  ──[API key]──► Guardrails Service
    │  only proceeds if allowed
    ▼
IH / EM


IH Frontend
    │  existing calls, no change
    ▼
IH Backend  ─────────────────[API key]──► Guardrails Service
    │  only proceeds if allowed
    ▼
LLM Completion


EM Frontend
    │  existing calls, no change
    ▼
EM Backend  ─────────────────[API key]──► Guardrails Service
    │  only proceeds if allowed
    ▼
Document Index
```

**Why never from frontend:**
- API keys would be exposed in browser (public code)
- A user could skip the guardrails call and hit the backend directly
- The backend is the only real enforcement point

---

## 5. How Each Module Backend Uses It

| Module Backend | Calls | When |
|----------------|-------|------|
| Canvas BFF | `check/prompt` + `check/document` | Before forwarding to IH / before indexing in EM |
| IH Backend | `check/prompt` | Before every LLM completion |
| EM Backend | `check/document` | Before indexing any uploaded document |

---

## 6. API & Security — How Auth Is Passed

Every request from a module backend to the Guardrails Service must include an **API key in the request header**. No key = request rejected immediately (HTTP 401).

```
POST /v1/check/prompt
Host: guardrails-service.internal
X-Guardrails-Key: <canvas-api-key>          ← required on every request
Content-Type: application/json

{
  "caller_id": "canvas",
  "session_id": "uuid",
  "chat_id": "uuid",
  "message": "user text here",
  "workflow_context": { ... },
  "conversation_history": [ ... ]
}
```

```
POST /v1/check/document
Host: guardrails-service.internal
X-Guardrails-Key: <em-api-key>              ← each module has its own key
Content-Type: application/json

{
  "caller_id": "em",
  "session_id": "uuid",
  "file_name": "report.pdf",
  "file_content_b64": "...",
  "declared_type": "pdf",
  "workflow_context": { ... }
}
```

```
// Response — always HTTP 200, caller decides what to do
{
  "allowed": false,
  "rule_violated": "prompt_injection",
  "block": true,
  "soft_warning": false,
  "requires_confirmation": false,
  "reason": "Encoded payload detected.",
  "suggested_actions": []
}
```

> The Guardrails Service **never returns 403/409 itself**. It returns a decision object. The calling backend (Canvas BFF / IH / EM) translates that into HTTP errors for its own clients.

### Security Layers

| Layer | Mechanism |
|-------|-----------|
| **Caller auth** | `X-Guardrails-Key` header — one API key per module, issued at deploy, stored in secrets manager |
| **Admin auth** | Separate `X-Admin-Key` header — only for config update endpoints |
| **Network** | Internal cluster only — Guardrails Service has no public ingress, unreachable from internet |
| **Transit** | TLS intra-cluster, mTLS in production |
| **Rate limiting** | Per `caller_id`, configurable RPS ceiling |
| **Audit log** | Every decision logged: `caller_id`, `session_id`, rule, action, latency |

---

## 7. Rule Categories & Per-Caller Configuration

### The Core Principle

```
┌─────────────────────────────────────────────────────┐
│              RULES — defined ONCE, common to all     │
│                                                      │
│  security · safety · compliance · scope · brand      │
│                                                      │
│  Every rule lives here. No module owns a rule.       │
└──────────────────────────┬──────────────────────────┘
                           │
          ┌────────────────┼────────────────┐
          │                │                │
          ▼                ▼                ▼
   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐
   │   canvas    │  │     ih      │  │     em      │
   │             │  │             │  │             │
   │ all 5       │  │ security    │  │ security    │
   │ categories  │  │ safety      │  │ safety      │
   │ ON          │  │ compliance  │  │ only        │
   │             │  │ (3 of 5)    │  │ (2 of 5)    │
   └─────────────┘  └─────────────┘  └─────────────┘
   CONFIGURED       CONFIGURED        CONFIGURED
   in callers.yaml  in callers.yaml   in callers.yaml
```

- **Common** — all rule logic is written and maintained in one place inside the Guardrails Service. Adding a new rule means updating the service once; all modules get it automatically.
- **Configurable per module** — `callers.yaml` controls which categories each module actually enforces. A module cannot trigger a rule from a category it has not enabled.

---

All rules live inside the Guardrails Service. The **`callers.yaml`** file controls what is enforced per module. No code changes needed — just update this file.

```
guardrails-service/
└── config/
    └── callers.yaml     ← one section per module
```

### Rule Categories (shared, defined once)

| Category | What it covers |
|----------|----------------|
| `security` | Injection, malware, phishing, exploit generation, reverse shell, dangerous commands |
| `safety` | Self-harm, hate speech, harassment, PII, adult content |
| `compliance` | Legal / medical / financial advice, regulatory concerns, export control |
| `scope` | Political topics, religious doctrine, recreational topics |
| `brand` | Competitor disparagement, resume fakery, plagiarism |

### `callers.yaml` — What You Configure Per Module

| Field | What it does |
|-------|-------------|
| `prompt_check` | Enable/disable checking of chat messages |
| `doc_check` | Enable/disable checking of uploaded documents |
| `enabled_categories` | Which rule categories to enforce (others silently skipped) |
| `enforce` | `true` = hard block · `false` = shadow mode (log only, no block) |
| `enforced_rules` | Force-enforce individual rules even when `enforce: false` |

```yaml
# guardrails-service/config/callers.yaml

callers:

  canvas:
    prompt_check: true
    doc_check: true
    enabled_categories:
      - security
      - safety
      - compliance
      - scope
      - brand                    # all categories — canvas is the primary product
    enforce: true

  ih:
    prompt_check: true           # IH handles chat completions
    doc_check: false             # IH does not handle file uploads
    enabled_categories:
      - security
      - safety
      - compliance               # scope + brand not relevant for IH
    enforce: true

  em:
    prompt_check: false          # EM does not handle chat
    doc_check: true              # EM indexes documents
    enabled_categories:
      - security
      - safety                   # only core safety checks for EM
    enforce: true
```

> **Hot-reload:** Admin calls `PUT /v1/config/{caller_id}` with `X-Admin-Key` to apply changes live — no service restart needed.

---

## 8. Session State (Violation Tracking)

Currently in-memory inside Canvas BFF. Must move to **Redis** so violations are shared across all module backends for the same user session.

```
Redis key:  guardrails:violations:{session_id}   TTL: 24h
```

Example: user hits 2 violations in IH and 1 in Canvas → 3 total → disengaged across all modules.

---

## 9. Migration Phases

```
Phase 1 — Extract
  Move guardrails/ code into standalone service repo
  Canvas BFF replaces Python import with HTTP call to the new service
  IH and EM: no changes yet

Phase 2 — Connect IH & EM
  IH backend adds check/prompt call before LLM completion
  EM backend adds check/document call before indexing
  Caller configs added for ih and em in callers.yaml

Phase 3 — Harden
  Redis for shared session state
  Per-caller API keys provisioned via secrets manager
  Admin API for live config updates
  Prometheus metrics (latency per caller, rule hit rates)
```

---

## 10. Open Questions

| # | Question | Owner |
|---|----------|-------|
| Q1 | Does IH want soft-warning (AC11 underspecified prompt) surfaced, or only hard blocks? | IH team |
| Q2 | Should EM violations count toward the session disengagement threshold — or only Canvas/IH? | Arch |
| Q3 | Same cluster as Canvas or fully independent deployment? | Infra |
| Q4 | Own LiteLLM proxy or share Canvas BFF's proxy? (shared = lower cost, separate = better isolation) | Infra / Cost |
| Q5 | Who manages live config updates — ops team, or a Canvas admin UI? | Product |
| Q6 | Can external UI frameworks call the service directly, or must they always go through a BFF? | Arch |
