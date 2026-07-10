# Playground Tabs — End-to-End Flow

**Runtime:** `construct-ui` (aliases `@` → `web/src`). URL is always `/playground` (no chat id in the path). Chat identity lives in React state + `sessionStorage`.

| | |
|---|---|
| **Canonical copies** | `docs/playground-tabs-e2e-flow.md`, `web/docs/playground-tabs-e2e-flow.md` |
| **Plain-text legacy** | `docs/playground-tabs-e2e-flow.txt` |
| **Integration plan** | [PLAYGROUND-TABS-INTEGRATION-FINDINGS.md](technical/PLAYGROUND-TABS-INTEGRATION-FINDINGS.md) |
| **Last aligned with** | `feat/RIAI-0629-tabs-implementation` |
| **Commits** | `e0d0991f6` (core tab fix), dashboard follow-up (Canvas/Sidebar/JourneyPage) |
| **Updated** | `fix/RIAI-8032-tab-close-issue-v2` (tab-close order + persist empty guard) |
| **Updated** | `feat/RIAI-9876-chatsession-decoupling` (journey-only tabs, `chatPanel` mode, per-tab `journeyId` on DocTab, `journey:` persistence) |

---

## 1. Who owns what (single source of truth per concern)

| Concern | Owner / source of truth |
|---------|-------------------------|
| Which tab is visible in bar | Canvas: `activeDocTabId` + `docTabs[]` |
| Which chat session is "active" | JourneyPage: `currentChatID` (pushed up/down via callbacks) |
| Live worker + chat panel | AppShell: `currentChatIDState` |
| Tab list + order on disk | `sessionStorage` `persistedTabs[]` |
| Which tab was active on F5 | `sessionStorage` `canvas-active-chat-tab` |
| Per-tab journey/flow snapshot | `useTabContentStore` (journeyId, flowName, …) — chat tabs only (keyed by `chatSessionId`) |
| Journey-only tab journeyId | `DocTab.journeyId` (no `chatSessionId`) |
| Journey-only flow JSON | `useHierarchicalJourneyFlow` in-memory cache key `journey:{journeyId}` |
| `chatPanel` on/off | `location.state.chatPanel`; `isCanvasOnlyPlayground()` when false |
| Browser URL path | Always `/playground` |
| One-shot shell intents | `location.state` + `window.__openDashboardIntent` |
| Chat workers (API/stream) | AppShell: `SessionWorker` per known chat id (skipped when `chatPanel === false`) |
| Journey canvas (main pane) | Canvas reads active tab + `strategyFlowStore` |
| Global flow kind (canvas ws) | `useFlowKindStore` — **must** sync on tab switch |
| Global canvas MCP views | `useCanvasStore` — reset on tab switch |
| Route-level journey hint | `location.state.journeyId` / `journey_ids` — bootstrap + new journey tab only; **not** runtime source for active tab display |

### Three layers that must stay in sync

| Layer | Meaning |
|-------|---------|
| `Canvas.activeDocTabId` | What user sees selected in tab bar |
| `AppShell.currentChatIDState` | Which `SessionWorker` / chat panel is live |
| `JourneyPage.currentChatID` | Session owner passed into AppShell as prop |

**Rule:** On **user tab click**, tab bar leads → Canvas calls `onSelectChatTab` → AppShell updates local state + `onActiveChatSelected` → JourneyPage sets `currentChatID` (with shell intents stripped from state).

**Notes:**

- UI shell tabs (Dashboard, Worklist, …) have **no** `chatSessionId` on the DocTab. AMS dashboard tabs **do** have `chatSessionId` but are guarded separately (`isAmsDashboard`), not via `isUiShellDocTab`.
- Journey-only tabs have `journeyId` on DocTab but **no** `chatSessionId`. They do not mount `SessionWorkers` or call chat-session/history APIs when `chatPanel === false`. When `chatPanel` becomes true (sidebar), existing journey tabs remain; new chat tabs are appended separately.

---

## 2. Session storage (what gets saved)

### Keys

| Key | What it stores |
|-----|----------------|
| `canvas-session` | Zustand persist blob; includes `persistedTabs[]` |
| `canvas-active-chat-tab` | Active tab key (see formats below) |
| `canvas-project-config` | Optional project-config panel state |
| `canvas-conversation-titles` | Tab titles by chat id (separate store) |

### `persistedTabs[]` entry format

| Entry | Meaning |
|-------|---------|
| `chat:<sessionId>` | Regular journey / recent / collab chat tab |
| `ams:<sessionId>` | ServiceNow / AMS remediate dashboard tab |
| `journey:<journeyId>` | Journey-only tab (canvas-only / no chat session) |
| `ui:marketplace` | Marketplace shell tab |
| `ui:collections` | Collections shell tab |
| `ui:projects` | Projects shell tab |
| `ui:worklist` | Worklist shell tab |
| `ui:favorites` | Favorites shell tab |
| `ui:agents` | Agents shell tab |
| `ui:dashboard` | Dashboard shell tab |

### `canvas-active-chat-tab` values (`toPersistedActiveTabKey`)

