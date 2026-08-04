# Sidebar Shell Migration Spec

> **Status:** S1 ✅ · S2 ✅ · S3 ✅ · S4 ✅ · S5 ✅ · S6 🔲 (QA sign-off + web/ cleanup)  
> **Owner:** Billy Criddle  
> **Date:** 2026-06-29  
> **Companion specs:** `spec/riai-canvas-architecture.md`, `spec/canvas-riai-separation-plan.md`, `construct-ui/docs/MIGRATION.md`

---

## 0. Execution Guide (for the AI agent running this spec)

This is a self-contained brief. Orient yourself in order:

1. `312826_Canvas/CLAUDE.md` — workspace rules and the framework dependency law.
2. This spec, end to end.
3. `spec/riai-canvas-architecture.md` — shell/guest system spec (auth adapters pattern applies here too).
4. `Chat Plan/chat-migration/riai-framework-integration-plan.md` — the headless-core / subpath-export pattern this spec mirrors.
5. `construct-ui/docs/MIGRATION.md` — strangler migration guide (legacy transition context).

**Target repos:**
- `312826_Canvas/riai-framework` — headless hooks + default sidebar components go here
- `312826_Canvas/construct-ui` — wires adapter, imports shell components, transitions legacy

**Ground rules:**
- Work on a branch of `312826_Canvas`. Never commit to default branch.
- Shell packages (`@riai/canvas-*`) must stay product-agnostic. All RIAI API calls go through an injected adapter — no RIAI backend URLs in `riai-framework`.
- `@riai/canvas-contracts` gets the new sidebar types. `@riai/canvas-shell` gets the hooks + components. `@riai/canvas-ui` gets primitives only (no data logic).
- Co-locate vitest tests; every change ships with a test.
- Do not leave dev servers running.

**Suggested kickoff prompt:**
```
Execute spec/sidebar-shell-migration.md against 312826_Canvas.
Read §0 first. Work on a new branch, implement phases S1–S3 in order.
Stop at the acceptance checklist in §9 before starting S4 (legacy transition).
Do not start federation (S5) until S1–S4 are signed off.
```

---

## 1. Context & Problem

The `web/` app has a 2947-line `Sidebar.tsx` containing all navigation, recent chat history, projects list, favorites, and archived projects. The legacy plugin wraps `web/` with `bypassLayout: true`, which suppresses the shell's layout entirely — so `construct-ui`'s `AppSidebar.tsx` (currently with hardcoded nav items: Home, Dashboard, Marketplace, Agents) is never rendered.

This creates two problems:
1. **Double chrome:** as individual pages migrate out of the legacy catch-all into proper plugins, they render inside the shell layout (with `AppSidebar`) while legacy pages still have their own sidebar — visually inconsistent.
2. **No federation integration:** the sidebar has no hook for federated micro-frontends to announce themselves.

The goal is to move sidebar ownership to the shell, expose it as a headless+components package, wire `construct-ui` to the real RIAI API, and suppress the legacy chrome — so the shell sidebar is the one true chrome as the strangler migration proceeds.

---

## 2. Architectural Decision: Headless + Default Components

This mirrors the chat headless-core pattern from `Chat Plan/chat-migration/riai-framework-integration-plan.md`.

```
@riai/canvas-shell exports two surfaces:

  import { /* ... */ }  from '@riai/canvas-shell'           ← default (host app)
  import { /* ... */ }  from '@riai/canvas-shell/sidebar'   ← sidebar headless core
```

**`@riai/canvas-shell/sidebar` — headless (product-agnostic):**
- `SidebarDataAdapter` interface — the contract any app must implement
- `SidebarDataProvider` — React context that accepts an adapter instance
- `useSidebarData()` — hook: returns `{ recentChats, projects, favorites, archived }`
- `useSidebarActions()` — hook: returns `{ renameChat, deleteChat, archiveProject, restoreProject, toggleFavorite }`
- All types: `ChatEntry`, `ProjectEntry`, `FavoriteEntry`, `SidebarSection`

**`@riai/canvas-shell` (default import) — built-in components:**
- `<ShellSidebar />` — fully assembled sidebar using the headless hooks
- `<RecentChatsSection />`, `<ProjectsSection />`, `<FavoritesSection />`, `<ArchivedSection />` — individual sections, each independently usable
- `<FederatedRemotesSection />` — renders the "Connected Apps" section (fed remotes with `appearInSidebar: true`)

