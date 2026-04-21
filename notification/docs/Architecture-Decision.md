<!--
Copyright © 2026 Accenture. All rights reserved.
Created by Chitresh.goyal
-->

# Notifications_lib — Platform Architecture Decision

**Status:** Draft for stakeholder review  
**Author:** Platform team  

---

## 1. Why this document exists

This document answers the platform-level architecture questions for the
**Notifications_lib** project: the move from an embedded `notification/`
folder inside Canvas into a standalone, independently versioned, and
Git-host-agnostic platform library and service.

It is the primary reference for:

- Team members working on the library or service code.
- Product owners deciding how to onboard new products.
- DevOps/SRE teams planning environment rollout and client installations.
- Security/IAM reviewers evaluating tenant isolation.

---

## 2. Stakeholder questions — direct answers

### 2.1 Single notification repo for all environments?

**Source: yes. Runtime: no.**

- One source code repository is recommended (see §5 for repo structure options).
- Each environment (dev, QA, staging, prod, client-hosted) gets its **own
  independent deployment** — separate Kafka, Postgres, Redis.
- No cross-environment data sharing. Each environment is an isolated instance.
- Configuration injected at deploy time via environment variables, Helm values,
  or IaC parameters. Nothing environment-specific committed to source.

### 2.2 How are environment and tenant keys stored?

Two boundaries work together.

**Environment isolation:**

- Separate Kafka cluster (or named topics with env prefix) per environment.
- Separate Postgres database or schema per environment.
- Separate Redis instance or logical DB per environment.

**Tenant isolation (inside an environment):**

- `org_id` / `tenant_id` is a mandatory first-class field in the event
  envelope, all database rows, and all API queries.
- JWT token claims are the authoritative source of `tenant_id` and `user_id`
  at the REST/WebSocket boundary — no client-supplied overrides trusted for
  production requests.
- Storage and query predicates always include tenant key. Cross-tenant reads
  are rejected.

### 2.3 How are notifications streamed?

Event-driven, Kafka-backed pipeline.

1. A product service calls `NotificationPublisher.send()` from Notifications_lib.
2. The library validates the payload, stamps `schema_version`, and publishes to
   a Kafka topic.
3. Kafka provides durable, replayable, backpressure-safe transport decoupled
   from producer availability.
4. The Notification Service consumes, validates, deduplicates (idempotency key),
   applies business rules, and persists to Postgres.
5. Redis caches unread counts for low-latency bell queries and drives WebSocket
   pub/sub fanout across multiple service replicas.
6. UI products poll REST for initial load and receive live push over WebSocket.

Dead-letter queue (DLQ): messages that fail after retries land on the DLQ topic
(`notifications-dlq`). Operations team monitors and replays from there.

### 2.4 What products will use this?

Initial set (from existing platform specs):

| Product | Role |
| --- | --- |
| Canvas | Producer + consumer UI |
| Integration Hub | Producer |
| Enterprise Memory | Producer |
| Tools | Producer |
| Connectors | Producer |

Any future product can onboard by:

1. Adding `reinvention-notifications` as a versioned package dependency.
2. Publishing canonical notification events through `NotificationPublisher`.
3. Honoring schema version and identity (`org_id`, `recipient_user_id`) rules.

### 2.5 Product mindset — easy configuration for client installations

This must be treated as a **platform product**, not a one-off internal tool.

Requirements that follow from this:

- **Configuration-first:** every infrastructure endpoint (Kafka, Postgres,
  Redis, IdP) is injected at install time, never hardcoded.
- **No compile-time environment values** in the library or service image.
- **Backward-compatible schema versioning** so upgrading the service does not
  break existing producers.
- **Published configuration reference** (see §6) so a new client can stand it
  up from documented env vars alone.
- **Clear SLOs, support model, and release policy** maintained alongside code.

### 2.6 Not GHE-dependent — must be Git-host agnostic

**Correct. Distribution must be artifact-based, not git-host-based.**

Actions required:

- Publish `reinvention-notifications` library as a versioned package
  (wheel + sdist) to an internal artifact registry (PyPI-compatible, e.g.
  Artifactory, Nexus, Azure Artifacts, AWS CodeArtifact).
- Publish Notification Service as a versioned OCI image to a container
  registry.
- Consumers install from the package registry (`pip install
  reinvention-notifications==x.y.z`), never from a `git+https://...` URL.
- CI/CD pipelines described in platform-neutral terms (build, test, publish)
  and can run in GitHub Actions, GitLab CI, Azure Pipelines, Bitbucket
  Pipelines, or Jenkins with equivalent steps.
- No `github.com`-specific actions or GHE tokens baked into service images.

---

## 3. Current state (as of April 2026)

| Item | Current |
| --- | --- |
| Library location | `notification/library/` inside Canvas monorepo |
| Backend dependency | Local path: `reinvention-notifications = {path = "../notification/library", develop = true}` |
| Service | `notification/service/` — FastAPI, Kafka consumer, Postgres, Redis, WebSocket |
| Tenant key | `org_id` in ORM and event payload |
| Auth | Keycloak JWT, RS256, tenant extracted from `iss` or `tenant_id` claim |
| Streaming | Kafka (KRaft mode), REST list + PATCH, WebSocket real-time push |
| Packaging | Not yet published to any artifact registry |
| Git dependency | None for the service itself; library consumed via local path only |

