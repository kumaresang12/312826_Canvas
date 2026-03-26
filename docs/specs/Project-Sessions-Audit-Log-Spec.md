<!--
Copyright ?? 2025 Accenture. All rights reserved.
Author: chitresh.goyal
Description: Canvas audit log ??? projects, sessions, journey, tasks, execution, sharing.
-->

# Canvas Audit Log ??? Specification (Projects, Sessions & Product Actions)

| Phase       | What                                            | Rationale                                                         |
| ----------- | ----------------------------------------------- | ----------------------------------------------------------------- |
| **Phase 1** | DB + emitter (`emit_audit_event`)               | Foundation                                                        |
| **Phase 2** | `project.*`, `session.*`                        | Existing `/v1/projects/*`, `/v1/chat-sessions/*`                  |
| **Phase 3** | `journey.*`, `task.*`, `execution.*`, `share.*` | Wire to journey APIs, task flows, execution callbacks, share APIs |

**Still optional / later:** `GET /v1/audit/events` query API, hash chain,
partitioning.

**Integration Hub:** May maintain **additional** workflow-level audit
internally; Canvas audit answers **product-level** compliance for actions
initiated from Canvas UI.

---

## 1. Relationship to platform

|             | Notifications ([PRD](../../todo/prd.md)) | Audit (this spec)                                    |
| ----------- | ---------------------------------------- | ---------------------------------------------------- |
| **Goal**    | Real-time user alerts                    | Immutable: who / what / when                         |
| **Payload** | Rich                                     | **Metadata only** (ids, types, optional field names) |

---

## 2. Product assumption (Canvas-owned actions)

The following are **user actions in Canvas** (UI). Persisted or orchestrated via
IH is an **implementation detail**; audit rows are written when the **Canvas**
request path succeeds (backend or BFF).

| User action                     | Typical Canvas path                        | Audit domain (this spec)                 |
| ------------------------------- | ------------------------------------------ | ---------------------------------------- |
| Save journey draft              | e.g. `PUT /v1/journeys/{id}/draft`         | ??3.2 `journey_draft.*`                   |
| Add/update step or phase (flow) | Journey draft / diagram APIs               | ??3.2 `journey_step.*`, `journey_phase.*` |
| Assign task to user             | BFF ??? IH ??? response                        | ??3.3 `task.assigned`, etc.               |
| Start / observe execution       | Streams / APIs surface execution in Canvas | ??3.4 `execution.*`                       |
| Share project / invite          | Share API from Canvas                      | ??3.5 `share.*` / `project.shared`        |

---

## 3. Event types (full taxonomy)

Emit **after** the operation succeeds from Canvas???s perspective (including
successful BFF???IH round-trip where applicable). **Do not emit** on failed
requests.

### 3.1 Project & chat session

| `event_type`      | `resource_type` | When                                 |
| ----------------- | --------------- | ------------------------------------ |
| `project.created` | `project`       | `POST /v1/projects/create` success   |
| `project.updated` | `project`       | `PUT /v1/projects/{id}` success      |
| `project.deleted` | `project`       | `DELETE /v1/projects/{id}` success   |
| `project.draft`   | `project`       | `PUT /v1/projects/{id}` success      |
| `session.created` | `chat_session`  | `POST /v1/chat-sessions` success     |
| `session.updated` | `chat_session`  | `PUT /v1/chat-sessions/{id}` success |

### 3.2 Journey, draft, step, phase

| `event_type`                | `resource_type` | When                                                     |
| --------------------------- | --------------- | -------------------------------------------------------- |
| `journey.created`           | `journey`       | New journey (e.g. `POST /v1/journeys/`) success          |
| `journey.updated`           | `journey`       | Journey metadata changed                                 |
| `journey_draft.saved`       | `journey_draft` | Draft saved (e.g. `PUT /v1/journeys/{id}/draft`) success |
| `journey_step.added`        | `step`          | New step in flow (if emitted as distinct op)             |
| `journey_step.updated`      | `step`          | Step config changed                                      |
| `journey_step.removed`      | `step`          | Step removed                                             |
| `journey_phase.added`       | `phase`         | Phase added (if modelled separately)                     |
| `journey_phase.updated`     | `phase`         | Phase changed                                            |
| `journey.version.published` | `journey`       | Version published (e.g. `POST .../versions`) success     |

