<!--
Copyright © 2025 Accenture. All rights reserved.
Author: chitresh.goyal
Description: Extension spec for Mark-as-Favorite (agents); futuristic design for marketplace-driven agent favorites.
-->

# Mark-as-Favorite – Agent Extension (Futuristic)

This document extends the
[Mark-as-Favorite specification](./MarkAsFavorite-Spec.md) to support **agents**
as a favorite entity.

**JIRA:** [RIAI-2430](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2430)
· [RIAI-2417](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2417) ·
[RIAI-2416](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2416) ·
[RIAI-1463](https://acn-reinvention-ai.atlassian.net/browse/RIAI-1463) It is
forward-looking: the exact shape of agent data from the marketplace is not yet
known, so only minimal, stable fields are defined here. Additional fields can be
added when marketplace integration is defined.

---

## 1. Scope and assumptions

- **Entity:** Users can mark an **agent** as favorite (e.g. agents discovered or
  used via marketplace).
- **Isolation:** Same as existing favorites — per `(tenant_id, user_id)`; only
  the current user sees and modifies their agent favorites.
- **Data source:** Agent information may come from a marketplace or other
  source; schema below uses a stable identifier plus optional metadata so the
  response can evolve without breaking the contract.

---

## 2. Endpoints (additions)

| Method  | Path                              | Description                                                                               |
| ------- | --------------------------------- | ----------------------------------------------------------------------------------------- |
| **PUT** | `/v1/favorites/agents/{agent_id}` | Set agent as favorite or not (`mark_favorite: true/false`).                               |
| **GET** | `/v1/favorites`                   | _(Existing)_ List all favorites; response is extended with an `agents` array (see below). |

- **Auth:** Same as existing favorites — `Authorization: Bearer <token>`;
  `tenant_id` and `user_id` from token.
- **`agent_id`:** Opaque identifier for the agent (string). Format is not fixed
  so it can align with marketplace (e.g. UUID, slug, or marketplace-specific
  id).

---

## 3. Payloads

### PUT `/v1/favorites/agents/{agent_id}`

| Field           | Type    | Required | Description                                                        |
| --------------- | ------- | -------- | ------------------------------------------------------------------ |
| `mark_favorite` | boolean | Yes      | `true` = add or keep as favorite; `false` = remove from favorites. |

Example:

```json
{
  "mark_favorite": true
}
```

---

## 4. Responses

### PUT `/v1/favorites/agents/{agent_id}`

- **200 OK** — Success (added, removed, or already in desired state).

Body:

```json
{
  "entity_type": "agent",
  "entity_id": "agent-uuid-or-marketplace-id",
  "favorite": true
}
```

| Field         | Type    | Description                                         |
| ------------- | ------- | --------------------------------------------------- |
| `entity_type` | string  | Always `"agent"`.                                   |
| `entity_id`   | string  | The `agent_id` (opaque; format TBD by marketplace). |
| `favorite`    | boolean | Current favorite state after the operation.         |

### GET `/v1/favorites` – extension

The existing GET response is extended with an **`agents`** array. When agent
favorites are implemented, the response shape is:

```json
{
  "projects": [ ... ],
  "chat_sessions": [ ... ],
  "agents": [
    {
      "agent_id": "agent-uuid-or-marketplace-id",
      "display_name": "Research Assistant",
      "metadata": {}
    }
  ]
}
```

| Path                    | Type           | Description                                                                                                                  |
| ----------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `agents`                | array          | Favorite agents.                                                                                                             |
| `agents[].agent_id`     | string         | Stable identifier for the agent (format TBD by marketplace).                                                                 |
| `agents[].display_name` | string \| null | Optional display name for UI; source TBD (e.g. marketplace).                                                                 |
| `agents[].metadata`     | object         | Optional key-value payload for future marketplace fields (description, icon URL, version, etc.). Structure not defined here. |

**Note:** `display_name` and `metadata` are placeholders. Backend can populate
them when marketplace (or other source) provides agent details; until then, they
may be null/empty. No breaking change to add more fields inside `metadata` or
new top-level keys later.

---

## 5. Schema – final `user_favorite` table (with agent support)

Single source of truth for the favorites table including projects, chat
sessions, and agents.

**Table name:** `user_favorite`

| Column            | Type         | Nullable | Default             | Description                                                                                                                                                                                          |
| ----------------- | ------------ | -------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`              | UUID         | NO       | `gen_random_uuid()` | Primary key.                                                                                                                                                                                         |
| `tenant_id`       | VARCHAR(255) | NO       | —                   | FK → `tenant.tenant_id`.                                                                                                                                                                             |
| `user_id`         | VARCHAR(255) | NO       | —                   | FK → `user.user_id`.                                                                                                                                                                                 |
| `entity_type`     | VARCHAR(20)  | NO       | —                   | `'project'`, `'chat_session'`, or `'agent'`.                                                                                                                                                         |
| `project_id`      | UUID         | YES      | —                   | When `entity_type = 'project'`: the favorited project. When `entity_type = 'chat_session'`: the project this chat belongs to (if any); NULL for standalone chats. NULL when `entity_type = 'agent'`. |
| `chat_session_id` | UUID         | YES      | —                   | When `entity_type = 'chat_session'`: the favorited chat session. NULL when `entity_type = 'project'` or `'agent'`.                                                                                   |
| `agent_id`        | VARCHAR(512) | YES      | —                   | When `entity_type = 'agent'`: the agent identifier (opaque string; format TBD by marketplace). NULL when `entity_type = 'project'` or `'chat_session'`.                                              |
| `created_at`      | TIMESTAMPTZ  | NO       | `now()`             | When the favorite was added.                                                                                                                                                                         |

**Constraints**

- **Primary key:** `id`.
- **Unique:** One row per user per entity — e.g.
  `(tenant_id, user_id, entity_type, entity_id)` where `entity_id` is
  `project_id`, `chat_session_id`, or `agent_id` depending on `entity_type`
  (implementation may use a single computed/virtual column or separate unique
  partial indexes per type).
- **Foreign keys:** `tenant_id` → `tenant.tenant_id`; `user_id` →
  `user.user_id`. No FK from `agent_id` (opaque marketplace identifier).
- **Check:** `entity_type IN ('project', 'chat_session', 'agent')`.

**Indexes**

- `idx_user_favorite_tenant_user` on `(tenant_id, user_id)` — for "list my
  favorites" and "is favorited?".
- Unique constraint (above) used for upsert/delete by entity.

### Optional: agent display cache

If the backend wants to store a snapshot of agent display info (e.g. for list
performance before marketplace is always available), an optional table can be
added later, for example:

| Column         | Type         | Nullable | Description                               |
| -------------- | ------------ | -------- | ----------------------------------------- |
| `agent_id`     | VARCHAR(512) | NO       | Same identifier as in `user_favorite`.    |
| `display_name` | VARCHAR(255) | YES      | Cached display name.                      |
| `metadata`     | JSONB        | YES      | Optional cached metadata (structure TBD). |
| `updated_at`   | TIMESTAMPTZ  | NO       | Last time cache was updated.              |

This table is **not** required for the minimal spec; it can be introduced when
marketplace integration and caching strategy are defined.

---

## 6. Pydantic models (reference)

### PUT response (extended)

```python
# entity_type in MarkFavoriteResponse extended to include "agent"
class MarkFavoriteResponse(BaseModel):
    entity_type: Literal["project", "chat_session", "agent"]
    entity_id: UUID | str  # UUID for project/chat_session; str for agent_id
    favorite: bool
```

### GET favorites – agent list item

```python
class FavoriteAgentItem(BaseModel):
    agent_id: str
    display_name: str | None = None
    metadata: dict[str, Any] = {}  # Flexible for future marketplace fields

class FavoritesListResponse(BaseModel):
    projects: list[FavoriteProjectItem]
    chat_sessions: list[FavoriteChatSessionItem]
    agents: list[FavoriteAgentItem] = []  # New; default empty for backward compatibility
```

---

## 7. Implementation notes (futuristic)

- **Backend:** Implement PUT `/v1/favorites/agents/{agent_id}` and extend GET
  `/v1/favorites` to return `agents` (from `user_favorite` where
  `entity_type = 'agent'`). Resolving `display_name` and `metadata` can be
  stubbed (null/empty) until marketplace is integrated.
- **Cascade:** If agents can be deprovisioned or removed from marketplace,
  define a policy (e.g. remove or keep `user_favorite` rows; no FK required if
  agent_id is opaque).
- **Frontend:** Favorites section can add an "Agents" (or similar) group; list
  items use `agent_id`, optional `display_name`, and optional `metadata` for UI.
- This spec does **not** alter
  [MarkAsFavorite-Spec.md](./MarkAsFavorite-Spec.md); that document remains the
  source of truth for projects and chat sessions. This file is an additive
  extension for agents.
