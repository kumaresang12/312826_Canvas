# RBAC Complete Handoff (Manager, TL, UI Dev, BFF Dev)

Status: Ready for team walkthrough
Scope: Dynamic RBAC rollout for project-level authorization, role management, and UI capability gating

## 1. What Changed

### 1.1 Backend Data Model

New RBAC tables were added to support tenant-scoped, dynamic authorization:

- `rbac_permission`: master permission catalog per tenant.
- `rbac_role`: role definitions per tenant.
- `rbac_role_permission`: many-to-many mapping between roles and permissions.
- `rbac_role_assignment`: user-to-role assignments with scope (`tenant` or `project`).

Migration:

- `backend/migrations/versions/2c7a9e4b1d3f_add_dynamic_rbac_tables.py`

### 1.2 Backend Authorization

Project authorization is now RBAC-first:

- Permission checks evaluate RBAC assignments at project scope.
- If permission key is not defined/inactive for tenant, legacy owner/editor/member fallback is used.
- Security semantics are preserved:
  - 404 when resource visibility should be hidden.
  - 403 when resource is visible but action is forbidden.

### 1.3 Web and UX

Web moved away from hardcoded project role assumptions:

- Dynamic role options are fetched from backend.
- Role checks are capability-driven.
- New single capabilities API allows UI to fetch all project action booleans in one call.

---

## 2. Permission Model for Project Scope

Current project-level permission keys:

- `project.metadata.view`
- `project.metadata.edit`
- `project.member.manage`
- `project.archive`
- `project.delete`

Typical role mapping:

- Project Owner: all above permissions.
- Project Editor: view/edit/manage members (no archive/delete unless granted).
- Project Member: view only.

---

## 3. API Catalog by Consumer

### 3.1 Admin APIs (Tenant Admin or equivalent)

Use cases:

- RBAC setup and maintenance.
- Permission/role/assignment lifecycle.

Endpoints:

- `POST /v1/rbac/permissions`
- `GET /v1/rbac/permissions`
- `PATCH /v1/rbac/permissions/{permission_id}`
- `DELETE /v1/rbac/permissions/{permission_id}`
- `POST /v1/rbac/roles`
- `GET /v1/rbac/roles`
- `GET /v1/rbac/roles/options`
- `PATCH /v1/rbac/roles/{role_id}`
- `PUT /v1/rbac/roles/{role_id}/permissions`
- `DELETE /v1/rbac/roles/{role_id}`
- `POST /v1/rbac/assignments`
- `GET /v1/rbac/assignments`
- `DELETE /v1/rbac/assignments/{assignment_id}`

### 3.2 Runtime UI APIs (all authenticated users)

Use cases:

- Fetch project dropdown roles.
- Evaluate per-action permission.
- Fetch one-shot project capability map for rendering.

Endpoints:

- `GET /v1/projects/roles`
- `POST /v1/rbac/evaluate`
- `GET /v1/projects/{project_id}/capabilities`

---

## 4. Exact API Contracts (URL, Body, Success, Failure)

Authentication for browser/BFF flow:

- Use session cookie: `Cookie: canvas_bff_session=<session_id>`

### 4.1 Create Permission

URL:

- `POST /v1/rbac/permissions`

Body:

```json
{
  "permission_key": "project.metadata.edit",
  "display_name": "Project Metadata Edit",
  "description": "Allows editing project metadata",
  "scope": "project"
}
```

Success:

- HTTP 201

```json
{
  "permission_id": "f9978f45-9b3f-49c9-b757-df54f6c8dcaf",
  "tenant_id": "riai-sec",
  "permission_key": "project.metadata.edit",
  "display_name": "Project Metadata Edit",
  "description": "Allows editing project metadata",
  "scope": "project",
  "is_active": true,
  "created_at": "2026-05-14T11:10:00.000Z",
  "updated_at": "2026-05-14T11:10:00.000Z"
}
```

Failure:

- HTTP 401: missing/invalid auth.
- HTTP 403: caller is not Tenant Admin-equivalent.
- HTTP 400: validation/domain error (duplicate key or invalid input).

### 4.2 Create Role

URL:

- `POST /v1/rbac/roles`

Body:

```json
{
  "role_key": "project-editor",
  "display_name": "Project Editor",
  "description": "Editor role for project scope",
  "assignment_scopes": ["project"],
  "permission_keys": ["project.metadata.view", "project.metadata.edit"]
}
```

Success:

- HTTP 201

```json
{
  "role_id": "3f3f7118-2288-4f11-9f21-5e9f59aa5114",
  "tenant_id": "riai-sec",
  "role_key": "project-editor",
  "display_name": "Project Editor",
  "description": "Editor role for project scope",
  "assignment_scopes": ["project"],
  "is_active": true,
  "permission_keys": ["project.metadata.view", "project.metadata.edit"],
  "created_at": "2026-05-14T11:11:00.000Z",
  "updated_at": "2026-05-14T11:11:00.000Z"
}
```

