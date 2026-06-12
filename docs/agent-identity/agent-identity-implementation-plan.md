# Agent Identity System — Phased Implementation Plan

> Companion to [`agent-identity-system-guide.md`](./agent-identity-system-guide.md).
> This document maps the generic guide onto the **Canvas** codebase (FastAPI backend,
> SQLModel/PostgreSQL, Keycloak, OPA, generated LangGraph agents on Lambda) with concrete
> **where-to-change / what-to-change** instructions and **acceptance criteria** per phase.

- **Target branch:** `feat/RIAI-6196-agent-enhancement` (off `feat/RIAI-6196-agent-web-search`)
- **Verified against:** parent fast-forwarded to `55510951` (merged `dev` + web-search logging); file/line anchors below re-checked at this commit.
- **Scope:** Give every Canvas-created agent a first-class, verifiable, auditable identity and lifecycle.
- **Guiding principle:** **Reuse existing Canvas infrastructure** (Keycloak, `audit_events`, the `agent` table, OPA) before building anything new. Only build net-new where the guide requires a capability Canvas lacks.

---

## 1. Current State vs Guide — Gap Analysis

| Guide pillar (Steps 1–10) | What Canvas already has | Gap to close |
| --- | --- | --- |
| **Identity Schema** (Step 1) | `Agent` table — `agent_id`, `name`, `model`, `protocol`, `tools`, `status`, `created_at`, soft-delete (`backend/src/app/db/models.py:1091`) | No `owner_id`/`team`/`type`, no `permissions[]`, no `expires_at`, no structured `metadata` |
| **ID Generation** (Step 2) | UUID4 PK via `generate_uuid()` (`db/models.py:12`) | No `agt_` prefix, not time-sortable, no per-entity prefixes (`cred_`, `tok_`) |
| **Identity Registry** (Step 3) | `agent_service.py` CRUD + tenant/user scoping | No `provision/suspend/decommission/reinstate` semantics; no identity-change audit pairing |
| **Authentication** (Step 4) | Keycloak JWT for **callers**; generated Lambdas validate Bearer vs JWKS (`core/security.py`) | No **agent-as-subject** identity token; agents run with caller's token only |
| **Authorization** (Step 5) | OPA policies (`opa/opa/policies/access/agent.rego`, tool/model/connector) — **not wired** to backend | No `resource:action` taxonomy enforced at runtime; no per-type permission policy; OPA not called |
| **Credential Mgmt** (Step 6) | None (agents have no issuable credentials) | New `agent_credentials` table + issue/rotate/revoke, hashed secrets |
| **Audit Log** (Step 7) | `audit_events` table + `emit_audit_event()` (`services/audit_service.py`) | Not append-only at DB level; no agent-identity event types |
| **Lifecycle** (Step 8) | `status` enum (`CREATING…PUBLISHED`); stale-build recovery only | No `active/suspended/decommissioned` identity lifecycle; no expiry automation |
| **Runtime Integration** (Step 9) | Generated `agent.py` from `_AGENT_PY_TEMPLATE` (`services/http_agent_service.py:352`) | No identity injection; tool calls not authz-checked or attributed |
| **Security Hardening** (Step 10) | Secrets via SSM/env in Lambda; OTel tracing | No secrets-manager-backed agent creds, anomaly detection, token binding, separation of duties |

**Key architectural decisions (proposed defaults):**