**Dependency law — unchanged:**
- `@riai/canvas-contracts` → adds sidebar types (no deps)
- `@riai/canvas-shell/sidebar` → depends only on `@riai/canvas-contracts`
- `@riai/canvas-shell` default → depends on `@riai/canvas-ui` + `@riai/canvas-contracts`
- Plugins → **never** import `@riai/canvas-shell` (rule unchanged)
- `construct-ui` → imports from `@riai/canvas-shell` and `@riai/canvas-shell/sidebar`

**Why this matters for other consumers (UMP, Construct VS Code, external integrators):**
- Install `@riai/canvas-shell`, provide a `SidebarDataAdapter` pointing at their own backend → they get the full sidebar UI, free.
- Or use `@riai/canvas-shell/sidebar` hooks only and build a different layout/visual.

---

## 3. Shell Contracts Changes (`@riai/canvas-contracts`)

Add to `packages/shell-contracts/src/`:

```typescript
// sidebar.ts

export interface ChatEntry {
  id: string;
  title: string;
  updatedAt: string;
  type: 'chat' | 'ams' | 'collaborative';
  isFavorite?: boolean;
  projectId?: string;
}

export interface ProjectEntry {
  id: string;
  name: string;
  updatedAt: string;
  chats?: ChatEntry[];
  isArchived?: boolean;
  isFavorite?: boolean;
}

export interface FavoriteEntry {
  id: string;
  title: string;
  type: 'chat' | 'project';
  href: string;
}

export type SidebarSectionKey =
  | 'nav'           // plugin-registry nav links (always visible)
  | 'recentChats'
  | 'projects'
  | 'favorites'
  | 'archived'
  | 'federatedRemotes';

export interface SidebarDataAdapter {
  fetchRecentChats(): Promise<ChatEntry[]>;
  fetchProjects(): Promise<ProjectEntry[]>;
  fetchFavorites(): Promise<FavoriteEntry[]>;
  fetchArchivedProjects(): Promise<ProjectEntry[]>;
  renameChat(id: string, title: string): Promise<void>;
  deleteChat(id: string): Promise<void>;
  archiveProject(id: string): Promise<void>;
  restoreProject(id: string): Promise<void>;
  toggleFavorite(id: string, type: 'chat' | 'project'): Promise<void>;
}

export interface SidebarConfig {
  /** Adapter that connects headless hooks to a real backend. Required to show data sections. */
  adapter?: SidebarDataAdapter;
  /** Which sections are visible. Defaults: all true except archived (false by default). */
  sections?: Partial<Record<SidebarSectionKey, boolean>>;
  /** Label for the federated remotes section. Default: 'Connected Apps'. */
  federatedSectionLabel?: string;
}
```

Add `sidebar?: SidebarConfig` to the existing `CanvasProviderConfig` (or `AppConfig`) in contracts.

---

## 4. Shell Package Changes (`@riai/canvas-shell`)

### 4.1 Subpath export `shell/sidebar`

Add to `packages/shell/package.json` exports map:
```json
{
  "exports": {
    ".": "./src/index.ts",
    "./sidebar": "./src/sidebar/index.ts"
  }
}
```

### 4.2 Headless hooks (`packages/shell/src/sidebar/`)

```
packages/shell/src/sidebar/
├── index.ts                    ← re-exports all public API
├── SidebarDataContext.tsx      ← React context + SidebarDataProvider
├── useSidebarData.ts           ← queries: recentChats, projects, favorites, archived
├── useSidebarActions.ts        ← mutations: rename, delete, archive, restore, favorite
└── __tests__/
    ├── useSidebarData.test.ts
    └── useSidebarActions.test.ts
```

**`SidebarDataProvider`** wraps the app (registered in `CanvasProvider` when `sidebar.adapter` is provided):
```tsx
<SidebarDataProvider adapter={config.sidebar.adapter}>
  {children}
</SidebarDataProvider>
```

**`useSidebarData()`** — returns cached/loading state; polls or subscribes based on adapter capability:
```typescript
const { recentChats, projects, favorites, archived, isLoading, error } = useSidebarData();
```

**`useSidebarActions()`** — returns mutation functions; each calls through adapter and invalidates relevant cache:
```typescript
const { renameChat, deleteChat, archiveProject, restoreProject, toggleFavorite } = useSidebarActions();
```

### 4.3 Default sidebar components (`packages/shell/src/components/Layout/`)

Replace the current thin `Sidebar.tsx` (64 lines, only plugin nav links) with the full composed sidebar:

```
packages/shell/src/components/Layout/
├── Sidebar.tsx                 ← orchestrator (replaces current 64-line version)
├── sidebar/
│   ├── NavSection.tsx          ← plugin-registry nav links (extracted from current Sidebar.tsx)
│   ├── RecentChatsSection.tsx  ← uses useSidebarData().recentChats
│   ├── ProjectsSection.tsx     ← uses useSidebarData().projects (expandable to show nested chats)
│   ├── FavoritesSection.tsx    ← uses useSidebarData().favorites
│   ├── ArchivedSection.tsx     ← uses useSidebarData().archived
│   └── FederatedRemotesSection.tsx ← fed remotes with appearInSidebar: true
```

**`Sidebar.tsx` (new orchestrator):**
```tsx
export function Sidebar() {
  const { sections, federatedSectionLabel } = useSidebarConfig();
  const registeredRemotes = useFederatedSidebar();  // see §6

  return (
    <SidebarRoot>
      <SidebarHeader />                 {/* logo + app name (from branding) */}
      {sections.nav     && <NavSection />}
      {sections.favorites && <FavoritesSection />}
      {sections.projects && <ProjectsSection />}
      {sections.recentChats && <RecentChatsSection />}
      {sections.archived && <ArchivedSection />}
      {registeredRemotes.length > 0 && (
        <FederatedRemotesSection label={federatedSectionLabel} remotes={registeredRemotes} />
      )}
      <SidebarFooter />               {/* user avatar + name + logout */}
    </SidebarRoot>
  );
}
```

Section defaults (when `adapter` is not provided, data sections render a placeholder/skeleton instead of erroring):

| Section | Default visibility | Notes |
|---|---|---|
| `nav` | `true` | Always on — plugin routes |
| `recentChats` | `true` | Hidden if no adapter |
| `projects` | `true` | Hidden if no adapter |
| `favorites` | `true` | Hidden if no adapter |
| `archived` | `false` | Off by default; consumer opts in |
| `federatedRemotes` | `true` | Only visible if remotes exist with `appearInSidebar: true` |

### 4.4 `CanvasProvider` wires the config

`CanvasProvider` accepts the new `sidebar` config and:
1. Wraps children with `<SidebarDataProvider adapter={sidebar.adapter}>` (if adapter provided)
2. Passes `sections` + `federatedSectionLabel` via a `SidebarConfigContext`

No change to the existing `branding` prop.

---

## 5. construct-ui Integration

### 5.1 Replace `AppSidebar.tsx`

`construct-ui/src/components/AppSidebar.tsx` currently has hardcoded nav items. Replace it by wiring the shell's `<Sidebar />`:

**Option A (zero-config — recommended first pass):** Remove `AppSidebar.tsx` entirely and stop passing a custom `sidebar` prop to `<Layout>`. The shell's built-in `<Sidebar />` renders automatically.

**Option B (adapter wired):** Keep `AppLayout.tsx`, remove `AppSidebar.tsx`, add `sidebar` config to `CanvasProvider` in `src/App.tsx`:
```tsx
import { RiaiSidebarAdapter } from './sidebar/RiaiSidebarAdapter';

<CanvasProvider
  // ... existing auth config
  sidebar={{
    adapter: new RiaiSidebarAdapter(apiClient),
    sections: {
      archived: true,   // opt in to show archived projects
    },
  }}
>
```

### 5.2 `RiaiSidebarAdapter` (new file)

`construct-ui/src/sidebar/RiaiSidebarAdapter.ts` — implements `SidebarDataAdapter` using the RIAI API client:

```typescript
import type { SidebarDataAdapter, ChatEntry, ProjectEntry } from '@riai/canvas-contracts';

export class RiaiSidebarAdapter implements SidebarDataAdapter {
  constructor(private api: RiaiApiClient) {}

  async fetchRecentChats(): Promise<ChatEntry[]> {
    const res = await this.api.get('/conversations?limit=20&sort=updatedAt');
    return res.data.map(mapApiConversationToChatEntry);
  }

  async fetchProjects(): Promise<ProjectEntry[]> {
    const res = await this.api.get('/projects?includeChats=true');
    return res.data.map(mapApiProjectToProjectEntry);
  }

  // ... fetchFavorites, fetchArchivedProjects, mutations
}
```

Map function shapes mirror `web/src/api/` calls — reference those for endpoint paths.

### 5.3 `construct-ui` section config options

