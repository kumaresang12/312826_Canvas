# Agent Identity System — Rollout & Migration Runbook (RIAI-6196, Phase 9)

This runbook describes how to ship the Agent Identity System safely behind a
feature flag, verify the back-fill migration, and roll back if needed. It is the
operational companion to `agent-identity-implementation-plan.md`.

## 1. Feature flags & defaults

All identity behavior is gated and **off by default**, so merging the code is a
no-op until the flags are flipped per environment.

| Setting | Default | Purpose |
| --- | --- | --- |
| `agent_identity_enabled` | `false` | Master switch: schema use, lifecycle gate, authz, credentials, token issuance. |
| `opa_decision_url` | `""` | When empty, no OPA call is made (local fast-path only). |
| `opa_enforce` | `false` | When `false`, OPA/authz denials are **logged only**; when `true`, they return 403. |
| `opa_fail_open` | `false` | OPA unreachable → fail-closed (deny). Keep `false` in prod. |
| `agent_token_signing_secret` | `""` | Empty disables local token issuance (prefer Keycloak service accounts in prod). |
| `agent_secrets_manager_enabled` | `false` | When `true`, raw credentials are stored in AWS Secrets Manager (only a reference is logged/injected). |

## 2. Rollout sequence (per environment: dev → release → main)

1. **Deploy code with all flags off.** Confirm no behavioral change vs. the
   previous build (existing agents build, deploy, and execute unchanged).
2. **Run the migration** (`alembic upgrade head`) — see §3. This is safe with
   flags off; columns are nullable/defaulted and existing rows are back-filled.
3. **Enable `agent_identity_enabled=true`.** New agents now persist identity
   (owner/type/permissions/expiry); lifecycle endpoints + credentials are live.
4. **Enable OPA in log-only mode:** set `opa_decision_url`, keep
   `opa_enforce=false` for **at least one release**. Watch `agent.permission_denied`
   audit events / `authz(log-only)` logs for would-be denials and fix policy data.
5. **Flip `opa_enforce=true`** once the log-only window is clean. Keep
   `opa_fail_open=false`.
6. Promote the same sequence to the next environment.

Rollback at any step: set the relevant flag back to `false` (no redeploy of the
schema needed). The master switch alone fully disables all new enforcement paths.

## 3. Back-fill migration verification

Migration `b1d2e3f4a5c6_add_agent_identity_columns` adds the identity columns and
back-fills existing rows; `d3f4a5b6c7e8_add_agent_credential_table` adds the
credential table; `c2e3f4a5b6d7_audit_events_append_only` hardens audit rows.

**On a prod-like snapshot:**

```bash
# from backend/
alembic upgrade head
```

Verify the back-fill:

```sql
-- Every existing agent has a valid, unique public_id and an owner.
SELECT count(*) AS missing_public_id FROM agent WHERE public_id IS NULL;          -- expect 0
SELECT count(*) AS bad_public_id     FROM agent WHERE public_id !~ '^agt_[0-9A-HJKMNP-TV-Z]{26}$'; -- expect 0
SELECT count(*) AS dupe_public_id    FROM (SELECT public_id FROM agent GROUP BY public_id HAVING count(*) > 1) d; -- expect 0
SELECT count(*) AS missing_owner     FROM agent WHERE owner_id IS NULL;            -- expect 0
SELECT count(*) AS bad_lifecycle     FROM agent WHERE lifecycle_status NOT IN ('active','suspended','decommissioned'); -- expect 0
```

**Downgrade (rollback) check** restores the prior schema:

```bash
alembic downgrade -1   # drops credential table  (d3f4a5b6c7e8)
alembic downgrade -1   # reverts audit hardening  (c2e3f4a5b6d7)
alembic downgrade -1   # drops identity columns   (b1d2e3f4a5c6)
```

After downgrade, confirm the identity columns/table are gone and the app still
boots with flags off.

## 4. CI / test commands

```bash
# Backend unit tests (no DB required for the identity suite)
cd backend && poetry install && poetry run pytest -q

# Web unit tests + typecheck/lint
cd web && pnpm install && pnpm test && pnpm typecheck && pnpm -w run lint

# OPA policy suite (requires a running OPA with the policy bundle + test data)
opa run --server ./opa/opa/policies &   # or docker compose up opa
cd opa && bru run bruno_collection/SecurityAndGovernanceControlPlanePolicy \
  --env local --reporter-json /tmp/opa-bruno.json
```

The identity-specific suites added in P9:

- `backend/tests/test_agent_identity_ids.py`, `test_agent_permissions.py`,
  `test_agent_authorization_service.py`, `test_agent_token_service.py`,
  `test_audit_redaction.py`.
- `web/tests/components/agentIdentityTaxonomy.test.ts`,
  `web/tests/components/CreateAgentIdentity.test.tsx`.
- `opa/bruno_collection/.../21-Agent-Identity-Invoke/` (TC-246…TC-249) — mirrors
  the backend→OPA `agent:invoke` input shape.

## 5. PR

Open the PR from `feat/RIAI-6196-agent-enhancement` against
`feat/RIAI-6196-agent-web-search` (or `dev`), linking this runbook and the
implementation plan, and listing the flag-flip sequence above for the reviewer.