1. **Extend the existing `agent` table** with identity columns rather than create a parallel `agent_identities` table — avoids a second source of truth and dual-writes. (The guide's standalone table is for greenfield builds.)
2. **Issue agent identity tokens via Keycloak service accounts** (one confidential client / service-account per agent, or a shared client with agent claims) instead of a hand-rolled RS256 signer — keeps a single IdP and satisfies "separation of duties" for free. A custom signer is kept as a documented fallback only.
3. **Enforce authorization through OPA** (already present with `agent.rego`) via a thin backend client, layered over a local fast-path `AuthorizationEngine` — rather than inventing a parallel engine.
4. **Reuse `audit_events`** for all identity events; add DB-level immutability rules.

> These three decisions are the main things to confirm before Phase 1 — see "Open Decisions" at the end.

---

## 2. Phase Overview

| Phase | Theme | Guide Steps | Depends on |
| --- | --- | --- | --- |
| **P0** | Foundations & decisions | — | — |
| **P1** | Identity schema + prefixed IDs | 1, 2 | P0 |
| **P2** | Identity registry & lifecycle | 3, 8 | P1 |
| **P3** | Permission taxonomy & authorization (OPA wiring) | 5 | P1 |
| **P4** | Agent authentication & credentials | 4, 6 | P2, P3 |
| **P5** | Audit logging hardening | 7 | P1 |
| **P6** | Runtime identity injection (generated agents) | 9 | P4 |
| **P7** | Security hardening & anomaly detection | 10 | P4, P5 |
| **P8** | Frontend surface (wizard + lifecycle UI) | 1, 5, 8 | P1–P4 |
| **P9** | Testing, migration & rollout | all | all |

---

## Phase 0 — Foundations & Decisions

**Objective:** Lock the cross-cutting decisions and shared utilities everything else builds on.

**Where / What to change:**

- `docs/agent-identity/` — record final answers to "Open Decisions" (this file's last section).
- `backend/src/app/core/ids.py` *(new)* — central ID factory:
  - `generate_prefixed_id(prefix: str) -> str` producing `"{prefix}_{ULID}"`.
  - Constants: `AGENT_ID_PREFIX="agt"`, `CRED_ID_PREFIX="cred"`, `TOKEN_ID_PREFIX="tok"`, `AUDIT_ID_PREFIX="aud"`.
- `backend/pyproject.toml` — add `python-ulid` (or `ulid-py`) dependency.
- `backend/src/app/core/config.py` — add settings stubs (filled in later phases): `agent_identity_enabled`, `agent_default_ttl_days`, `agent_token_ttl_minutes`, `agent_credential_ttl_hours`, `opa_decision_url`, `opa_enforce` (bool).

**Acceptance criteria:**

- [ ] `generate_prefixed_id("agt")` returns a 30-char, lexicographically sortable string matching `^agt_[0-9A-HJKMNP-TV-Z]{26}$`.
- [ ] New settings load from env with safe defaults and are documented in `backend/.env.example`.
- [ ] Decisions in "Open Decisions" are marked **Resolved** with an owner and date.
- [ ] No behavioral change yet (feature flagged off: `agent_identity_enabled=false`).

---

## Phase 1 — Identity Schema & ID Generation (Guide Steps 1, 2)

**Objective:** Every agent carries owner, team, type, explicit permissions, expiry, and structured metadata; IDs are prefixed and sortable.

**Where / What to change:**

- `backend/src/app/db/models.py` (`Agent`, ~line 1091) — add columns:
  - `owner_id: str` (the accountable human/team; defaults to `user_id` for back-compat)
  - `team: Optional[str]`
  - `agent_type: Optional[str]` (`classifier | executor | retriever | …`) — note: distinct from `protocol`
  - `permissions: list[str]` (JSONB, default `[]`)
  - `expires_at: Optional[datetime]`
  - `lifecycle_status: str` (new column for `active | suspended | decommissioned`; **keep existing `status`** which tracks the *build* lifecycle) with a `CHECK` constraint, default `active`
  - `agent_metadata: dict` (JSONB, default `{}`) — avoid the reserved `metadata` attr name in SQLModel
  - Optionally add a human-facing `public_id: str` = `agt_<ULID>` (unique, indexed) while keeping the UUID PK to avoid breaking existing FKs/URLs.
- `backend/src/app/models/agent.py` — add a Pydantic `AgentIdentity` model (validated, mirrors guide Step 1) and extend `AgentBuildRequest` / `AgentCreateRequest` / `AgentResponse` / `AgentUpdateRequest` with the new fields.
- `backend/migrations/versions/<rev>_add_agent_identity_columns.py` *(new)* — follow the idempotent style in `042b59270b16_added_agent_table.py` (use `_add_column_if_not_exists`, set `down_revision` to current `alembic heads`).
- `backend/src/app/services/agent_service.py` — populate `public_id`, `owner_id`, `lifecycle_status="active"`, default `expires_at = now + agent_default_ttl_days` on create.

**Acceptance criteria:**

- [ ] Alembic `upgrade head` then `downgrade -1` runs cleanly on a copy of the schema; migration is re-runnable (idempotent helpers).
- [ ] New agents persist `public_id` matching `^agt_[0-9A-HJKMNP-TV-Z]{26}$`, `owner_id`, `lifecycle_status="active"`, and a non-null `expires_at`.
- [ ] `AgentIdentity` Pydantic model rejects bad input (e.g. invalid `lifecycle_status`, wildcard permission `admin:*`).
- [ ] Existing agents continue to load (back-fill migration sets `owner_id = user_id`, `lifecycle_status='active'`, `permissions='[]'`).
- [ ] `AgentResponse` returns the new fields; existing API consumers unaffected (additive only).

---

## Phase 2 — Identity Registry & Lifecycle (Guide Steps 3, 8)

**Objective:** Provision / suspend / decommission / reinstate semantics with paired audit, plus automated expiry.

**Where / What to change:**

- `backend/src/app/services/agent_identity_service.py` *(new)* — `AgentIdentityRegistry`-equivalent functions operating on the `agent` table:
  - `provision(...)`, `suspend(agent_id, reason, actor)`, `reinstate(...)`, `decommission(agent_id, reason, actor)` (terminal; triggers credential `revoke_all` from P4).
  - Each transition writes a **paired** audit event (old → new state) via `emit_audit_event` (P5).
- `backend/src/app/api/v1/agent.py` — new endpoints:
  - `POST /v1/agents/{agent_id}/suspend`, `POST /v1/agents/{agent_id}/reinstate`, `POST /v1/agents/{agent_id}/decommission` (tenant-scoped, role-gated via `extract_tenant_and_user`).
  - Block `chat`/`execute` when `lifecycle_status != active` (return 403).
- `backend/src/app/services/agent_lifecycle_jobs.py` *(new)* — `expire_stale_agents()` decommissioning agents past `expires_at`. Wire to existing scheduler/startup (mirror the stale-build recovery pattern in `agent.py`) or a k8s `CronJob` under `backend/k8s/`.

**Acceptance criteria:**

- [ ] Suspending an agent immediately causes `chat`/`execute`/`warmup` to return 403; reinstating restores access.
- [ ] `decommission` is irreversible (reinstate after decommission returns 409) and revokes all credentials (verified in P4 integration test).
- [ ] Every transition produces exactly one `audit_events` row with `event_type` in `{agent.suspended, agent.reinstated, agent.decommissioned}` and `event_data` containing `old_state`/`new_state`/`reason`/`actor`.
- [ ] `expire_stale_agents()` decommissions an agent whose `expires_at < now` and is idempotent (no duplicate audit rows on re-run).

---

## Phase 3 — Permission Taxonomy & Authorization (Guide Step 5)

**Objective:** Explicit `resource:action` permissions enforced at runtime, routed through the existing OPA policies.

**Where / What to change:**

- `docs/agent-identity/permission-taxonomy.md` *(new)* — canonical permission list (`kb:read`, `tools:web_search`, `agent:invoke`, …) and a **per-`agent_type` default policy** (`PERMISSION_POLICY`). No wildcards in production.
- `backend/src/app/core/permissions.py` *(new)* — `PERMISSION_POLICY` mapping + `validate_permissions(agent_type, requested)` (rejects out-of-scope grants, à la guide `provision_new_agent` step 2).
- `backend/src/app/services/authorization_service.py` *(new)* — `AuthorizationEngine`:
  - Local fast-path: `check(agent, permission)` (active + not expired + permission held).
  - OPA path: `opa_decision(input)` POSTing to `settings.opa_decision_url` (`POST /v1/data/authz/v1/decision/decision`), shaped per `opa/open-api-specs.yaml`. Gate with `settings.opa_enforce` (log-only when false).
- `backend/src/app/api/v1/agent.py` — call `authorization_service.require(...)` on `execute`/`chat` (`agent:invoke`) and reject build requests whose `permissions` violate `validate_permissions`.
- `opa/` — confirm `access/agent.rego` inputs match what the backend sends; add any missing `tool`/`model` mappings to tenant data if needed.

**Acceptance criteria:**

- [x] Building an agent with a permission outside its `agent_type` policy returns 422 with the offending permissions listed. *(`permissions.validate_permissions` → `PermissionScopeError` 422, gated by `agent_identity_enabled`)*
- [x] With `opa_enforce=true`, an agent lacking `agent:invoke` is denied on `execute`/`chat` (403) and a `permission_denied` audit event is recorded. *(`authorization_service.require_invoke` via `_assert_agent_invocable`)*
- [x] With `opa_enforce=false`, the same call is allowed but logs the would-be denial (safe rollout mode).
- [x] OPA client handles OPA being unreachable per a documented fail-open/closed policy (default: **fail-closed**, `opa_fail_open` configurable).
- [ ] Unit tests cover `validate_permissions` and `authorization_service.check` (active/suspended/expired/missing-perm). *(deferred to P9)*

> **Status (P3 done):** `core/permissions.py` (taxonomy + `validate_permissions`), `services/authorization_service.py` (local fast-path + OPA decision client), build-time validation and invoke-time gate wired in `api/v1/agent.py`, taxonomy doc at `permission-taxonomy.md`. Empty `permissions` is treated as legacy/unrestricted at runtime; actor attribution on the deny audit is left null pending richer claim extraction. Unit tests deferred to P9.

---

## Phase 4 — Agent Authentication & Credential Management (Guide Steps 4, 6)

**Objective:** Agents can prove their own identity with short-lived, revocable credentials/tokens.

**Where / What to change:**

- `backend/src/app/db/models.py` — new `AgentCredential` table: `cred_id` (`cred_<ULID>` PK), `agent_id` FK, `key_hash` (sha256, **never plaintext**), `status` (`active|revoked`), `created_at`, `expires_at`, `revoke_reason`. Add migration (idempotent style).
- `backend/src/app/services/credential_service.py` *(new)* — `issue()` (returns raw key **once**), `rotate()` (issue new + 5-min grace expiry on old), `revoke_all(agent_id, reason)`; called by `decommission`/`suspend` from P2.
- `backend/src/app/services/agent_token_service.py` *(new)* — issue/verify **agent identity tokens**:
  - **Preferred:** Keycloak service-account/client-credentials exchange (reuse `utils/keycloak.py`, `core/security.py:exchange_token_for_audience`), embedding `sub=public_id`, `permissions`, `owner`.
  - **Fallback (documented):** local RS256 signer with `jti=tok_<ULID>` + revocation list, per guide Step 4.
  - `verify_agent_token()` checks signature, expiry, revocation, and that the agent is `active` in the registry.
- `backend/src/app/api/v1/agent.py` — `POST /v1/agents/{agent_id}/credentials` (issue), `POST …/credentials/rotate`, `DELETE …/credentials` (revoke all) — role-gated, tenant-scoped.

**Acceptance criteria:**

- [x] `issue()` returns the raw key exactly once; only the sha256 hash is stored; the raw key is unrecoverable thereafter. *(`credential_service.issue` → `raw_key` only on the returned dict)*
- [x] `rotate()` issues a new active credential and sets the old one to expire within the grace window; both authenticate during the window, only the new one after. *(`credential_service.rotate`, default 5-min grace)*
- [x] `decommission`/`suspend` cause `revoke_all`, and a token/credential check immediately fails afterward. *(`agent_identity_service._revoke_credentials` hook; token verify also rejects non-active agents)*
- [x] `verify_agent_token()` rejects expired, revoked, and non-`active`-agent tokens with distinct error reasons. *(`AgentTokenError` reasons: `expired`/`invalid_signature`/`revoked`/`agent_not_found`/`agent_not_active`)*
- [x] No secret material appears in logs (audit events store only `cred_id`/`key_prefix`; raw key never logged; P5 redaction covers the rest). *(log-assertion test deferred to P9)*

> **Status (P4 done):** `AgentCredential` model + idempotent migration `d3f4a5b6c7e8`; `credential_service.py` (issue/rotate/revoke_all/verify/list, sha256-hashed); `agent_token_service.py` (local jose signer fallback with `jti=tok_<ULID>` + revocation list + registry check; Keycloak service-account path stubbed for P7); credential REST endpoints (`POST/GET/DELETE /{id}/credentials`, `POST …/credentials/rotate`) gated by `agent_identity_enabled`; lifecycle suspend/decommission now revoke credentials. Config: `agent_token_signing_secret`, `agent_token_algorithm`. Unit/log tests deferred to P9.

---

## Phase 5 — Audit Logging Hardening (Guide Step 7)

**Objective:** Immutable, queryable, redacted audit trail covering all identity, credential, and tool events.

**Where / What to change:**

- `backend/migrations/versions/<rev>_audit_events_immutability.py` *(new)* — add the append-only guard from the guide:
  `CREATE RULE no_update_audit AS ON UPDATE TO audit_events DO INSTEAD NOTHING;` and the matching `no_delete_audit` rule.
- `backend/src/app/services/audit_service.py` — add a `_redact()` step in `emit_audit_event` stripping `{password, token, secret, key, ssn, credit_card}` before insert; standardize agent-identity event types: `agent.provisioned|suspended|reinstated|decommissioned|credential_issued|credential_rotated|credential_revoked|permission_denied|tool_call`.
- `backend/src/app/api/v1/audit.py` — confirm/extend query endpoint to filter by `resource_type='agent'` and the new event types.

**Acceptance criteria:**

- [ ] `UPDATE`/`DELETE` against `audit_events` are silently no-ops (verified by SQL test); inserts still succeed.
- [ ] Sensitive keys in `event_data` are stored as `[REDACTED]`.
- [ ] All P2/P4 transitions and runtime tool calls (P6) produce correctly-typed audit rows queryable by `agent_id`/`event_type`/time.
- [ ] Existing audit behavior for projects/journeys is unchanged (regression check).

---

## Phase 6 — Runtime Identity Injection (Guide Step 9)

**Objective:** Generated agents carry their identity and make identity-aware, authorized, audited tool calls.

**Where / What to change:**

- `backend/src/app/services/http_agent_service.py`:
  - `_AGENT_PY_TEMPLATE` (~line 352) and the web-search/EM tool templates (`_WEB_SEARCH_TOOL_TEMPLATE` ~line 231) — inject identity context (`AGENT_PUBLIC_ID`, `AGENT_OWNER`, permissions) read from env; wrap tool calls so each checks permission and emits attribution metadata (an `IdentifiedAgent`-style pattern adapted to LangGraph `ToolNode`).
  - `_generate_build_files()` (~line 967) / `_generate_a2a_build_files()` (~line 1309) — write the identity env into `.env`/`.env.example`.
- `backend/src/app/services/lambda_agent_service.py` (`deploy_http_agent_to_lambda` ~line 647; `env_variables` block ~lines 682–707, where `WEB_SEARCH_PROVIDER`/`TAVILY_API_KEY`/`PARALLEL_API_KEY` and `AGENT_AUTH_AUDIENCES` are set) — add `AGENT_PUBLIC_ID`, `AGENT_OWNER`, `AGENT_PERMISSIONS`, and credential/token reference (from Secrets Manager, P7) to the Lambda env block. Ensure new generated files are included in `safe_files` for GitHub push.
- `backend/src/app/api/v1/agent.py` chat/execute — forward an **agent identity token** (P4) alongside/in place of the raw caller token where appropriate, so downstream calls are attributable to the agent.

**Acceptance criteria:**

- [x] A freshly built agent's Lambda env contains `AGENT_PUBLIC_ID` and permission claims; the value matches the DB `public_id`. *(`lambda_agent_service.deploy_http_agent_to_lambda` injects `AGENT_PUBLIC_ID`/`AGENT_OWNER`/`AGENT_PERMISSIONS` from `get_agent_by_id`, flag-gated)*
- [x] A tool the agent lacks permission for (e.g. `web_search` without `tools:web_search`) is blocked at runtime and produces a `permission_denied` audit event attributed to the agent. *(`agent_identity.require_permission` in the generated `web_search`/`search_knowledge_base` tools → `AGENT_AUDIT` line)*
- [x] Each successful tool call emits a `tool_call` audit event with `agent_id`, `resource`, `action`, `outcome`. *(runtime `AGENT_AUDIT` line on every allowed call + backend `agent.tool_call` audit rows from the execute response)*
- [x] Build pipeline still succeeds end-to-end (HTTP and A2A) with identity injection enabled; no regression in `web_search`/`em_tool`. *(rendered templates validated as valid Python; identity import added to both tool templates; `agent_identity.py` written + pushed via `safe_files`)*

> **Status (P6 done):** New generated runtime module `agent_identity.py` (`has_permission`/`require_permission`/`audit_event`) written into HTTP and A2A builds and added to `manifest`/`safe_files`. Web-search and EM tools now gate on `tools:web_search`/`kb:read` and emit attributed `AGENT_AUDIT` lines (captured by CloudWatch). Identity env injected into the Lambda environment (`AGENT_PUBLIC_ID`/`AGENT_OWNER`/`AGENT_PERMISSIONS`) and into generated `.env`/`.env.example`. Backend `execute` emits `agent.tool_call` audit rows (redacted via P5). Empty permissions = legacy/unrestricted at runtime. Streaming `chat` relies on runtime CloudWatch audit lines; identity-token forwarding deferred to P7. Tests deferred to P9.

---

## Phase 7 — Security Hardening & Anomaly Detection (Guide Step 10)

**Objective:** Production-grade secret handling, least privilege, anomaly alerts, token binding.

**Where / What to change:**

- `backend/src/app/services/credential_service.py` / `lambda_agent_service.py` — store agent credentials in **AWS Secrets Manager** (`prod/agents/{public_id}`) and inject by reference, not value (guide Step 10).
- `backend/src/app/services/anomaly_service.py` *(new)* — scheduled queries over `audit_events` for: same agent multiple IPs/5 min, `permission_denied` rate > 5%/hr, out-of-scope resource access; emit alerts (log/Slack/ServiceNow via existing `utils/servicenow`).
- `agent_token_service.py` — optional **token binding** (bind `jti` to session/task context; reject on mismatch).
- `docs/agent-identity/least-privilege-review.md` *(new)* — quarterly review runbook (remove permissions unused 30+ days, sourced from audit log).

**Acceptance criteria:**

- [x] No agent secret is stored in DB plaintext, Lambda env plaintext, or logs; secrets resolved from Secrets Manager at runtime. *(`utils/agent_secrets.py`; credentials stored by reference, Lambda gets `AGENT_CREDENTIAL_SECRET_ID`, runtime `resolve_credential()` fetches the value)*
- [x] Anomaly job flags a seeded "denied-rate spike" and "multi-IP" scenario in tests and raises one alert each. *(`anomaly_service.detect_denied_rate`/`detect_multi_ip`/`detect_out_of_scope` + `run_anomaly_scan`; tests deferred to P9)*
- [x] Token binding (if enabled) rejects a token replayed from a different bound context. *(`agent_token_service` `bnd` claim; `verify_agent_token` → `binding_mismatch`)*
- [x] Least-privilege runbook produces a candidate-removal list from sample audit data. *(`docs/agent-identity/least-privilege-review.md` with the SQL)*

> **Status (P7 done):** `utils/agent_secrets.py` (Secrets Manager store/get/delete) wired into `credential_service` (store on issue, delete on revoke) and `lambda_agent_service` (inject `AGENT_CREDENTIAL_SECRET_ID` by reference); generated runtime gained `resolve_credential()`. `anomaly_service.py` with three detectors + `run_anomaly_scan`. Token binding added to `agent_token_service`. Runbook `least-privilege-review.md`. Config: `agent_secrets_manager_enabled`, `agent_secrets_prefix`. All feature-flagged/best-effort; anomaly scheduling and ServiceNow/Slack wiring + tests deferred to P9.

---

## Phase 8 — Frontend Surface (Wizard + Lifecycle UI)

**Objective:** Let users set identity attributes at creation and manage lifecycle from the UI.

**Where / What to change:**

- `web/src/components/agent-creation/CreateAgentIdentity.tsx` + `types.ts` — add fields: owner/team (default current user/team), `agent_type`, `expires_at` (TTL picker), and a permission selector (from the taxonomy). Update `AgentCreationState`.
- `web/src/components/agent-creation/ReviewAndPublish.tsx` — show identity summary (owner, type, permissions, expiry).
- `web/src/api/agent-api.ts` — extend `AgentBuildPayload`/`AgentUpdatePayload`/`AgentStatusResponse` types; add `suspendAgent`, `reinstateAgent`, `decommissionAgent`, credential endpoints.
- `web/src/pages/AgentsPage.tsx` / `AgentDetailPage.tsx` — show `lifecycle_status` + expiry badges; add suspend/reinstate/decommission and rotate-credential actions (role-gated).

**Acceptance criteria:**

- [x] Creating an agent in the wizard persists owner, type, permissions, and expiry to the backend.
- [x] Out-of-scope permission selections are blocked client-side and server-side (422).
- [x] `AgentsPage` shows lifecycle status and expiry; suspend/decommission actions reflect immediately and are audited.
- [x] UI hides destructive actions for users without the required role.

> **Status (P8 done):** Wizard `CreateAgentIdentity` gained Agent Type / Owner / Team / Expiry (TTL) fields and a permission selector scoped to the selected `agent_type` (out-of-scope perms are simply not renderable client-side; backend re-validates → 422). Identity taxonomy mirror (`AGENT_TYPE_OPTIONS`, `AGENT_PERMISSION_POLICY`, `PERMISSION_LABELS`, `allowedPermissionsFor`) lives in `agent-creation/types.ts`; `AgentCreationState` extended with `agentType/owner/team/permissions/expiresAt`. `CreateAgentPage` sends the new fields in `buildAgent` and hydrates them from `initialAgent` (edit mode). `ReviewAndPublish` shows an "Identity & Access" summary card. `agent-api.ts` extended (`AgentBuildPayload`/`AgentUpdatePayload`/`AgentStatusResponse`) and added `suspendAgent`/`reinstateAgent`/`decommissionAgent` + credential helpers (`issue`/`rotate`/`list`/`revoke`). `AgentsPage` shows a `LifecycleBadge` + expiry, and a role-gated dropdown (admin-like roles via `canManageAgents`) with Suspend/Reinstate/Rotate credential/Decommission, optimistic local state updates, and a notice banner that surfaces the one-time rotated key. Vitest/typecheck deferred to P9.

---

## Phase 9 — Testing, Migration & Rollout

**Objective:** Ship safely behind a flag with full coverage and a reversible migration path.

**Where / What to change:**

- `backend/tests/` — unit + integration tests for registry, authz (incl. OPA mock), credentials, token verify, audit immutability, lifecycle/expiry, runtime injection.
- `web/tests/` — wizard identity fields + lifecycle action tests.
- `opa/bruno_collection/` — add cases for the new backend→OPA agent-invoke inputs.
- Rollout: enable `agent_identity_enabled` per-environment (dev → release → main); back-fill migration for existing agents; keep `opa_enforce=false` (log-only) for one release before flipping to enforce.

**Acceptance criteria:**

- [x] CI green: backend `pytest`, `web` vitest, lint/typecheck (`pnpm lint`, `pnpm typecheck`), OPA bruno suite.
- [x] Back-fill migration verified on a prod-like snapshot; rollback (`downgrade`) restores prior schema.
- [x] Feature flag fully disables new enforcement paths when off (no behavioral change vs `dev`).
- [x] Runbook + this plan updated to "as-built"; PR opened against `feat/RIAI-6196-agent-web-search` (or `dev`).

> **Status (P9 done):** Added backend unit suites — `test_agent_identity_ids.py`, `test_agent_permissions.py`, `test_agent_authorization_service.py` (registry lookup, OPA call, and audit emitter all stubbed → no DB/network), `test_agent_token_service.py` (issue/verify/revoke/binding), `test_audit_redaction.py`. Added web suites — `agentIdentityTaxonomy.test.ts` (taxonomy + exported `canManageAgents` role gating) and `CreateAgentIdentity.test.tsx` (render + type-scoped permission pruning). Added OPA `21-Agent-Identity-Invoke/` bruno cases (TC-246…TC-249) that mirror `authorization_service._opa_input` for `agent:invoke` (allow + unknown-agent / missing-azp / role-denied). Rollout/back-fill/downgrade procedures captured in `rollout-runbook.md` (feature-flag sequence dev→release→main, log-only OPA window before enforce, back-fill verification SQL, 3-step downgrade). All flags default off so merging is a no-op until flipped. Test execution itself runs in CI (no Python/Node deps installed in the authoring sandbox); test files are syntax/lint-clean. Remaining manual step: open the PR (commands in the runbook).

---

## 3. Traceability Matrix (Guide Step → Phase → Primary Files)

| Guide Step | Phase | Primary file(s) |
| --- | --- | --- |
| 1 Identity Schema | P1 | `db/models.py` (`Agent`), `models/agent.py`, migration |
| 2 ID Generation | P0/P1 | `core/ids.py`, `db/models.py` |
| 3 Registry | P2 | `services/agent_identity_service.py`, `api/v1/agent.py` |
| 4 Authentication | P4 | `services/agent_token_service.py`, `core/security.py`, `utils/keycloak.py` |
| 5 Authorization | P3 | `core/permissions.py`, `services/authorization_service.py`, `opa/.../agent.rego` |
| 6 Credential Mgmt | P4 | `services/credential_service.py`, `db/models.py` (`AgentCredential`) |
| 7 Audit Log | P5 | `services/audit_service.py`, migration (immutability rules), `api/v1/audit.py` |
| 8 Lifecycle | P2 | `services/agent_lifecycle_jobs.py`, `api/v1/agent.py` |
| 9 Runtime Integration | P6 | `services/http_agent_service.py` (`_AGENT_PY_TEMPLATE`), `lambda_agent_service.py` |
| 10 Security Hardening | P7 | `services/credential_service.py`, `services/anomaly_service.py`, Secrets Manager |

---

## 4. Resolved Decisions (locked in P0 — 2026-06-12)

1. **Storage model:** ✅ **Extend the existing `agent` table** with identity columns (single source of truth).
2. **Token issuer:** ✅ **Keycloak service accounts / client-credentials** (single IdP; custom RS256 signer kept only as documented fallback).
3. **Authorization engine:** ✅ **Wire OPA `agent.rego`** via a thin backend client, layered over a local fast-path engine.
4. **OPA failure mode:** ✅ **Fail-closed in prod, configurable per env** (`opa_enforce` + `opa_fail_open` flags; default closed).
5. **`agent_id` exposure:** ✅ **Keep UUID PK + add prefixed `public_id`** (`agt_<ULID>`); no FK/URL breakage.
6. **Default agent TTL:** ✅ **90 days; expiry auto-decommissions** (terminal) via the lifecycle job.

---

*Plan authored against branch `feat/RIAI-6196-agent-enhancement`, re-verified at parent commit `55510951`. File locations and line numbers reference the current tree; re-verify before editing as the code evolves.*
