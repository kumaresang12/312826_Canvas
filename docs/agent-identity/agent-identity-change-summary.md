# Agent Identity System — Implementation Summary & Hand-off (RIAI-6196)

This document is the single source of truth for the Agent Identity System work:
**what** was built, **where** every change lives, **how** to run the tests, and
**how** to raise the PR. It complements:

- `agent-identity-system-guide.md` — the original design guide (the "what good looks like").
- `agent-identity-implementation-plan.md` — the phased plan with per-phase acceptance criteria and "as-built" status notes.
- `permission-taxonomy.md` — canonical permission list & per-type policy.
- `rollout-runbook.md` — flag-flip sequence, back-fill verification SQL, downgrade steps.
- `least-privilege-review.md` — quarterly permission review runbook.

---

## 1. What we built (and why)

We added a complete **Agent Identity System** to Canvas so that every agent has a
first-class, governed identity rather than being an anonymous deployment:

- **Stable identity**: each agent gets a prefixed, time-sortable `public_id`
  (`agt_<ULID>`), an owner, a team, an `agent_type`, an explicit permission set,
  and an optional expiry.
- **Lifecycle**: agents can be `active → suspended → active` and (terminally)
  `decommissioned`, with paired audit events and credential revocation on
  state changes.
- **Authorization**: a least-privilege permission taxonomy enforced both
  server-side (422 on out-of-scope grants) and at invoke-time via a local
  fast-path plus an optional OPA decision (log-only → enforce).
- **Credentials & tokens**: issue/rotate/revoke agent credentials (raw key shown
  once; hash stored; optionally backed by AWS Secrets Manager) and short-lived,
  optionally context-bound identity tokens.
- **Audit hardening**: append-only audit rows and recursive redaction of
  sensitive values before persistence.
- **Runtime injection**: generated agent runtimes receive their identity,
  enforce permissions on tool calls, emit structured audit lines, and resolve
  credentials from Secrets Manager.
- **Frontend**: the creation wizard captures identity + permissions; the agents
  list shows lifecycle/expiry and offers role-gated lifecycle & credential actions.

**Everything is feature-flagged and OFF by default** — merging the branch is a
no-op until the flags are flipped per environment.

---

## 2. Feature flags & configuration

All settings live in `backend/src/app/core/config.py` and are documented in
`backend/.env.example`.

| Setting | Default | Meaning |
| --- | --- | --- |
| `agent_identity_enabled` | `false` | Master switch (schema use, lifecycle gate, authz, credentials, tokens). |
| `agent_default_ttl_days` | `90` | Default expiry applied to a new identity (`0` disables). |
| `agent_token_ttl_minutes` | `60` | TTL for short-lived identity tokens. |
| `agent_credential_ttl_hours` | `24` | TTL for issued credentials. |
| `opa_decision_url` | `""` | OPA decision endpoint; empty = local fast-path only. |
| `opa_enforce` | `false` | `false` = log-only denials; `true` = return 403. |
| `opa_fail_open` | `false` | OPA unreachable: `false` = fail-closed (deny). |
| `agent_token_signing_secret` | `""` | Local token signer key; empty disables local issuance. |
| `agent_token_algorithm` | `HS256` | JWS algorithm for local tokens. |
| `agent_secrets_manager_enabled` | `false` | Store raw credentials in AWS Secrets Manager. |
| `agent_secrets_prefix` | (see env) | Secrets Manager name prefix for agent credentials. |

---

## 3. Phase-by-phase summary

| Phase | Theme | Highlights |
| --- | --- | --- |
| P0 | Foundations | `core/ids.py` (ULID prefixed IDs), `python-ulid` dep, config flags, `.env.example`. |
| P1 | Schema & IDs | Identity columns on `agent`, Pydantic identity models, idempotent migration + back-fill. |
| P2 | Registry & lifecycle | `agent_identity_service` (suspend/reinstate/decommission), lifecycle jobs, invoke gate. |
| P3 | Permissions & OPA | `core/permissions.py` taxonomy, `authorization_service` (local + OPA), 422 validation. |
| P4 | Auth & credentials | `credential_service`, `agent_token_service`, `AgentCredential` table + migration, API. |
| P5 | Audit hardening | Append-only audit migration + recursive redaction in `audit_service`. |
| P6 | Runtime injection | Generated `agent_identity.py`, permission-guarded tools, audit lines, Lambda env wiring. |
| P7 | Security hardening | Secrets Manager (`agent_secrets`), `anomaly_service`, token binding, least-privilege runbook. |
| P8 | Frontend | Wizard identity fields + permission selector, review summary, lifecycle/credential UI. |
| P9 | Testing & rollout | Backend/web/OPA tests, rollout runbook, back-fill/downgrade verification. |

