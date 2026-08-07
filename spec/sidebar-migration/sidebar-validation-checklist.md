# Sidebar Migration — Validation Checklist

> **Purpose:** Every item below was derived from a line-by-line audit of `web/src/components/Sidebar.tsx` (2947 lines) and `web/src/components/Header.tsx`. Use this to verify that nothing from the legacy sidebar is silently dropped during the migration.
>
> **How to use:** As each phase lands, tick the boxes it covers. An item that is intentionally deferred to a later phase should be marked `[~]` with a note. An item that is intentionally out of scope forever should be marked `[N/A]` with a reason.
>
> **Phase coverage:**
> - **S1** — headless hooks + types (no UI)
> - **S2** — default sidebar components
> - **S3** — construct-ui wiring (real API adapter)
> - **S4** — legacy transition (bypassLayout removed)

---

## 1. Data Model Completeness

These fields must be representable in the types exported from `@riai/canvas-contracts`.

### Chat entry
- [ ] `chat_id` (string | null)
- [ ] `project_id` (string | null) — which project it belongs to
- [ ] `title` (string | null) — null = "Untitled"
- [ ] `created_from` (string | null) — `null` = regular, `"servicenow_remediate"` = AMS, `"worklist"` = hidden from sidebar
- [ ] `type` (string | null) — `"collab-chat"` = collaborative
- [ ] `journey_ids` (string[]) — used when opening chat in Canvas
- [ ] `created_at` / `last_activity_at` — for sorting / grouping
- [ ] `status` — for future filtering
- [ ] `collaboration` — collab step access (needed when opening collab chat)
- [ ] `journey_step_statuses` — step execution snapshots (passed in navigation state)

### Project entry
- [ ] `project_id`
- [ ] `project_name`
- [ ] `deleted_at` — null = active, non-null = archived
- [ ] `chat_sessions` (array) — quick ref: `{ chat_id, title, last_accessed }`
- [ ] `team_members` (array) — `{ id, first_name, last_name, role }` — required for permission checks
- [ ] `updated_at` — for sorting
- [ ] `project_type`, `client`, `industry` — shown in project detail context but must survive the round-trip

### Favorite entry
- [ ] `entity_type` — `"project" | "chat_session" | "agent" | "tool" | "marketplace"`
- [ ] `project_id` (nullable)
- [ ] `chat_session_id` (nullable)
- [ ] `is_favorite`
- [ ] Enrichment fields: `project_name`, `title`, `description`, `client_name`

### Derived / computed permission fields
- [ ] `canArchive(projectId)` — only project owners (user.id matches team_member with role "owner")
- [ ] `canRename(projectId)` — owners + editors
- [ ] `canRestore(projectId)` — only owners

---

## 2. API Surface (SidebarDataAdapter)

Every method below must have a corresponding entry on the adapter interface.

### Reads
- [ ] `fetchRecentChats()` → `ChatEntry[]` — `GET /v1/chat-sessions`
- [ ] `fetchProjects()` → `ProjectEntry[]` — `GET /v1/projects/` (active only)
- [ ] `fetchArchivedProjects()` → `ProjectEntry[]` — `GET /v1/projects/archived`
- [ ] `fetchFavorites()` → `FavoriteEntry[]` — `GET /v1/favorites`

### Chat mutations
- [ ] `createChat(opts?)` → `{ chatId, projectId? }` — `POST /v1/chat-sessions`
  - `opts.projectId` — link to project
  - `opts.journeyIds` — pre-attach journeys
  - `opts.createdFrom` — provenance tag
- [ ] `renameChat(chatId, title)` → void — `PUT /v1/chat-sessions/rename/{id}`
- [ ] `deleteChat(chatId)` → void — `DELETE /v1/chat-sessions/{id}`

### Project mutations
- [ ] `renameProject(projectId, name)` → void — `PUT /v1/projects/edit/{id} { project_name }`
- [ ] `archiveProject(projectId)` → void — `DELETE /v1/projects/{id}` (soft-delete)
- [ ] `restoreProject(projectId)` → void — `POST /v1/projects/{id}/restore`

### Favorites
- [ ] `toggleFavorite(entityType, id, flag)` → void — `POST /v1/favorites`
  - `entityType`: `"project" | "chat_session"`
  - `flag`: true = add, false = remove

---

## 3. Headless Hook Behaviour (`useSidebarData`)

- [ ] Returns `recentChats` — filtered: excludes `created_from === "worklist"`; excludes `type === "collab-chat"`; excludes `created_from === "servicenow_remediate"`
- [ ] Returns `serviceNowChats` — `created_from === "servicenow_remediate"` AND `type !== "collab-chat"`
- [ ] Returns `collabChats` — `type === "collab-chat"` (regardless of `created_from`)
- [ ] Returns `projects` — active projects (no `deleted_at`)
- [ ] Returns `archivedProjects` — projects with `deleted_at` non-null
- [ ] Returns `favorites` — all favorite entities
- [ ] Returns `isLoading` flags per data source (not one global flag)
- [ ] Returns `error` per data source
- [ ] Triggers data fetch when `adapter` is provided
- [ ] Does NOT throw / crash when `adapter` is not provided — returns empty arrays + `isLoading: false`
- [ ] Favorites are also stored in a derived `favoritedProjectIds: Set<string>` and `favoritedChatSessionIds: Set<string>` for O(1) lookup

