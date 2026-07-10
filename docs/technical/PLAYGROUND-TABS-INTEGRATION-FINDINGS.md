# Playground Tabs — Integration Findings & Plan

**Status:** In Progress  
**Branches:** `feat/RIAI-9876-chatsession-decoupling` (current work) vs `feat/RIAI-0000-sidebar-migration` (shell tabs)  
**Last updated:** July 2026  
**Related:** [playground-tabs-e2e-flow.md](../playground-tabs-e2e-flow.md) (runtime E2E reference)

---

## 1. Executive summary

Two parallel efforts address playground tabs at different layers:

| Effort | Branch | Layer | Approach |
|--------|--------|-------|----------|
| **Chat-session decoupling** | `feat/RIAI-9876-chatsession-decoupling` | Legacy `web/` (Canvas `docTabs`) | `location.state` + CustomEvents + `PlaygroundTabMetadata` |
| **Sidebar / shell migration** | `feat/RIAI-0000-sidebar-migration` | `construct-ui` + `riai-framework` shell | URL-path tabs via `useTabManager` |

**Recommendation:** Integrate both using a **two-layer model**:

- **Shell tabs** (`useTabManager`) — which workspace instance is open (URL + label).
- **Inner workspace** (Canvas / `JourneyPage`) — what that workspace contains (chat, journey-only, embedded dashboard).

Shell should own the outer tab bar in `construct-ui`. Canvas should become content-only when hosted in the shell (`hideLegacyChrome: true`).

---

## 2. Work completed on `feat/RIAI-9876-chatsession-decoupling`

### 2.1 Backend — unified journey hydration

| Area | Change |
|------|--------|
| `journey_helpers.py` | `fetch_step_execution_for_journey()`, `merge_step_execution_into_step_statuses()` |
| `journey_service.py` | Reuses fetch helper; enriches `journey_step_statuses` with execution timing |
| `session-api.ts` | `JourneyStepStatusFromApi` extended with `execution_started_at`, `execution_ended_at`, `updated_at`, `time_elapsed` |

`step_execution` is still returned for backward compatibility.

### 2.2 `chatPanel` mode (canvas-only vs full playground)

| File | Behavior |
|------|----------|
| `sessionRouteParams.ts` | `isCanvasOnlyPlayground()`, `isChatPanelEnabled()`, `withChatPanelEnabled()`, `withoutRouteJourneyId()` |
| `JourneyPage.tsx` | Passes `chatPanel` to AppShell; skips chat init when canvas-only |
| `AppShell.tsx` | No `SessionWorkers` when `chatPanel: false` |
| `Sidebar.tsx` | Playground entries set `chatPanel: true` |
| `PromptLibrary.tsx` | Temp button: `{ journeyId, chatPanel: false }` |

### 2.3 Per-tab journey metadata (fix bleed between tabs)

**Problem:** Opening a second journey from the sidebar cleared the first; stale `location.state.journeyId` leaked into chat tabs.

**Fix:**

| Component | Change |
|-----------|--------|
| `Canvas.tsx` | `DocTab.journeyId`; `resolvedJourneyId` from **active tab**, not route; `journeyFlowContextKey`; journey navigation effect |
| `canvasSessionStore.ts` | `journeyTabIdForJourney()`, `journey:{id}` persist format, F5 restore |
| `Sidebar.tsx` | `withoutRouteJourneyId()` when opening chat from canvas-only session |

### 2.4 Phase 0 + Phase 1 — `PlaygroundTabMetadata`

New module: `web/src/playground/`

| File | Purpose |
|------|---------|
| `playgroundTabTypes.ts` | Canonical types (`PlaygroundTabMetadata`, entry kinds) |
| `docTabMetadata.ts` | `getTabMetadata`, `docTabWithMetadata`, metadata builders |
| `buildPlaygroundEntry.ts` | `openPlayground`, `openRecentChatInPlayground`, `openHomeSubmitInPlayground`, etc. |
| `index.ts` | Public exports |

**Dual-write (Phase 1):**

1. `location.state.playgroundTab` on every `openPlayground()` navigate
2. `DocTab.metadata` when Canvas creates/focuses a tab