---

## 4. Complete file inventory

Scoped to the 7 agent-identity commits (`55510951..HEAD`). **45 files, ~4,460 insertions.**

### 4.1 Backend — core & config

| File | Status | Purpose |
| --- | --- | --- |
| `backend/src/app/core/ids.py` | **new** | Prefixed, ULID-based, time-sortable IDs (`agt_`, `cred_`, `tok_`, `aud_`) + validation. |
| `backend/src/app/core/permissions.py` | **new** | Permission catalogue, per-`agent_type` policy, `validate_permissions` (422), `PermissionScopeError`. |
| `backend/src/app/core/config.py` | modified | All Agent Identity feature flags / TTLs / OPA / secrets settings. |
| `backend/.env.example` | modified | Documents every new env var. |
| `backend/pyproject.toml` | modified | Adds `python-ulid` dependency. |

### 4.2 Backend — data model & migrations

| File | Status | Purpose |
| --- | --- | --- |
| `backend/src/app/db/models.py` | modified | Identity columns on `Agent`; new `AgentCredential` SQLModel. |
| `backend/src/app/models/agent.py` | modified | Pydantic identity fields, lifecycle/credential request models, wildcard-permission validator. |
| `backend/migrations/versions/b1d2e3f4a5c6_add_agent_identity_columns.py` | **new** | Idempotent identity columns + back-fill (`public_id`, `owner_id`, lifecycle) + downgrade. |
| `backend/migrations/versions/d3f4a5b6c7e8_add_agent_credential_table.py` | **new** | Creates `agent_credential` table (idempotent). |
| `backend/migrations/versions/c2e3f4a5b6d7_audit_events_append_only.py` | **new** | Append-only hardening for audit rows. |

### 4.3 Backend — services & utils

| File | Status | Purpose |
| --- | --- | --- |
| `backend/src/app/services/agent_identity_service.py` | **new** | Registry/lifecycle: suspend/reinstate/decommission, invoke gate, identity snapshots, audit. |
| `backend/src/app/services/authorization_service.py` | **new** | Local fast-path + OPA decision, `require_invoke`, denial auditing. |
| `backend/src/app/services/credential_service.py` | **new** | Issue/rotate/revoke/verify/list credentials; Secrets Manager integration; audit. |
| `backend/src/app/services/agent_token_service.py` | **new** | Issue/verify/revoke short-lived identity tokens; token binding (`bnd`). |
| `backend/src/app/services/agent_lifecycle_jobs.py` | **new** | Scheduled expiry → auto-decommission job. |
| `backend/src/app/services/anomaly_service.py` | **new** | Denied-rate / multi-IP / out-of-scope detectors + `run_anomaly_scan`. |
| `backend/src/app/utils/agent_secrets.py` | **new** | AWS Secrets Manager store/get/delete helpers (feature-flagged, best-effort). |
| `backend/src/app/services/audit_service.py` | modified | Sensitive-key redaction (`_redact`) before persistence. |
| `backend/src/app/services/agent_build_service.py` | modified | Persist/return identity fields on create/read. |
| `backend/src/app/services/http_agent_service.py` | modified | Generates `agent_identity.py`, permission-guarded tools, audit lines, identity env. |
| `backend/src/app/services/lambda_agent_service.py` | modified | Injects identity + credential-secret reference into Lambda env; packages identity files. |

### 4.4 Backend — API

| File | Status | Purpose |
| --- | --- | --- |
| `backend/src/app/api/v1/agent.py` | modified | Invoke authorization gate; lifecycle endpoints; credential endpoints; tool-call audits. |

### 4.5 Backend — tests (new)

| File | Covers |
| --- | --- |
| `backend/tests/test_agent_identity_ids.py` | ID format, prefixes, uniqueness, validation. |
| `backend/tests/test_agent_permissions.py` | Policy lookup, subset/empty, wildcard + out-of-scope 422s. |
| `backend/tests/test_agent_authorization_service.py` | `_is_expired`, `check`, `_opa_input`, `require_invoke` paths (registry/OPA/audit stubbed). |
| `backend/tests/test_agent_token_service.py` | Issue/verify/revoke, tamper, binding match/mismatch, inactive/unknown agent. |
| `backend/tests/test_audit_redaction.py` | Sensitive-key detection + recursive redaction. |

