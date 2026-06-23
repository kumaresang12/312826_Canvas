# Project RBAC — Requirements & Approach


|               |                                                                        |
| ------------- | ---------------------------------------------------------------------- |
| Status        | Draft                                                                  |
| Primary Jira  | [RIAI-4465](https://acn-reinvention-ai.atlassian.net/browse/RIAI-4465) |
| Code (Canvas) | `backend/src/app/services/project_authorization_service.py`            |
| Code (OPA)    | `312826_OPA/opa/policies/authz/v1/access/canvas_project.rego`          |
| Tests         | `312826_OPA/bruno_collection/.../20-Canvas-Project-RBAC/`              |


---

## 1. Purpose

Define the role-based access model for Canvas **projects** — who can view,
edit, manage members, archive, delete, and create artefacts (sessions,
journeys) on a given project — and document the implementation approach
that backs each requirement.

The model is **project-scoped**: a user's permissions on Project A are
independent of their permissions on Project B. Membership and role
assignment live in the Canvas database; the role-to-permission matrix
lives in the central OPA policy so the same matrix can be reused by any
future product that needs project-style RBAC.

---

## 2. Roles

Three canonical roles. The matrix is global and not tenant-customizable.


| Role     | Intent                                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `owner`  | Sole accountable user for the project. Created on `POST /v1/projects`; can transfer ownership via a dedicated flow. Exactly one per project. |
| `editor` | Trusted collaborator. May edit metadata and manage non-owner members.                                                                        |
| `member` | Day-to-day contributor. Read metadata, create own sessions/journeys.                                                                         |


Aliases sent by clients (e.g. `Project Owner`, `MEMBER`) are normalized by
the BFF (`normalize_role`) before being forwarded to OPA, so the matrix
stays concise.

---

## 3. Role → Permission Matrix


| Permission key             | owner | editor | member |
| -------------------------- | ----- | ------ | ------ |
| `project.metadata.view`    | ✓     | ✓      | ✓      |
| `project.metadata.edit`    | ✓     | ✓      |        |
| `project.member.manage`    | ✓     | ✓      |        |
| `project.session.create`   | ✓     | ✓      | ✓      |
| `project.journey.create`   | ✓     | ✓      | ✓      |
| `project.journey.view_all` | ✓     |        |        |
| `project.session.view_all` | ✓     |        |        |
| `project.archive`          | ✓     |        |        |
| `project.delete`           | ✓     |        |        |


The matrix is the single source of truth and is encoded in
`canvas_project.rego` (`role_permissions`).

---

## 4. Functional Requirements & Approach

Each AC maps to RIAI-4465 and to the Bruno test cases that lock it in.


| AC       | Requirement                                                | Approach                                                                                                                                                                             | Tests              |
| -------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| **AC1**  | Owner edits project metadata                               | Route calls `require_permission(..., METADATA_EDIT)`; OPA matrix grants `metadata.edit` to `owner`.                                                                                  | —                  |
| **AC2**  | Owner manages members; ownership only changes via transfer | OPA grants `member.manage` to `owner`/`editor`. `validate_team_member_changes` requires exactly one `role=owner` row matching `Project.user_id`; any other owner change is rejected. | `TC-230`           |
| **AC3**  | Editor edits metadata and manages Editor/Member rows       | OPA grants `metadata.edit` and `member.manage` to `editor`; BFF rejects any `role=owner` row not matching the incumbent.                                                             | `TC-231`, `TC-232` |
| **AC4**  | Member views metadata and creates own sessions/journeys    | OPA grants `metadata.view`, `session.create`, `journey.create` to `member`.                                                                                                          | `TC-233`–`TC-235`  |
| **AC5**  | Owner sees all journeys/sessions on the project            | OPA grants `journey.view_all` and `session.view_all` to `owner` only. `GET /v1/projects/{id}` derives `filter_sessions_to_user_id` from `session.view_all`.                          | `TC-236`           |
| **AC6**  | Editor/Member see only their own journeys/sessions         | `view_all` is owner-only; BFF back-fills the per-caller filter when the permission is absent.                                                                                        | `TC-237`, `TC-238` |
| **AC7**  | Per-caller session scoping (derived from AC5/AC6)          | `session.view_all` presence/absence is computed once during access resolution and threaded into the session query.                                                                   | —                  |
| **AC8**  | No existence leak for non-members                          | OPA returns `PROJECT_ACCESS_DENIED` for both "no `user_roles`" and "no role on project"; BFF surfaces as **404**, identical to a missing project.                                    | `TC-239`           |
| **AC9**  | Editor cannot archive or delete                            | `project.archive` and `project.delete` are owner-only; others get `PROJECT_PERMISSION_DENIED`.                                                                                       | `TC-240`, `TC-241` |
| **AC10** | Member cannot edit metadata or manage members              | Matrix omits both perms from `member`; OPA denies with `PROJECT_PERMISSION_DENIED`.                                                                                                  | `TC-242`, `TC-243` |


**Cross-cutting**

- **No self-role-change or self-removal:** `validate_team_member_changes`
rejects any payload where the caller's own row carries a role different
from their currently-resolved role (blocks self-promotion), and also
rejects any payload where the caller's row is absent entirely (blocks
self-removal). Applies to all non-owner roles (Editor, Member).
- **Input validation:** a `project` block missing `permission` returns
`PROJECT_PERMISSION_REQUIRED`. Tests: `TC-244`, `TC-245`.

