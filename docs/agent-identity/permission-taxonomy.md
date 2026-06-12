# Agent Permission Taxonomy (RIAI-6196)

Canonical list of agent permissions and the per-`agent_type` default policy used by
`backend/src/app/core/permissions.py`. Companion to the
[implementation plan](./agent-identity-implementation-plan.md) (Phase 3).

## Conventions

- Format is **`resource:action`** — explicit, lowercase, colon-separated.
- **No wildcards in production.** `admin:*` (or any `*`) is rejected at validation time.
- An agent's `permissions` array must be a **subset** of the permissions allowed for its
  `agent_type`. Requesting anything outside that set is a `422` at build/update time.
- Empty `permissions` is treated as **legacy/unrestricted** at runtime to avoid breaking
  pre-identity agents; populate permissions to opt into enforcement.

## Permission catalogue

| Permission | Meaning |
| --- | --- |
| `agent:invoke` | The agent may be invoked (execute / chat / warmup). |
| `kb:read` | Read the agent's knowledge base (Enterprise Memory ingestions). |
| `memory:read` | Read from Enterprise Memory beyond the agent's own KB. |
| `memory:write` | Write/ingest into Enterprise Memory. |
| `tools:web_search` | Use the built-in web search tool (Tavily/Parallel). |
| `tools:mcp` | Call MCP/marketplace tools (future). |
| `connectors:read` | Read via Integration Hub connectors (future). |
| `connectors:write` | Mutating actions via Integration Hub connectors (future). |

> `admin:*` — **never** grant to an agent.

## Default policy per `agent_type`

| `agent_type` | Allowed permissions |
| --- | --- |
| `assistant` (default) | `agent:invoke`, `kb:read`, `memory:read`, `tools:web_search` |
| `classifier` | `agent:invoke`, `kb:read`, `tools:web_search` |
| `retriever` | `agent:invoke`, `kb:read`, `memory:read`, `tools:web_search` |
| `executor` | `agent:invoke`, `kb:read`, `memory:read`, `memory:write`, `tools:web_search`, `tools:mcp` |

Unknown/blank `agent_type` falls back to the `assistant` policy.

## Enforcement points

- **Build / update** — `permissions.validate_permissions(agent_type, permissions)` rejects
  wildcards and out-of-scope grants (`422`).
- **Invoke (execute/chat/warmup)** — `authorization_service.require_invoke` checks the local
  fast-path (`agent:invoke`, active, not expired) and, when configured, the OPA decision
  endpoint. Gated by `opa_enforce` (log-only when false). Fail-closed when OPA is
  unreachable unless `opa_fail_open` is set.
- **Tool calls (runtime)** — Phase 6 wires per-tool permission checks into the generated agent.
