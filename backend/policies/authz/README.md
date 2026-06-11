# Project authorization (OPA)

The Rego policy that backs project RBAC has moved to the centralized OPA
repository and is no longer maintained in this repo.

- **Source of truth:** `312826_OPA` →
  `opa/policies/authz/v1/access/canvas_project.rego` (package
  `authz.v1.access.canvas_project`).
- **Decision endpoint (deployed):** `POST /v1/policies/decide` on the
  security-api BFF (`/api/security-api`).  The BFF forwards to the central
  OPA aggregator (`authz.v1.decision` in `312826_OPA`), which evaluates
  twelve policy modules including `project_access`.
- **Direct OPA (local):** `POST /v1/data/authz/v1/decision/decision` when
  calling OPA without the security-api wrapper.

## Python client

`app.services.opa_policy_engine.evaluate_project_permission` posts the
standard decision-endpoint input contract and reads `result.decision` from
the response:

```python
decision = evaluate_project_permission(
    tenant_id=tenant_id,
    user_id=user_id,
    user_roles=["owner"],            # caller's role(s) on the target project
    permission_key="project.metadata.edit",
    project_id=str(project_id),
    jwt_claims={"azp": "canvas-backend-core", "aud": "canvas-backend-core"},
)
if not decision.allow:
    raise ForbiddenError("Access to project denied")
```

`settings.opa_url` controls the base URL; `settings.opa_project_decision_path`
defaults to `v1/policies/decide` for the security-api BFF.  Set
`authz/v1/decision/decision` when pointing `opa_url` at a direct OPA instance.
When `opa_url` is empty (e.g. local dev without OPA) the engine falls back
to an in-process copy of the role → permission matrix.  The fallback **must
stay in lockstep** with the central Rego module.

## Caller responsibilities

The BFF still owns membership data and pre-call enforcement:

1. Resolve the caller's project role from the BFF database and pass it via
   `user_roles`.  An empty list is treated by OPA as `PROJECT_ACCESS_DENIED`
   (AC8 — no leak of project existence).
2. AC2's "owner role cannot be granted via `project.member.manage`" rule is
   enforced at the API layer: reject any request that would assign the
   `owner` role unless it goes through the explicit ownership-transfer
   flow.
3. Map deny decisions to 403 / 404 as appropriate (treat
   `PROJECT_ACCESS_DENIED` as 404 to preserve AC8).