Failure:

- HTTP 401, 403, 400 (same categories as above).

### 4.3 Create Assignment

URL:

- `POST /v1/rbac/assignments`

Body:

```json
{
  "role_id": "3f3f7118-2288-4f11-9f21-5e9f59aa5114",
  "user_id": "e4ed9745-d979-425d-83cb-c371a6a6a3f6",
  "scope_type": "project",
  "scope_id": "YOUR_PROJECT_ID"
}
```

Success:

- HTTP 201

```json
{
  "assignment_id": "2f4d0d6e-1ec4-4db7-8132-9c7279f0e2de",
  "tenant_id": "riai-sec",
  "role_id": "3f3f7118-2288-4f11-9f21-5e9f59aa5114",
  "role_key": "project-editor",
  "user_id": "e4ed9745-d979-425d-83cb-c371a6a6a3f6",
  "scope_type": "project",
  "scope_id": "YOUR_PROJECT_ID",
  "is_active": true,
  "created_at": "2026-05-14T11:12:00.000Z",
  "updated_at": "2026-05-14T11:12:00.000Z"
}
```

Failure:

- HTTP 401, 403, 400.

### 4.4 Role Options for Dropdowns

URL:

- `GET /v1/rbac/roles/options?scope_type=project&include_inactive=false`

Body:

- none

Success:

- HTTP 200

```json
[
  {
    "role_id": "6dc9350e-433f-43a1-9fb2-4c76d2f9717c",
    "role_key": "project-owner",
    "display_name": "Project Owner",
    "description": "Owner role for project scope",
    "assignment_scopes": ["project"],
    "is_active": true
  }
]
```

Failure:

- HTTP 401 when unauthenticated.

### 4.5 Evaluate One Permission

URL:

- `POST /v1/rbac/evaluate`

Body:

```json
{
  "permission_key": "project.member.manage",
  "scope_type": "project",
  "scope_id": "YOUR_PROJECT_ID"
}
```

Success:

- HTTP 200

```json
{
  "allowed": true,
  "tenant_id": "riai-sec",
  "user_id": "e4ed9745-d979-425d-83cb-c371a6a6a3f6",
  "permission_key": "project.member.manage",
  "scope_type": "project",
  "scope_id": "YOUR_PROJECT_ID",
  "matched_role_keys": ["project-owner"],
  "reason": "permission_granted_via_role_assignment"
}
```

Failure:

- HTTP 401 when unauthenticated.
- HTTP 400 for invalid payload.

### 4.6 Project Roles (Project Screen Helper)

URL:

- `GET /v1/projects/roles`

Body:

- none

Success:

- HTTP 200

```json
[
  {
    "role_id": "6dc9350e-433f-43a1-9fb2-4c76d2f9717c",
    "role_name": "Project Owner",
    "description": "Owner role for project scope"
  },
  {
    "role_id": "3f3f7118-2288-4f11-9f21-5e9f59aa5114",
    "role_name": "Project Editor",
    "description": "Editor role for project scope"
  }
]
```

Failure:

- HTTP 401 when unauthenticated.

### 4.7 Project Capabilities (Recommended UI API)

URL:

- `GET /v1/projects/{project_id}/capabilities`

Body:

- none

Success:

- HTTP 200

```json
{
  "project_id": "YOUR_PROJECT_ID",
  "can_view_metadata": true,
  "can_edit_metadata": true,
  "can_manage_members": false,
  "can_archive": false,
  "can_delete": false
}
```

Failure:

- HTTP 401: unauthenticated.
- HTTP 404: project hidden/not visible to caller.
- HTTP 500: unexpected backend failure.

---

## 5. UI Handoff (Page-by-Page)

### 5.1 Project Detail Page

Do:

- Call `GET /v1/projects/{project_id}/capabilities` at page load.
- Keep capabilities in component/store state.
- Render controls from booleans:
  - Edit metadata uses `can_edit_metadata`.
  - Archive button uses `can_archive`.
  - Delete button uses `can_delete`.

Do not:

- Hardcode role-name checks for button visibility.

### 5.2 Team Members Management

Do:

- Use `GET /v1/projects/roles` (or `GET /v1/rbac/roles/options?scope_type=project`) to populate role dropdown.
- Gate member editing actions with `can_manage_members`.

Do not:

- Restrict role dropdown with hardcoded fixed strings only.

### 5.3 Sidebar and Nav Actions

Do:

- Use capability state, not raw role text, for protected actions.

### 5.4 Error UX

Do:

- Handle 403 with clear message: "You do not have permission for this action."
- Handle 404 with neutral resource message: "Project not found."
- On capability API failure, default to safe mode (hide privileged actions).

