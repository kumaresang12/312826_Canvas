# Codebase Reference — Security & Governance Control Plane

This document covers the full structure of the OPA-backed authorization
service: directory layout, data model, policy evaluation pipeline, waiver
system, and the Bruno test suite.

---

## Directory layout

```
opa/
├── openapi.yaml                  ← OpenAPI 3.0 spec for the decision endpoint
├── opa-config.yaml               ← OPA server config (decision logging, diagnostics)
├── RUNNING_BRUNO.md              ← How to start OPA and run tests
├── CODEBASE.md                   ← This file
│
├── policies/
│   └── authz/v1/
│       ├── decision.rego         ← Top-level aggregator
│       ├── identity/
│       │   ├── tenant.rego       ← Tenant existence check
│       │   ├── product.rego      ← Product derivation + enablement
│       │   └── jwt.rego          ← JWT azp/aud validation + product derivation
│       ├── access/
│       │   ├── agent.rego        ← AI agent gate + policy checks
│       │   ├── connector.rego    ← Connector gate + policy checks + waiver
│       │   ├── tool.rego         ← Tool gate + policy checks + waiver
│       │   ├── model.rego        ← LLM model gate + policy checks + waiver
│       │   ├── api.rego          ← REST endpoint + HTTP method RBAC
│       │   ├── graphql.rego      ← GraphQL type + operation RBAC
│       │   └── canvas_project.rego ← Canvas project-scope role → permission matrix
│       └── compliance/
│           ├── rbac.rego         ← Global role config (always allows)
│           └── residency.rego    ← Cross-region data movement constraints
│
├── data/v1/tenants/
│   ├── tenant_a/                 ← Canvas product tenant
│   │   ├── product_rules/        ← product_mapping.json, product configs
│   │   ├── region_rules/         ← Data residency config per region
│   │   ├── api_rules/            ← REST endpoints per role
│   │   ├── graphql_rules/        ← GraphQL operations per role
│   │   ├── agent_rules/          ← Agent definitions
│   │   ├── connector_rules/      ← Connector definitions
│   │   ├── tool_rules/           ← Tool definitions
│   │   ├── model_rules/          ← LLM model definitions
│   │   └── waiver/
│   │       ├── connector_waiver.json
│   │       ├── tool_waiver.json
│   │       └── model_waiver.json
│   └── riai-sec/                 ← Security/marketplace tenant
│       └── (same structure)
│
└── bruno_collection/             ← See bruno_collection/ at repo root
```

---

## Policy evaluation pipeline

Every request to `POST /v1/data/authz/v1/decision/decision` is evaluated by
`decision.rego`, which aggregates the results of **12 policy modules**.

```
Request
  └─► decision.rego
        ├─ tenant_isolation   → authz.v1.identity.tenant
        ├─ product_access     → authz.v1.identity.product
        ├─ jwt_validation     → authz.v1.identity.jwt
        ├─ api_access         → authz.v1.access.api
        ├─ graphql_access     → authz.v1.access.graphql
        ├─ agent_access       → authz.v1.access.agent
        ├─ connector_access   → authz.v1.access.connector
        ├─ tool_access        → authz.v1.access.tool
        ├─ model_access       → authz.v1.access.model
        ├─ project_access     → authz.v1.access.project
        ├─ rbac               → authz.v1.compliance.rbac
        └─ residency          → authz.v1.compliance.residency
```

### Decision rule

```rego
allow if {
  every _, value in policies {
    value.allow == true
  }
}
```

All twelve modules must return `allow: true`. One denial from any module denies
the whole request.

### Pass-through semantics

Every module checks whether its context key is present. If absent it returns
`allow: true` immediately and contributes no reasons. This makes the pipeline
additive: you compose the checks you need by the fields you include.

| Module | Activates when |
|--------|----------------|
| `tenant_isolation` | Always active |
| `product_access` | Always active (requires JWT for product derivation) |
| `jwt_validation` | `input.api` or `input.graphql` is present |
| `api_access` | `input.api` is present |
| `graphql_access` | `input.graphql` is present |
| `agent_access` | `input.agent` is present |
| `connector_access` | `input.connector` is present |
| `tool_access` | `input.tool` is present |
| `model_access` | `input.model` is present |
| `project_access` | `input.project` is present |
| `rbac` | Always allows (placeholder) |
| `residency` | `input.api` + `input.resource.target_region` is present |

