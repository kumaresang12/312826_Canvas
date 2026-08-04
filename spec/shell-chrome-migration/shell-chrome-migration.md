# Shell Chrome Migration — TabBar, Route-Driven Navigation, and Dashboard Route

> **Status:** C1 ✅ · C2 🔲 · C3 ✅ · C4 🔲 · C5 🔲 · C6 🔲
> **Effort estimate:** L
> **Owner:** Billy Criddle
> **Branch:** `feat/shell-chrome-migration`

---

## 1. Goal

Move shell chrome ownership (tab bar, header, content card) fully into `@riai/canvas-shell`
and `construct-ui`, eliminating the legacy `web/` AppShell as the visual container.
Every page navigated to via the sidebar produces a proper URL-based tab. The Dashboard
page becomes a real React Router route instead of a Canvas internal doc-tab.

Done looks like:
- Tab bar renders above the content card, right of the sidebar, driven by route navigation.
- Clicking Dashboard shows "All dashboards" at `/home/dashboard` — no internal Canvas state.
- Clicking New chat creates a new chat at `/playground/{chatId}` — one tab, no double-tab.
- `hideLegacyChrome`, `LegacyChromeContext`, and the `openDashboard` window flag are deleted.
- `web/AppShell` no longer renders Header or Sidebar — it is just a content container.

---

## 2. Motivation

The legacy `web/Canvas.tsx` (3500+ lines) has its own internal tab management and "doc-tab"
routing system. Clicking Dashboard does not change the URL; it mutates Canvas's internal
state and sets `window.__openDashboardIntent`. This makes:
- Deep-linking impossible (every canvas view lives at `/playground`)
- Browser back/forward unreliable across canvas tabs
- The new shell's `useTabManager` confused (JourneyPage REPLACE-navigates to a chat URL,
  creating a double tab unless the hook handles replace navigation explicitly)
- The sidebar "Dashboard" item unable to show meaningful active state

The sidebar migration (spec/sidebar-migration/sidebar-shell-migration.md, S1–S5 ✅) moved
sidebar data into the shell. This spec moves the remaining chrome: the tab bar and the
content card frame, and extracts the first page (Dashboard) from Canvas's internal routing
into a proper plugin route.

---

## 3. Architecture Placement

| Concern | Home | Why |
|---|---|---|
| `TabBarTab`, `TabConfig` types | `@riai/canvas-contracts` | Product-agnostic contract |
| `useTabManager` hook | `@riai/canvas-shell` | Needs router hooks (useLocation, useNavigationType) |
| `TabBarSection` wiring component | `@riai/canvas-shell` | Composes hook + UI primitive |
| `TabBar` UI primitive | `@riai/canvas-ui` | Pure presentational, no router deps |
| `ContentChrome` type + `Layout.contentChrome` prop | `@riai/canvas-shell` | Layout concern |
| `AppTabBar`, `AppLayout` (RIAI chrome config) | `construct-ui/src/components/` | RIAI-specific |
| Dashboard page plugin | `construct-ui/packages/dashboard/` | RIAI product page |
| `DashboardGallery` component source | `web/src/components/dashboard/` | Stays in web until strangled |

Dependency law unchanged: plugins → contracts + ui only, never shell.

---

## 4. Phases

### C1 — TabBar primitive + `useTabManager` hook ✅
**Target packages:** `@riai/canvas-ui`, `@riai/canvas-shell`, `@riai/canvas-contracts`

**What was built:**
- `TabBar` UI primitive in `@riai/canvas-ui` — pure presentational, no router deps
- `TabBarTab`, `TabConfig` types in `@riai/canvas-contracts`
- `useTabManager(options)` hook in `@riai/canvas-shell` — syncs tabs to URL, sessionStorage
  persistence, `internalNavRef` to avoid echo-navigation
- `TabBarSection` wiring component in `@riai/canvas-shell`
- `Layout.tabBar?: ComponentType` slot added
- `useNavigationType()` integrated — REPLACE navigation updates the active tab in-place
  (prevents the double-tab when JourneyPage redirects `/playground` → `/playground/{chatId}`)
- 9 vitest tests co-located with the hook

**Definition of done:** ✅

---

