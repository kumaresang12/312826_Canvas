# `@riai/canvas-shell`

**Location:** `packages/shell/`

The shell is the **host application**. It is the single running process — the thing you `pnpm dev` and the thing that gets deployed. It owns authentication, the application router, the sidebar navigation, and the plugin lifecycle.

Plugins are registered into the shell. The shell never imports from plugins directly in production code (only `PluginInitializer` does, and only for Phase 1 compile-time loading). Adding a new plugin requires touching one file: `PluginInitializer.ts`.

> **Adding a new shell feature?** Every data-driven feature in this package follows the headless brains + replaceable rendering pattern. Read [`../shell-feature-pattern.md`](../shell-feature-pattern.md) before starting.

---

## Source Structure

```
packages/shell/src/
├── main.tsx                  — app entry point, provider stack bootstrap
├── App.tsx                   — plugin readiness gate, BrowserRouter mount
├── index.css                 — near-empty; design tokens + reset live in @riai/canvas-ui/src/styles.css
├── index.ts                  — public barrel: AppRoutes, CanvasProvider, pluginRegistry, DevPanel, NotFound, useAuth
│
├── auth/
│   ├── Adapters.ts           — factory: picks adapter from config
│   ├── adapterInstance.ts    — module-level adapter singleton
│   └── adapters/
│       ├── BffCookieAdapter.ts
│       └── OfflineDevelopmentAdapter.ts
│
├── components/
│   └── Layout/
│       ├── Layout.tsx        — sidebar + header + main content area
│       ├── Header.tsx        — app title, theme toggle, user email, sign out
│       └── sidebar/
│           ├── Sidebar.tsx            — sidebar shell; composes enabled sections
│           ├── RecentChatsSection.tsx — renders recent chat list
│           ├── ProjectsSection.tsx    — renders projects list
│           ├── FavoritesSection.tsx   — renders favorites list
│           ├── ArchivedSection.tsx    — renders archived projects list
│           ├── FederatedRemotesSection.tsx — renders federation sidebar entries
│           └── NavSection.tsx         — plugin-registry nav links
│
├── config/
│   └── runtime.ts            — getConfig(): reads window.__CANVAS_CONFIG__ → import.meta.env
│
├── contexts/
│   └── AuthContext.ts        — React context for auth state
│
├── hooks/
│   ├── useAuth.ts            — consumes AuthContext (exported in index.ts for plugins)
│   └── usePluginReady.ts     — triggers plugin initialisation, gates app render
│
├── providers/
│   └── AuthProvider.tsx      — initialises the auth adapter, provides AuthContext
│
├── router/
│   ├── paths.ts              — ROUTE_PATHS constants
│   └── routes.tsx            — AppRoutes: assembles all registered plugin routes + shell home
│
├── services/
│   ├── PluginRegistry.ts     — stores loaded plugins, fires change events
│   └── PluginInitializer.ts  — registers plugins at startup
│
└── sidebar/
    ├── SidebarDataProvider.tsx  — provides SidebarDataContext; calls adapter, exposes hooks
    ├── useSidebarData.ts        — hook: chat/project/favorites data + loading/error state
    ├── useSidebarActions.ts     — hook: create/rename/delete/archive/restore/toggleFavorite
    ├── useFederatedSidebar.ts   — hook: plugins with appearInSidebar: true
    └── routes.ts                — CHAT_ROUTES, PROJECT_ROUTES, FAVORITES_ROUTES constants
```

---

## Bootstrap Sequence

```
main.tsx
  ├─ getAvailableAdapters()     → picks BffCookieAdapter or OfflineDevelopmentAdapter
  ├─ setAdapter(adapter)        → stores as module singleton
  └─ ReactDOM.createRoot().render(
       <ThemeProvider>
         <AuthProvider adapter={adapter}>   ← initialises auth, provides AuthContextValue
           <App />
         </AuthProvider>
       </ThemeProvider>
     )

App.tsx
  └─ usePluginReady()           → calls PluginInitializer.initialize()
       ├─ shows loading screen while initialising
       └─ renders <BrowserRouter><Layout /></BrowserRouter> when ready

Layout.tsx
  ├─ <Sidebar />                → reads pluginRegistry, renders nav links
  ├─ <Header />                 → user info, theme toggle
  └─ <main><AppRoutes /></main> → assembles routes from plugin manifests
```