_Consolidation:_ If the product only exposes a single ???save draft??? call,
**`journey_draft.saved`** may be enough; finer events can be phased.

### 3.3 Task assignment & worklist

| `event_type`          | `resource_type` | When                                                            |
| --------------------- | --------------- | --------------------------------------------------------------- |
| `task.assigned`       | `task`          | User assigns a task to another user (from Canvas UI; BFF???IH OK) |
| `task.unassigned`     | `task`          | Assignment cleared                                              |
| `task.status_changed` | `task`          | Status changed (e.g. pending ??? in_progress)                     |

Put **`project_id` / `journey_id` / `step_id`** on the row as nullable columns
when applicable; use **`event_data`** for extras (e.g. `assignee_user_id`).

### 3.4 Execution (as observed from Canvas)

Record **execution lifecycle events that Canvas surfaces** to the user (payload
from IH is fine; audit stores **metadata** only).

| `event_type`          | `resource_type` | When                                                                 |
| --------------------- | --------------- | -------------------------------------------------------------------- |
| `execution.started`   | `execution`     | Run/workflow started from Canvas or first observable start           |
| `execution.completed` | `execution`     | Completed successfully                                               |
| `execution.failed`    | `execution`     | Failed (**error code** / category in `event_data`, not stack traces) |
| `execution.cancelled` | `execution`     | User or system cancelled                                             |

Set **`project_id` / `journey_id` / `step_id`** columns when available; put
**`execution_id`** (or workflow id) in **`event_data`** if not promoted to a
column later.

### 3.5 Sharing & permissions

| `event_type`                 | `resource_type` | When                        |
| ---------------------------- | --------------- | --------------------------- |
| `project.shared`             | `project`       | Share link / invite created |
| `project.share_revoked`      | `project`       | Access removed              |
| `project.permission_changed` | `project`       | Role / ACL change           |

---

## 4. Row shape: fixed columns + `event_data`

### 4.1 Rules

- **Fixed columns:** identity, tenancy, actor, primary resource, optional
  **scope** (`project_id`, `journey_id`, `step_id` ??? all nullable).
- **`event_data` (JSONB):** only **extra** metadata ??? e.g. `changed_fields`,
  `assignee_user_id`, `error_code`, `session_context`, `draft_revision` ???
  **not** duplicate ids that already have columns.
- **Exclude from everywhere:** message bodies, file bytes, secrets, full IH
  payloads.

### 4.2 Fixed columns (logical)

| Column                   | Type          | Nullable | Purpose                                      |
| ------------------------ | ------------- | -------- | -------------------------------------------- |
| `event_type`             | string        | No       | e.g. `project.updated`, `task.assigned`      |
| `event_version`          | string        | No       | Schema version (e.g. `1.0`)                  |
| `tenant_id`              | string        | No       | Tenant isolation                             |
| `user_id`                | string        | Yes      | Actor (nullable only if system event ??? rare) |
| `resource_type`          | string        | No       | e.g. `project`, `task`, `execution`          |
| `resource_id`            | UUID / string | No       | Primary entity this event is about           |
| `project_id`             | UUID          | **Yes**  | Scope: project when relevant                 |
| `journey_id`             | UUID          | **Yes**  | Scope: journey when relevant                 |
| `step_id`                | UUID          | **Yes**  | Scope: step when relevant                    |
| `occurred_at`            | timestamptz   | No       | When the action happened                     |
| `recorded_at`            | timestamptz   | No       | Insert time (default now)                    |
| `classification`         | string        | No       | e.g. `RESTRICTED`                            |
| `trace_id`, `request_id` | string        | Yes      | Optional correlation                         |
| `event_data`             | JSONB         | No       | `{}` allowed ??? **extras only**               |

### 4.3 `event_data` examples (non-exhaustive)