| Active tab type | Value |
|-----------------|-------|
| Regular chat tab | Raw session UUID |
| AMS tab | `ams:<sessionId>` |
| Journey-only tab | `journey:<journeyId>` |
| UI tab | `ui:<kind>` (e.g. `ui:dashboard`) |
| Transient tab | Do **not** overwrite active key |

### Not persisted (transient tabs)

- Draft "New tab" (+) with no `chatSessionId` yet
- Agent creation tab
- MCP canvas sub-tabs
- Micro-frontend tabs
- User-dashboard gallery tabs

---

## 3. Main files (where logic lives)

### `web/src/stores/canvasSessionStore.ts`

- `shouldRestoreTabPersistence()`, `clearCanvasTabPersistence()`
- `restorePlaygroundTabsFromStorage()`, `toPersistedTabEntry()`
- `toPersistedActiveTabKey()`, `getBootstrapChatIdFromPersistence()`
- `isDashboardOnlyReload()`, `getChatIdsFromPersistedTabs()`
- `journeyTabIdForJourney()` — DocTab id `journey-{uuid}`
- `stripPlaygroundShellIntents()` — remove one-shot navigation flags
- `clearPlaygroundShellIntentGlobals()` — clear `__openDashboardIntent`

### `web/src/stores/useTabContentStore.ts`

- Per-chat cache: `canvasDocument`, `chatHistory`, `journeyStepStatuses`
- `TabSessionSnapshot.flowName` — restored on tab switch (AppShell)
- **Note:** journey-only tabs are **not** keyed here (no `chatSessionId`)

### `web/src/hooks/sessionRouteParams.ts`

- `isCanvasOnlyPlayground()` — `chatPanel === false`
- `isChatPanelEnabled()` — `chatPanel !== false`
- `withChatPanelEnabled()` — sidebar / full playground navigation
- `withoutRouteJourneyId()` — strip stale `journeyId` when opening chat tab
- `journeyIdFromLocationState()`

### `web/src/components/Canvas.tsx`

- `docTabs` / `activeDocTabId` state; `DocTab.journeyId` for journey-only tabs
- `isJourneyOnlyDocTab()`, `isUiShellDocTab()`
- `resolvedJourneyId` from active tab (not route state at runtime)
- `journeyFlowContextKey` — `journey:{id}` \| `chat:{sessionId}` \| `tab:{tabId}`
- Journey navigation effect — new tab when route journey differs
- F5 sync restore in `useState` initializer
- Persist effect (after `persistReady`)
- `handleSelectDocTab`, `handleCloseDocTab`
- Sync effect: tab bar leads, `isUiShellDocTab` + `isAmsDashboard` guards
- `open-dashboard` window listener (`handleOpenDashboard`)
- `location.state` `openDashboard` effect (must **not** block when intent is active)
- `isCanvasWorkspace` scoped to `effectiveJourneyContextChatSessionId`

### `web/src/pages/JourneyPage.tsx`

- `currentChatID` owner
- Bootstrap / create chat on first entry (skipped when canvas-only intent)
- `chatPanel` prop to AppShell from `isChatPanelEnabled(location.state)`
- `handleActiveChatSelected` (strips shell intents, `withChatPanelEnabled`)
- `handleChatTabClosed`, `pendingTabBarSessionRef`
- `isDashboardOpenIntent` early-return (do not snap to first persisted chat)
- `activeChatIDs` = merge(sessionStorage chat ids, Zustand `persistedTabs`)

### `web/src/components/AppShell.tsx`

- `currentChatIDState`, `SessionWorkers` (`isPrimary` per active chat)
- `isCanvasOnlyMode` from `isCanvasOnlyPlayground(location.state)`
- `workerChatIds` empty when `chatPanel` false
- `handleSelectChatTab`, `handleCloseChatTab`
- `handleCloseChat` — collapses chat **panel** only (NOT a tab close)
- `pendingUserChatSelectionRef` (blocks prop overwrite on tab click)
- On `currentChatIDState` change: reset `useCanvasStore`, restore `flowName` from tab snapshot, restore `strategyFlowDocument` from tab content cache

### `web/src/hooks/sessionInitResume.ts`

- `setFlowName` only when `isPrimarySession !== false`
- Saves `flowName` to `TabSessionSnapshot` on history load
- Skips resume when `isChatPanelEnabled()` is false

### `web/src/components/Sidebar.tsx`

- Dashboard click on playground: dispatch `open-dashboard` event AND navigate with `withChatPanelEnabled` (`chatPanel: true`)
- `ensurePlaygroundChatPanel()` on in-playground sidebar actions
- `openChatFromSidebar`: `withoutRouteJourneyId()` so chat uses `journey_ids`

### `web/src/auth/redirectToLoginDueToAuthFailure.ts`

- Clear tabs + redirect on 401/403

---

## 4. Component tree (playground route)