### 4.6 Frontend (`web/`)

| File | Status | Purpose |
| --- | --- | --- |
| `web/src/components/agent-creation/types.ts` | modified | `AgentCreationState` identity fields + taxonomy mirror (`AGENT_TYPE_OPTIONS`, `AGENT_PERMISSION_POLICY`, `allowedPermissionsFor`). |
| `web/src/components/agent-creation/CreateAgentIdentity.tsx` | modified | Wizard fields: agent type, owner, team, expiry + type-scoped permission selector. |
| `web/src/components/agent-creation/CreateAgentPage.tsx` | modified | Sends identity in `buildAgent`; hydrates from `initialAgent` (edit mode). |
| `web/src/components/agent-creation/ReviewAndPublish.tsx` | modified | "Identity & Access" review summary card. |
| `web/src/api/agent-api.ts` | modified | Identity types + `suspend/reinstate/decommission` + credential helpers. |
| `web/src/pages/AgentsPage.tsx` | modified | Lifecycle/expiry badges + role-gated action menu (`canManageAgents`), one-time key notice. |
| `web/tests/components/agentIdentityTaxonomy.test.ts` | **new** | Taxonomy + role-gating unit tests. |
| `web/tests/components/CreateAgentIdentity.test.tsx` | **new** | Wizard render + type-scoped permission pruning. |

### 4.7 OPA (`opa/bruno_collection/.../21-Agent-Identity-Invoke/`)

| File | Status | Purpose |
| --- | --- | --- |
| `folder.bru` | **new** | New bruno folder (seq 21). |
| `TC-246-Agent-Identity-Invoke-Allowed.bru` | **new** | Backend-shaped `agent:invoke` → allow. |
| `TC-247-...-Unknown-Agent-Denied.bru` | **new** | Unregistered `public_id` → `AGENT_NOT_FOUND`. |
| `TC-248-...-Missing-AZP-Denied.bru` | **new** | Empty `jwt` → `AZP_REQUIRED_FOR_AGENT`. |
| `TC-249-...-Role-Denied.bru` | **new** | Out-of-scope role → `AGENT_ROLE_ACCESS_DENIED`. |

### 4.8 Docs (`docs/agent-identity/`)

`agent-identity-system-guide.md` (source guide), `agent-identity-implementation-plan.md`,
`permission-taxonomy.md`, `least-privilege-review.md`, `rollout-runbook.md`, and this file.

---

## 5. Data model & schema changes

**`agent` table — new columns** (migration `b1d2e3f4a5c6`):
`public_id` (unique, `^agt_[0-9A-HJKMNP-TV-Z]{26}$`), `owner_id`, `team`,
`agent_type`, `permissions` (JSONB), `expires_at`, `lifecycle_status`
(`active|suspended|decommissioned`, CHECK-constrained), `agent_metadata` (JSONB).
Existing rows are back-filled (`owner_id = user_id`, deterministic `public_id`).

**`agent_credential` table — new** (migration `d3f4a5b6c7e8`): `cred_id`,
`agent_id`, `tenant_id`, `key_hash`, `key_prefix`, `status`, `created_by`,
`created_at`, `expires_at`, `revoked_at`, `revoke_reason` (+ indexes/constraints).

**Audit rows** (migration `c2e3f4a5b6d7`): append-only hardening.

---

## 6. New API endpoints (`/v1/agents`)

All gated by `agent_identity_enabled`; tenant-scoped; emit audit events.

| Method & path | Purpose |
| --- | --- |
| `POST /{agent_id}/suspend` | Suspend (blocks invocation; revokes credentials). |
| `POST /{agent_id}/reinstate` | Reinstate a suspended agent. |
| `POST /{agent_id}/decommission` | Terminal retire (sets expiry; revokes credentials). |
| `POST /{agent_id}/credentials` | Issue a credential (raw key returned once). |
| `POST /{agent_id}/credentials/rotate` | Rotate (new key; old expires after grace). |
| `GET /{agent_id}/credentials` | List credential metadata (no secrets). |
| `DELETE /{agent_id}/credentials` | Revoke all active credentials. |

Invoke/execute paths now call `authorization_service.require_invoke` and record
`agent.tool_call` / `agent.permission_denied` audit events.

---

## 7. How to run the tests

> The authoring sandbox had no Python/Node deps installed; the suites are
> syntax/lint-clean and designed to run in CI / on a dev machine with deps.

### 7.1 Backend (pytest)