---

## 5. Non-Functional Requirements


| Concern                       | Approach                                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tenant isolation**          | All DB lookups filter by `tenant_id` (extracted from JWT). OPA's `tenant_isolation` module independently validates the tenant exists.                                                                                                                         |
| **No existence leak**         | Same denial code + 404 surface for "no role" and "project not found".                                                                                                                                                                                         |
| **Auditability**              | OPA returns `matched_roles` on allow; `decision_source` (`opa` vs. `fallback`) is recorded on the BFF access context for traceability.                                                                                                                        |
| **Availability**              | If OPA is unreachable (e.g. local dev), `evaluate_project_permission` falls back to an in-process matrix that mirrors the Rego module byte-for-byte. Behavior stays consistent; the source is logged.                                                         |
| **UI performance**            | `ProjectAuthorizationService.get_capabilities` evaluates all 10 capability flags against the in-process matrix in a single pass so the project-detail page does not trigger N OPA round-trips per load. Server-side write enforcement still goes through OPA. |
| **Policy/matrix consistency** | The `ProjectPermission` enum in Python and the `role_permissions` map in Rego are reviewed together on any AC change.                                                                                                                                         |


---

## 6. Architecture

```
Browser ──► Canvas BFF (FastAPI)
                │
                ├─ 1. resolve caller's project role from Postgres
                │     (Project.user_id ∨ team_members JSONB ∨ project_team_member)
                │
                ├─ 2. POST /v1/data/authz/v1/decision/decision  ──► OPA
                │       input.project = { project_id, permission, user_roles }
                │       returns { allow, reasons, matched_roles }
                │
                └─ 3. on allow → execute; on deny → 403 (or 404 for AC8)
```

- **Source of truth for membership:** Canvas Postgres
(`project.user_id` / `project.team_members` JSONB /
`project_team_member` table — checked in that order).
- **Source of truth for the matrix:** `canvas_project.rego` in the
central OPA repo (`312826_OPA`).
- **Decision endpoint:** `POST /v1/data/authz/v1/decision/decision` on
the shared OPA service. The `project_access` module is one of 12
composable modules — it only activates when `input.project` is
present.

---

## 7. Data Model (Canvas DB)


| Field / table                            | Purpose                                                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `project.user_id` / `project.created_by` | Canonical owner; resolves to role `owner`.                                                                                     |
| `project.team_members` (JSONB)           | Embedded roster: `[{user_id, role, …}]`. Read first when resolving non-owner roles.                                            |
| `project_team_member` table              | Normalized roster row; consulted when the JSONB roster does not list the user. Will become the long-term primary roster store. |
| `project.deleted_at`                     | Soft-delete sentinel; `require_active=True` excludes deleted projects so deletion behaves identically to non-existence (AC8).  |


---

## 9. OPA Request Shape (reference)

```json
{
  "input": {
    "tenant_id": "tenant_a",
    "identity": { "user_id": "user-owner-1", "roles": ["user"] },
    "jwt":      { "azp": "canvas-backend-core", "aud": "canvas-backend-core" },
    "project":  {
      "project_id": "proj-ac1",
      "permission": "project.metadata.edit",
      "user_roles": ["owner"]
    },
    "trace_context": { "trace_id": "...", "request_id": "..." }
  }
}
```

Allow response:

```json
{ "allow": true, "reasons": [], "matched_roles": ["owner"] }
```

Denial codes (project module only):


| Code                          | When                                                    |
| ----------------------------- | ------------------------------------------------------- |
| `PROJECT_PERMISSION_REQUIRED` | `input.project` present but `permission` missing        |
| `PROJECT_ACCESS_DENIED`       | `user_roles` missing or empty (AC8 — no existence leak) |
| `PROJECT_PERMISSION_DENIED`   | Supplied roles do not grant the requested permission    |


