# RBAC Final Spec (Canvas-First, OPA-Ready)

Status: Final (current source of truth)

This document consolidates and supersedes prior RBAC documents in this repository.

Supersedes:

- RBAC-Dynamic-Service-Usage.md
- RBAC-Canvas-First-Implementation-Plan.md
- RBAC-Project-Scope-Spec.md
- RBAC-OPA-Design-Spec.md

## 1. Goal

Provide a dynamic, tenant-scoped, database-backed RBAC system in Canvas that:

- avoids hardcoded role checks in application code,
- supports CRUD for permissions/roles/assignments,
- supports runtime permission evaluation,
- enforces secure defaults and resource visibility rules,
- preserves a migration seam to an OPA decision provider without API contract changes.

## 2. Implemented Architecture

Backend implementation includes:

- RBAC data model in DB and SQLModel entities.
- RBAC service for CRUD and permission evaluation.
- RBAC API endpoints under /v1/rbac.
- Authorization helpers for route-level and service-level enforcement.
- Web API client for RBAC management and evaluation.

Key backend files:

- backend/src/app/db/models.py
- backend/src/app/models/rbac.py
- backend/src/app/services/rbac_service.py
- backend/src/app/services/rbac_authorization_service.py
- backend/src/app/middleware/rbac.py
- backend/src/app/api/v1/rbac.py
- backend/src/app/api/router.py

Key web file:

- web/src/api/rbac-api.ts

## 3. Data Model

Tables:

- rbac_permission
- rbac_role
- rbac_role_permission
- rbac_role_assignment

Design notes:

- Tenant-scoped uniqueness for permission_key and role_key.
- Role-to-permission mapping through join table.
- Scoped assignment by scope_type and scope_id.
- Soft-delete behavior via is_active where applicable.

Migration:

- backend/migrations/versions/2c7a9e4b1d3f_add_dynamic_rbac_tables.py

## 4. API Surface

RBAC endpoints (prefix: /v1/rbac):

- POST /permissions
- GET /permissions
- PATCH /permissions/{permission_id}
- DELETE /permissions/{permission_id}
- POST /roles
- GET /roles
- PATCH /roles/{role_id}
- PUT /roles/{role_id}/permissions
- DELETE /roles/{role_id}
- POST /assignments
- GET /assignments
- DELETE /assignments/{assignment_id}
- POST /evaluate

## 5. Authorization Rules

### 5.1 RBAC Admin Guard

Management endpoints for permissions/roles/assignments require Tenant Admin-equivalent role.

Accepted admin aliases include:

- tenant admin
- tenant_admin
- tenant-admin
- admin

Evaluate endpoint does not require Tenant Admin; it requires authenticated tenant/user context.

### 5.2 Evaluation Rules

Permission evaluation behavior:

- Permission key must exist and be active for tenant.
- Only active assignments and active roles are considered.
- Tenant-scope assignment grants across all scopes in tenant.
- Scoped assignments require matching scope_type and scope_id.
- Decision returns:
  - allowed: boolean
  - matched_role_keys: list
  - reason: diagnostic string

### 5.3 Error Semantics

Use consistent denial semantics:

- 404 for inaccessible resources where existence should not be disclosed.
- 403 for disallowed actions on accessible resources.
- Session privacy remains strict owner-only (not broadened by project role alone).

## 6. Scope Behavior Baseline

Project behavior baseline already applied in Canvas:

- Project Owner sees all project sessions/journeys.
- Project Editor/Member see own-only where enforced.

This remains compatible with dynamic RBAC assignment and evaluate flow.

## 7. Backend Integration Patterns

### 7.1 Route-Level Enforcement

Use dependency-based authorization for endpoint protection.

### 7.2 Service-Level Enforcement

Use service helper checks for non-route paths (background jobs or internal orchestration).

## 8. Web Integration Patterns

Use RBAC web API client for:

- Permission CRUD
- Role CRUD and role-permission updates
- Assignment CRUD
- evaluatePermission runtime checks for capability-driven UI behavior

## 9. Testing and Validation

Current RBAC validation includes:

- API tests for admin guard and evaluate response contract.
- Service tests for tenant-scope and scoped-assignment evaluate behavior.

Primary test modules:

- backend/tests/test_rbac_api.py
- backend/tests/test_rbac_service.py

## 10. OPA Migration Seam

OPA migration is intentionally contract-preserving.

Do not change external evaluate contract during migration.

Migration path:

1. Keep /v1/rbac/evaluate request/response stable.
2. Swap decision provider internals from local DB evaluator to OPA provider.
3. Run parity tests between local and OPA decisions.
4. Gradually shift scopes to OPA and retire local evaluator once parity is proven.

## 11. Operational Notes

Environment and testing notes in this workspace:

- Backend tests require PYTHONPATH to include backend/src.
- Missing venv packages can cause import failures (for example fastapi, sqlmodel).

Recommended backend test command from backend folder:

- Set PYTHONPATH=backend/src
- python -m unittest tests.test_rbac_api tests.test_rbac_service

## 12. Ownership and Change Policy

- This file is the only active RBAC spec in docs/specs.
- Any future RBAC design or implementation updates must be applied here first.
- Legacy RBAC docs are retained only as archived context pointers.