---

## Module-by-module reference

### `identity/tenant.rego`

**Package:** `authz.v1.identity.tenant`

Validates that `tenant_id` is present and resolves to a known tenant in the
OPA data tree (`data.data.v1.tenants[tenant_id]`).

**Denial codes**

| Code | Condition |
|------|-----------|
| `TENANT_ID_REQUIRED` | `input.tenant_id` is absent |
| `TENANT_NOT_FOUND` | `input.tenant_id` does not exist in data |

---

### `identity/jwt.rego`

**Package:** `authz.v1.identity.jwt`

Derives the product from the JWT and validates `azp`/`aud` for API/GraphQL
requests.

**Product derivation** (used by `product.rego` via import):

1. Try `product_mapping[input.jwt.aud]` first (if `aud` is non-empty).
2. Fall back to `product_mapping[input.jwt.azp]`.

The `product_mapping` is stored at:
`data.data.v1.tenants[tenant_id].product_rules.product_mapping`

**Denial codes**

| Code | Condition |
|------|-----------|
| `JWT_REQUIRED` | API or GraphQL request with no `input.jwt` |
| `MISSING_AZP` | JWT present but `azp` is missing |
| `INVALID_AZP` | `azp` not found in the tenant's `product_mapping` |
| `INVALID_AUDIENCE` | `aud` present but does not match the product's allowed audiences |
| `BACKEND_CLIENT_MISSING_AUDIENCE` | Backend client (`azp` → backend client) requires `aud` but it is absent |

---

### `identity/product.rego`

**Package:** `authz.v1.identity.product`

Verifies the derived product exists in the tenant's `product_rules` and is
enabled.

**Denial codes**

| Code | Condition |
|------|-----------|
| `PRODUCT_DERIVATION_FAILED` | Neither `aud` nor `azp` resolves to a product in the mapping |
| `PRODUCT_NOT_FOUND` | Derived product does not exist in `product_rules` |
| `PRODUCT_DISABLED` | Product exists but `enabled: false` |

---

### `access/api.rego`

**Package:** `authz.v1.access.api`

Validates that at least one of the caller's roles grants access to the
requested `uri` + `action` (HTTP method) combination, using the tenant's
`api_rules`.

**Denial codes**

| Code | Condition |
|------|-----------|
| `MISSING_API_URI` | `input.api` present but `uri` missing |
| `MISSING_API_ACTION` | `input.api` present but `action` missing |
| `API_ACCESS_DENIED` | No role grants access to the specified endpoint |

---

### `access/graphql.rego`

**Package:** `authz.v1.access.graphql`

Validates that at least one of the caller's roles permits the GraphQL
`type` + `operation` combination using the tenant's `graphql_rules`.

**Denial codes**

| Code | Condition |
|------|-----------|
| `MISSING_GRAPHQL_TYPE` | `input.graphql` present but `type` missing |
| `MISSING_GRAPHQL_OPERATION` | `input.graphql` present but `operation` missing |
| `GRAPHQL_ACCESS_DENIED` | No role permits the operation |

---

### `access/canvas_project.rego`

**Package:** `authz.v1.access.project`

Project-scope RBAC for products that model project-level role membership
(Canvas being the first consumer).  Encodes the role → permission matrix
that backs AC1–AC10 of the project RBAC story.

The matrix is **global** — it is embedded in the Rego module, not stored
under any tenant.  The caller's database remains the source of truth for
"who has what role on which project"; this module owns "what each role is
allowed to do".

**Input schema**

```
input.project.project_id   — Optional. Echoed in reason payloads for tracing.
input.project.permission   — Required. Permission key, e.g. project.metadata.edit.
input.project.user_roles   — Required. Caller's role(s) on this project
                              (owner / editor / member). Caller is expected
                              to normalize tenant-specific aliases before
                              sending so the matrix stays concise.
```

**Gate checks** (hard exits — evaluated in order):

1. `input.project.permission` must be present.
2. `input.project.user_roles` must be a non-empty array.  An empty list
   collapses to `PROJECT_ACCESS_DENIED` so that a non-member receives the
   same reason as a request that simply omitted the role list — by design,
   this prevents OPA reasons from leaking project existence to non-members
   (AC8).

