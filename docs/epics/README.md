# Canvas Epics

This folder contains all epic documents for the Canvas project, covering both the **Canvas Web** frontend and **Canvas Backend** components.

---

## ???? Epics Index

| ID | Epic | Status | Priority | Target | Sprints |
|----|------|--------|----------|--------|---------|
| [EPIC-001](./EPIC-001-canvas-authoring.md) | Canvas Authoring ??? Document Creation & Management | Draft | P0 (MVP) | MVP v1.0 | 4 |
| [EPIC-002](./EPIC-002-collaboration.md) | Collaboration ??? Presence & Safe Co-Editing | Draft | P0 (MVP) | MVP v1.0 (Lite), GA v2.0 (CRDT) | 3 (MVP), 6 (GA) |
| [EPIC-003](./EPIC-003-safe-ai-actions.md) | Safe AI Actions ??? Human-in-the-Loop LLM Integration | Draft | P0 (MVP) | MVP v1.0 | 4 |
| [EPIC-004](./EPIC-004-export-pipeline.md) | Export Pipeline ??? Multi-Format Compliance Export | Draft | P0 (MVP) | MVP v1.0 | 3 |
| [EPIC-005](./EPIC-005-offline-cache.md) | Offline Cache ??? VSCode Desktop Offline Editing | Draft | P1 (MVP) | MVP v1.0 | 4 |
| [EPIC-006](./EPIC-006-admin-control-plane.md) | Admin & Ops ??? Control Plane for Tenant Management | Draft | P0 (MVP) | MVP v1.0 | 3 |
| [EPIC-007](./EPIC-007-platform-foundation.md) | Platform Foundation ??? Security, Compliance & Infrastructure | Draft | P0 (MVP) | MVP v1.0 | 5 |

---

## ???? MVP Feature Summary

### Functional Features

| Feature | Epic | Description |
|---------|------|-------------|
| **Authoring** | EPIC-001 | Create canvas ??? Edit blocks ??? Version history ??? Restore |
| **Collaboration** | EPIC-002 | Presence awareness, Safe co-editing (explicit conflicts) |
| **Safe AI** | EPIC-003 | Request action ??? Preview diff ??? Explicit apply ??? Audit trail |
| **Export** | EPIC-004 | Multi-format export ??? Watermark/banner ??? Signed URL ??? Audit download |
| **Offline/Cache** | EPIC-005 | Encrypted cache ??? Offline edit ??? Resync with conflict handling |
| **Admin** | EPIC-006 | Tenant policies ??? Usage monitoring ??? Diagnostics ??? Incident response |

### Non-Functional Posture

| Posture | Epic | Description |
|---------|------|-------------|
| **Multi-tenant Isolation** | EPIC-007 | AuthZ, storage partitioning, cache keys, quotas, audit separation |
| **Residency First** | EPIC-007 | Storage + processing + inference + export in tenant region |
| **Auditability** | EPIC-007 | Immutable event trail for access/share/actions/exports |
| **Operability** | EPIC-007 | Measurable SLOs, degrade modes, safe rollback |
| **Predictable Cost** | EPIC-006/007 | Quotas and budgets for exports and LLM actions |

---

## ??????? Database Summary

| Database | Purpose | Used By |
|----------|---------|---------|
| **PostgreSQL** | Primary data store for canvases, versions, blocks, tenants, AI actions, exports, audit | EPIC-001, 003, 004, 006, 007 |
| **Redis** | Cache, sessions, rate limiting, job queues, presence | EPIC-001, 002, 003, 004, 007 |
| **MinIO/S3** | Object storage for exports (in-region) | EPIC-004 |
| **Milvus** | Vector database (Enterprise Memory integration) | Future |
| **TimescaleDB** | Time-series usage metrics | EPIC-006 |
| **SQLCipher** | Encrypted local cache (VSCode Desktop) | EPIC-005 |

---

## ???? Epic Dependencies

```
EPIC-007 (Platform Foundation)
    ???
    ???????????? EPIC-001 (Authoring)
    ???        ???
    ???        ???????????? EPIC-002 (Collaboration)
    ???        ???????????? EPIC-003 (Safe AI)
    ???        ???????????? EPIC-004 (Export)
    ???        ???????????? EPIC-005 (Offline Cache)
    ???
    ???????????? EPIC-006 (Admin)
```

**Key Dependencies:**
- All epics depend on **EPIC-007 Platform Foundation** for auth, multi-tenancy, audit, encryption
- **EPIC-002, 003, 004, 005** depend on **EPIC-001 Authoring** for canvas CRUD and versioning
- **EPIC-005** depends on **EPIC-006** for cache policy API
- **EPIC-006** aggregates metrics from **EPIC-001, 003, 004**

---

## ???? Sprint Planning Overview

| Sprint | Focus Areas |
|--------|-------------|
| **Sprint 1** | Platform Foundation (Auth, RLS, Residency) |
| **Sprint 2** | Canvas CRUD, Session Management, Audit Events |
| **Sprint 3** | Block Manager, Presence, AI Actions APIs |
| **Sprint 4** | Version History, Conflict Handling, Export Queue |
| **Sprint 5** | AI Guardrails, Compliance Stamping, Offline Cache |
| **Sprint 6** | Admin APIs, Diagnostics, Integration Testing |
| **Sprint 7** | MVP Polish, Performance, Security Review |

---

## ???? Epic Document Template

```markdown
# EPIC-XXX: [Epic Title]

## Metadata
| Field | Value |
|-------|-------|
| **ID** | EPIC-XXX |
| **Status** | Draft / Approved / In Progress / Done |
| **Owner** | [Team Name] |
| **Created** | YYYY-MM-DD |
| **Target Release** | vX.X.X |
| **Estimated Effort** | [X] sprints |

## Summary
[Brief summary of the epic - 2-3 sentences]

## Background & Context
[Why are we doing this? What problem does it solve?]

## Goals & Objectives
1. [Goal 1]
2. [Goal 2]
3. [Goal 3]

## Scope

### In Scope
- [Feature/capability 1]
- [Feature/capability 2]

### Out of Scope
- [What we're NOT doing]

## Technical Architecture
[System diagrams, database schemas, API contracts]

## User Stories
| ID | Title | Status | Points |
|----|-------|--------|--------|
| STORY-001 | [Story title] | Draft | 3 |

## Success Metrics
- [ ] Metric 1: [Description]
- [ ] Metric 2: [Description]

## Dependencies
- [EPIC-XXX] - [Description of dependency]

## Risks & Mitigations
| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| [Risk 1] | High/Med/Low | High/Med/Low | [Mitigation strategy] |

## Timeline
| Milestone | Target Date | Status |
|-----------|-------------|--------|
| Design Complete | YYYY-MM-DD | ??? |
| Development Start | YYYY-MM-DD | ??? |
| MVP Release | YYYY-MM-DD | ??? |
```

---

## ??? Status Labels

| Status | Description |
|--------|-------------|
| `Draft` | Initial version, under review |
| `Approved` | Approved by stakeholders |
| `In Progress` | Currently being implemented |
| `Done` | Completed and verified |
| `Deprecated` | No longer relevant |

---

## ???? Related Documents

- [Product Requirements Document](../requirements/functional/prd.md)
- [Stories Index](../stories/README.md)
- [Requirements Index](../requirements/README.md)

---

*Last Updated: January 2026*
