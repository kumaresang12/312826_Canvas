# Backend RBAC Extension Guide

## Purpose

This document explains how to extend the Canvas backend RBAC system when new project-scoped API endpoints are added.  The system uses OPA (Open Policy Agent) via the centralized `312826_OPA` repo and the security-api BFF as the single source of truth for all authorization decisions.

---

## Architecture

```
Incoming request
      │
      ▼
CpRbacMiddleware (backend/src/app/middleware/cp_rbac_middleware.py)
      │  Reads: X-Workspace-Id, X-Role-Id headers
      │  Resolves action from PROJECT_ACTION_MAP
      ▼
opa_policy_engine.evaluate_project_permission()
      │  Calls: POST /api/security-api/v1/policies/decide
      │  Fallback: in-process role→permission matrix
      ▼
Allow → next handler
Deny  → 403 Forbidden
```

---

## Key Files

| File | Purpose |
|---|---|
| `backend/src/app/middleware/cp_rbac_middleware.py` | Workspace-level OPA gate — **add new endpoint mappings here** |
| `backend/src/app/services/opa_policy_engine.py` | OPA HTTP client + in-process fallback matrix |
| `backend/src/app/services/project_authorization_service.py` | Per-request project role resolver |
| `backend/src/app/main.py` | Middleware registration |
| `backend/src/app/core/config.py` | `opa_url`, `opa_project_decision_path` settings |

---

## Adding a New Gated Endpoint

### Step 1 — Add to PROJECT_ACTION_MAP

Open `backend/src/app/middleware/cp_rbac_middleware.py`:

```python
PROJECT_ACTION_MAP: dict[tuple[str, Pattern[str]], str] = {
    # …existing entries…

    # Example: new export endpoint
    ("GET", _R(r"^/v1/projects/[^/]+/export$")): "project.export",
}
```

### Step 2 — Update the in-process fallback matrix

Open `backend/src/app/services/opa_policy_engine.py` and add the action to the appropriate role(s) in `_FALLBACK_ROLE_PERMISSIONS`:

```python
_FALLBACK_ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "owner": frozenset({
        # …existing…
        "project.export",   # ← add here
    }),
    "editor": frozenset({
        "project.export",   # ← if editors should also have it
    }),
    "member": frozenset({…}),
}
```

> **Important:** The fallback matrix MUST stay in lockstep with the Rego policy in `312826_OPA/opa/policies/authz/v1/access/canvas_project.rego`.

### Step 3 — Update ProjectPermission enum

Open `backend/src/app/services/project_authorization_service.py` and add the action to `ProjectPermission`:

```python
class ProjectPermission(str, Enum):
    # …existing…
    EXPORT = "project.export"
```

### Step 4 — Inform the OPA / CP team

Send the CP team:

| Field | Value |
|---|---|
| Action string | `project.export` |
| HTTP verb + path | `GET /v1/projects/{id}/export` |
| Roles that should have it | Owner, Editor |
| access_context.category | `workspaces` |

They will update:
- `312826_controlplane-superadmin` — role definitions
- `312826_OPA` — Rego policy sync

---

## Request Headers Contract

The web frontend sends these headers on every project-scoped request:

| Header | Value | Required |
|---|---|---|
| `X-Workspace-Id` | UUID of the selected workspace | Yes |
| `X-Role-Id` | CP role UUID (e.g. `c2000000-0000-4000-8000-000000000001`) | Recommended |

The middleware reads these headers.  If `X-Workspace-Id` is absent the request is rejected with `403`.

---

## OPA Decision Payload

```json
{
  "data": {
    "jwt": {
      "azp": "canvas-web-core",
      "aud": ["canvas-backend-core"]
    },
    "api": {
      "uri": "/v1/projects/{id}",
      "verb": "PUT"
    },
    "access_context": {
      "category": "workspaces",
      "id": "<workspace_id>",
      "action": "project.metadata.edit",
      "role": "<cp_role_id>"
    }
  }
}
```

OPA response:

```json
{ "result": { "decision": "allow" } }   // or "deny"
```

---

## CP Role ID → Role Name Mapping

Maintained in `cp_rbac_middleware.py`:

| CP Role ID | Normalized Role |
|---|---|
| `c2000000-0000-4000-8000-000000000001` | `owner` |
| `c2000000-0000-4000-8000-000000000002` | `editor` |
| `c2000000-0000-4000-8000-000000000003` | `member` |

When CP adds a new role, update `_CP_ROLE_MAP` in the middleware.

---

## Fail-Open / Fail-Closed Policy

- **OPA unreachable** → the in-process fallback matrix is used (no outage).
- **Unexpected Python exception** → request is allowed through (fail-open) to avoid blocking all traffic on transient errors.  Change this behaviour to fail-closed if required for your security posture by returning `_forbidden(...)` in the `except` block.

---

## Testing Checklist

- [ ] `X-Workspace-Id` missing → 403 returned
- [ ] OPA returns `deny` → 403 returned
- [ ] OPA returns `allow` → request forwarded
- [ ] OPA unreachable → fallback matrix used, request forwarded
- [ ] New endpoint added to `PROJECT_ACTION_MAP` → gated correctly
- [ ] Fallback matrix updated for new action → in-process behavior correct
