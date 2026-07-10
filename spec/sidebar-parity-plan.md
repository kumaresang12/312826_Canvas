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
| Delete chat | ✅ | ✅ | ✅ Done |
| Context menu (⋯ button) | ✅ | ✅ | ✅ Done |
| Active state highlight | ❌ Not in old web | N/A | N/A |
| Navigate to chat | ✅ | ✅ | ✅ Done |

### Project Item Features

| Feature | Old Sidebar | New Sidebar | Status |
|---------|-------------|-------------|--------|
| Expand/collapse nested chats | ✅ | ✅ `ProjectsSection` | ✅ Done |
| Rename project | ✅ | ✅ | ✅ Done |
| Archive project | ✅ | ✅ | ✅ Done |
| Add to favorites | ✅ | ✅ | ✅ Done |
| Create new chat in project | ✅ | ✅ | ✅ Done |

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
| Scroll fades (top/bottom) | ✅ | ⏳ | ⏳ DEFERRED — needs design approval |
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

## Task 4: Sidebar ↔ Tab Sync (Rename & Delete)

**Status:** ✅ IMPLEMENTED — Tests pending

### Problem

| What's Missing | Description |
|----------------|-------------|
| Rename sync | Renaming a chat in sidebar does NOT update the tab label |
| Delete sync | Deleting a chat in sidebar does NOT close the tab |

### Current Architecture Gap

```
┌──────────────────────────┐     ┌──────────────────────────┐
│  SidebarDataProvider     │     │   useTabManager          │
│  (React Context)         │     │   (React hook + state)   │
│                          │     │                          │
│  • useSidebarData()      │     │  • tabs: Tab[]           │
│  • useSidebarActions()   │     │  • updateTabLabel()      │
│                          │     │  • closeTab()            │
│  renameChat() ──────────────?──────── MISSING LINK       │
│  deleteChat() ──────────────?──────── MISSING LINK       │
└──────────────────────────┘     └──────────────────────────┘
```

### Decision: Adapter Callbacks + Zustand in `construct-ui`

After reviewing `STORES-MIGRATION.md` and architectural constraints, we chose **Option A: Adapter Callbacks**.

**Key constraint:** `@riai/canvas-shell` must remain product-agnostic and Zustand-free. Per STORES-MIGRATION.md:
> "Don't put RIAI-specific stores in `@riai/canvas-shell`. Shell stays product-agnostic."

### Solution Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  @riai/canvas-contracts (types only)                                        │
│  ┌─────────────────────────────────────────────────────────────────────────┐│
│  │ interface SidebarAdapter {                                              ││
│  │   // ... existing methods ...                                           ││
│  │   onChatRenamed?: (chatId: string, title: string) => void;  // NEW      ││
│  │   onChatDeleted?: (chatId: string) => void;                 // NEW      ││
│  │ }                                                                       ││
│  └─────────────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  @riai/canvas-shell (Zustand-free)                                          │
│  ┌─────────────────────────────────────────────────────────────────────────┐│
│  │ useSidebarActions.renameChat(chatId, title)                             ││
│  │   1. await adapter.renameChat(chatId, title)                            ││
│  │   2. adapter.onChatRenamed?.(chatId, title)   ← NEW: call hook          ││
│  │   3. await ctx.refresh.chats()                                          ││
│  └─────────────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  construct-ui                                                               │
│  ┌──────────────────────────────────┐  ┌──────────────────────────────────┐ │
│  │ src/shared/stores/               │  │ src/sidebar/RiaiSidebarAdapter   │ │
│  │ chatSyncStore.ts                 │  │                                  │ │
│  │                                  │  │ onChatRenamed: (id, title) => {  │ │
│  │ • titleByChatId: Record<...>     │◄─│   useChatSyncStore               │ │
│  │ • setTitle(chatId, title)        │  │     .getState()                  │ │
│  │ • removeChat(chatId)             │  │     .setTitle(id, title);        │ │
│  │                                  │  │ }                                │ │
│  └──────────────────────────────────┘  └──────────────────────────────────┘ │
│                    │                                                        │
│                    ▼                                                        │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ src/components/AppTabBar.tsx                                         │   │
│  │                                                                      │   │
│  │ // Subscribe to store, sync tabs                                     │   │
│  │ useEffect(() => {                                                    │   │
│  │   return useChatSyncStore.subscribe((state, prev) => {               │   │
│  │     // compare state.titleByChatId vs prev.titleByChatId             │   │
│  │     // call updateTabLabel() for changed titles                      │   │
│  │     // call closeTab() for removed chats                             │   │
│  │   });                                                                │   │
│  │ }, []);                                                              │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Why This Approach

| Benefit | Description |
|---------|-------------|
| Shell stays clean | No Zustand dependency, no RIAI-specific logic |
| Aligns with STORES-MIGRATION.md | Store in `construct-ui/src/shared/stores/` (Phase 1 pattern) |
| Adapter already bridges layers | Natural extension of existing pattern |
| Future-proof | Other products can implement `onChatRenamed` differently |
| Testable | Unit tests verify callback called; integration tests verify store |

### Implementation Plan

| Step | What | Where | Status |
|------|------|-------|--------|
| 1 | Add `onChatRenamed`, `onChatDeleted` to `SidebarAdapter` interface | `@riai/canvas-contracts` | ✅ Done |
| 2 | Call hooks in `useSidebarActions` after successful mutations | `@riai/canvas-shell` | ✅ Done |
| 3 | Create `chatSyncStore.ts` | `construct-ui/src/shared/stores/` | ✅ Done |
| 4 | Implement hooks in `RiaiSidebarAdapter` | `construct-ui/src/sidebar/` | ✅ Done |
| 5 | Subscribe `AppTabBar` to store, call `updateTabLabel`/`closeTab` | `construct-ui/src/components/` | ✅ Done |
| 6 | Tests | Both packages | ⏳ TODO |

### Files Updated

| File | Change |
|------|--------|
| `riai-framework/packages/shell-contracts/src/sidebar/adapter.ts` | Added `onChatRenamed`, `onChatDeleted` optional callbacks |
| `riai-framework/packages/shell/src/sidebar/useSidebarActions.ts` | Call `adapter.onChatRenamed?.()` and `adapter.onChatDeleted?.()` after mutations |
| `construct-ui/src/shared/stores/chatSyncStore.ts` | **NEW** — Zustand store with `titleByChatId`, `deletedChatIds`, `setTitle()`, `markDeleted()` |
| `construct-ui/src/shared/stores/index.ts` | **NEW** — barrel export |
| `construct-ui/src/sidebar/RiaiSidebarAdapter.ts` | Added options object constructor, wire callbacks |
| `construct-ui/src/App.tsx` | Wire `onChatRenamed`/`onChatDeleted` to store when creating adapter |
| `construct-ui/src/components/AppTabBar.tsx` | Subscribe to `useChatSyncStore`, call `updateTabLabel()`/`closeTab()` on changes |
| `construct-ui/package.json` | Added `zustand` dependency |

### Complexity Estimate

| Task | Effort |
|------|--------|
| Update contracts + shell | 1 hour |
| Create store | 30 min |
| Wire adapter | 30 min |
| Wire AppTabBar | 1 hour |
| Testing | 1 hour |
| **Total** | ~4 hours |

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