**Policy check**

3. At least one role in `user_roles` must list the requested permission in
   the canonical role → permission matrix.

**Role → permission matrix** (lockstep with AC1–AC10):

| Role | Permissions |
|------|-------------|
| `owner`  | `project.metadata.view`, `project.metadata.edit`, `project.member.manage`, `project.archive`, `project.delete`, `project.session.create`, `project.journey.create`, `project.journey.view_all` |
| `editor` | `project.metadata.view`, `project.metadata.edit`, `project.member.manage`, `project.session.create`, `project.journey.create` |
| `member` | `project.metadata.view`, `project.session.create`, `project.journey.create` |

**Pass-through:** if `input.project` is absent the module returns
`allow: true` so the central decision endpoint stays reusable for
non-project flows.

**Allow response shape** adds `matched_roles` (sorted) for downstream
"effective role" resolution and audit logging:

```json
{
  "allow": true,
  "reasons": [],
  "matched_roles": ["owner"]
}
```

**Denial codes**

| Code | Phase | Condition |
|------|-------|-----------|
| `PROJECT_PERMISSION_REQUIRED` | Gate | `input.project` present but `permission` missing |
| `PROJECT_ACCESS_DENIED` | Gate | `user_roles` missing or empty (AC8 — no project existence leak) |
| `PROJECT_PERMISSION_DENIED` | Policy | None of the supplied roles grant the requested permission |

**Caller responsibilities (BFF):**

- Resolve the caller's project role(s) from the BFF's database and pass
  them under `input.project.user_roles`.
- Enforce AC2's "owner role cannot be assigned through `project.member.manage`"
  rule at the API layer (the matrix grants `project.member.manage` to both
  `owner` and `editor`; the BFF rejects requests that would assign the
  `owner` role unless they go through the explicit ownership-transfer flow).
- Map any deny decision to a 403 / 404 as appropriate, treating
  `PROJECT_ACCESS_DENIED` as 404 to preserve AC8's no-leak guarantee.

---

### `access/agent.rego`

**Package:** `authz.v1.access.agent`

Two-phase evaluation for AI agent access.

**Gate checks** (hard exits — evaluated in order, first failure returns):

1. `agent_id` must be present in `input.agent`
2. Agent must exist in `data.data.v1.tenants[tenant_id].agent_rules`
3. Agent must have `enabled: true`
4. `input.jwt` must be present
5. `input.jwt.azp` must be present
6. `azp` (and optionally `aud`) must match one of the agent's `associated_clients`

**Policy checks** (evaluated in parallel — all failures reported):

| Check | Description |
|-------|-------------|
| Calling agent | If `source_agent_id` is set, it must appear in `allowed_calling_agents` (or `"*"`) |
| Role | At least one of the caller's roles must be in `allowed_roles` |
| Tool scope | Every tool in `input.agent.tools` must be in `allowed_tools` (or `"*"`) |
| Connector scope | Every connector in `input.agent.connectors` must be in `allowed_connectors` (or `"*"`) |

**Denial codes**

| Code | Phase | Condition |
|------|-------|-----------|
| `AGENT_ID_REQUIRED` | Gate | `agent_id` missing |
| `AGENT_NOT_FOUND` | Gate | Agent not in tenant data |
| `AGENT_DISABLED` | Gate | `enabled: false` |
| `AGENT_JWT_REQUIRED` | Gate | No `input.jwt` |
| `AGENT_AZP_REQUIRED` | Gate | No `input.jwt.azp` |
| `AGENT_CLIENT_NOT_AUTHORIZED` | Gate | `azp`/`aud` not in `associated_clients` |
| `CALLING_AGENT_DENIED` | Policy | `source_agent_id` not in `allowed_calling_agents` |
| `AGENT_ROLE_DENIED` | Policy | No matching role |
| `AGENT_TOOL_DENIED` | Policy | A requested tool not in `allowed_tools` |
| `AGENT_CONNECTOR_DENIED` | Policy | A requested connector not in `allowed_connectors` |

---

### `access/connector.rego`

**Package:** `authz.v1.access.connector`

Two-phase evaluation for data connector access.

**Gate checks:**

1. `connector_id` must be present
2. Connector must exist in `data.data.v1.tenants[tenant_id].connector_rules`
3. Connector must have `enabled: true`