### C2 — TopBar + ShellHeader
**Target packages:** `@riai/canvas-ui`, `@riai/canvas-shell`

**What to build:**
- Extract the legacy `web/Header.tsx` concepts (logo, theme toggle, notifications, support
  link) into a `TopBar` primitive in `@riai/canvas-ui`
- Build `ShellHeader` in `@riai/canvas-shell` that composes `TopBar` with slots for
  branding config (logo, appName) and action items (notifications, theme toggle)
- Add `AppHeader.tsx` to `construct-ui/src/components/` that wires RIAI-specific branding
  and passes `header={AppHeader}` to `<Layout>`
- `hideLegacyChrome` already suppresses `web/Header.tsx`; this phase makes the shell header
  the real replacement

**Definition of done:**
- [ ] `TopBar` primitive in `@riai/canvas-ui` with Storybook story
- [ ] `ShellHeader` in `@riai/canvas-shell` with branding slots
- [ ] `AppHeader.tsx` in construct-ui wired in `AppLayout.tsx`
- [ ] Shell header visually matches `web/Header.tsx` (logo, theme toggle, notifications)
- [ ] No duplicate header visible when on any route

---

### C3 — construct-ui wiring ✅
**Target:** `construct-ui`

**What was built:**
- `AppTabBar.tsx` — wraps `TabBarSection` with RIAI-specific `storageKey="riai-tabs"`,
  `homePath="/home"`, `onNewTab` navigating to `/playground`
- `AppLayout.tsx` — uses `useLocation()` to decide `contentChrome`:
  - `'page'` (no tab bar, no shell card) for `/` and `/home`
  - `'tabular'` (tab bar + shell card frame) for all other routes
- `ContentChrome = 'tabular' | 'page'` added to `Layout` props and `RouteDefinition`
- `data-canvas-content-frame` wrapper in `Layout`: shell-owned card when tabular; PageLayout
  handles its own card when page chrome
- CSS: `[data-canvas-content-frame] .canvas-page--standard` strips the PageLayout card
  styles when inside the shell frame
- `SidebarNavItem.state` prop: passes router state (tabLabel, openDashboard) via NavLink
- `SidebarNavItem.action` prop: disables active highlight for action items ("New chat")
- `AppSidebar.tsx` "New chat" navigates to `/playground` with `state.tabLabel`
- `AppSidebar.tsx` "Dashboard" navigates to `/playground` with `state.openDashboard: true`
  (bridge until C6 extracts Dashboard to its own route)

**Definition of done:** ✅

---

### C4 — AppShell chrome removal
**Target:** `web/src/components/AppShell.tsx`

**What to build:**
- Remove the conditional `{!hideLegacyChrome && <Header ... />}` and
  `{!hideLegacyChrome && <Sidebar ... />}` lines from `AppShell.tsx`
- The Header and Sidebar are unconditionally absent; AppShell becomes a pure content
  container (theme providers + the Canvas doc-tab area)
- Delete `hideLegacyChrome` from `AppShell.tsx` — it no longer reads the context there
- All `/playground` (bypassLayout) routes render full-screen via the shell's bypass path;
  they do NOT go through the `data-canvas-content-frame` card

**Prerequisite:** C2 must be done (shell header must replace the legacy header visually
before we delete the legacy one from AppShell).

**Definition of done:**
- [ ] `AppShell.tsx` renders no Header or Sidebar, regardless of hideLegacyChrome value
- [ ] No visual regression on `/playground` routes
- [ ] No visual regression on `/home/projects`, `/home/marketplace`, `/home/agents`

---

### C5 — Delete LegacyChromeContext
**Target:** `web/src/contexts/LegacyChromeContext.tsx`, `LegacyApp.tsx`, `AppShell.tsx`

**What to build:**
- Delete `web/src/contexts/LegacyChromeContext.tsx`
- Remove `LegacyChromeProvider` from `LegacyApp.tsx`
- Remove `useLegacyChromeContext()` import from `AppShell.tsx`
- Remove `hideLegacyChrome` constant from `LegacyApp.tsx`
- Delete `VITE_NEW_SIDEBAR` env var references (the rollback mechanism is no longer needed)

**Prerequisite:** C4 done.