---

## Auth Adapter Selection

The shell picks an auth adapter at startup based on the `VITE_CANVAS_AUTH` config value:

| Config value | Adapter | When to use |
|---|---|---|
| `'bff-cookie'` | `BffCookieAdapter` | Production — validates cookie session via `/v1/auth/me` |
| `'offline'` or not set | `OfflineDevelopmentAdapter` | Local development — auto-authenticates as `dev@riai.local` |

See [auth.md](../auth.md) for the full auth model.

---

## PluginRegistry

`PluginRegistry` stores all loaded plugins and provides reactive change events. Components that need to know about registered plugins (Sidebar, AppRoutes) subscribe via `onChange()`.

```ts
import { pluginRegistry } from './services/PluginRegistry';

// Get all loaded plugins
const plugins = pluginRegistry.getAllPlugins();

// Get a specific plugin
const plugin = pluginRegistry.getPlugin('my-plugin-id');

// Subscribe to changes
const unsubscribe = pluginRegistry.onChange(() => {
  // re-render or re-read getAllPlugins()
});

// Phase 1: register a compiled workspace plugin
pluginRegistry.registerStatic(config, module);

// Phase 2: register a remote URL plugin
await pluginRegistry.registerRemote(config);  // config.entryPoint required
```

`LoadedPlugin` shape:

```ts
interface LoadedPlugin {
  config: PluginConfig;
  module?: PluginModule;
  isLoaded: boolean;
  error?: string;
}
```

---

## PluginInitializer

This is the one file you edit when adding a new Phase 1 plugin:

```ts
// packages/shell/src/services/PluginInitializer.ts

async registerStaticPlugins(): Promise<void> {
  // existing
  const { default: helloWorldModule } = await import('@riai/canvas-example-plugin');
  pluginRegistry.registerStatic({ id: helloWorldModule.id, ... }, helloWorldModule);

  // add yours here:
  const { default: myPluginModule } = await import('@riai/canvas-my-plugin');
  pluginRegistry.registerStatic({
    id: myPluginModule.id,
    name: 'My Plugin',
    version: '1.0.0',
    metadata: { author: 'Team', description: '...' },
  }, myPluginModule);
},
```

For Phase 2, plugins are registered automatically from `VITE_CANVAS_PLUGINS` config — no `PluginInitializer` changes needed.

---

## AppRoutes

`AppRoutes` is fully data-driven. It does not need to change when a new plugin is added.

- Renders the shell home route at `/`
- Iterates `pluginRegistry.getAllPlugins()` and flattens all `routeManifest.routes` into `<Routes>`
- Wraps each plugin's routes in a `PluginScopeWrapper` that applies `themeTokens` (if declared) as CSS custom properties

---

## Sidebar

The sidebar is a headless, data-driven system. The shell provides:

- **`SidebarDataProvider`** — React context that calls the adapter and distributes data to hooks
- **Headless hooks** — `useSidebarData`, `useSidebarActions`, `useFederatedSidebar` (importable from `@riai/canvas-shell/sidebar`)
- **Default section components** — composable React components that consume the hooks internally; importable from `@riai/canvas-shell`

Consumer apps supply a `SidebarDataAdapter` implementation. The shell renders the default sections unless the host app replaces them.

### Wiring via `CanvasProvider`

```tsx
import { CanvasProvider } from '@riai/canvas-shell';
import { myAdapter } from './sidebar/myAdapter';

<CanvasProvider
  sidebar={{
    adapter: myAdapter,
    sections: { archived: true },   // override section visibility defaults
    federatedSectionLabel: 'Tools', // label for the federated-remotes section
  }}
>
  <BrowserRouter><AppRoutes /></BrowserRouter>
</CanvasProvider>
```

The `sidebar` prop wires the adapter into `SidebarDataProvider` automatically — no manual provider setup required.

### `SidebarDataAdapter` interface

Defined in `@riai/canvas-contracts`. Consumer apps implement this to connect the sidebar to their backend.