These are toggle-able via `CanvasProvider` `sidebar.sections`:

| Section key | Recommended default | Notes |
|---|---|---|
| `recentChats` | `true` | Maps to web/ "Recent" group |
| `projects` | `true` | Maps to web/ "Projects" collapsible |
| `favorites` | `true` | Maps to web/ "Favorites" |
| `archived` | `false` | Off until archive UX is confirmed |
| `federatedRemotes` | `true` | Auto-hides if no remotes configured |

---

## 6. Federation Sidebar Section

### 6.1 `PluginConfig` extension

Add to the `PluginConfig` type in `@riai/canvas-contracts`:

```typescript
export interface PluginConfig {
  id: string;
  name: string;
  version: string;
  entryPoint?: string;           // URL of remoteEntry.js (Phase 2 runtime)
  metadata?: { author?: string; description?: string };

  // NEW — federation sidebar integration
  appearInSidebar?: boolean;     // show this remote in the sidebar's federated section
  sidebarLabel?: string;         // display name; defaults to `name`
  sidebarIcon?: string;          // emoji or icon identifier; optional
  sidebarHref?: string;          // if remote does NOT register a RouteManifest, provide a direct href
}
```

### 6.2 `useFederatedSidebar()` hook (in `packages/shell/src/sidebar/`)

```typescript
export function useFederatedSidebar(): FederatedSidebarEntry[] {
  const plugins = usePlugins();  // existing hook from @riai/canvas-contracts
  return plugins
    .filter((p) => p.config.appearInSidebar)
    .map((p) => ({
      id: p.config.id,
      label: p.config.sidebarLabel ?? p.config.name,
      icon: p.config.sidebarIcon,
      href: p.config.sidebarHref ?? resolvePluginBasePath(p),
    }));
}
```

### 6.3 `FederatedRemotesSection` component

Renders below all other sections with a configurable heading (default: "Connected Apps"):

```tsx
export function FederatedRemotesSection({ label, remotes }: Props) {
  return (
    <SidebarSection title={label ?? 'Connected Apps'} collapsible>
      {remotes.map((remote) => (
        <SidebarNavItem
          key={remote.id}
          label={remote.label}
          icon={remote.icon}
          href={remote.href}
          external={!!remote.href && isExternalUrl(remote.href)}
        />
      ))}
    </SidebarSection>
  );
}
```

### 6.4 Example remote config (`VITE_CANVAS_PLUGINS`)

```json
[
  {
    "id": "analytics-dashboard",
    "entryPoint": "https://cdn.example.com/analytics/remoteEntry.js",
    "name": "Analytics",
    "version": "1.0.0",
    "appearInSidebar": true,
    "sidebarLabel": "Analytics",
    "sidebarIcon": "📊"
  },
  {
    "id": "doc-viewer",
    "entryPoint": "https://cdn.example.com/docs/remoteEntry.js",
    "name": "Docs",
    "version": "2.1.0",
    "appearInSidebar": false
  }
]
```

Only `analytics-dashboard` (with `appearInSidebar: true`) would appear in the sidebar. `doc-viewer` loads as a plugin but does not appear in the sidebar.

---

## 7. Legacy Transition

The current state: legacy plugin has `bypassLayout: true` on `*` route → shell layout never renders → web/'s own Sidebar + Header are the only chrome.

Transition goal: Remove `bypassLayout: true` → shell layout (new `<ShellSidebar>`) renders → web/'s own Sidebar + Header are suppressed.

### 7.1 Step 1 — Add `hideLegacyChrome` prop to `LegacyApp`

In `construct-ui/packages/legacy/src/LegacyApp.tsx`, accept a `hideLegacyChrome?: boolean` prop. When true, pass it into the legacy `web/` render tree to suppress the `<Layout>` (which contains the sidebar + header):

```tsx
// LegacyApp.tsx
export function LegacyApp({ hideLegacyChrome }: { hideLegacyChrome?: boolean }) {
  return (
    <LegacyChromeContext.Provider value={{ hidden: hideLegacyChrome ?? false }}>
      <WebApp />
    </LegacyChromeContext.Provider>
  );
}
```

In `web/src/components/Layout.tsx`, read the context and conditionally render:
```tsx
const { hidden } = useLegacyChromeContext();
if (hidden) return <>{children}</>; // bypass sidebar + header, render content only
```

This is a surgical flag — the legacy app still runs with all its providers/stores intact.

### 7.2 Step 2 — Wire the flag in the legacy plugin