Legacy flags (`isDashboard`, `isWorklist`, …) remain; `docTabWithMetadata()` syncs metadata → legacy flags.

**Migrated entry points:**

- Sidebar recent chat → `openRecentChatInPlayground`
- Sidebar Dashboard → `openOverviewDashboardInPlayground`
- Home submit / carousel → `openHomeSubmitInPlayground`
- Prompt Library canvas-only → `openJourneyOnlyInPlayground`
- Canvas `open-chat-tab` handler → applies `event.detail.metadata`

### 2.5 Documentation

- `docs/playground-tabs-e2e-flow.txt` — §24 (journey-only / chatPanel), §25 (metadata Phase 0/1)
- Mirror: `web/docs/playground-tabs-e2e-flow.txt`

---

## 3. Canonical metadata model (9876)

```typescript
interface PlaygroundTabMetadata {
  routerRendering: boolean;  // false = journey/chat; true = shell embed
  chatId?: string;
  journeyId?: string;
  chatPanel: boolean;        // default true; false = canvas-only
  routerName?: PlaygroundRouterName;
  chatMode?: 'ask' | 'agent';
  entryScenario?: PlaygroundEntryScenario;
}
```

**Entry kinds** (`buildPlaygroundEntry.ts`):

| Kind | Use case |
|------|----------|
| `chat` | Recent chat, home submit, collab |
| `journey-only` | Prompt Library canvas-only |
| `shell` | Dashboard, worklist, AMS, marketplace, … |

**Not yet implemented (9876 Phase 2+):**

- Replace `openDashboard` / `isDashboard` with `routerRendering` + renderer map
- Migrate all shell sidebar items to `openPlayground({ kind: 'shell' })`
- `useTabContentStore` keys for `journey:{id}`

---

## 4. Findings from `feat/RIAI-0000-sidebar-migration`