**Definition of done:**
- [ ] No references to `LegacyChromeContext`, `hideLegacyChrome`, or `VITE_NEW_SIDEBAR`
      in the codebase (grep confirms zero hits)
- [ ] `pnpm typecheck` clean

---

### C6 — Dashboard standalone route
**Target:** `construct-ui/packages/dashboard/` (new plugin), `construct-ui/src/components/AppSidebar.tsx`

**The problem being solved:**
Currently "Dashboard" navigates to `/playground` with `state.openDashboard = true`. Canvas
reads this state and creates a `{ isDashboard: true }` doc-tab internally, rendering
`<DashboardGallery isCanvasEmbedded />`. The URL never changes from `/playground`. This
makes Dashboard impossible to deep-link and gives it no meaningful active state in the
sidebar (it conflicts with "New chat").

**What to build:**

1. **`construct-ui/packages/dashboard/`** — new plugin package:
   ```
   packages/dashboard/
   ├── src/
   │   ├── index.tsx              ← PluginModule — registers /home/dashboard
   │   └── DashboardPage.tsx      ← wraps web/DashboardGallery, contentChrome: 'tabular'
   ├── plugin.config.json         ← { id: 'riai-dashboard', name: 'Dashboard' }
   └── package.json               ← @riai/dashboard, workspace package
   ```

2. **`DashboardPage.tsx`** — thin wrapper:
   ```tsx
   import { DashboardGallery } from '@/components/dashboard/DashboardGallery';
   export const DashboardPage: React.FC = () => (
     <div style={{ height: '100%', minHeight: 0, overflow: 'hidden' }}>
       <DashboardGallery />
     </div>
   );
   ```
   Note: uses `<DashboardGallery />` without `isCanvasEmbedded` (standalone mode).

3. **`RouteDefinition`** for the plugin:
   ```ts
   {
     path: '/home/dashboard',
     component: DashboardPage,
     layout: 'full-bleed',    // DashboardGallery manages its own scroll
   }
   ```
   This route beats the legacy `*` catch-all automatically (more specific path wins).

4. **`AppSidebar.tsx`** — change Dashboard item from action-with-state to normal NavLink:
   ```tsx
   <SidebarNavItem to="/home/dashboard" label="Dashboard" icon="dashboard" />
   ```
   No `state`, no `action` prop — just a proper destination link with URL-based active state.

5. **`AppLayout.tsx`** — add `'/home/dashboard'` is NOT in `PAGE_CHROME_PATHS` (it uses
   tabular chrome, so the tab bar and card frame render correctly).

6. **Future cleanup** (not this phase): once C6 is stable, remove the `openDashboard`
   intent code from `Canvas.tsx` (~lines 1249–1325) and `web/src/components/Sidebar.tsx`.
   This is tracked in the web/ strangler roadmap.

**Definition of done:**
- [ ] Navigating to `/home/dashboard` renders DashboardGallery in the shell card + tab bar
- [ ] "Dashboard" sidebar item shows active highlight only when on `/home/dashboard`
- [ ] "New chat" sidebar item no longer conflicts with Dashboard active state
- [ ] Navigating from Dashboard to Projects and back correctly manages the tab bar
- [ ] `pnpm typecheck` clean in construct-ui

---

## 5. Key Interfaces

```ts
// Already in @riai/canvas-contracts (shipped in C1)
export interface TabConfig {
  label?: string;
  icon?: string;
  closable?: boolean;
  newTab?: boolean;
}

// RouteDefinition extension (C1)
export interface RouteDefinition {
  // ... existing fields ...
  tabConfig?: TabConfig;
  contentChrome?: 'tabular' | 'page';
}

// Layout props (C1 / C3)
export type ContentChrome = 'tabular' | 'page';
export interface LayoutProps {
  header?: ComponentType;
  sidebar?: ComponentType;
  tabBar?: ComponentType;
  contentChrome?: ContentChrome;
}

// useTabManager (C1)
export interface Tab {
  id: string;
  path: string;
  label: string;
  icon?: string;
  closable: boolean;
}
export interface UseTabManagerOptions {
  storageKey?: string;
  homePath?: string;
}
```

---

## 6. Strangler / Rollback