---

## 6. BFF Dev Notes

- Auth transport is cookie-based (`canvas_bff_session`) for browser requests.
- Frontend should call APIs with credentials included.
- Backend continues to enforce authorization even if UI gating is bypassed.

---

## 7. UI Code Sample

### 7.1 Capability Types and API Client

```ts
export type ProjectCapabilities = {
  project_id: string;
  can_view_metadata: boolean;
  can_edit_metadata: boolean;
  can_manage_members: boolean;
  can_archive: boolean;
  can_delete: boolean;
};

export async function getProjectCapabilities(projectId: string): Promise<ProjectCapabilities> {
  const res = await fetch(`/v1/projects/${projectId}/capabilities`, {
    method: "GET",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  });

  if (!res.ok) {
    throw new Error(`Capabilities request failed: ${res.status}`);
  }

  return res.json();
}
```

### 7.2 React Usage Pattern

```tsx
const [caps, setCaps] = useState<ProjectCapabilities | null>(null);
const [capsLoading, setCapsLoading] = useState(true);

useEffect(() => {
  let disposed = false;

  async function load() {
    try {
      setCapsLoading(true);
      const data = await getProjectCapabilities(projectId);
      if (!disposed) setCaps(data);
    } catch {
      if (!disposed) {
        // safe fallback: hide privileged actions
        setCaps({
          project_id: projectId,
          can_view_metadata: true,
          can_edit_metadata: false,
          can_manage_members: false,
          can_archive: false,
          can_delete: false,
        });
      }
    } finally {
      if (!disposed) setCapsLoading(false);
    }
  }

  load();
  return () => {
    disposed = true;
  };
}, [projectId]);

if (capsLoading) return <Spinner />;

return (
  <>
    {caps?.can_edit_metadata && <EditProjectButton />}
    {caps?.can_manage_members && <ManageMembersPanel />}
    {caps?.can_archive && <ArchiveButton />}
    {caps?.can_delete && <DeleteButton variant="danger" />}
  </>
);
```

---

## 8. Demo Sequence (Recommended)

- Run RBAC setup (permissions, roles, assignments).
- Call `GET /v1/projects/{project_id}/capabilities` as Owner, Editor, Member.
- Show different booleans returned per user.
- Show UI reacting directly to capabilities.
- Attempt forbidden action manually and show backend still returns 403/404 as expected.

---

## 9. Future OPA Migration Plan

Target:

- Keep API contracts stable while moving authorization decisions from in-service evaluation to OPA.

### 9.1 Contracts That Must Remain Stable

- `POST /v1/rbac/evaluate` request and response shape.
- `GET /v1/projects/{project_id}/capabilities` boolean fields.
- Existing 401/403/404 semantics.

### 9.2 Migration Architecture

Current decision flow:

- API -> `ProjectAuthorizationService`/`RbacService` -> DB tables.

Target decision flow:

- API -> PolicyDecisionProvider interface -> OPA (preferred) with DB evaluator fallback during transition.

Recommended provider interface:

- `evaluate(tenant_id, user_id, permission_key, scope_type, scope_id) -> {allowed, matched_role_keys, reason}`

### 9.3 Phased Rollout

Phase 0: Preparation

- Finalize canonical permission vocabulary.
- Add normalized policy input builder (subject, resource, action, context).

Phase 1: Dual-run (shadow mode)

- Keep DB evaluator authoritative.
- Execute OPA decision in parallel and log parity diffs.

Phase 2: Controlled cutover

- Enable OPA decisions by tenant feature flag.
- Keep DB evaluator as immediate rollback path.

Phase 3: OPA primary

- Move all authorization to OPA provider.
- Retain RBAC tables as source of policy data feeding OPA bundles.

### 9.4 Data and Policy Mapping

Map RBAC entities to policy input:

- `rbac_role_assignment` -> subject role bindings in scope.
- `rbac_role_permission` + `rbac_permission` -> action grants.
- scope fields (`scope_type`, `scope_id`) -> resource scope constraints.

OPA decision should continue returning:

- `allowed`
- `matched_role_keys`
- `reason`

### 9.5 Testing Strategy for OPA Cutover

- Golden decision test suite for key scenarios (owner/editor/member/outsider).
- Contract tests for `evaluate` and `capabilities` endpoints.
- Parity dashboard for shadow-mode mismatches.
- Performance SLO checks for policy latency.

### 9.6 Operational Controls

- Feature flag per tenant for OPA enablement.
- Request tracing with policy decision logs.
- Fail-safe mode: if OPA unavailable, use DB evaluator (configurable fail-open/fail-closed by environment).

---

## 10. Document Policy

- This file is the canonical RBAC handoff/spec for implementation and discussion.
- Deprecated RBAC docs were removed to avoid drift and conflicting guidance.