```
JourneyPage
  currentChatID (owner)
  activeChatIDs = chat ids from persistedTabs (storage + Zustand merge)
  chatPanel={isChatPanelEnabled(location.state)}
      |
      v
  AppShell
    currentChatID prop <-- JourneyPage
    currentChatIDState (local, synced from prop unless tab click pending)
    SessionWorker per knownChatIds (isPrimary = active chat only)
    RightPanel hidden when chatPanel === false
      |
      +-- Canvas
      |     docTabs[], activeDocTabId
      |     activeChatSessionId prop from AppShell
      |     canvasOnlyMode when chatPanel false
      |     onSelectChatTab / onCloseChatTab callbacks
      |
      +-- RightPanel / ChatPanel (when chatPanel enabled)
            messages from active worker
            chatSessionId = effectiveActiveChatId
            onCloseChat -> handleCloseChat (panel collapse ONLY)
```

---

## 5. Shell navigation intents (one-shot — must not replay)

These are **not** tab state. They are entry signals in `location.state` or globals:

- `openDashboard`, `openAgentCreation`, `openAmsDashboard`
- `openAmsRemediateChat`, `amsChatSessionId`
- `window.__openDashboardIntent` (Dashboard sidebar)

### Problem they caused

If `openDashboard` survives in `location.state` after a chat tab click, Canvas re-runs the dashboard effect and steals focus back to Dashboard.

### Fix

- `stripPlaygroundShellIntents()` — called in `JourneyPage.handleActiveChatSelected` before navigate (spreads cleaned state + `sessionId` only).
- `clearPlaygroundShellIntentGlobals()` — called in `Canvas.handleSelectDocTab` when user selects a non-Dashboard tab.
- Dashboard effect consumes intent then clears `openDashboard` + global flag via `pendingDashboardConsumeNavigateRef`.

**Rule:** Chat tab selection must **never** carry `openDashboard` in route state.

---

## 6. Entering `/playground` (first load vs F5 vs sidebar)

### Step A — JourneyPage mounts

`useState` bootstrap reads:

- `getBootstrapChatIdFromPersistence()` (sync, before any `createChatSession`) — handles `ams:` active key → session id
- `isDashboardOnlyReload()`

**Mount effect (once):**

- If **not** `shouldRestoreTabPersistence()` → `clearCanvasTabPersistence()`
- Validates `canvas-active-chat-tab` against `persistedTabs` (incl. `ams:`, `journey:`)

**Init effect — priority for `requestedSessionId`:**

1. Saved active chat key from sessionStorage (F5; `ams:` → session id)
2. `location.state.sessionId` (sidebar, notification, home, etc.)
3. First chat id in `persistedTabs` (F5 multi-tab fallback only)
4. AMS remediate bootstrap id
5. `null` → may create new chat (unless dashboard-only reload)

**Canvas-only intent** (`chatPanel: false`, e.g. Prompt Library temp entry):

- `isCanvasOnlyIntent` → init effect returns early
- No `createChatSession`
- Playground shell mounts from `journeyId` in `location.state`
- Canvas binds `journeyId` to DocTab (or creates `journey:{id}` tab)

**Dashboard open intent** (sidebar Dashboard while chats already open):

- If `isDashboardOpenIntent` → early return
- Set `dashboardModeRef = true`
- Do **not** change `currentChatID` to first persisted chat
- Canvas + Sidebar handle tab focus (see section 9)

**Dashboard-only F5:** active key = `ui:dashboard`, snapshot has `ui:dashboard` → skip chat creation, show shell with Dashboard tab.

**`pendingTabBarSessionRef`:** If user picked a tab and route `state.sessionId` is still stale, init effect returns early (does not snap back to old session).

### Step B — Canvas mounts (same page)

`useState` initializer:

- `restorePlaygroundTabsFromStorage()` → rebuilds `docTabs[]` in stored order (`chat:`, `ams:`, `journey:`, `ui:`)
- Sets `activeDocTabId` from `canvas-active-chat-tab`
- Canvas-only bootstrap: DocTab with `journeyId` from route if `chatPanel` false

After mount: `persistReady = true` → persist effect starts writing changes.

### Step C — AppShell receives `currentChatID` from JourneyPage

Sync effect: `currentChatID` prop → `currentChatIDState` **unless** `pendingUserChatSelectionRef` blocks (user just clicked a tab).

On `currentChatIDState` change:

- `useCanvasStore.reset()`
- `useFlowKindStore` from tab snapshot `flowName` (or reset)
- `strategyFlowDocument` from tab content cache
- Step progress from tab content cache

---

## 7. User clicks a tab in the tab bar

**`handleSelectDocTab(tabId)`**

1. `setActiveDocTabId(tabId)`
2. If **not** Dashboard tab → `clearPlaygroundShellIntentGlobals()`
3. If tab has `chatSessionId` → `onSelectChatTab(chatSessionId)`
4. If journey-only tab with `journeyId` → `pendingChatBindingTabRef = null`, `useCanvasSessionStore.setJourneyId(tab.journeyId)` (no `onSelectChatTab`)
5. If draft tab (no session, no journeyId) → `onRequestNewChatTab()`
6. If UI tab (Dashboard, Worklist, …) → no `onSelectChatTab`

**`AppShell.handleSelectChatTab(chatId)`**

1. `pendingUserChatSelectionRef = chatId`
2. `setCurrentChatIDState(chatId)`
3. Add to `knownChatIds`
4. `onActiveChatSelected(chatId)` → JourneyPage

**`JourneyPage.handleActiveChatSelected(chatId)`**