### Refresh triggers
- [ ] Data can be manually refreshed per-source via returned `refresh*()` functions
- [ ] Fetches on mount (when adapter available)

---

## 4. Headless Hook Behaviour (`useSidebarActions`)

Each action is tested against a mock adapter.

### Chat actions
- [ ] `createChat(opts?)` calls adapter and returns `{ chatId, projectId? }`
- [ ] `renameChat(id, title)` calls adapter; trims whitespace; no-ops if trimmed title is empty
- [ ] `renameChat` no-ops if trimmed title equals current title
- [ ] `deleteChat(id)` calls adapter
- [ ] All chat actions expose `isLoading` flag to prevent double-submit

### Project actions
- [ ] `renameProject(id, name)` calls adapter; trims; no-ops if blank or unchanged
- [ ] `archiveProject(id)` calls adapter
- [ ] `restoreProject(id)` calls adapter
- [ ] All project actions expose `isLoading` flag

### Favorites
- [ ] `toggleFavorite(entityType, id, flag)` calls adapter
- [ ] Optimistic update: `favoritedProjectIds` / `favoritedChatSessionIds` updated immediately before adapter resolves
- [ ] Rollback on adapter error (set reverts)

### Permission helpers
- [ ] `canArchiveProject(projectId)`: returns true only if current user is an owner of that project
- [ ] `canRenameProject(projectId)`: returns true if current user is owner or editor
- [ ] `canRestoreProject(projectId)`: returns true only if owner

---

## 5. Sidebar Sections (S2 — components)

### Nav section (plugin-registry links)
- [ ] Renders one item per registered plugin route with `navLabel`
- [ ] Active state highlights current route
- [ ] Items respond to route changes (no stale active state)

### Projects section
- [ ] Renders all active projects from `useSidebarData().projects`
- [ ] Each project row: icon, name, expand toggle (only if has chats), context menu trigger
- [ ] Expand/collapse per project reveals nested chat list
- [ ] Nested chat list renders `chat_sessions` for that project
- [ ] Auto-expands when navigating to `/projects/{id}`
- [ ] "Create Project" button triggers `createChat` with project-creation flow flags
- [ ] "Create New Chat" in project context menu triggers `createChat({ projectId })`
- [ ] Loading state while fetching
- [ ] Empty state (zero projects)

### Recent Chats section
- [ ] Renders `useSidebarData().recentChats` (pre-filtered: no worklist, no servicenow, no collab)
- [ ] "Start new chat" button triggers `createChat()`
- [ ] Loading state
- [ ] Error state
- [ ] Empty state ("No recent chats")

### ServiceNow Chats section
- [ ] Renders `useSidebarData().serviceNowChats`
- [ ] Same loading/error/empty states
- [ ] Clicking opens chat via AMS-specific navigation (not regular chat navigation)

### Collab Chats section
- [ ] Renders `useSidebarData().collabChats`
- [ ] Same loading/error/empty states

### Favorites section (page — not a sidebar section in web/)
- [ ] Separate nav item linking to `/favorites` page
- [ ] Sidebar does NOT inline render a favorites list (favorites are a page, not an accordion)

### Archive section
- [ ] Collapsed by default
- [ ] Renders `useSidebarData().archivedProjects`
- [ ] Clicking archived project navigates with `isReadOnly: true` state
- [ ] Restore action in context menu
- [ ] Loading/error/empty states

### Federated Remotes section (S2/S5)
- [ ] Hidden when no remotes have `appearInSidebar: true`
- [ ] Section label configurable (default: "Connected Apps")
- [ ] Each remote renders as nav link with optional icon
- [ ] External links open correctly

---

## 6. User Actions (S2 — UI interactions)

### Context menus
- [ ] Right-side "more options" (⋯) button on each project row
- [ ] Right-side "more options" (⋯) button on each chat row (project-nested and recent)
- [ ] Right-side "more options" (⋯) button on each archived project row
- [ ] Context menu closes on click-outside
- [ ] Context menu closes on action selection
- [ ] Only one context menu open at a time

### Rename (inline edit)
- [ ] Project rename: click "Rename" → row switches to `<input>`, pre-filled with current name
- [ ] Chat rename: same pattern
- [ ] Input auto-focuses and selects all text on open
- [ ] Finalize on: blur, Enter key
- [ ] Cancel on: Escape key (does NOT save)
- [ ] Does not call adapter if name is empty or unchanged
- [ ] Blocks double-submit (save lock)