In `construct-ui/packages/legacy/src/index.tsx`, pass `hideLegacyChrome` to `LegacyApp`:

```tsx
const LegacyPage = () => <LegacyApp hideLegacyChrome />;
```

### 7.3 Step 3 — Remove `bypassLayout: true` from the legacy plugin

In `construct-ui/packages/legacy/plugin.config.json` or wherever the catch-all route is defined, remove `bypassLayout: true` from the `*` route.

The shell layout now wraps all legacy pages. `<ShellSidebar>` is visible. Legacy's sidebar is hidden.

**Rollback:** reinstate `bypassLayout: true` on the legacy plugin's `*` route and remove `hideLegacyChrome` prop. No web/ code changes needed if the prop defaults to false.

### 7.4 Header

The `web/Header.tsx` (theme toggle, notification center) is also suppressed by the same `hidden` context flag (both sidebar and header are children of `web/Layout`). The shell's `Header.tsx` provides the chrome instead. Wire the theme toggle and notifications to shell via `CanvasProvider.branding.showNotifications`.

---

## 8. Phase Plan

### S1 — Shell headless sidebar core
**Target:** `riai-framework` branch  
**Delivers:**
- `SidebarDataAdapter` interface + all types in `@riai/canvas-contracts`
- `SidebarDataProvider` + `useSidebarData()` + `useSidebarActions()` in `@riai/canvas-shell/sidebar`
- `SidebarConfig` added to `CanvasProviderConfig`
- Unit tests for hooks (adapter mocked)

**Does not include:** any default components, no construct-ui changes.

---

### S2 — Shell default sidebar components
**Target:** `riai-framework` branch (continue from S1 or new branch)  
**Delivers:**
- New `<Sidebar>` orchestrator component (full section composition)
- `NavSection`, `RecentChatsSection`, `ProjectsSection`, `FavoritesSection`, `ArchivedSection` components
- All sections gracefully degrade (skeleton/placeholder) when no adapter provided
- Storybook stories for each section component
- `FederatedRemotesSection` component + `useFederatedSidebar()` hook
- `PluginConfig` extended with `appearInSidebar` / `sidebarLabel` / `sidebarIcon` / `sidebarHref`

---

### S3 — construct-ui wiring
**Target:** `construct-ui` branch  
**Delivers:**
- `RiaiSidebarAdapter` implementation (`construct-ui/src/sidebar/RiaiSidebarAdapter.ts`)
- `CanvasProvider` in `App.tsx` wired with `sidebar.adapter` + section config
- `AppSidebar.tsx` removed
- `AppLayout.tsx` updated (no longer passes custom sidebar prop)
- Integration test: adapter returns mock data → sections render correctly

---

### S4 — Legacy transition
**Target:** `construct-ui` branch  
**Gate:** S1–S3 signed off, sidebar visually verified in construct-ui  
**Delivers:**
- `LegacyChromeContext` in `web/src/components/Layout.tsx`
- `hideLegacyChrome` prop on `LegacyApp.tsx`
- `bypassLayout: true` removed from legacy plugin's `*` route
- Legacy pages render inside shell layout with shell sidebar
- Visual parity check: legacy page screenshots before vs. after

---

### S5 — Federation sidebar section (example wiring)
**Target:** `construct-ui` branch (or `riai-framework` branch if examples live there)  
**Gate:** S4 signed off  
**Delivers:**
- Two example remote configs in `construct-ui/.env.example` or a local dev fixture
- One remote with `appearInSidebar: true`, one without
- "Connected Apps" section visible in sidebar with the example entry
- Dev guide update in `construct-ui/docs/` covering how to add a federated remote

---

### S6 — QA sign-off and web/ sidebar deletion
**Target:** construct-ui, deployed environment
**Gate:** S1–S5 merged, new sidebar deployed to QA environment

**Purpose:** Confirm full feature parity with the legacy sidebar before deleting dead code from `web/`.

**Process:**
1. Deploy the S1–S5 branch to the QA environment.
2. QA testers verify against the sidebar-validation-checklist.md.
3. Once signed off, the following files are deleted from `web/`:
   - `web/src/components/Sidebar.tsx` (2947-line monolith)
   - `web/src/styles/app-shell/sidebar.scss`
   - Sidebar-only hooks/stores: `useConversationTitleByChatStore`, `useSidebarGroupStore`, any store that is only read by `Sidebar.tsx`
   - The `hideLegacyChrome` context + context reads in `web/src/components/Layout.tsx` (only once every legacy page has migrated or the whole legacy plugin is retired)