Reference: [sidebar-migration branch](https://github.com/Accenture-NEU/312826_Canvas/tree/feat/RIAI-0000-sidebar-migration)

### 4.1 Shell tab system (`useTabManager`)

Location: `riai-framework/packages/shell/src/tabs/useTabManager.ts`

| Behavior | Rule |
|----------|------|
| Tab identity | **URL path** (`/playground`, `/playground/:chatId`, `/home/dashboard/worklist`, …) |
| Tab label | `location.state.tabLabel` or `pathToLabel(path)` |
| PUSH navigation | New path → new tab; existing path → focus tab |
| REPLACE navigation | Update active tab path in-place (e.g. `/playground` → `/playground/{id}`) |
| Persistence | `sessionStorage` (default key: `canvas-tabs`; construct-ui uses `riai-tabs`) |
| Close | Remove tab; if active, navigate to adjacent tab or `homePath` |

Contracts: `riai-framework/packages/shell-contracts/src/tab.ts` (`TabConfig`: `label`, `icon`, `closable`, `newTab`).

UI: `TabBarSection` → `@riai/canvas-ui` `TabBar`.

### 4.2 Tabular vs page chrome (`AppLayout`)

Location: `construct-ui/src/components/AppLayout.tsx`

| Chrome | Routes | Tab bar |
|--------|--------|---------|
| **tabular** | `/playground*`, `/home/dashboard*` | Shell `AppTabBar` visible |
| **page** | `/home/marketplace`, `/home/projects`, `/home/agents`, `/home/favorites`, … | No shell tab bar; sidebar is navigation |

### 4.3 URL-based playground routing

Canvas plugin (`construct-ui/packages/canvas/src/index.tsx`):

- `/playground`
- `/playground/:chatSessionId`

Sidebar navigation examples (`AppSidebar.tsx`, `RecentChatsSection.tsx`, `CollabChatsSection.tsx`):

```typescript
navigate(`/playground/${chatId}`, { state: { tabLabel: title || 'Untitled' } });
```

New chat:

```typescript
navigate('/playground', { state: { tabLabel: 'New chat' } });
```

### 4.4 Dashboard as routed plugin (not DocTab flags)

Plugin: `construct-ui/packages/dashboard/`

| Route | View |
|-------|------|
| `/home/dashboard` | Dashboard gallery |
| `/home/dashboard/ams-incidents` | AMS |
| `/home/dashboard/worklist` | Worklist |
| `/home/dashboard/user-dashboard` | User dashboard |

Dashboard tiles navigate to sub-paths → sibling shell tabs (not `open-dashboard` CustomEvents).

### 4.5 Legacy chrome hiding

`web/src/contexts/LegacyChromeContext.tsx` + `construct-ui/packages/canvas/src/CanvasPage.tsx`:

- `hideLegacyChrome: true` suppresses `AppShell` Header + Sidebar
- Shell owns header, sidebar, outer tab bar
- `JourneyPage` → `Canvas` still runs inside the plugin

`AppShell.tsx` on sidebar-migration: removes embedded `Header` and `Sidebar` imports/rendering when shell-hosted.

### 4.6 Shell sidebar migration

| Component | Role |
|-----------|------|
| `RiaiSidebarAdapter` | Backend API adapter for shell sidebar |
| `SidebarDataContext` / `useSidebarData` | Fetch chats, projects, favorites |
| `useSidebarActions` | Create/rename/delete chat, project ops |
| `RecentChatsSection`, `ProjectsSection`, `ArchivedSection` | Data sections |
| `CollabChatsSection`, `ServiceNowChatsSection` | Product-specific chat partitions |

`construct-ui/App.tsx` wires `sidebarAdapter` into `CanvasProvider`.

### 4.7 Tab-related commit history (sidebar-migration)

| Commit / PR | Description |
|-------------|-------------|
| `feat/RIAI-0629-tabs-implementation` | Initial Canvas tab + session handling |
| `e0d0991f` | Core tab fix |
| PR #786 | Tabs implementation merge |
| `e532b48d` / PR #793 | Tab-close fix: clear `canvas-active-chat-tab` on close |

### 4.8 Inner Canvas `docTabs` still present

The sidebar-migration branch **does not remove** Canvas internal `docTabs`. Both layers can coexist:

- **Shell tab bar** — workspace instances (URL)
- **Canvas docTabs** — inner chat/dashboard/MCP tabs (CustomEvents, flags)

This is the main integration risk (duplicate tab bars).

---

## 5. Gap analysis

### 5.1 On 9876 — not from sidebar-migration

| Item | Status |
|------|--------|
| `useTabManager` / `TabBarSection` / `AppTabBar` | Missing |
| `AppLayout` tabular/page chrome split | Missing (stub `AppLayout` only) |
| `/playground/:chatSessionId` routing | Missing |
| `RiaiSidebarAdapter` + shell sidebar sections | Missing (stub `AppSidebar`) |
| Canvas / dashboard plugins in `construct-ui/packages/` | Partial / not wired like migration branch |
| `LegacyChromeContext` + AppShell chrome hide | Missing |
| Dashboard as `/home/dashboard/*` routes | Missing (still DocTab + CustomEvents) |

### 5.2 On sidebar-migration — not from 9876

| Item | Status |
|------|--------|
| `PlaygroundTabMetadata` / `buildPlaygroundEntry` | Absent |
| `chatPanel` canvas-only mode | Absent |
| Journey-only `DocTab.journeyId` + metadata bleed fixes | Absent |
| Unified journey hydration (execution in step statuses) | Absent / reverted in diff |
| `withoutRouteJourneyId()` for sidebar-from-canvas-only | Absent |
| `docs/playground-tabs-e2e-flow.txt` §24–25 | Absent |

### 5.3 Overlap (both branches)

| Item | Notes |
|------|-------|
| Canvas `docTabs` + persistence | Both retain inner tab model |
| Tab-close `canvas-active-chat-tab` clear | Both have similar fix |
| `JourneyPage` as playground host | Both |

---

## 6. Target architecture (integrated)

```
┌─────────────────────────────────────────────────────────────┐
│ construct-ui shell                                          │
│  AppLayout (tabular | page)                                 │
│  AppTabBar → useTabManager (path-keyed, sessionStorage)     │
│  AppSidebar → openPlayground() → navigate(path + metadata)  │
├─────────────────────────────────────────────────────────────┤
│ canvas plugin: /playground, /playground/:chatId,            │
│                /playground/journey/:journeyId  [proposed]   │
│  CanvasPage (hideLegacyChrome: true)                        │
│    JourneyPage → AppShell (no header/sidebar)               │
│      Canvas (content-only when shell-hosted)                │
└─────────────────────────────────────────────────────────────┘
```

**Session resolution priority (shell mode, proposed):**

```
sessionId  = route.params.chatSessionId ?? locationState.sessionId
journeyId  = route.params.journeyId ?? playgroundTab.journeyId ?? journeyIdFromLocationState(state)
chatPanel  = playgroundTab.chatPanel ?? locationState.chatPanel ?? true
```

---

## 7. Integration plan

### Phase A — Merge foundation (no behavior change)

| Task | Source |
|------|--------|
| Merge `useTabManager`, `TabBarSection`, `TabConfig`, tests | sidebar-migration |
| Merge `Layout` tabular chrome | sidebar-migration |
| Merge `construct-ui` canvas + dashboard plugins | sidebar-migration |
| Merge `LegacyChromeContext` + AppShell chrome hide | sidebar-migration |
| Keep legacy `web/` standalone runnable | Both |

**Exit:** `construct-ui` builds; shell tab bar on `/playground` and `/home/dashboard`.

### Phase B — Unify entry API

Extend `buildPlaygroundEntry.ts`:

| Entry | Path | `playgroundTab` |
|-------|------|-----------------|
| `chat` | `/playground/{chatId}` | `{ routerRendering: false, chatId, chatPanel: true }` |
| `journey-only` | `/playground/journey/{journeyId}` | `{ routerRendering: false, journeyId, chatPanel: false }` |
| `home-submit` | `/playground` | `{ entryScenario: 'home-submit', chatMode }` |
| `shell` | `/home/dashboard/...` | `{ routerRendering: true, routerName }` |

New helpers: `buildPlaygroundPath()`, `buildShellTabState()`.

Migrate all entry callers (shell sidebar + legacy sidebar) to shared helpers.

### Phase C — Collapse duplicate tab UIs

| Context | Shell tab bar | Canvas docTabs |
|---------|---------------|----------------|
| `construct-ui` + tabular | Yes | Suppress UI when `hideLegacyChrome` |
| Legacy `web/` standalone | No | Yes (current behavior) |

Replace CustomEvents in shell mode:

| Event | Replacement |
|-------|-------------|
| `open-chat-tab` | `navigate('/playground/:id')` |
| `open-dashboard` | `navigate('/home/dashboard')` |
| `open-worklist` | `navigate('/home/dashboard/worklist')` |

### Phase D — Dashboard via `routerRendering`

Map `routerName` → routes; remove `isDashboard` / `openDashboard` in construct-ui paths.

### Phase E — Inner state unification (9876 Phase 3)

Extend `useTabContentStore`:

- `chat:{chatId}` — existing
- `journey:{journeyId}` — new (flow JSON, step statuses)

### Phase F — Retire legacy paths

Remove `web/Sidebar.tsx` navigation, Canvas docTabs UI in shell mode, `location.state.sessionId` as primary, legacy catch-all plugin — after QA.

### Estimated effort

| Phase | Days |
|-------|------|
| A | 2–3 |
| B | 1–2 |
| C | 3–5 |
| D | 2–3 |
| E | 3–5 |
| F | 2+ |

---

## 8. Merge strategy (git)

```
1. Merge origin/feat/RIAI-0000-sidebar-migration → feat/RIAI-9876-chatsession-decoupling
2. Resolve conflicts (see §9)
3. Phase A verification in construct-ui
4. Phases B–E incrementally
5. Phase F after QA
```

**Decision (recommended):** Shell owns tabs in `construct-ui`; Canvas is content-only when `hideLegacyChrome=true`. Do **not** run shell tab bar and Canvas docTabs as independent sources of truth.

---

## 9. High-risk conflict files

| File | Resolution guidance |
|------|---------------------|
| `web/src/components/Canvas.tsx` | Keep 9876 journey/metadata; add shell-hosted branch |
| `web/src/components/AppShell.tsx` | Take chrome-hide from sidebar-migration |
| `web/src/hooks/sessionRouteParams.ts` | Merge route params + `playgroundTab` |
| `web/src/hooks/useSession.ts` | Keep 9876 `journeyId` / `journey_ids` normalization |
| `construct-ui/src/components/AppLayout.tsx` | Take full tabular version from sidebar-migration |
| `web/src/components/Sidebar.tsx` | Keep until Phase F; delegate to `openPlayground` |

---

## 10. Testing matrix

| Scenario | Shell mode (post-integration) | Legacy mode |
|----------|-------------------------------|-------------|
| Open recent chat A, then B | Two shell tabs; no journey bleed | Two docTabs |
| Canvas-only journey + sidebar chat | Journey tab + chat tab coexist | Same (9876) |
| Close chat tab | No resurrect from `canvas-active-chat-tab` | Same |
| Home Ask submit | `/playground` tab → REPLACE to `/playground/:id` | Current flow |
| Dashboard → Worklist | Sibling tabs under `/home/dashboard/*` | CustomEvent → docTab |
| F5 on journey-only | Restore `journey:{id}` | Same |
| `chatPanel: false` | No SessionWorkers; journey canvas only | Same |

---

## 11. Key file reference

### 9876 (implemented)

| Path | Role |
|------|------|
| `web/src/playground/` | Metadata + entry factory |
| `web/src/hooks/sessionRouteParams.ts` | `chatPanel`, `playgroundTab` on state |
| `web/src/components/Canvas.tsx` | DocTab, journey resolution, metadata |
| `web/src/stores/canvasSessionStore.ts` | `journey:` persistence |
| `docs/playground-tabs-e2e-flow.md` | Runtime E2E reference |

### sidebar-migration (to merge)

| Path | Role |
|------|------|
| `riai-framework/packages/shell/src/tabs/useTabManager.ts` | Shell tab manager |
| `riai-framework/packages/shell/src/components/Layout/TabBarSection.tsx` | Tab bar wiring |
| `construct-ui/src/components/AppLayout.tsx` | Tabular vs page chrome |
| `construct-ui/src/components/AppTabBar.tsx` | Product tab bar |
| `construct-ui/src/components/AppSidebar.tsx` | Full sidebar |
| `construct-ui/src/sidebar/RiaiSidebarAdapter.ts` | API adapter |
| `construct-ui/packages/canvas/` | Playground plugin |
| `construct-ui/packages/dashboard/` | Dashboard plugin routes |
| `web/src/contexts/LegacyChromeContext.tsx` | Hide legacy chrome |

---

## 12. Known gaps (documented, not yet fixed)

1. Journey-only flow JSON not in `useTabContentStore` (hook cache only).
2. `strategyFlowStore.document` is global — must sync on tab switch.
3. `useCanvasSessionStore.journeyId` is global.
4. Dual tab bars if shell + Canvas docTabs both shown without Phase C.
5. `construct-ui` `AppSidebar` on 9876 is a stub (4 placeholder nav links).

---

## 13. Open decisions

| # | Question | Recommendation |
|---|----------|----------------|
| 1 | Who owns tabs in construct-ui? | Shell `useTabManager` (Option 1) |
| 2 | Journey-only URL shape? | `/playground/journey/:journeyId` |
| 3 | When to retire legacy `web/Sidebar.tsx`? | After shell sidebar parity (Phase F) |
| 4 | Keep CustomEvents in legacy standalone? | Yes until legacy host removed |

---

## 14. Next steps

1. **Merge** `origin/feat/RIAI-0000-sidebar-migration` into `feat/RIAI-9876-chatsession-decoupling` (Phase A).
2. **Spike:** `/playground/:chatId` + `playgroundTab` + single visible tab bar in construct-ui.
3. **Extend** `buildPlaygroundEntry` with path builders (Phase B).
4. **Update** §26 in `playground-tabs-e2e-flow.txt` when shell integration lands.

---

*Canonical copy: `docs/technical/PLAYGROUND-TABS-INTEGRATION-FINDINGS.md`*  
*Mirror: `web/docs/PLAYGROUND-TABS-INTEGRATION-FINDINGS.md`*
