# Sidebar Parity Plan

Tracking feature parity between the old `web/src/components/Sidebar.tsx` (3000+ lines) and the new modular sidebar in `construct-ui` + `@riai/canvas-shell` + `@riai/canvas-ui`.

## Architecture

| Layer | Package | Purpose |
|-------|---------|---------|
| UI Shell | `@riai/canvas-ui/Sidebar` | Pure presentational: nav rail, scroll area, user footer |
| Data Layer | `@riai/canvas-shell/sidebar` | `SidebarDataProvider`, `useSidebarData`, `useSidebarActions` |
| Section Components | `@riai/canvas-shell` | `RecentChatsSection`, `ProjectsSection`, `ArchivedSection` |
| RIAI-specific | `construct-ui/src/sidebar/` | `ServiceNowChatsSection`, `CollabChatsSection`, selectors |

## Feature Parity Checklist

### Sections

| Feature | Old Sidebar | New Sidebar | Status |
|---------|-------------|-------------|--------|
| Projects section | ✅ Collapsible, shows nested chats | ✅ `ProjectsSection` | ✅ Done |
| Recent Chats section | ✅ Always visible | ✅ `RecentChatsSection` | ✅ Done |
| ServiceNow Chats section | ✅ Always visible, shows "No ServiceNow chats" when empty | ✅ Shows "No ServiceNow chats" | ✅ Done |
| Collab Chats section | ✅ Always visible, shows "No collab chats" when empty | ✅ Shows "No collab chats" | ✅ Done |
| Archive section | ✅ Always visible (collapsed by default) | ✅ Shows "No archived projects" | ✅ Done |

### Empty States

| Section | Old Behavior | New Behavior | Status |
|---------|--------------|--------------|--------|
| ServiceNow | Shows header + "No ServiceNow chats" | ✅ Same | ✅ Done |
| Collab | Shows header + "No collab chats" | ✅ Same | ✅ Done |
| Archive | Shows header (collapsed) + empty msg | ✅ Same | ✅ Done |

### Chat Item Features

| Feature | Old Sidebar | New Sidebar | Status |
|---------|-------------|-------------|--------|
| Add to Favorites | ✅ | ✅ `ChatItem` | ✅ Done |
| Remove from Favorites | ✅ | ✅ (toggles label) | ✅ Done |
| Rename chat (inline) | ✅ | ✅ `ChatItem` | ✅ Done |
| Share (disabled) | ✅ Shown disabled | ✅ Shown disabled | ✅ Done |
| Delete chat | ✅ | ✅ (muted style) | ✅ Done |
| Context menu (⋯ button) | ✅ | ✅ | ✅ Done |
| Active state highlight | ✅ | ⏳ Need to verify | ⏳ TODO |
| Navigate to chat | ✅ | ✅ | ✅ Done |

### Project Item Features

| Feature | Old Sidebar | New Sidebar | Status |
|---------|-------------|-------------|--------|
| Expand/collapse nested chats | ✅ | ✅ `ProjectsSection` | ✅ Done |
| Rename project | ✅ | ✅ | ✅ Done |
| Archive project | ✅ | ✅ | ✅ Done |
| Add to favorites | ✅ | ⏳ Need to verify | ⏳ TODO |
| Create new chat in project | ✅ | ⏳ Need to verify | ⏳ TODO |

### Archived Section Features

| Feature | Old Sidebar | New Sidebar | Status |
|---------|-------------|-------------|--------|
| Restore project | ✅ | ✅ `ArchivedSection` | ✅ Done |
| Owner-only restore | ✅ | ✅ `canRestoreProject()` | ✅ Done |
| Muted styling for non-owner | ✅ | ✅ | ✅ Done |

### UI/UX Details

| Feature | Old Sidebar | New Sidebar | Status |
|---------|-------------|-------------|--------|
| Collapse/expand sidebar | ✅ | ✅ | ✅ Done |
| Persist collapsed state | ✅ localStorage | ✅ `storageKey` prop | ✅ Done |
| Scroll fades (top/bottom) | ✅ | ⏳ Need to verify | ⏳ TODO |
| Loading skeletons | ✅ | ✅ | ✅ Done |
| Error states | ✅ | ✅ "Failed to fetch" | ✅ Done |
| Tab label updates on rename | ✅ | ❌ Disconnected | ⏳ DEFERRED |
| Favorites click opens correct tab | ✅ | ✅ (via shim) | ✅ Done |
| Tab bar "+" creates new chat | ✅ | ✅ Calls `createChat()` first | ✅ Done |