```bash
cd backend
poetry install
poetry run pytest -q
# identity suites only:
poetry run pytest -q tests/test_agent_identity_ids.py tests/test_agent_permissions.py \
  tests/test_agent_authorization_service.py tests/test_agent_token_service.py \
  tests/test_audit_redaction.py
```

The identity suites stub the registry/OPA/audit, so **no database or network is
required**.

### 7.2 Frontend (vitest + lint/typecheck)

```bash
cd web
pnpm install
pnpm test            # vitest
pnpm typecheck       # tsc --noEmit
pnpm -w run lint     # workspace lint
# identity tests only:
pnpm vitest run tests/components/agentIdentityTaxonomy.test.ts \
  tests/components/CreateAgentIdentity.test.tsx
```

### 7.3 OPA (bruno)

Requires a running OPA loaded with the policy bundle + test data:

```bash
# start OPA with the policies (or via docker compose)
opa run --server ./opa/opa/policies &

cd opa
bru run bruno_collection/SecurityAndGovernanceControlPlanePolicy/21-Agent-Identity-Invoke \
  --env local
```

---

## 8. Migration & rollout (summary — full detail in `rollout-runbook.md`)

1. Deploy code **with all flags off** (no behavioral change).
2. `cd backend && alembic upgrade head` (safe; columns nullable/defaulted + back-fill).
3. Verify back-fill (SQL in the runbook): no NULL/duplicate `public_id`, all rows
   have `owner_id`, valid `lifecycle_status`.
4. Set `agent_identity_enabled=true`.
5. Set `opa_decision_url` and keep `opa_enforce=false` (**log-only**) for ≥1 release;
   watch `agent.permission_denied` audits; then flip `opa_enforce=true`.
6. Promote dev → release → main.

**Rollback:** flip the relevant flag to `false` (no schema change needed), or run
`alembic downgrade` (3 steps) to remove the credential table, audit hardening, and
identity columns.

---

## 9. How to raise the PR

Branch: `feat/RIAI-6196-agent-enhancement` → base `feat/RIAI-6196-agent-web-search`
(or `dev`, per team convention).

```bash
# from the repo root (312826_Canvas/)
git push -u origin feat/RIAI-6196-agent-enhancement

gh pr create \
  --base feat/RIAI-6196-agent-web-search \
  --head feat/RIAI-6196-agent-enhancement \
  --title "RIAI-6196: Agent Identity System (identity, lifecycle, authz, credentials)" \
  --body "$(cat <<'EOF'
## Summary
Adds a feature-flagged Agent Identity System: stable agent identities
(`agt_<ULID>`), lifecycle (suspend/reinstate/decommission), least-privilege
permissions enforced server-side (422) and at invoke-time (local + OPA),
agent credentials & short-lived identity tokens, audit hardening (append-only +
redaction), runtime identity injection into generated agents, and the wizard /
agents-list UI for identity + lifecycle/credential management.

All behavior is gated by `agent_identity_enabled` (off by default) so the merge
is a no-op until flags are flipped.

See `docs/agent-identity/agent-identity-change-summary.md` for the full file
inventory, schema/API changes, and test instructions, and
`docs/agent-identity/rollout-runbook.md` for the flag-flip & migration sequence.

## Test plan
- [ ] backend: `cd backend && poetry install && poetry run pytest -q`
- [ ] web: `cd web && pnpm install && pnpm test && pnpm typecheck && pnpm -w run lint`
- [ ] OPA: run the `21-Agent-Identity-Invoke` bruno suite against a loaded OPA
- [ ] migration: `alembic upgrade head` + back-fill verification SQL (runbook §3)
- [ ] downgrade restores prior schema (runbook §3)
EOF
)"
```

> Pushing and PR creation require network/auth and are not performed from the
> sandbox — run the two commands above locally (or ask and I'll run them with the
> appropriate permissions).

---

## 10. Deferred / follow-up items

- **Keycloak service-account tokens**: `issue_via_keycloak_service_account` is
  stubbed; the local signer is the implemented path.
- **Anomaly scheduling & alert sinks**: `anomaly_service` detectors exist;
  cron scheduling and ServiceNow/Slack wiring are not yet connected.
- **Token revocation** is process-local (plus the registry check); a shared
  revocation store would be needed for multi-instance hard revocation.
- **Cross-instance/test execution** of the suites happens in CI (deps not present
  in the authoring environment).

---

## 11. Code trace — from the UI down to the data store

Every identity flow follows the same five layers:

