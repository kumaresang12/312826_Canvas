# Agent Least-Privilege Review Runbook (RIAI-6196)

Quarterly review to keep agent permissions minimal. Companion to the
[implementation plan](./agent-identity-implementation-plan.md) (Phase 7) and the
[permission taxonomy](./permission-taxonomy.md).

## Cadence & ownership

- **Frequency:** quarterly (or after any security incident).
- **Owner:** Agent Platform team; **approver:** Security.
- **Inputs:** `audit_events` (90+ days), the agent registry (`agent` table), the
  permission taxonomy.

## Goal

Remove any permission an agent holds but has **not exercised in 30+ days**, and
flag agents with repeated out-of-scope attempts.

## Step 1 — Snapshot granted permissions

```sql
SELECT public_id, agent_type, permissions, owner_id, lifecycle_status
FROM agent
WHERE is_deleted = false AND lifecycle_status = 'active';
```

## Step 2 — Derive exercised permissions from the audit log

Successful `agent.tool_call` events map to the permission they required
(`web_search` → `tools:web_search`, `knowledge_base` → `kb:read`):

```sql
SELECT resource_id AS agent_id,
       event_data->>'resource' AS resource,
       count(*) AS calls,
       max(occurred_at) AS last_used
FROM audit_events
WHERE resource_type = 'agent'
  AND event_type = 'agent.tool_call'
  AND occurred_at >= now() - interval '90 days'
GROUP BY resource_id, event_data->>'resource';
```

## Step 3 — Candidate removals (granted but unused 30+ days)

For each agent, subtract the set of permissions used in the last 30 days from the
granted set. Anything left is a **removal candidate**. Permissions never used in
90 days are high-confidence removals.

## Step 4 — Out-of-scope offenders

Use `anomaly_service.detect_out_of_scope(window_hours=720)` (or the SQL it runs)
to list agents with `agent.permission_denied` events — these indicate the agent
attempted access it isn't scoped for. Investigate before granting anything new.

## Step 5 — Apply

- Update permissions via `PATCH /v1/agents/{id}` (validated against the
  `agent_type` policy).
- For removals, prefer narrowing over revoking `agent:invoke`.
- Record the review outcome (reviewer, date, changes) in the team log.

## Notes

- Empty `permissions` is treated as legacy/unrestricted at runtime; migrate such
  agents to an explicit least-privilege set during the review.
- Credentials should be rotated (`POST /v1/agents/{id}/credentials/rotate`) at
  least once per review cycle.