---

## Current Task

~~**Issue:** ServiceNow Chats, Collab Chats, and Archive sections are hidden when empty.~~

**✅ COMPLETED** — All three sections now always show their header with an empty-state message.

**Files updated:**
- `construct-ui/src/sidebar/ServiceNowChatsSection.tsx` — shows "No ServiceNow chats"
- `construct-ui/src/sidebar/CollabChatsSection.tsx` — shows "No collab chats"
- `riai-framework/packages/shell/src/components/Layout/sidebar/ArchivedSection.tsx` — shows "No archived projects"

---

## Task 2: Chat Context Menu Parity

~~**Issue:** Chat context menu missing "Add to Favorites" and "Share" options.~~

**✅ COMPLETED** — Chat menu now shows all four items matching the old sidebar:
1. Add to Favorites / Remove from Favorites (toggles based on state)
2. Rename
3. Share (disabled — feature not implemented)
4. Delete (muted style)

**Files updated:**
- `riai-framework/packages/shell/src/components/Layout/sidebar/ChatItem.tsx` — added `isFavorited`, `onAddToFavorites` props + Share item
- `riai-framework/packages/shell/src/components/Layout/sidebar/RecentChatsSection.tsx` — wired favorites
- `construct-ui/src/sidebar/ServiceNowChatsSection.tsx` — wired favorites
- `construct-ui/src/sidebar/CollabChatsSection.tsx` — wired favorites

---

## Task 3: Favorites Navigation Fix

~~**Issue:** Clicking a favorited chat from FavoritesPage opens a new "Playground" tab instead of navigating to the correct chat tab with proper title.~~

**✅ COMPLETED** — Created a navigation shim that translates the legacy navigation pattern.

**Root cause:** The legacy `useOpenFavoriteNavigation` hook navigates to `/playground` with state `{ sessionId }`, but the new tab system expects `/playground/${chatId}` with state `{ tabLabel }`.

**Files created/updated:**
- `construct-ui/packages/legacy/src/shims/navigation/useOpenFavoriteNavigation.ts` — new shim that uses correct navigation pattern
- `construct-ui/vite.config.ts` — added `legacyNavigationShim()` plugin to intercept imports

---

## Task 4: Tab Label Sync on Rename (DEFERRED)

**Issue:** When a chat is renamed in the sidebar, the tab label does not update.

**Root cause:** `updateTabLabel()` exists in `useTabManager` but is never called when a chat is renamed. The sidebar data and tab state are completely disconnected — there's no pub/sub or shared store between them.

**Status:** ⏳ DEFERRED — Requires architectural changes:
1. Add a shared store or event bus between sidebar and tab manager
2. Wire `useSidebarActions.renameChat()` to notify tab manager
3. Tab manager listens and calls `updateTabLabel()`

**Complexity:** High — touches multiple layers (sidebar actions, tab manager, potentially JourneyPage)

---

## Task 5: Tab Bar "+" Button Creates New Chat

~~**Issue:** The "+" button in the tab bar doesn't create a new chat — it navigates to `/playground` which can restore a previous session from sessionStorage instead of creating a fresh chat.~~

**✅ COMPLETED** — The `+` button now calls `createChat()` first (same as sidebar "Start new chat"), then navigates to `/playground/${newChatId}`.

**Root cause:** `AppTabBar` was navigating to `/playground` with only `{ tabLabel: 'New chat' }`. JourneyPage would check sessionStorage for a previous chat and restore that instead of creating a new one.

**Fix:** Use `useSidebarActions().createChat()` to create the chat via API first, then navigate with the actual chat ID.

**Files updated:**
- `construct-ui/src/components/AppTabBar.tsx` — imports `useSidebarActions`, creates chat before navigating

---

## Notes

- Old sidebar: 3000+ lines in one file
- New sidebar: ~50-80 lines per section component
- Data fetching centralized in `SidebarDataProvider` via `RiaiSidebarAdapter`