4. The `VITE_NEW_SIDEBAR` env var is removed from `.env.local` and from `LegacyApp.tsx` once deletion is confirmed stable — it served its rollback purpose.

**Rollback before deletion:** if a production issue is found post-merge, set `VITE_NEW_SIDEBAR=false` in the deployed environment's config to restore the legacy chrome instantly. No redeploy needed.

**What NOT to delete yet:**
- `web/src/components/Layout.tsx` — still wraps all legacy pages via `@riai/legacy`
- `web/src/components/Header.tsx` — still rendered by the legacy Layout (will migrate separately)
- Any sidebar hook that is also used by pages not yet migrated (check usages before deleting)

---

## 9. Acceptance Checklist

### S1 gates
- [ ] `SidebarDataAdapter` and all sidebar types exported from `@riai/canvas-contracts`
- [ ] `useSidebarData()` returns correct shape when adapter resolves mock data
- [ ] `useSidebarData()` returns empty arrays (not error) when no adapter provided
- [ ] `useSidebarActions()` calls adapter mutations and invalidates data
- [ ] Unit tests pass: `pnpm test --filter @riai/canvas-contracts @riai/canvas-shell`

### S2 gates
- [x] `<RecentChatsSection>` renders grouped by chat type (matches web/ grouping: recent, ams, collaborative)
- [x] `<ProjectsSection>` renders projects as expandable items showing nested chats
- [x] `<FavoritesSection>` renders favorite items
- [x] `<ArchivedSection>` renders archived projects with restore action
- [x] All sections render skeleton/placeholder when adapter not provided (no error thrown)
- [ ] Stories exist for each section component ← deferred to S3 (needs adapter mock context)
- [x] `<FederatedRemotesSection>` hides when no `appearInSidebar` remotes exist

### S3 gates
- [x] `RiaiSidebarAdapter` maps RIAI API responses to `ChatEntry` / `ProjectEntry` / `FavoriteEntry`
- [x] construct-ui sidebar renders all sections (shows "Failed to fetch" when backend is down)
- [x] `pnpm typecheck` clean in construct-ui
- [ ] `AppSidebar.tsx` deleted; no hardcoded nav items ← part of S4 (requires hideLegacyChrome first)

### S4 gates
- [x] `hideLegacyChrome` prop suppresses web/ Sidebar and Header without breaking legacy routes
- [x] Shell sidebar visible on a legacy route (e.g., `/home`)
- [x] Rollback tested: `VITE_NEW_SIDEBAR` toggle confirmed restore; toggle removed, transition permanent
- [ ] No console errors when switching between legacy and migrated routes

### S5 gates
- [x] Example remote with `appearInSidebar: true` renders in "Connected Apps" section (`packages/demo-remote`)
- [x] `registerPlugins` maps `appearInSidebar`/`sidebarLabel`/`sidebarIcon`/`sidebarHref` from `plugin.config.json`
- [x] Section is absent when no remotes are configured (FederatedRemotesSection auto-hides)
- [x] `federatedSectionLabel` override works via `CanvasProvider` config
- [x] Dev guide: see §6 of this spec + `packages/demo-remote/` as template

### S6 gates
- [ ] New sidebar deployed to QA environment
- [ ] QA sign-off on sidebar-validation-checklist.md
- [ ] `web/src/components/Sidebar.tsx` deleted
- [ ] `web/src/styles/app-shell/sidebar.scss` deleted
- [ ] Sidebar-only hooks/stores deleted from `web/`
- [ ] `VITE_NEW_SIDEBAR` toggle removed (after stable in prod)

---

## 10. Out of Scope (this spec)

- **Inline rename/delete in sidebar:** exists in web/Sidebar.tsx. Covered by context-menu actions via `useSidebarActions()` but the UI interaction (inline text input, right-click menu) is component-level work tracked with the relevant page migrations.
- **Real-time updates / websocket push:** adapter is fetch-based. Future enhancement: extend `SidebarDataAdapter` with optional `subscribe(callback)` for push updates.
- **Mobile / collapsed sidebar:** the `@riai/canvas-ui` `Sidebar` primitive already handles toggle state; this spec does not change that.
- **Dark mode token override for sidebar:** handled by existing `ThemeProvider` + CSS custom properties. No new token work required.
- **User profile menu in sidebar footer:** wired via existing `useAuth()` hook (already in shell). No changes needed.