- **`project.updated`:**
  `{ "changed_fields": ["title","description","team_members"] }` ??? `project_id`
  also set on row when known (often same as `resource_id` for project events).
- **`journey_draft.saved`:** `{ "draft_revision": 12 }` ??? set **`journey_id`**
  (and **`project_id`**) on columns.
- **`task.assigned`:** `{ "assignee_user_id": "???" }` ??? set **`project_id` /
  `journey_id` / `step_id`** on columns; `resource_id` = task id.
- **`execution.failed`:** `{ "execution_id": "???", "error_code": "???" }` ??? set
  **`project_id` / `journey_id` / `step_id`** on columns when available (no
  stack trace).
- **`session.updated`:** `{ "session_context": "project_linked" }` ??? set
  **`project_id`** (and **`journey_id`** if linked) on columns.
- **`project.shared`:** `{ "share_target_type": "user" }` ??? `resource_id` =
  project; **`project_id`** column may mirror it.

---

## 5. Database schema

Single **append-only** table. **`project_id`**, **`journey_id`**, **`step_id`**
are **nullable** top-level columns for filtering and joins; **`event_data`**
holds only additional metadata (simpler queries, no duplicate ids in JSON).

```sql
CREATE TABLE audit_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type      VARCHAR(100) NOT NULL,
    event_version   VARCHAR(10) NOT NULL DEFAULT '1.0',
    tenant_id       VARCHAR(255) NOT NULL,
    user_id         VARCHAR(255),
    resource_type   VARCHAR(50) NOT NULL,
    resource_id     VARCHAR(255) NOT NULL,
    project_id      UUID,
    journey_id      UUID,
    step_id         UUID,
    event_data      JSONB NOT NULL DEFAULT '{}',
    occurred_at     TIMESTAMPTZ NOT NULL,
    recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    classification  VARCHAR(50) NOT NULL DEFAULT 'RESTRICTED',
    trace_id        VARCHAR(64),
    request_id      VARCHAR(64)
);

CREATE INDEX idx_audit_events_tenant_time ON audit_events(tenant_id, occurred_at DESC);
CREATE INDEX idx_audit_events_resource ON audit_events(resource_type, resource_id, occurred_at DESC);
CREATE INDEX idx_audit_events_event_type ON audit_events(event_type, occurred_at DESC);
CREATE INDEX idx_audit_events_project ON audit_events(tenant_id, project_id, occurred_at DESC) WHERE project_id IS NOT NULL;
CREATE INDEX idx_audit_events_journey ON audit_events(tenant_id, journey_id, occurred_at DESC) WHERE journey_id IS NOT NULL;
CREATE INDEX idx_audit_events_step ON audit_events(tenant_id, step_id, occurred_at DESC) WHERE step_id IS NOT NULL;

CREATE RULE audit_events_no_update AS ON UPDATE TO audit_events DO INSTEAD NOTHING;
CREATE RULE audit_events_no_delete AS ON DELETE TO audit_events DO INSTEAD NOTHING;
```

---

## 6. Integration points (Canvas)

Emit from the layer that **completes** the user action successfully (API route
or BFF handler after IH returns OK).

| Area          | Module / route (examples)                                               | Events                                                                                   |
| ------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Projects      | `app/api/v1/project.py`                                                 | `project.*`                                                                              |
| Chat sessions | `app/api/v1/chat.py`                                                    | `session.*`                                                                              |
| Journeys      | `app/api/v1/journey.py` (e.g. draft `PUT`, `POST` journey, versions)    | `journey.*`, `journey_draft.*`, `journey_step.*`, `journey_phase.*`, `journey.version.*` |
| Tasks         | Task/assignment endpoints (BFF or backend when added)                   | `task.*`                                                                                 |
| Execution     | Handlers that process IH stream / execution callbacks exposed to Canvas | `execution.*`                                                                            |
| Sharing       | Share / ACL routes when present                                         | `share.*`, `project.shared`, etc.                                                        |

**BFF:** If journey/task calls are **only** on BFF, implement `emit_audit_event`
in BFF with the same schema writing to a store BFF can reach (shared DB or
service) ??? **team decision** (D8).