> **React component → typed API client (`web/src/api/agent-api.ts`) → FastAPI route
> (`backend/src/app/api/v1/agent.py`) → service (`backend/src/app/services/*`) →
> DB / external (Postgres, OPA, AWS Secrets Manager).**

Two backend guards are cross-cutting: `_require_tenant_and_user` (authN + tenant
scoping) and, for sensitive routes, `_assert_agent_invocable` /
`_require_identity_enabled` (authZ + feature flag), with an audit event emitted on
the way out.

### Flow A — Creating an agent (capture & persist identity)

1. **Wizard fields** — `web/src/components/agent-creation/CreateAgentIdentity.tsx`
   renders the type/owner/team/expiry inputs and a permission selector that only
   lists permissions allowed for the chosen `agent_type` (client-side least privilege).
2. **Assemble payload** — `web/src/components/agent-creation/CreateAgentPage.tsx`
   (~L434–447) adds `agent_type`, `owner_id`, `team`, `permissions`, `expires_at`
   to the `buildAgent` body.
3. **API client** — `agent-api.ts:buildAgent` → `POST /v1/agents/build`.
4. **Endpoint** — `build_agent` (`agent.py` ~L342) calls
   `permissions.validate_permissions(body.agent_type, body.permissions)` **before**
   persisting (HTTP 422 on out-of-scope/wildcard).
5. **Service → DB** — `create_agent_building` (`services/agent_build_service.py`)
   persists the row with a generated `public_id` (`core/ids.py`) and the identity
   columns (`db/models.py`).

`CreateAgentIdentity.tsx` → `CreateAgentPage.tsx` → `agent-api.ts:buildAgent` → `POST /v1/agents/build` → `build_agent` → `validate_permissions` + `create_agent_building` → `agent` table.

### Flow B — Invoking an agent (authorization gate)

1. **UI** — the chat/execute panel calls `agent-api.ts:executeAgent` (or
   `streamAgentChat`) → `POST /v1/agents/{id}/execute`.
2. **Endpoint** — `execute_agent` (`agent.py` ~L567) runs `_assert_agent_invocable(agent_id, tenant_id, user_id)` (L578).
3. **Gate** — `_assert_agent_invocable` (L200) calls:
   - `agent_identity_service.assert_invocable` → lifecycle must be `active` (+ exists).
   - `authorization_service.require_invoke` → local fast-path (`check`) + optional
     OPA (`opa_decision`); audits `agent.permission_denied`; raises 403 only when
     `opa_enforce=true`.
4. **Post-execution** — `_emit_tool_call_audits` (L624) records one
   `agent.tool_call` audit per tool the agent ran.

`agent-api.ts:executeAgent` → `POST /{id}/execute` → `_assert_agent_invocable` → `assert_invocable` + `require_invoke` → (execute) → `_emit_tool_call_audits`.

### Flow C — Lifecycle actions (suspend / reinstate / decommission)

1. **UI** — role-gated dropdown in `web/src/pages/AgentsPage.tsx` (`canManageAgents`)
   → `handleLifecycleAction` (~L124), which optimistically updates local state.
2. **API client** — `suspendAgent` / `reinstateAgent` / `decommissionAgent` →
   shared `postLifecycle` → `POST /v1/agents/{id}/{action}`.
3. **Endpoint → service** — e.g. `suspend_agent` (`agent.py` ~L821) →
   `agent_identity_service.suspend` → `_transition` flips state, revokes
   credentials, writes a paired (old→new) audit event.

`AgentsPage.tsx` → `handleLifecycleAction` → `agent-api.ts:postLifecycle` → `POST /{id}/suspend` → `suspend_agent` → `agent_identity_service.suspend` → `agent` table + audit.

### Flow D — Rotating a credential

1. **UI** — "Rotate credential" menu item → `handleRotateCredential`
   (`AgentsPage.tsx` ~L157); the one-time raw key is surfaced in a notice banner.
2. **API client** — `rotateAgentCredential` → `POST /v1/agents/{id}/credentials/rotate`.
3. **Endpoint → service** — `rotate_agent_credential` (`agent.py` ~L926, gated by
   `_require_identity_enabled`) → `credential_service.rotate`: issues a new key
   (raw returned once), expires the old after a grace window, optionally writes to
   Secrets Manager, and audits.

`AgentsPage.tsx` → `handleRotateCredential` → `agent-api.ts:rotateAgentCredential` → `POST /{id}/credentials/rotate` → `rotate_agent_credential` → `credential_service.rotate` → `agent_credential` table (+ Secrets Manager).