**Active bridges (as of C3):**
- `hideLegacyChrome` / `LegacyChromeContext` in `web/` — deleted in C5
- `openDashboard` state intent in Dashboard nav — replaced in C6 with proper route
- `VITE_NEW_SIDEBAR` env var — gates `hideLegacyChrome`; deleted in C5

**Rollback:**
- C1–C3 are additive: removing `tabBar` prop from `AppLayout` restores the old layout.
- C4 is destructive (removes legacy Header/Sidebar from AppShell). Rollback: revert `AppShell.tsx`.
- C5 is cleanup. Rollback: revert the context deletion.
- C6: rollback is removing the dashboard plugin and reverting the `AppSidebar` nav item.

---

## 7. What is NOT in Scope

- **Marketplace page extraction** — Marketplace has embedded logic (CustomEvent-based loading
  when on `/playground`). It needs its own migration phase after C6.
- **Chat tab labels from chat title** — `useTabManager` uses path-derived labels. Updating
  the label when JourneyPage sets a chat title needs a `updateTabLabel` call from JourneyPage;
  tracked as a separate enhancement.
- **Tab persistence across browser sessions** — sessionStorage, not localStorage. Tabs do
  not survive a full browser close.
- **Multiple tabs for the same path** — the `tabConfig.newTab: true` flag is defined in
  contracts but not yet implemented in `useTabManager`. Intended for `/playground/:chatId`
  where each chat should be a separate tab.
- **C2 (ShellHeader)** — intentionally deferred; the legacy header is already suppressed
  visually by `hideLegacyChrome`. Priority is C6 (Dashboard route) first.

---

## 8. Risks

| Risk | Mitigation |
|---|---|
| `DashboardGallery` depends on Canvas providers | Check for context requirements; wrap in any needed providers in DashboardPage if required |
| `openDashboard` cleanup breaks Canvas doc-tab system | Remove Canvas handling in a follow-up after C6 is stable in prod |
| `useNavigationType` REPLACE detection too broad | Only updates the ACTIVE tab; any non-active tab path change would still create a new tab |
| Dashboard plugin beating `*` catch-all | React Router always matches more specific paths first — no config needed |

---

## 9. Acceptance Checklist

### C1 gates ✅
- [x] `TabBar` in `@riai/canvas-ui` with Storybook stories (including Interactive)
- [x] `useTabManager` 9 tests passing, co-located in `@riai/canvas-shell`
- [x] `TabBarSection` wiring component exported from `@riai/canvas-shell`
- [x] `Layout.tabBar` slot renders between header and sidebar+content row
- [x] REPLACE navigation updates active tab path/label (no double-tab on JourneyPage redirect)

### C3 gates ✅
- [x] Tab bar renders above content card, right of sidebar on all tabular routes
- [x] Home (`/home`) shows no tab bar and no shell card frame (page chrome)
- [x] Navigating Marketplace → Projects → Agents creates correct tabs
- [x] `+` button navigates to `/playground` (new chat), not `/home`
- [x] `contentChrome: 'tabular' | 'page'` on `RouteDefinition` and `Layout`

### C6 gates
- [ ] `/home/dashboard` route registered in construct-ui dashboard plugin
- [ ] `DashboardGallery` renders at `/home/dashboard` in tabular chrome
- [ ] Dashboard sidebar item uses `to="/home/dashboard"` with no `state`
- [ ] Dashboard and New chat no longer share active state
- [ ] Tab bar creates a "Dashboard" tab when navigating to `/home/dashboard`
- [ ] Closing the Dashboard tab navigates back to the previous tab or `/home`

### C4 gates
- [ ] `AppShell.tsx` renders no Header or Sidebar unconditionally
- [ ] No console errors related to `hideLegacyChrome` or LegacyChromeContext
- [ ] Visual parity on `/home/projects`, `/home/marketplace`, `/home/agents`

### C5 gates
- [ ] Zero grep hits for `LegacyChromeContext`, `hideLegacyChrome`, `VITE_NEW_SIDEBAR`
- [ ] `pnpm typecheck` clean across workspace

### Final gate
- [ ] `pnpm test` passing in `riai-framework` and `construct-ui`
- [ ] `pnpm typecheck` clean across workspace
- [ ] QA sign-off on tab bar behaviour across all main navigation paths