1. `pendingTabBarSessionRef = chatId`
2. `setCurrentChatID(chatId)`
3. Navigate `/playground` replace with `stripPlaygroundShellIntents(prevState)` + `sessionId = chatId` + `chatPanel: true` (via `withChatPanelEnabled`)

**Canvas sync effect** (when parent `activeChatSessionId` changes)

- If active AMS tab → return (`isAmsDashboard` guard)
- If active UI shell tab → `isUiShellDocTab` → return (do **not** pull focus to a background chat)
- If tab `chatSessionId != activeChatSessionId` → `onSelectChatTab` (deduped via `tabBarLeadPushRef`)

**Result:** Tab bar, journey canvas, and chat panel all show same session **or** journey-only tab shows its own journey **or** UI tab with no chat session switch (Dashboard/Worklist content).

---

## 8. Open new chat from sidebar (recent / collab / ServiceNow)

### Recent / collab

- Sidebar navigates to `/playground` with `location.state.sessionId = X`
- `chatPanel: true` (`withChatPanelEnabled`)
- `withoutRouteJourneyId()` — do **not** carry stale `journeyId` from canvas-only tab
- `journey_ids` from chat session used for linkage

**On playground already** (`isCanvasShellRoute`): dispatch `open-chat-tab` event AND navigate with state above.

### ServiceNow remediate

- Sidebar navigates with `openAmsRemediateChat` + `amsChatSessionId`
- Canvas `openAmsDashboardTab` → AMS DocTab (`isAmsDashboard: true`)
- Persisted as `ams:<sessionId>` on F5

### JourneyPage init

- If `stateSessionId != currentChatID` and no initial message → `setCurrentChatID(X)`

### Canvas sync effect

- If no tab for chat X → create docTab id `chat-X`, append, focus it
- `onSelectChatTab(X)`

**Rules C + D:** New chat tab appended at **end**; new tab always focused; existing journey-only tabs are **not** modified.

---

## 9. Open Dashboard from sidebar (multiple chat tabs already open)

User has chat tabs open (recent, ServiceNow, collab) → clicks Dashboard.

**Sidebar (on playground):**

1. `window.__openDashboardIntent = true`
2. Dispatch `open-dashboard` CustomEvent (`handleOpenDashboard` in Canvas)
3. `navigate(/playground, replace, { openDashboard: true, chatPanel: true })`

**Canvas `handleOpenDashboard` (event):**

- Focus existing Dashboard tab OR append new Dashboard tab at end
- `setActiveDocTabId(dashboardTabId)`
- Does **not** call `onSelectChatTab` (no backing chat)

**Canvas `location.state` effect (`openDashboard`):**

- Same focus/create logic (idempotent with event path)
- Must **not** return early just because a chat tab is currently active
- Clears `openDashboard` + `__openDashboardIntent` after handling

**JourneyPage init (same navigation tick):**

- `isDashboardOpenIntent` → early return
- Does **not** set `currentChatID` to first chat in `persistedTabs`

**Sync effect while Dashboard tab active:**

- `isUiShellDocTab` → return (no pull to background chat)

**Known:** `currentChatID` may still reference last chat while Dashboard visible. Journey/chat worker continues in background; main pane shows Dashboard.

---

## 10. Persist write (tabs saved to sessionStorage)

**When:** Canvas persist effect runs after `persistReady=true`  
**Triggers:** `docTabs` or `activeDocTabId` changes

For each tab in `docTabs`:

- `entry = toPersistedTabEntry(tab)` — null for transient tabs → skipped
- `setPersistedTabs(entries)` — Zustand → `canvas-session` blob

Active tab:

- `activeKey = toPersistedActiveTabKey(activeTab)`
- `sessionStorage.setItem('canvas-active-chat-tab', activeKey)`

### Empty guard (three cases — read carefully)

The persist effect builds `entries[]` from `docTabs`. Transient tabs contribute nothing, so `entries` can be empty even when `docTabs` is **not** empty.

| Case | Condition | Action |
|------|-----------|--------|
| **1** | `pendingChatBindingTabRef` is set | Return early (no read, no write) |
| **2** | `entries.length === 0` **and** `docTabs.length === 0` | `clearCanvasTabPersistence()` (Rule B); return without `setPersistedTabs([])` |
| **3** | `entries.length === 0` **but** `docTabs.length > 0` | Skip write entirely; do **not** call `setPersistedTabs([])`; do **not** `clearCanvasTabPersistence()`; keep previous snapshot for F5 |

**Why case 3 matters:** User may close all *persistable* chat tabs but still have a transient tab visible. Wiping storage would lose `chat:` / `ui:` / `journey:` entries that should restore on F5.

---

## 11. F5 refresh (browser reload)

`shouldRestoreTabPersistence() == true` because `isBrowserPageReload()` or valid sessionStorage snapshot.

**JourneyPage:**

- Does **not** clear persistence on mount
- Bootstrap chat id from active key (chat uuid or `ams:` uuid)
- `activeChatIDs` merges sync sessionStorage read + Zustand (workers mount immediately, no rehydration lag)
- Dashboard-only: no new chat created
- Journey-only active key `journey:{id}`: no chat bootstrap; Canvas restores tab

**Canvas:**