### Delete chat
- [ ] "Delete" in context menu opens confirmation dialog
- [ ] Confirm calls `deleteChat(id)`
- [ ] Success: removes chat from list
- [ ] Dispatches `canvas-chat-session-deleted` custom event (for Canvas tab cleanup)
- [ ] Error: shows error toast

### Archive project
- [ ] "Archive" in context menu (only for owners)
- [ ] Opens confirmation dialog
- [ ] Confirm calls `archiveProject(id)`
- [ ] Success: removes from projects list, adds to archived list
- [ ] Error: shows error toast
- [ ] Disabled for non-owners

### Restore project
- [ ] "Restore" in archived context menu (only for owners)
- [ ] Calls `restoreProject(id)` — no confirmation dialog needed
- [ ] Success: moves from archived to active list
- [ ] Disabled for non-owners

### Favorite toggle
- [ ] "Add to Favorites" in context menu for both chats and projects
- [ ] Optimistic: icon/state changes immediately
- [ ] Disabled if already favorited or `isAddingFavorite` in progress
- [ ] Error: toast, state rolls back

### Sidebar collapse/expand
- [ ] Collapse button at bottom of sidebar
- [ ] When collapsed: only icons visible, no labels, no data sections
- [ ] When collapsed: tooltips on icon hover
- [ ] When expanded: full sections visible

---

## 7. Navigation Behaviour (S2/S4)

- [ ] Click regular chat → navigate to Playground with `{ sessionId, conversationTitle, journey_ids, project_id, chatType }` in route state
- [ ] Click ServiceNow chat → navigate with `openAmsRemediateChat=1` query param + special state
- [ ] Click project → navigate to `${HOME}/projects/{id}`
- [ ] Click archived project → navigate to `${HOME}/archive/{id}` with `{ isReadOnly: true }`
- [ ] If already on Playground (Canvas active): dispatch `open-chat-tab` custom event instead of navigating
- [ ] ServiceNow on Playground: dispatch `open-ams-dashboard` event

---

## 8. Cross-Component Synchronisation (S3/S4)

These are the synchronisation mechanisms the legacy sidebar uses. The new implementation must have equivalent mechanisms (via the adapter or construct-ui's `RiaiSidebarAdapter`).

- [ ] After a chat is renamed from another page, sidebar title updates (currently via `useConversationTitleByChatStore`)
- [ ] After a project is archived from another page (e.g., ProjectDetailPage), sidebar project list updates (currently via `useEntitySyncStore`)
- [ ] After a journey execution completes, recent chats list refreshes (currently via `useTabContentStore.sessionListRefreshTrigger`)
- [ ] After user logs out / changes, favorites are cleared and re-fetched

---

## 9. Permission Guards (S2/S3)

- [ ] Archive project: button disabled / hidden if not owner
- [ ] Rename project: button disabled / hidden if not owner or editor
- [ ] Restore archived project: button disabled if not owner
- [ ] Delete chat: available to any user (no role restriction in legacy)

---

## 10. Edge Cases

- [ ] No adapter provided → data sections render skeleton/placeholder, no error thrown
- [ ] API fetch fails → section shows error message, does not crash sidebar
- [ ] Project has zero chats → expand button hidden on project row
- [ ] User has zero projects → Projects section shows empty state
- [ ] User has zero recent chats → Recent Chats section shows "No recent chats"
- [ ] User has zero ServiceNow chats → ServiceNow section collapses / hides
- [ ] User has zero collab chats → Collab section collapses / hides
- [ ] Rename: blank input → closes without API call
- [ ] Rename: unchanged title → closes without API call
- [ ] Delete while another action in progress → blocked
- [ ] Multiple context menus cannot be open simultaneously

---

## 11. Header (S2 — separate from sidebar)

- [ ] Logo renders (light + dark variants)
- [ ] Logo click on Playground: clears Canvas state (tabs, session, progress)
- [ ] Logo click outside Playground: navigates home
- [ ] Theme toggle button (sun / moon icon) — cycles light ↔ dark
- [ ] Notifications bell with unread badge (hidden if `unreadCount === 0`)
- [ ] Notifications bell click: opens notification panel
- [ ] `showLogo` prop controls logo visibility (e.g., hidden on public/login routes)
- [ ] `showRightActions` prop controls actions visibility
- [ ] Fixed vs relative positioning via `isFixed` prop

---

## 12. Intentionally Out of Scope

These items exist in the legacy sidebar but are deferred or dropped:

| Item | Decision | Reason |
|---|---|---|
| `worklist` chats (created_from=worklist) | Hidden from all sections | Legacy worklist page is migrating to its own plugin |
| Canvas tab custom events (`open-chat-tab`, etc.) | S4 / construct-ui concern | Navigation events are product-specific; not in shell contracts |
| `useCanvasSessionStore.clearSession()` on logo click | S4 / construct-ui wiring | Canvas state management is not a shell concern |
| Real-time / websocket push updates | Future enhancement | Adapter can optionally implement `subscribe()` later |
| Inline context menus (right-click) | Not in legacy (uses button menus only) | N/A |