**Summary:** Architecture direction is already aligned. Packaging and
platform-operating-model hardening are the remaining work before extraction.

---

## 4. Target architecture

### 4.1 Logical component diagram

![alt text](arc.png)

```mermaid
flowchart LR
  subgraph Producers["Producer Products"]
    C[Canvas]
    IH[Integration Hub]
    EM[Enterprise Memory]
    T[Tools]
    CN[Connectors]
  end

  subgraph Lib["Notifications_lib (SDK)"]
    PUB[NotificationPublisher\nschema + retries + idempotency key]
    CON[NotificationConsumer\ngroup + offset management]
  end

  subgraph Transport["Event Transport"]
    K[(Kafka\nnot ifications topic)]
    DLQ[(Kafka DLQ\nnot ifications-dlq)]
  end

  subgraph Service["Notification Service"]
    CONS[Kafka Consumer Worker\nconsume + dedupe + persist]
    REST[REST API\nlist + read + mark]
    WS[WebSocket\nreal-time push]
    SVC[Service Layer\nbusiness rules + policy]
  end

  subgraph Storage["Storage"]
    PG[(PostgreSQL\nsource of truth)]
    RD[(Redis\ncache + fanout)]
  end

  subgraph UIs["Consumer UIs"]
    U1[Canvas Web]
    U2[Other Product UIs]
  end

  C --> PUB
  IH --> PUB
  EM --> PUB
  T --> PUB
  CN --> PUB

  PUB --> K
  PUB -.->|retry exhausted| DLQ

  K --> CONS
  CONS --> SVC
  SVC --> PG
  SVC --> RD

  REST --> SVC
  WS --> RD

  U1 --> REST
  U2 --> REST
  U1 --> WS
  U2 --> WS
```

### 4.2 Environment and tenant isolation diagram

```mermaid
flowchart TB
  subgraph DEV["Environment: dev"]
    K1[(Kafka-dev)]
    P1[(Postgres-dev)]
    R1[(Redis-dev)]
  end

  subgraph STAGE["Environment: staging"]
    K2[(Kafka-staging)]
    P2[(Postgres-staging)]
    R2[(Redis-staging)]
  end

  subgraph PROD["Environment: prod"]
    K3[(Kafka-prod)]
    P3[(Postgres-prod)]
    R3[(Redis-prod)]
  end

  subgraph TenantIsolation["Inside each environment — tenant isolation"]
    EV["Event envelope\ntenant_id is mandatory"]
    DB["All DB rows include tenant_id\nAll queries predicate on tenant_id"]
    API["All API reads derive tenant_id\nfrom JWT claims — never trusted from client"]
  end

  DEV -.->|separate deploy| STAGE
  STAGE -.->|separate deploy| PROD
  PROD --> TenantIsolation
```

### 4.3 Packaging and distribution model

![alt text](pack_and_dist.png)

```mermaid
flowchart LR
  SRC[Notifications_lib source repo]
  CI[CI pipeline\nbuild + test + publish]
  PKGREG[(Artifact registry\nPyPI-compatible)]
  IMGREG[(OCI registry\ncontainer images)]

  PROD1[Canvas backend\npip install reinvention-notifications==x.y.z]
  PROD2[Integration Hub\npip install reinvention-notifications==x.y.z]
  SVC[Notification Service\ndeploy from OCI image tag]

  SRC --> CI
  CI --> PKGREG
  CI --> IMGREG
  PKGREG --> PROD1
  PKGREG --> PROD2
  IMGREG --> SVC
```

---

## 5. Repository and packaging strategy

### 5.1 Recommended structure (two repos)

Option A — preferred for clean separation and independent versioning:

```
Notifications_lib repo
├── reinvention_notifications/   # SDK: publisher, consumer, models, config
├── tests/
├── pyproject.toml               # version: x.y.z
├── CHANGELOG.md
└── docs/                        # this folder

Notification Service repo
├── app/                         # FastAPI service
├── k8s/                         # Kubernetes manifests
├── Dockerfile
├── pyproject.toml               # version: x.y.z (independent)
└── docs/
```

Option B — acceptable, one repo, two independently versioned packages:

```
notifications repo
├── library/                     # Notifications_lib SDK
│   └── pyproject.toml           # version x.y.z
├── service/                     # Notification Service
│   └── pyproject.toml           # version x.y.z (independent)
└── docs/                        # this folder
```

### 5.2 Versioning and compatibility

- **SemVer** for library and service independently.
- **`schema_version`** field in every event envelope for backward compatibility.
- Compatibility matrix in `CHANGELOG.md`:
  - SDK version → supported schema versions
  - Service version → supported schema versions
- Breaking changes require a major version bump and a documented migration path.

---

## 6. Configuration contract

All values injected at deploy time. Nothing environment-specific committed to source.

### 6.1 Notification Service (`NOTIF_` prefix)