- `restorePlaygroundTabsFromStorage()` in `useState` (sync, before paint)
- `chat:*`, `ams:*`, `journey:*`, `ui:*` entries → tabs in bar
- AMS restores as id `ams-dashboard-{sessionId}`, `amsForceAskAi: true`
- Journey-only restores as id `journey-{journeyId}`, `journeyId` on DocTab
- Active tab from `canvas-active-chat-tab`

**AppShell:**

- `SessionWorker` per chat id in `activeChatIDs` + `currentChatIDState`
- On switch after load: flow/canvas restore from tab snapshot (section 6)

**Notes:** UI tabs (Dashboard) have no worker — expected. Journey-only tabs re-fetch draft from API on load (hook cache is memory).

---

## 12. Close tab (X on tab bar — not chat panel)

See section 22 for the two different X buttons.

**`handleCloseDocTab(tabId)` — required order (RIAI-8032):**

1. Compute filtered tabs, `nextTab = filtered[0]` if closing active tab
2. If `nextTab` → `setActiveDocTabId` + `onSelectChatTab` **before** teardown
3. If last tab → `clearCanvasTabPersistence()` + `clearPlaygroundShellIntentGlobals()`
4. `setDocTabs(filtered)`
5. `onCloseChatTab(chatId)` — AppShell tears down worker
6. If last tab → navigate `/home`

**If closing tab had `chatSessionId` (regular or AMS):**

- `onCloseChatTab(chatId)` → AppShell tears down worker, clears if active
- `JourneyPage.handleChatTabClosed` removes `chat:` or `ams:` from `persistedTabs`

**If closing journey-only tab:**

- No `onCloseChatTab` (no worker)
- `journey:` entry removed on next persist write

**If closing active tab:**

- Focus `filtered[0]` (first tab in bar)
- If first tab has `chatSessionId` → `onSelectChatTab(that id)` **first**
- If first tab is journey-only → sync `journeyId` from DocTab
- If first tab is UI tab → no `onSelectChatTab`

**`JourneyPage.handleChatTabClosed` (when closed chat was active):**

- `setCurrentChatID(null)` **only** if still the active session
- Does **not** pick another chat from `persistedTabs` (Canvas already did via step 2)
- Must **not** navigate to `/playground` with `sessionId` undefined (caused spurious `createChatSession` before RIAI-8032 fix)

- **Rule A:** Close active chat → first tab
- **Rule B:** Close **all** tabs → navigate `/home`

---

## 13. Global store isolation (tab switch / F5)

`useFlowKindStore` and `useCanvasStore` are **global** (not per-tab).

Without isolation, background `SessionWorkers` overwrite flow kind on history load, causing wrong tab to show `CanvasWorkspaceView` ("Awaiting agent output").

**Mitigations:**

- `sessionInitResume`: `setFlowName` only when `isPrimarySession !== false`
- AppShell on chat switch: reset `useCanvasStore`; restore `flowName` from `TabSessionSnapshot`
- Canvas: `isCanvasWorkspace` only when `effectiveJourneyContextChatSessionId` is set AND flow kind / views indicate canvas workspace
- Canvas: `resolvedJourneyId` from active tab metadata, **not** `location.state`
- `useHierarchicalJourneyFlow` `contextKey` per `journey:{id}` or `chat:{sessionId}`

**Known gaps:**

- Canvas MCP views are not cached per tab in `useTabContentStore`
- `strategyFlowStore.document` is global — must reload on every tab switch via `loadStrategyFlowFromChat`

---

## 14. Clear persistence (when tabs are wiped from storage)

`clearCanvasTabPersistence()` clears:

- `persistedTabs[]` in store
- `canvas-active-chat-tab`
- `canvas-project-config`

### Called on

- Logout (AppShell, Layout)
- Logo click while on `/playground` (Header)
- `chatInitiator === "home"` with no current chat (JourneyPage)
- SPA entry to playground without reload and without restore gate
- Auth failure 401/403 redirect (`redirectToLoginDueToAuthFailure`)
- Login landing backup if `SESSION_EXPIRED_TOAST` flag set
- Last tab closed (`handleCloseDocTab` + persist effect case 2)

### Not called on

- F5 while session valid
- In-playground tab switch
- Successful login (already cleared at redirect)
- Transient-only tabs visible (persist effect case 3)

---

## 15. UX rules (confirmed)

| Rule | Behavior |
|------|----------|
| **A** | Close active chat tab → focus **first** tab in bar |
| **B** | Home navigation → only when **all** tabs closed (incl. Dashboard) |
| **C** | Sidebar new / recent chat → always **focus** new tab |
| **D** | New chats → **append** at end of tab bar |
| **E** | Shell intents → one-shot; stripped on chat tab select |
| **F** | Dashboard from sidebar → focus Dashboard even when chat tabs open |
| **G** | Canvas-only entry → `chatPanel` false; canvas only, no chat APIs |
| **H** | Sidebar playground routes → `chatPanel` true; re-enable chat panel |
| **I** | Different journey route → new journey tab; do not overwrite existing |

---

## 16. Sequence: tab click (chat tab 2 while session 1 was active)