**Policy checks** (all failures reported simultaneously):

| Check | Field compared |
|-------|---------------|
| Region | `input.region` vs `allowed_regions` (supports `"*"`) |
| Classification | `input.classification_context.data_class` vs `allowed_classifications` (supports `"*"`) |
| Role | `input.identity.roles` vs `allowed_roles` |
| Action | `input.connector.action` vs `allowed_actions` |

**Waiver override** — see [Waiver system](#waiver-system).

**Denial codes**

| Code | Phase |
|------|-------|
| `CONNECTOR_ID_REQUIRED` | Gate |
| `CONNECTOR_NOT_FOUND` | Gate |
| `CONNECTOR_DISABLED` | Gate |
| `CONNECTOR_REGION_DENIED` | Policy |
| `CONNECTOR_CLASSIFICATION_DENIED` | Policy |
| `CONNECTOR_ROLE_DENIED` | Policy |
| `CONNECTOR_ACTION_DENIED` | Policy |

---

### `access/tool.rego`

**Package:** `authz.v1.access.tool`

Identical structure to `connector.rego` but operates on tools.

**Gate checks:**

1. `tool_id` must be present
2. Tool must exist in `data.data.v1.tenants[tenant_id].tool_rules`
3. Tool must have `enabled: true`

**Policy checks:**

| Check | Field compared |
|-------|---------------|
| Region | `input.region` vs `allowed_regions` (supports `"*"`) |
| Classification | `input.classification_context.data_class` vs `allowed_classifications` (supports `"*"`) |
| Role | `input.identity.roles` vs `allowed_roles` |
| Action | `input.tool.action` vs `allowed_actions` |

**Denial codes**

| Code | Phase |
|------|-------|
| `TOOL_ID_REQUIRED` | Gate |
| `TOOL_NOT_FOUND` | Gate |
| `TOOL_DISABLED` | Gate |
| `TOOL_REGION_DENIED` | Policy |
| `TOOL_CLASSIFICATION_DENIED` | Policy |
| `TOOL_ROLE_DENIED` | Policy |
| `TOOL_ACTION_DENIED` | Policy |

---

### `access/model.rego`

**Package:** `authz.v1.access.model`

Two-phase evaluation for LLM model access. Identical structure to
`connector.rego` / `tool.rego` but uses `usage_type` instead of `action`.

**Gate checks:**

1. `model_id` must be present in `input.model`
2. Model must exist in `data.data.v1.tenants[tenant_id].model_rules`
3. Model must have `enabled: true`

**Policy checks** (all failures reported simultaneously):

| Check | Field compared |
|-------|---------------|
| Region | `input.region` vs `allowed_regions` (supports `"*"`) |
| Classification | `input.classification_context.data_class` vs `allowed_classifications` (supports `"*"`) |
| Role | `input.identity.roles` vs `allowed_roles` |
| Usage type | `input.model.usage_type` vs `allowed_usage_types` (supports `"*"`) |

**Waiver override** — see [Waiver system](#waiver-system). Uses `usage_type`
instead of `action` for waiver matching.

**Denial codes**

| Code | Phase |
|------|-------|
| `MODEL_ID_REQUIRED` | Gate |
| `MODEL_NOT_FOUND` | Gate |
| `MODEL_DISABLED` | Gate |
| `MODEL_REGION_DENIED` | Policy |
| `MODEL_CLASSIFICATION_DENIED` | Policy |
| `MODEL_ROLE_DENIED` | Policy |
| `MODEL_USAGE_TYPE_DENIED` | Policy |

---

### `compliance/residency.rego`

**Package:** `authz.v1.compliance.residency`

Only activates for API requests (`input.api` present).

Checks `input.resource.target_region` against `input.region`:

- `restricted` data → cross-region movement **always denied**
- `confidential` data → cross-region allowed only if the tenant's
  `region_rules[region].data_residency.confidential.allow_cross_region` is
  `true` and `target_region` is in the `allowed_regions` list (or the list
  contains `"*"`)

**Denial codes**

| Code | Condition |
|------|-----------|
| `CROSS_REGION_RESTRICTED` | Restricted data moved across regions |
| `CROSS_REGION_NOT_ALLOWED` | Confidential data moved to a region not in the tenant's allow-list |

---

## Waiver system

Connector and tool policies support **active waiver overrides**. Model
policies also support waivers using `usage_type` instead of `action`. Waivers
apply only to **policy-level** check failures — gate failures (not found,
disabled) are never overrideable.

### Data structure

Waivers are stored per tenant per resource type as an **array** keyed by
resource ID, enabling multiple waivers per resource:

```json
{
  "connector_waiver": {
    "connector-restricted-source": [
      {
        "waiver_id": "waiver-conn-001",
        "action": "write",
        "classification": "restricted",
        "region": "us-east-1",
        "expires_at": "2027-03-01T00:00:00Z",
        "approved_by": "sec-admin-uuid-001",
        "scope_resource_type": "connector",
        "justification": "..."
      },
      {
        "waiver_id": "waiver-conn-002",
        "action": "read",
        "classification": "restricted",
        "region": "us-east-1",
        "expires_at": "2027-03-01T00:00:00Z",
        "approved_by": "sec-admin-uuid-001",
        "scope_resource_type": "connector",
        "justification": "..."
      }
    ]
  }
}
```

### Matching logic

The policy iterates the array and selects the **first** entry satisfying all
of:

1. `expires_at` > current time (not expired)
2. `action` matches — `"*"` wildcard, no action in request, or exact match
3. `classification` matches — `"*"` wildcard, no classification in request, or exact match
4. `region` matches — `"*"` wildcard, region field absent from waiver entry, no region in request, or exact match

```rego
active_waiver := w if {
    some w in data.data.v1.tenants[input.tenant_id].waiver.connector_waiver[input.connector.connector_id]
    time.parse_rfc3339_ns(w.expires_at) > time.now_ns()
    waiver_action_matches(w)
    waiver_classification_matches(w)
    waiver_region_matches(w)
}
```

### Response shape

When a waiver fires:

```json
"waivers_applied": [
  {
    "policy": "connector_access",
    "waiver_id": "waiver-conn-002",
    "approved_by": "sec-admin-uuid-001",
    "expires_at": "2027-03-01T00:00:00Z",
    "overridden_reasons": [
      { "code": "CONNECTOR_CLASSIFICATION_DENIED", ... }
    ]
  }
]
```

`policy` is injected by `decision.rego` so downstream services know which
module applied the waiver.

---

## Tenant data model

### Product mapping

Every JWT `azp` or `aud` must resolve to a product via:

```
data.data.v1.tenants[tenant_id].product_rules.product_mapping
```

Example (`product_mapping.json`):

```json
{
  "product_mapping": {
    "canvas-web-core": "canvas",
    "canvas-backend-core": "canvas",
    "canvas-web-agent": "canvas",
    "asset-research-agent": "canvas",
    "marketplace-web-core": "marketplace"
  }
}
```

`aud` is tried first; `azp` is the fallback when `aud` is absent or empty.

### Connector rule schema

```json
{
  "connector-asset-store": {
    "enabled": true,
    "description": "...",
    "allowed_regions": ["us-east-1", "us-west-2"],
    "allowed_classifications": ["public", "internal", "confidential"],
    "allowed_roles": ["admin", "manager", "user"],
    "allowed_actions": ["read", "write", "execute"]
  }
}
```

Use `"*"` in `allowed_regions` or `allowed_classifications` to bypass that
check for all values.

### Tool rule schema

Identical to the connector schema but nested under `tool_rules`:

```json
{
  "tool-image-gen": {
    "enabled": true,
    "description": "...",
    "allowed_regions": ["us-east-1", "us-west-2"],
    "allowed_classifications": ["public", "internal", "confidential"],
    "allowed_roles": ["admin", "manager", "user"],
    "allowed_actions": ["execute"]
  }
}
```

### Model rule schema

Similar to the connector/tool schema but uses `allowed_usage_types` instead of
`allowed_actions`, nested under `model_rules`:

```json
{
  "gpt-4o": {
    "enabled": true,
    "description": "...",
    "allowed_regions": ["us-east-1", "us-west-2"],
    "allowed_classifications": ["public", "internal", "confidential"],
    "allowed_roles": ["admin", "manager", "user"],
    "allowed_usage_types": ["chat", "summarization", "embeddings"]
  }
}
```

Supported `usage_type` values: `chat`, `summarization`, `embeddings`,
`image_generation`. Use `"*"` in any `allowed_*` field to bypass that check.

### Agent rule schema

```json
{
  "canvas-design-assistant": {
    "enabled": true,
    "description": "...",
    "associated_clients": [
      { "name": "canvas-web-agent",    "allowed_audience": "canvas-backend-core" },
      { "name": "asset-research-agent","allowed_audience": "canvas-backend-core" }
    ],
    "allowed_roles": ["admin", "manager", "user"],
    "allowed_calling_agents": [],
    "allowed_tools": ["tool-image-gen", "tool-color-palette", "tool-layout-suggest"],
    "allowed_connectors": ["connector-asset-store", "connector-template-db"]
  }
}
```

`allowed_calling_agents: []` means no agent-to-agent calls are permitted.
Use `["*"]` to allow any caller agent.

---

## OPA data loading

OPA is started with two path arguments:

```
/policies/policies   ← .rego policy files
/policies            ← .json data files under data/
```

**How JSON data merges into the OPA data tree:**

OPA merges the top-level object key from each JSON file into the namespace
represented by the directory path. The file name is **not** a path segment.

Example: `opa/data/v1/tenants/tenant_a/connector_rules/connector-asset-store.json`

```json
{ "connector-asset-store": { ... } }
```

Becomes accessible as:

```rego
data.data.v1.tenants.tenant_a.connector_rules["connector-asset-store"]
```

This means:
- Multiple connector rule files under the same directory merge into a single
  object at `connector_rules`.
- The top-level key inside each file **must** be the resource ID.

---

## Bruno test suite structure

Tests are organized by feature area. Each `.bru` file contains:

1. **HTTP method + URL** — always `POST http://localhost:8181/v1/data/authz/v1/decision/decision`
2. **Request body** — the `input` document
3. **Pre-request script** — generates UUIDs for `trace_context`
4. **Tests block** — assertions on `res.getBody().result`

### Assertion patterns

**Checking a decision:**

```js
expect(result.decision).to.equal("allow");
```

**Checking a specific denial code:**

```js
expect(result.reasons.some(r => r.code === "CONNECTOR_REGION_DENIED")).to.be.true;
```

**Checking waiver metadata:**

```js
const w = result.waivers_applied[0];
expect(w.waiver_id).to.equal("waiver-conn-002");
expect(w.policy).to.equal("connector_access");
expect(w.overridden_reasons).to.have.length(1);
expect(w.overridden_reasons[0].code).to.equal("CONNECTOR_CLASSIFICATION_DENIED");
```

### Test naming convention

```
TC-{number}-{Description-Kebab-Case}.bru
```

Numbers are globally unique across all folders. Gaps in the number sequence
are intentional (test cases were removed without renumbering).

---

## Adding new waivers

1. Open (or create) the relevant waiver JSON file:
   - Connector: `opa/data/v1/tenants/<tenant>/waiver/connector_waiver.json`
   - Tool: `opa/data/v1/tenants/<tenant>/waiver/tool_waiver.json`
   - Model: `opa/data/v1/tenants/<tenant>/waiver/model_waiver.json`

2. Add a new entry to the resource's array:

```json
{
  "connector_waiver": {
    "connector-my-resource": [
      {
        "waiver_id": "waiver-conn-XXX",
        "action": "read",
        "classification": "confidential",
        "region": "us-east-1",
        "expires_at": "2027-06-01T00:00:00Z",
        "approved_by": "approver-uuid",
        "scope_resource_type": "connector",
        "justification": "Reason for exception"
      }
    ]
  }
}
```

Use `"region": "*"` to make the waiver apply across all regions, or omit `region` entirely for the same effect.

3. Restart OPA (`docker stop opa-authz && docker rm opa-authz` then `docker run …`).

4. Verify with a Bruno test or direct `curl` that the waiver fires only for
   the exact `action`+`classification` combination specified.

---

## Adding new tenants

1. Create the directory: `opa/data/v1/tenants/<tenant-id>/`
2. Populate sub-directories following the existing `tenant_a` layout.
3. At minimum, provide:
   - `product_rules/product_mapping.json`
   - At least one product config JSON
4. Restart OPA.
5. The new tenant is immediately available — no policy changes required.
