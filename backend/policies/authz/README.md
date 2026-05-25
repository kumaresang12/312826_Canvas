# OPA policies

Rego policies that back project RBAC (`feat/RIAI-4515`).

- `project.rego` — Project-scope role → permission matrix that encodes AC1–AC10 of the project RBAC AC list.

## Local OPA sidecar

`backend/docker-compose.yml` runs an `opa` service that mounts this directory and serves the policies at `http://opa:8181/v1/data/canvas/authz/project`.

The Python side (`app.services.opa_policy_engine`) reads `OPA_URL` from settings (defaults to `http://opa:8181`).

When OPA is unreachable, `OpaPolicyEngine.evaluate` falls back to a Python implementation of the same role-permission matrix so dev environments without OPA don't break.

## Decision contract

Input:

```json
{
  "input": {
    "user_roles": ["owner"],
    "permission": "project.metadata.edit",
    "scope_type": "project",
    "context": {}
  }
}
```

Output (from `/v1/data/canvas/authz/project`):

```json
{
  "result": {
    "allow": true,
    "matched_roles": ["owner"]
  }
}
```
