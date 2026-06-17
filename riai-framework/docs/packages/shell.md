# `@riai/canvas-shell`

**Location:** `packages/shell/`

The shell is the **host application**. It is the single running process — the thing you `pnpm dev` and the thing that gets deployed. It owns authentication, the application router, the sidebar navigation, and the plugin lifecycle.

Plugins are registered into the shell. The shell never imports from plugins directly in production code (only `PluginInitializer` does, and only for Phase 1 compile-time loading). Adding a new plugin requires touching one file: `PluginInitializer.ts`.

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
│       └── Sidebar.tsx       — auto-built from plugin RouteManifests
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
└── services/
    ├── PluginRegistry.ts     — stores loaded plugins, fires change events
    └── PluginInitializer.ts  — registers plugins at startup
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

## AppRoutes and Sidebar

Both are fully data-driven. Neither file needs to change when a new plugin is added.

**AppRoutes** (`router/routes.tsx`):

- Renders the shell home route at `/`
- Iterates `pluginRegistry.getAllPlugins()` and flattens all `routeManifest.routes` into `<Routes>`
- Wraps each plugin's routes in a `PluginScopeWrapper` that applies `themeTokens` (if declared) as CSS custom properties

**Sidebar** (`components/Layout/Sidebar.tsx`):

- Subscribes to `pluginRegistry.onChange()` and re-renders on changes
- Builds nav items from routes where `navLabel` is set
- Highlights the active route with a left border accent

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