```ts
interface SidebarDataAdapter {
  // Fetch
  fetchRecentChats(): Promise<ChatEntry[]>;
  fetchProjects(): Promise<ProjectEntry[]>;
  fetchArchivedProjects(): Promise<ProjectEntry[]>;
  fetchFavorites(): Promise<FavoriteEntry[]>;

  // Chat actions
  createChat(opts?: { projectId?: string; journeyIds?: string[]; createdFrom?: string }): Promise<CreateChatResponse>;
  renameChat(chatId: string, title: string): Promise<void>;
  deleteChat(chatId: string): Promise<void>;

  // Project actions
  renameProject(projectId: string, name: string): Promise<void>;
  archiveProject(projectId: string): Promise<void>;
  restoreProject(projectId: string): Promise<void>;

  // Favorites — flag=true adds, flag=false removes
  toggleFavorite(entityType: 'project' | 'chat_session', id: string, flag: boolean): Promise<void>;
}
```

Methods that are not applicable to a given app may return resolved no-ops. The hooks expose permission helpers (`canArchiveProject`, `canRenameProject`, `canRestoreProject`) — these are per-item permission checks based on the current user's role in a project's `team_members`, not adapter capability flags. Section components call them per-item to hide or mute actions the user cannot perform.

### Headless hooks — `@riai/canvas-shell/sidebar`

Import via the `sidebar` subpath export. Do not import from `@riai/canvas-shell` directly to avoid pulling in React component code.

**`useSidebarData()`**

```ts
import { useSidebarData } from '@riai/canvas-shell/sidebar';

const {
  allChats,              // ChatEntry[]
  projects,              // ProjectEntry[]
  archivedProjects,      // ProjectEntry[]
  favorites,             // FavoriteEntry[]
  favoritedProjectIds,   // Set<string>
  favoritedChatIds,      // Set<string>
  isLoading,             // { chats: boolean; projects: boolean; archived: boolean; favorites: boolean }
  errors,                // { chats: string | null; projects: string | null; archived: string | null; favorites: string | null }
  refresh,               // { chats(): Promise<void>; projects(): Promise<void>; archived(): Promise<void>; favorites(): Promise<void> }
  canArchiveProject,     // (projectId: string) => boolean — owner check
  canRenameProject,      // (projectId: string) => boolean — owner/editor check
  canRestoreProject,     // (projectId: string) => boolean — owner check
} = useSidebarData();
```

**`useSidebarActions()`**

```ts
import { useSidebarActions } from '@riai/canvas-shell/sidebar';

const {
  createChat,      // (opts?: { projectId?: string; journeyIds?: string[]; createdFrom?: string }) => Promise<CreateChatResponse>
  renameChat,      // (chatId: string, title: string) => Promise<void>
  deleteChat,      // (chatId: string) => Promise<void>
  renameProject,   // (projectId: string, name: string) => Promise<void>
  archiveProject,  // (projectId: string) => Promise<void>
  restoreProject,  // (projectId: string) => Promise<void>
  toggleFavorite,  // (entityType: 'project' | 'chat_session', id: string, flag: boolean) => Promise<void>
  isLoading,       // { creatingChat: boolean; renamingChat: boolean; deletingChat: boolean; renamingProject: boolean; archivingProject: boolean; restoringProject: boolean; togglingFavorite: boolean }
} = useSidebarActions();
```

Each action calls the adapter method and then calls the relevant `refresh.*()` function automatically on success.

**`useFederatedSidebar()`**

```ts
import { useFederatedSidebar } from '@riai/canvas-shell/sidebar';

const items: FederatedSidebarItem[] = useFederatedSidebar();
// FederatedSidebarItem: { pluginId, label, icon?, href? }
```

Returns all registered plugins where `PluginConfig.appearInSidebar === true`.

### Default section components

All components are importable from `@riai/canvas-shell`. They consume the sidebar hooks internally — no props required except optional overrides.

| Component | Key prop(s) |
|---|---|
| `NavSection` | — | Renders plugin-registry nav links. |
| `RecentChatsSection` | `filter?: (chats: ChatEntry[]) => ChatEntry[]` — client-side filter before render. |
| `ProjectsSection` | — |
| `FavoritesSection` | — |
| `ArchivedSection` | — |
| `FederatedRemotesSection` | — |