```
User clicks tab 2 in Canvas
     |
     v
handleSelectDocTab -> setActiveDocTabId(tab2)
     + clearPlaygroundShellIntentGlobals()
     |
     v
onSelectChatTab(chat2) -----> AppShell.handleSelectChatTab
     |                              |
     |                              +-> pendingUserChatSelectionRef = chat2
     |                              +-> currentChatIDState = chat2
     |                              +-> reset canvas store, restore flow snapshot
     |                              +-> onActiveChatSelected(chat2)
     v                              v
(persist effect            JourneyPage.currentChatID = chat2
 writes active key)               navigate stripPlaygroundShellIntents + sessionId
     |
     v
SessionWorker(chat2) primary -> ChatPanel + Journey show chat2 content
```

---

## 17. Sequence: Dashboard with 3 chat tabs open

```
Tabs: [ChatA] [ChatB] [ServiceNow-AMS] [ChatC active]
User clicks Dashboard in sidebar
     |
     v
Sidebar: __openDashboardIntent=true, open-dashboard event, navigate openDashboard
     |
     +-- Canvas handleOpenDashboard: append/focus Dashboard tab
     |
     +-- Canvas openDashboard effect: same (idempotent)
     |
     +-- JourneyPage init: isDashboardOpenIntent -> return (keep currentChatID)
     |
     v
activeDocTabId = Dashboard; isDashboardActive -> DashboardGallery
Sync effect: isUiShellDocTab -> return (no snap to ChatC)
```

---

## 18. Sequence: F5 with mixed tabs

```
persistedTabs: [chat:A, ams:B, journey:J1, ui:dashboard, chat:C]
canvas-active-chat-tab: journey:J1
     |
     v
Canvas restore -> 5 docTabs, active = journey-J1
JourneyPage bootstrap -> may have no chat id if only journey tab active
AppShell: no worker for journey-only; workers for A,B,C if in activeChatIDs
Canvas: useHierarchicalJourneyFlow loads draft for J1
```

---

## 19. Common debug checkpoints

**DevTools → Application → Session Storage:**

- `canvas-session.state.persistedTabs` (expect `chat:`, `ams:`, `journey:`, `ui:`)
- `canvas-active-chat-tab` (uuid \| `ams:uuid` \| `journey:uuid` \| `ui:kind`)

| Symptom | Check |
|---------|-------|
| Tabs wrong after click | `JourneyPage.currentChatID` vs Canvas active tab `chatSessionId`; `pendingUserChatSelectionRef` / `pendingTabBarSessionRef`; `location.state` still has `openDashboard`? |
| Dashboard steals focus after chat click | `openDashboard` or `__openDashboardIntent` not cleared; Dashboard effect re-running on new `location.key` |
| Dashboard won't open with chats active | `open-dashboard` event fires; dashboard effect not blocked by chat-tab guard; `isDashboardOpenIntent` early-return |
| Wrong journey / "Awaiting agent output" | `useFlowKindStore` / `useCanvasStore` bleed; `TabSessionSnapshot.flowName` missing; `effectiveJourneyContextChatSessionId` mismatch; `resolvedJourneyId` using `location.state` |
| Journey cleared when opening second journey | `DocTab.journeyId` preserved; navigation effect created new tab; `withoutRouteJourneyId` on sidebar chat open |
| ServiceNow empty after F5 | `persistedTabs` must include `ams:<id>`; active key `ams:<id>` restores AMS tab shape |
| Wrong chat opens after tab close | `onSelectChatTab` before `onCloseChatTab`; JourneyPage must not navigate with `sessionId` undefined |
| Chat panel missing after sidebar navigation | `location.state.chatPanel` should be true; `AppShell.isCanvasOnlyMode` should be false |

---

## 20. Manual test checklist

- [ ] Tab click: recent A → B → C, each shows own journey on first click
- [ ] Mixed tabs open → sidebar Dashboard → Dashboard focused (not first chat)
- [ ] Dashboard → click each chat tab once → correct content each time
- [ ] F5: all tabs restored + correct active tab
- [ ] F5 with ServiceNow tab active → AMS dashboard restores (not empty journey)
- [ ] F5 with Dashboard active → Dashboard tab restored, no spurious chat create
- [ ] F5 with journey-only tab active → journey tab + draft reload
- [ ] Close active chat → first tab in bar focused (Rule A)
- [ ] Close all tabs → navigate `/home` (Rule B)
- [ ] Sidebar new recent chat → appended at end, focused (Rules C/D)
- [ ] Logout / auth expiry → tabs cleared, fresh playground after login
- [ ] URL stays `/playground` only (no chat id in path)
- [ ] Chat panel X collapses panel only — tab bar unchanged
- [ ] Prompt Library canvas-only → `chatPanel` false, no chat-session API calls
- [ ] From canvas-only, sidebar recent chat → chat panel on, journey tab kept
- [ ] Two journey-only entries → two tabs, each keeps own journey on switch
- [ ] Sidebar chat open does not inherit stale `journeyId` from canvas-only route

---

## 21. Known limitations (not bugs — deferred)