| Variable | Required | Description |
| --- | --- | --- |
| `NOTIF_KAFKA_BROKERS` | Yes | Comma-separated or JSON array of broker addresses |
| `NOTIF_KAFKA_TOPIC` | No | Topic name (default: `notifications`) |
| `NOTIF_KAFKA_CONSUMER_GROUP` | No | Consumer group ID |
| `NOTIF_DATABASE_URL` | Yes* | Full PostgreSQL async URL |
| `NOTIF_DB_HOST` / `NOTIF_DB_PORT` / `NOTIF_DB_USER` / `NOTIF_DB_PASSWORD` / `NOTIF_DB_NAME` | Yes* | Alternative to DATABASE_URL |
| `NOTIF_REDIS_URL` | Yes | Redis connection URL |
| `NOTIF_KEYCLOAK_URL` | Yes (prod) | IdP base URL (swap for any OIDC provider) |
| `NOTIF_KEYCLOAK_REALM` | Yes (prod) | Realm name |
| `NOTIF_KEYCLOAK_CLIENT_ID` | Yes (prod) | Client ID for audience validation |
| `NOTIF_CORS_ORIGINS` | No | Allowed origins (JSON array or CSV) |
| `NOTIF_NOTIFICATION_RETENTION_DAYS` | No | TTL for soft-deleted records (default: 30) |

### 6.2 SDK / Library (`REINVENTION_NOTIF_` prefix)

| Variable | Required | Description |
| --- | --- | --- |
| `REINVENTION_NOTIF_KAFKA_BROKERS` | Yes | Kafka broker addresses |
| `REINVENTION_NOTIF_KAFKA_TOPIC` | No | Topic name |
| `REINVENTION_NOTIF_CONSUMER_GROUP_ID` | No | Consumer group ID |
| `REINVENTION_NOTIF_KAFKA_SECURITY_PROTOCOL` | No | `PLAINTEXT`, `SSL`, `SASL_SSL` |
| `REINVENTION_NOTIF_KAFKA_SASL_MECHANISM` | No | SASL mechanism if using auth |
| `REINVENTION_NOTIF_KAFKA_SASL_USERNAME` | No | SASL username |
| `REINVENTION_NOTIF_KAFKA_SASL_PASSWORD` | No | SASL password (use secret manager reference) |

---

## 7. Product operating model

Treat notification as a **shared platform capability** with explicit ownership
and support agreements — not a convenience utility owned by whoever last
touched it.

| Responsibility | Owner |
| --- | --- |
| Canonical schema, SDK, backward compatibility, release cadence | Platform / Notifications team |
| Producer event quality and onboarding | Each product team |
| Token, tenant, and access-control policy | Security / IAM team |
| Environment rollout, observability baselines, DLQ runbooks | DevOps / SRE |
| Multi-product roadmap fit and prioritization | Product architecture |

Minimum non-functional commitments to define before GA:

- Availability SLO per environment tier.
- Ingestion-to-persistence latency P95 target.
- WebSocket delivery latency P95 target.
- DLQ alerting threshold and operational runbook.
- Audit trail coverage for read/unread mutation events.

---

## 8. Migration plan from Canvas monorepo to Notifications_lib repo

| Step  | Action  | Owner |
| ---   | ------  | ----- |
| 1 | Create Notifications_lib repository (Option A or B from §5). | Platform team |
| 2 | Publish first versioned package to artifact registry. | Platform team / DevOps |
| 3 | Update `backend/pyproject.toml`: replace local path dep with `reinvention-notifications==x.y.z`. | Canvas backend team |
| 4 | Validate CI/CD for both repos passes with versioned artifacts. | DevOps |
| 5 | Add producer contract tests + consumer contract tests. | Platform team |
| 6 | Onboard remaining products (Integration Hub, etc.) using artifact dependency. | Each product team |
| 7 | Remove `notification/` from Canvas monorepo once all producers migrated. | Platform team |

---

## 9. Risks and controls

| Risk | Control |
| ---  | ------- |
| Tenant leakage via missing query predicate | Mandatory tenant claim extraction test; integration test per endpoint asserting cross-tenant read returns 404 |
| Environment misrouting (wrong broker/db) | Distinct naming convention per environment enforced in IaC; startup validation rejects ambiguous config |
| Git-platform lock-in | Artifact registry + OCI workflow; no `git+https://` or `git+ssh://` in any install manifest |
| Schema drift between SDK version and Service version | Schema version in envelope; service rejects unknown major schema versions with structured error |
| DLQ overflow going unnoticed | Alert on DLQ lag > threshold; runbook documented in this repo |

---

## 10. Stakeholder review and decision gate

This document must be reviewed and approved by the following roles before the
Notifications_lib extraction begins.

| Role | Decision needed |
| --- | --- |
| Notification platform owner | Approve architecture and repo structure choice |
| Canvas backend owner | Confirm producer integration path and auth model |
| Security / IAM owner | Approve tenant isolation model and token policy |
| DevOps / SRE owner | Confirm environment rollout pattern and operability |
| Product architecture owner | Confirm multi-product roadmap fit |

**Decision gate:** all five sign-offs required before Step 1 in §8.