Host apps can render these individually to build a custom sidebar layout, or omit them entirely and render only what the hooks return.

### Section visibility defaults

| Section key | Default | Description |
|---|---|---|
| `nav` | `true` | Plugin-registry nav links |
| `recentChats` | `true` | Recent chat list |
| `projects` | `true` | Projects list |
| `favorites` | `true` | Favorites list |
| `federatedRemotes` | `true` | Federation sidebar entries |
| `archived` | `false` | Archived projects (hidden by default) |

Override any section via `CanvasProvider sidebar.sections`:

```tsx
sidebar={{ sections: { archived: true, favorites: false } }}
```

### Federation sidebar fields on `PluginConfig`

Defined in `@riai/canvas-contracts`. These fields declare that a plugin should appear in the sidebar:

```ts
interface PluginConfig {
  // ...existing fields...
  appearInSidebar?: boolean;  // include this plugin in useFederatedSidebar()
  sidebarLabel?: string;      // display label; falls back to plugin name
  sidebarIcon?: string;       // icon identifier
  sidebarHref?: string;       // navigation target; falls back to plugin's primary route
}
```

`FederatedRemotesSection` renders all plugins where `appearInSidebar: true`. Use `useFederatedSidebar()` directly to build a custom renderer.

### BFF route constants

`@riai/canvas-shell` exports route path constants that adapter implementations can import to avoid hardcoding backend paths:

```ts
import { CHAT_ROUTES, PROJECT_ROUTES, FAVORITES_ROUTES } from '@riai/canvas-shell';

// e.g.
CHAT_ROUTES.list        // GET  — list all chats
CHAT_ROUTES.create      // POST — create a chat
CHAT_ROUTES.rename      // PATCH
CHAT_ROUTES.delete      // DELETE

PROJECT_ROUTES.list
PROJECT_ROUTES.rename
PROJECT_ROUTES.archive
PROJECT_ROUTES.restore
PROJECT_ROUTES.archived // GET — list archived projects

FAVORITES_ROUTES.list
FAVORITES_ROUTES.toggle
```

These constants are for **adapter implementations** (host-app code) only. They are not consumed by framework internals.

---

## Public API for Plugins

The shell barrel (`src/index.ts`) is what a **host app** wires up. Plugins generally
import hooks from `@riai/canvas-contracts` / `@riai/canvas-ui` (not the shell) to avoid
depending on it — but `useAuth` is also re-exported here for convenience.

```ts
// host app
import { AppRoutes, CanvasProvider, pluginRegistry, DevPanel, NotFound } from '@riai/canvas-shell';

// ❌ wrong — never import internal paths
import { useAuth } from '@riai/canvas-shell/src/hooks/useAuth';
```

Exported from the shell barrel:

| Export | Description |
|---|---|
| `AppRoutes` | Assembles all plugin routes + shell routes. Props: `layout`, `notFound`, `errorPage` (all overridable). Includes a default 404 + top-level error boundary. |
| `CanvasProvider` | One-stop host provider: resolves the auth adapter, wires `AuthProvider` + `PluginRegistryProvider` + `ToastProvider` + feature flags, runs an optional async `init({ user })`, and shows a `splash` until boot completes. |
| `pluginRegistry` | The singleton registry (`registerStatic` / `registerRemote` / `getAllPlugins` / `onChange`). |
| `DevPanel` | Dev-only ⚡ overlay (plugin registry, dependency layers, bundle sizes). Stripped from prod builds. |
| `NotFound` | The default 404 page (also overridable via `AppRoutes notFound`). |
| `useAuth` | Re-export of the contracts hook, for shell-internal/host use. |

---

## CSS Design Tokens

The RIAI design tokens — `--color-*`, `--font-*`, `--spacing-*`, `--size-*`,
`--radius-*` — are defined in `@riai/canvas-ui/src/styles.css` (imported by ThemeProvider).
They apply to the shell chrome and provide defaults for plugin page content. A small
set of legacy `--riai-*` aliases remain for back-compat (e.g. `--riai-primary` →
`var(--color-primary)`).

Plugins override these within their own pages using `themeTokens` in their `PluginModule`. See [design-language.md](../design-language.md).