---

## 7. Emitter contract

**Conceptual signature:**

`emit(event_type, resource_type, resource_id, tenant_id, user_id, event_data, project_id=None, journey_id=None, step_id=None, occurred_at=None)`

- Set **`project_id` / `journey_id` / `step_id`** whenever the operation has
  that scope (else leave null).
- Insert one row; **never fail** the user request on audit failure (log / retry
  async).

---

## 8. Example row (logical)

```json
{
  "event_type": "task.assigned",
  "event_version": "1.0",
  "tenant_id": "tenant-001",
  "user_id": "user-actor",
  "resource_type": "task",
  "resource_id": "660e8400-e29b-41d4-a716-446655440001",
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "journey_id": "880e8400-e29b-41d4-a716-446655440003",
  "step_id": "990e8400-e29b-41d4-a716-446655440004",
  "event_data": {
    "assignee_user_id": "user-assignee"
  },
  "occurred_at": "2026-03-18T12:00:00Z",
  "recorded_at": "2026-03-18T12:00:00.050Z",
  "classification": "RESTRICTED"
}
```

---

## 9. Implementation phases

### Phase 1 ??? Infrastructure

- Alembic migration, `emit_audit_event`, unit tests (audit failure does not
  break API).

### Phase 2 ??? Project & session

- Wire `project.*`, `session.*` to Phase 1.

### Phase 3 ??? Journey & draft

- Wire `journey_draft.saved`, `journey.*`, step/phase events to journey routes
  (or consolidate to draft saved + version published).

### Phase 4 ??? Task, execution, sharing

- Wire `task.*` when assignment APIs exist in Canvas stack.
- Wire `execution.*` where execution outcome is surfaced (stream handler /
  callback).
- Wire `project.shared` / permission events when share APIs exist.

### Phase 5 ??? Optional

- `GET /v1/audit/events`, integrity hashes, partitioning, `session.deleted`.

---

## 10. Canvas vs Integration Hub (complementary audit)

- **Canvas `audit_events`:** User-initiated **product** actions and
  **Canvas-observable** outcomes (assign task, save draft, execution status
  shown in UI).
- **IH internal audit** (if any): Workflow engine, retries, worker-only events ???
  **does not replace** Canvas product audit; teams may keep **both** with
  different retention policies.

---

## 11. Retention & query API

- Retention per org policy; audit often **longer** than notifications.
- Query API for admins/support ??? Phase 5.

---

## 12. FAQ

| Question                                      | Answer                                                                                                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Do we audit even when IH does the heavy work? | **Yes** ??? when the **user action completes successfully** through Canvas (including BFF???IH), emit from Canvas stack.                                     |
| Duplicate with IH?                            | Canvas = **product** accountability; IH = **workflow** depth ??? define retention; reference IH ids in **`event_data`** if needed (scope ids use columns). |
| v1 vs v2?                                     | This spec lists **all event types**; **phasing** is implementation order (??9), not ???v2 only??? for journey/task.                                           |

---

## 13. Open decisions

| #   | Topic                                                                                           |
| --- | ----------------------------------------------------------------------------------------------- |
| D1  | `changed_fields` on `project.updated` ??? v1 or later                                             |
| D2  | Emitter in API vs service layer                                                                 |
| D3  | **BFF-only routes:** does BFF write to same Postgres as backend, or call an audit microservice? |
| D4  | Execution: emit on every stream tick vs debounced state transitions only                        |
| D5  | Granularity: many fine-grained events vs fewer consolidated (`journey_draft.saved` only)        |

---

## 14. Glossary

| Term               | Meaning                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| **Canvas stack**   | UI + BFF + Canvas backend ??? wherever the successful user call completes                           |
| **`audit_events`** | Single append-only table for all types in this spec                                               |
| **`event_data`**   | JSONB for **extra** fields only; `project_id` / `journey_id` / `step_id` live as nullable columns |
| **Metadata only**  | No chat text, no file content, minimal PII                                                        |

---

_Version 1.3 ??? Schema: nullable `project_id`, `journey_id`, `step_id` columns;
simplified `event_data`._
