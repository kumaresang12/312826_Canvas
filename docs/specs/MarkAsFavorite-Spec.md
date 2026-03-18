<!--
Copyright © 2025 Accenture. All rights reserved.
Author: chitresh.goyal
Description: Full specification for Mark-as-Favorite (projects and chat sessions).
-->

# Mark-as-Favorite – Full Specification

This document defines endpoints, payloads, responses, and schema for the
Mark-as-Favorite feature (see [MarkAsFavorite.md](../../MarkAsFavorite.md) for
user stories and acceptance criteria).

**JIRA:** [RIAI-2430](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2430)
· [RIAI-2417](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2417) ·
[RIAI-2416](https://acn-reinvention-ai.atlassian.net/browse/RIAI-2416) ·
[RIAI-1463](https://acn-reinvention-ai.atlassian.net/browse/RIAI-1463)

---

## 1. Endpoints

| Method  | Path                                    | Description                                                         |
| ------- | --------------------------------------- | ------------------------------------------------------------------- |
| **PUT** | `/v1/favorites/projects/{project_id}`   | Set project as favorite or not (`mark_favorite: true/false`).       |
| **PUT** | `/v1/favorites/chat-sessions/{chat_id}` | Set chat session as favorite or not (`mark_favorite: true/false`).  |
| **GET** | `/v1/favorites`                         | List all favorites (projects + chat sessions) for the current user. |

- **Auth:** All endpoints require `Authorization: Bearer <token>`; `tenant_id`
  and `user_id` are derived from the token.
- **Scope:** Favorites are per `(tenant_id, user_id)`; users only see and modify
  their own favorites.

---

## 2. Payloads

### PUT `/v1/favorites/projects/{project_id}`

| Field           | Type    | Required | Description                                                        |
| --------------- | ------- | -------- | ------------------------------------------------------------------ |
| `mark_favorite` | boolean | Yes      | `true` = add or keep as favorite; `false` = remove from favorites. |

Example:

```json
{
  "mark_favorite": true
}
```

### PUT `/v1/favorites/chat-sessions/{chat_id}`

| Field           | Type    | Required | Description                                                        |
| --------------- | ------- | -------- | ------------------------------------------------------------------ |
| `mark_favorite` | boolean | Yes      | `true` = add or keep as favorite; `false` = remove from favorites. |

Example:

```json
{
  "mark_favorite": false
}
```

### GET `/v1/favorites`

No request body. Optional query params (e.g. `entity_type`) can be added later
if needed.

---

## 3. Responses

### PUT `/v1/favorites/projects/{project_id}`

- **200 OK** — Success (added, removed, or already in desired state).

Body:

```json
{
  "entity_type": "project",
  "entity_id": "550e8400-e29b-41d4-a716-446655440000",
  "favorite": true
}
```

| Field         | Type    | Description                                 |
| ------------- | ------- | ------------------------------------------- |
| `entity_type` | string  | Always `"project"`.                         |
| `entity_id`   | UUID    | The `project_id`.                           |
| `favorite`    | boolean | Current favorite state after the operation. |

### PUT `/v1/favorites/chat-sessions/{chat_id}`

- **200 OK** — Success.

Body:

```json
{
  "entity_type": "chat_session",
  "entity_id": "660e8400-e29b-41d4-a716-446655440001",
  "favorite": true
}
```

| Field         | Type    | Description                                 |
| ------------- | ------- | ------------------------------------------- |
| `entity_type` | string  | Always `"chat_session"`.                    |
| `entity_id`   | UUID    | The `chat_id`.                              |
| `favorite`    | boolean | Current favorite state after the operation. |

### GET `/v1/favorites`

- **200 OK** — List of favorites for the current user.

Body:

```json
{
  "projects": [
    {
      "project_id": "550e8400-e29b-41d4-a716-446655440000",
      "project_name": "My Project",
      "status": "Draft",
      "created_at": "2025-03-18T10:00:00Z"
    }
  ],
  "chat_sessions": [
    {
      "chat_id": "660e8400-e29b-41d4-a716-446655440001",
      "project_id": null,
      "project_name": null,
      "title": "Standalone chat",
      "status": "Active",
      "last_activity_at": "2025-03-18T12:00:00Z"
    },
    {
      "chat_id": "770e8400-e29b-41d4-a716-446655440002",
      "project_id": "550e8400-e29b-41d4-a716-446655440000",
      "project_name": "My Project",
      "title": "Project chat",
      "status": "Active",
      "last_activity_at": "2025-03-18T11:30:00Z"
    }
  ]
}
```

| Path                               | Type                | Description                                             |
| ---------------------------------- | ------------------- | ------------------------------------------------------- |
| `projects`                         | array               | Favorite projects.                                      |
| `projects[].project_id`            | UUID                | Project ID.                                             |
| `projects[].project_name`          | string              | Project title/name.                                     |
| `projects[].status`                | string              | Project status.                                         |
| `projects[].created_at`            | datetime (ISO 8601) | Project creation time.                                  |
| `chat_sessions`                    | array               | Favorite chat sessions (standalone and project-scoped). |
| `chat_sessions[].chat_id`          | UUID                | Chat session ID.                                        |
| `chat_sessions[].project_id`       | UUID \| null        | Project ID if session belongs to a project.             |
| `chat_sessions[].project_name`     | string \| null      | Project name when `project_id` is set.                  |
| `chat_sessions[].title`            | string \| null      | Chat title.                                             |
| `chat_sessions[].status`           | string              | Session status.                                         |
| `chat_sessions[].last_activity_at` | datetime (ISO 8601) | Last activity time.                                     |

### Error responses (all endpoints)

- **400** — Invalid payload (e.g. missing `mark_favorite`).
- **401** — Missing or invalid token.
- **403** — User has no access to the project/chat.
- **404** — Project or chat session not found.
- **500** — Server error.

---

## 4. Schema – New table

**Table name:** `user_favorite`

| Column            | Type         | Nullable | Default             | Description                                                                                                                                                       |
| ----------------- | ------------ | -------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`              | UUID         | NO       | `gen_random_uuid()` | Primary key.                                                                                                                                                      |
| `tenant_id`       | VARCHAR(255) | NO       | —                   | FK → `tenant.tenant_id`.                                                                                                                                          |
| `user_id`         | VARCHAR(255) | NO       | —                   | FK → `user.user_id`.                                                                                                                                              |
| `entity_type`     | VARCHAR(20)  | NO       | —                   | `'project'` or `'chat_session'`.                                                                                                                                  |
| `project_id`      | UUID         | YES      | —                   | When `entity_type = 'project'`: the favorited project. When `entity_type = 'chat_session'`: the project this chat belongs to (if any); NULL for standalone chats. |
| `chat_session_id` | UUID         | YES      | —                   | When `entity_type = 'chat_session'`: the favorited chat session. NULL when `entity_type = 'project'`.                                                             |
| `created_at`      | TIMESTAMPTZ  | NO       | `now()`             | When the favorite was added.                                                                                                                                      |

**Rationale (project_id for chat_session favorites)**  
The hierarchy is **Journey → project → chat_session**. When a user favorites a
chat session, we need to know whether that chat is under a project so the UI/API
can tell them: "this favorite is under Project X." Therefore `project_id` is
stored for chat_session favorites when the session belongs to a project; it is
NULL for standalone chat sessions. This supports listing favorites with project
context (e.g. "Chat: My design discussion" under "Project Alpha") and respects
the Journey → project → chat_session model.

**Constraints**

- **Primary key:** `id`.
- **Unique:** `(tenant_id, user_id, entity_type, entity_id)` — one row per user
  per project or per chat session.
- **Foreign keys:**
  - `tenant_id` → `tenant.tenant_id`.
  - `user_id` → `user.user_id`.
- **Check (optional):** `entity_type IN ('project', 'chat_session')`.

**Indexes**

- `idx_user_favorite_tenant_user` on `(tenant_id, user_id)` — for "list my
  favorites" and "is favorited?".
- The unique constraint above also serves as an index for upsert/delete by
  `(tenant_id, user_id, entity_type, entity_id)`.

**Cascade behavior**

- No FK from `entity_id` to `project` or `chat_session` (one column references
  two tables). When a project or chat session is deleted, the application (or DB
  triggers) must delete corresponding `user_favorite` rows:
  - **Project delete:** Delete rows where `entity_type = 'project'` and
    `entity_id = project_id`.
  - **Chat session delete:** Delete rows where `entity_type = 'chat_session'`
    and `entity_id = chat_id`.

---

## 5. Pydantic models (reference)

### Request (both PUTs)

```python
class MarkFavoriteRequest(BaseModel):
    mark_favorite: bool
```

### PUT response

```python
class MarkFavoriteResponse(BaseModel):
    entity_type: Literal["project", "chat_session"]
    entity_id: UUID
    favorite: bool
```

### GET favorites – list item models

```python
class FavoriteProjectItem(BaseModel):
    project_id: UUID
    project_name: str
    status: str
    created_at: datetime

class FavoriteChatSessionItem(BaseModel):
    chat_id: UUID
    project_id: UUID | None
    project_name: str | None
    title: str | None
    status: str
    last_activity_at: datetime

class FavoritesListResponse(BaseModel):
    projects: list[FavoriteProjectItem]
    chat_sessions: list[FavoriteChatSessionItem]
```

---

## 6. Implementation checklist

1. **DB:** Add `UserFavorite` SQLModel in `models.py` and create Alembic
   migration for table `user_favorite` with columns and types as above.
2. **Service:** Implement favorite service (add/remove project favorite,
   add/remove chat-session favorite, list favorites); validate project/chat
   exists and user has access before writing.
3. **API:** Add router for `/v1/favorites` (prefix `/favorites`), register in
   `router.py`, implement the three endpoints; use existing auth dependency to
   get `tenant_id` and `user_id`.
4. **Cascade:** On project delete and chat_session delete, remove corresponding
   `user_favorite` rows.
5. **(Required for list UIs)** Extend `list_projects_for_user` and
   `list_chat_sessions_for_user` to return `is_favorite: bool` on each item so
   the Favorite toggle icon can be shown without extra calls (see validation
   below).
6. **Frontend:** Favorites section in side nav; empty state message when both
   `projects` and `chat_sessions` are empty; "Open" uses existing
   `GET /v1/projects/{project_id}` and existing chat/project routes.

---

## 7. Validation against user stories

This section maps each user story and acceptance criteria in
[MarkAsFavorite.md](../../MarkAsFavorite.md) to the spec to ensure nothing is
missed.

### Story 1: Mark Standalone Chat Session as Favorite

| Requirement                                               | Covered by                                                                         | Notes                         |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------- |
| Mark/unmark standalone chat as Favorite                   | PUT `/v1/favorites/chat-sessions/{chat_id}` with `mark_favorite: true/false`       | ✓                             |
| Session appears in user's Favorites section               | GET `/v1/favorites` → `chat_sessions` (include those with `project_id: null`)      | ✓                             |
| Favorite status user-specific                             | Schema: `tenant_id`, `user_id`; auth from token                                    | ✓                             |
| Favorite state persists across sessions                   | Stored in `user_favorite` table                                                    | ✓                             |
| If standalone session deleted, auto-remove from Favorites | Cascade behavior: delete `user_favorite` rows when chat_session deleted            | ✓                             |
| Empty state when no Favorite standalone sessions exist    | GET returns `chat_sessions: []`; frontend shows empty state when both arrays empty | ✓                             |
| Toggle icon on standalone session list                    | List endpoint must expose `is_favorite` (see checklist item 5)                     | Backend: extend list response |

### Story 2: Mark Chat Session Within a Project as Favorite

| Requirement                                     | Covered by                                                                                 | Notes                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------- |
| Mark/unmark project-linked session as Favorite  | Same PUT `/v1/favorites/chat-sessions/{chat_id}`                                           | ✓                             |
| Session appears in Favorites section (side nav) | GET `/v1/favorites` → `chat_sessions` (with `project_id` + `project_name` when applicable) | ✓                             |
| User-specific, persists across sessions         | Same as Story 1                                                                            | ✓                             |
| Toggle icon in project session list             | List endpoint must expose `is_favorite` (see checklist item 5)                             | Backend: extend list response |

### Story 3: Access Favorite Projects

| Requirement                                                   | Covered by                                                                    | Notes |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----- |
| Favorites section visible in navigation                       | Frontend: show section; backend provides GET `/v1/favorites`                  | ✓     |
| Only that user's Favorite Projects displayed                  | GET `/v1/favorites` scoped by `tenant_id` + `user_id` from token              | ✓     |
| Open Favorite Project → see project details and chat sessions | Use existing `GET /v1/projects/{project_id}`; no new endpoint                 | ✓     |
| Empty state when no Favorite Projects                         | GET returns `projects: []`; frontend shows empty state when both arrays empty | ✓     |
| User-specific isolation (other users' Favorites not visible)  | Auth + `user_id` in `user_favorite`                                           | ✓     |
| Persistence across sessions (logout/login)                    | Data in DB; token identifies same user                                        | ✓     |

### Story 4: Mark Project as Favorite

| Requirement                             | Covered by                                                                 | Notes                         |
| --------------------------------------- | -------------------------------------------------------------------------- | ----------------------------- |
| Mark/unmark project as Favorite         | PUT `/v1/favorites/projects/{project_id}` with `mark_favorite: true/false` | ✓                             |
| Project appears in Favorites section    | GET `/v1/favorites` → `projects`                                           | ✓                             |
| User-specific, persists across sessions | Same as above stories                                                      | ✓                             |
| Toggle icon on project list             | List projects endpoint must expose `is_favorite` (see checklist item 5)    | Backend: extend list response |

### Summary of spec completeness

- **Backend API & schema:** All four stories are covered. No missing endpoints
  or payloads.
- **Backend behavior:** Cascade on delete (project + chat_session) is specified.
- **Required for full AC:** Expose `is_favorite` on existing list endpoints
  (projects list, chat-sessions list) so the toggle icon can be shown without
  N+1 calls; this is elevated from "optional" to required for the list UIs in
  the checklist.
- **Frontend (out of scope of this spec):** Favorites section in side nav, empty
  state copy, and "Open" behavior using existing project/chat routes.