- Draft (+), agent creation, MCP sub-tabs, MFE tabs: not persisted on F5
- `currentChatID` may remain set while UI shell tab (Dashboard) is visible
- Canvas workspace MCP views: global store reset on switch; not fully cached per tab
- Collab-chat: same code path as regular chat; no separate persistence kind
- Journey-only tabs: flow JSON in `useHierarchicalJourneyFlow` memory cache only, **not** in `useTabContentStore`
- `strategyFlowStore.document` is global; relies on reload on tab switch
- `useCanvasSessionStore.journeyId` is global; synced from active journey-only tab
- **Future:** unify `TabContentStore` keys `chat:{id}` and `journey:{id}` for one model

---

## 22. Two different "close" buttons (do not confuse)

| | Tab bar X | Chat panel X |
|---|-----------|----------------|
| **Location** | Top horizontal tabs, Canvas | Right side, above messages, ChatPanel header |
| **Handler** | `Canvas.handleCloseDocTab` | `AppShell.handleCloseChat` → `isChatPanelCollapsed = true` |
| **Effect** | Closes that tab; may switch session or go Home (section 12) | Hides chat panel only; session and tab bar **unchanged** |
| **Persist** | Updates `persistedTabs` via persist effect | N/A |
| **Restore** | — | Floating bubble can reopen panel |

Only the **tab bar X** is documented in section 12 close flows.

---

## 23. RIAI-8032 tab-close fix (PR #793 follow-up)

| | |
|---|---|
| **Branch** | `fix/RIAI-8032-tab-close-issue-v2` |
| **Files** | `Canvas.tsx`, `JourneyPage.tsx` |

**Problems fixed:**

1. `onCloseChatTab` ran before `onSelectChatTab` → wrong chat / new session
2. JourneyPage navigated to `/playground` with `sessionId` undefined
3. Persist effect did not clear storage when tab bar became fully empty (closed sessions could resurrect on refresh)

**Not changed:** AppShell, `handleSelectDocTab`, sidebar intents, F5 restore, AMS/dashboard flows, collab/recent/new-chat paths, chat panel collapse.

---

## 24. Journey-only tabs & `chatPanel` mode (RIAI-9876 decoupling)

### Tab kinds (four persistable + transient)

1. **Chat tab** — `chatSessionId` + optional snapshot `journeyId`
2. **AMS tab** — `chatSessionId` + `isAmsDashboard`
3. **Journey-only tab** — `journeyId` on DocTab, **no** `chatSessionId`
4. **UI shell tab** — `isDashboard` \| `isMarketplace` \| … (no journey)
5. **Transient** — draft +, agent creation, MCP, MFE (not persisted)

### `chatPanel` mode

| `location.state.chatPanel` | AppShell / JourneyPage behavior |
|----------------------------|--------------------------------|
| `false` (explicit) | Canvas only: no `SessionWorkers`, no chat-session or history APIs; RightPanel hidden |
| `true` (sidebar routes) | Full playground: canvas + chat panel |
| `undefined` (home submit) | Treated as enabled (`isChatPanelEnabled`) |

**Entry examples:**

- Prompt Library temp button: `{ journeyId, chatPanel: false }`
- Sidebar recent chat: `withChatPanelEnabled({ sessionId, journey_ids })`
- Sidebar Dashboard: `withChatPanelEnabled({ openDashboard: true })`

### Journey-only DocTab shape

```typescript
{
  id: "journey-{journeyUuid}",
  title: "Journey",
  journeyId: "{journeyUuid}"
  // no chatSessionId
}
```

**`isJourneyOnlyDocTab(tab)`:**

- No `chatSessionId`
- Not `isUiShellDocTab`
- Not `isAgentCreation`, not `isMcpCanvas`

### Metadata ownership (per tab type)

| Concern | Chat tab | Journey-only tab |
|---------|----------|------------------|
| `journeyId` | `useTabContentStore.contentByChatId[id]` | `DocTab.journeyId` |
| Flow JSON (draft) | `useTabContentStore.canvasDocument` + `strategyFlowStore` (active) | `useHierarchicalJourneyFlow` cache `journey:{journeyId}` |
| `journeyStatus` | Snapshot + journey API | `journeyTimingById[journeyId]` |
| Step statuses | `useTabContentStore` | From `GET /v1/journeys/{id}` |
| Chat history | `useTabContentStore` | N/A |
| F5 persist key | `chat:{sessionId}` | `journey:{journeyId}` |

### Runtime journey resolution (Canvas — active tab wins)

```
isActiveJourneyOnlyTab = isJourneyOnlyDocTab(activeTab)

resolvedJourneyId =
  journey-only  -> activeTab.journeyId
  chat tab      -> contentByChatId[chatSessionId].journeyId
                  (fallback sessionJourneyId from worker if primary)
  UI / pending  -> undefined (empty canvas)

journeyFlowContextKey (useHierarchicalJourneyFlow cache):
  journey:{resolvedJourneyId}
  | chat:{chatSessionId}
  | tab:{tabId}   (empty journey-only placeholder)
```

**Rule:** `location.state.journeyId` is **not** used for runtime display after bootstrap. It only seeds new tabs or binds an unassigned journey-only tab.

### Opening a second journey (navigation effect)

When `location.state.journeyId` changes and differs from active tab's `journeyId`:

1. If tab with that `journeyId` already exists → focus it
2. If active journey-only tab has no `journeyId` yet → bind `journeyId` to it
3. If active tab has different `journeyId` → **append** new `journey-{id}` tab
4. If `location.state.sessionId` is set → defer to `open-chat-tab` (chat path)

### Sidebar chat from canvas-only session

**Problem:** Spreading `location.state` kept `journeyId` from canvas-only entry; `journeyIdFromLocationState` prefers `journeyId` over `journey_ids`.

**Fix:** `withoutRouteJourneyId()` on `openChatFromSidebar` navigate state. `open-chat-tab` event creates/focuses chat tab. Journey-only tab with journey A remains in `docTabs` unchanged.

### Sequence: canvas-only then sidebar chat

1. Prompt Library → `/playground` `{ journeyId: A, chatPanel: false }` → DocTab `journey-A`, draft loaded, cached under `journey:A`
2. Sidebar recent chat B → `{ sessionId: B, journey_ids: [...], chatPanel: true }` → new `chat-B` tab focused; `journey-A` tab unchanged
3. User clicks `journey-A` tab → `resolvedJourneyId = A` (from DocTab); flow restored from `journey:A` hook cache; no `onSelectChatTab`
4. User clicks `chat-B` tab → `onSelectChatTab(B)` → worker + chat panel for B

### F5 with `journey:` entries

- `persistedTabs` includes `journey:{uuid}`
- `restorePlaygroundTabsFromStorage` allows restore when `hasJourneyTabs` even if no chat id in bootstrap
- Draft re-fetched from API (in-memory hook cache lost on reload)

### Future unification (recommended)

Extend `useTabContentStore` with `journey:{journeyId}` keys mirroring chat shape: `{ journeyId, canvasDocument, journeyStatus, journeyStepStatuses, … }`. Then `strategyFlowStore.document` always reflects active tab's `canvasDocument` regardless of tab kind.

---

## 25. Playground tab metadata (Phase 0 + Phase 1)

### Canonical model — `PlaygroundTabMetadata`

(`web/src/playground/playgroundTabTypes.ts`)

```typescript
interface PlaygroundTabMetadata {
  routerRendering: boolean;   // false = journey/chat canvas; true = shell embed
  chatId?: string;            // c-id (chat session)
  journeyId?: string;         // j-id
  chatPanel: boolean;         // default true; false = canvas-only (no chat APIs)
  routerName?: PlaygroundRouterName;
  chatMode?: 'ask' | 'agent';
  entryScenario?: PlaygroundEntryScenario;
}
```

### Stored in two places (Phase 1 — dual write)

1. `location.state.playgroundTab` — set on every `openPlayground()` navigate
2. `DocTab.metadata` — set when Canvas creates/focuses a tab

Legacy DocTab flags (`isDashboard`, `isWorklist`, …) remain; `docTabWithMetadata()` syncs metadata → legacy flags for existing shell renderers (Phase 2 removes flags).

### Entry factory — `web/src/playground/buildPlaygroundEntry.ts`

| Function | Purpose |
|----------|---------|
| `openPlayground(navigate, entry)` | Generic navigate + optional CustomEvent |
| `openRecentChatInPlayground(...)` | Sidebar recent chat |
| `openHomeSubmitInPlayground(...)` | Home Ask/Agent submit |
| `openOverviewDashboardInPlayground(...)` | Sidebar Dashboard |
| `openJourneyOnlyInPlayground(journeyId)` | Prompt Library canvas-only temp |
| `buildPlaygroundLocationState(entry)` | Produces `SessionLocationState` + `playgroundTab` |
| `playgroundTabFromLocationState(state)` | Read metadata (or derive from legacy state) |

### Entry kinds

| Kind | Fields |
|------|--------|
| `chat` | `chatId?`, `journeyIds?`, home bootstrap fields, `chatPanel` |
| `journey-only` | `journeyId`, `chatPanel: false` |
| `shell` | `routerName`, optional `chatId` (AMS) |

### Migrated call sites (Phase 1)

- `Sidebar.openChatFromSidebar` → `openRecentChatInPlayground`
- Sidebar Dashboard click → `openOverviewDashboardInPlayground`
- `HomePage` handleSubmit / carousel → `openHomeSubmitInPlayground`
- PromptLibrary canvas-only button → `openJourneyOnlyInPlayground`
- Canvas `handleOpenChatTab` → applies `event.detail.metadata` via `docTabWithMetadata`
- Canvas journey-only bootstrap → `playgroundTabFromLocationState` + `docTabWithMetadata`

### Phase 2 (not yet implemented)

Replace `openDashboard` / `isDashboard` booleans with `routerRendering` + `routerName` renderer map. Shell sidebar items (Marketplace, Worklist, …) migrate to `openPlayground({ kind: 'shell' })`.

### Phase 3 (not yet implemented)

`useTabContentStore` keys: `chat:{id}` **and** `journey:{id}` for flow JSON + step statuses.

---

## Related documents

- [PLAYGROUND-TABS-INTEGRATION-FINDINGS.md](technical/PLAYGROUND-TABS-INTEGRATION-FINDINGS.md) — branch comparison and shell merge plan
- `playground-tabs-e2e-flow.txt` — plain-text legacy copy of this document
