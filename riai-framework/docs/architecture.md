# Architecture

RIAI Canvas is built on a **Shell + Guest** architecture. The shell is a single running app that hosts independent guest plugins. Plugins contribute pages, navigation, and optionally their own design language — without ever needing to modify shell code.

---

## The Three-Layer Model

```
┌─────────────────────────────────────────────────────────┐
│                     @riai/canvas-shell                         │
│   Host app — auth, routing, nav, plugin lifecycle       │
│                                                         │
│   ┌─────────────────────────────────────────────────┐   │
│   │  Guest Plugin (e.g. @riai/canvas-example-plugin)   │   │
│   │  Contributes: routes, components, theme tokens  │   │
│   └─────────────────────────────────────────────────┘   │
│                                                         │
│   ┌─────────────────────────────────────────────────┐   │
│   │                  @riai/canvas-ui                       │   │
│   │   Shared components — ThemeProvider, HelloWorld │   │
│   │   ComponentOverrideRegistry                     │   │
│   └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
              ↑ Types only — no runtime code
     ┌────────────────────────────┐
     │    @riai/canvas-contracts   │
     │  AuthAdapter, RouteManifest│
     │  PluginModule, RuntimeConfig│
     └────────────────────────────┘
```

Every package has a defined position in this hierarchy. **The positions don't move.**

---

## Package Map

| Package | Name | Purpose |
|---|---|---|
| `packages/shell-contracts/` | `@riai/canvas-contracts` | TypeScript interfaces only — the shared contract between shell and plugins |
| `packages/ui/` | `@riai/canvas-ui` | Shared React component library and component override registry |
| `packages/shell/` | `@riai/canvas-shell` | The running host application |
| `packages/plugins/hello-world-plugin/` | `@riai/canvas-example-plugin` | Skeleton example guest plugin |
| `packages/plugins/` (root) | `@riai/canvas-federation` | Universal Vite build config for plugins (Phase 2) |

---

## The Dependency Law

```
@riai/canvas-contracts   →   NO dependencies
@riai/canvas-ui                →   NO dependency on @riai/canvas-shell or @riai/canvas-contracts
@riai/canvas-shell             →   MAY depend on @riai/canvas-ui + @riai/canvas-contracts
guest plugins           →   MAY depend on @riai/canvas-ui + @riai/canvas-contracts
                            MUST NOT depend on @riai/canvas-shell directly
```

This is the single most important rule in the repo. It is enforced by automated tests in `tests/architecture/dependency-rules.test.ts` — those tests will fail if anyone violates the boundary.

### Why this matters

If a plugin could import from `@riai/canvas-shell`, it would create a circular build dependency (shell imports plugin, plugin imports shell). More critically, it would mean the plugin can only run inside the shell — you couldn't develop or test it standalone, and you couldn't eventually move it to its own deployment (Phase 2).

The `@riai/canvas-contracts` package is the **seam** — it lets both sides share types without either depending on the other's runtime code.

---

## Data Flow: How a Plugin Gets Into the Shell

```
startup
  │
  ├─ main.tsx
  │    └─ AuthProvider (initialises auth adapter)
  │         └─ usePluginReady() hook
  │               └─ PluginInitializer.initialize()
  │                     └─ PluginInitializer.registerStaticPlugins()
  │                           ├─ import('@riai/canvas-example-plugin')
  │                           └─ pluginRegistry.registerStatic(config, module)
  │                                 ├─ Stores LoadedPlugin in registry Map
  │                                 ├─ Applies componentOverrides → ComponentOverrideRegistry
  │                                 └─ Calls module.onLoad()
  │
  └─ App renders
        └─ Layout
              ├─ Sidebar   → reads pluginRegistry.getAllPlugins() → renders nav items
              └─ AppRoutes → reads pluginRegistry.getAllPlugins() → assembles <Routes>
```

After `pluginRegistry.registerStatic()` completes, the shell fires change events. `Sidebar` and `AppRoutes` subscribe to these events and re-render, so the plugin's nav items and routes appear automatically.

---

## Two Deployment Phases

### Phase 1 — Compile-time workspace packages (current)

Plugins are pnpm workspace packages. They are imported at build time and bundled into the shell. Every plugin lives in this monorepo.

```
@riai/canvas-shell
  └─ import '@riai/canvas-example-plugin'  ← resolved to packages/plugins/hello-world-plugin/src/
```

Adding a Phase 1 plugin: see [building-a-plugin.md](./building-a-plugin.md).

### Phase 2 — Runtime Module Federation (future)

Plugins are built and deployed independently. The shell loads them at runtime by injecting a `<script>` tag pointing to the plugin's IIFE bundle. No shell rebuild needed when a plugin is updated.

```
VITE_CANVAS_PLUGINS='[{"id":"ump-brief","entryPoint":"https://cdn.riai.ai/ump-brief/plugin.js"}]'
```

The `PluginRegistry.registerRemote()` method handles Phase 2 loading. The contract (PluginModule, RouteManifest etc.) is identical between phases — the only difference is delivery mechanism.

---

## What the Shell Owns

The shell is the only thing that should change when you need to:

- Add a new auth adapter (e.g. VS Code extension token model)
- Change how the sidebar is structured
- Add shell-level navigation (breadcrumbs, global search)
- Change the authentication flow

The shell should **not** change when:

- A new guest plugin is added (Phase 1: update `PluginInitializer`; Phase 2: update config only)
- A guest changes its pages or design language
- The design tokens for a guest's pages change

---

## What Plugins Own

Each plugin owns:

- Its route paths and page components
- Its sidebar nav labels and icons
- Optionally: CSS token overrides for its pages (`themeTokens`)
- Optionally: replacement components for `@riai/canvas-ui` slots (`componentOverrides`)
- Optionally: its own component library entirely (can use Tailwind, CSS Modules, plain styles — the shell doesn't care)

See [design-language.md](./design-language.md) for the full design isolation model.

---

## Bundle Analysis

The shell build is configured to keep plugins in separate Rollup chunks. This means each plugin's JavaScript is only sent to users who need it — the main shell bundle stays lean regardless of how many plugins are registered.

### Chunk strategy

| Chunk name | Contents | Download behaviour |
|---|---|---|
| `index` (shell) | Shell app, routing, auth, dev panel | Always downloaded |
| `vendor-react` | `react-dom` | Cached aggressively — changes rarely |
| `vendor-router` | `react-router-dom` | Cached aggressively — changes rarely |
| `plugin-<name>` | One chunk per plugin | Only downloaded when the user accesses a plugin route |

### Generating a bundle report

```bash
# Build with interactive treemap visualiser (opens dist/bundle-report.html)
pnpm --filter @riai/canvas-shell build:analyze
```

This uses `rollup-plugin-visualizer` to produce a treemap showing exactly what's in each chunk. Useful for spotting accidental dependencies pulling in large libraries.

### Bundle size stats in dev

After any production build (`pnpm --filter @riai/canvas-shell build`), a postbuild script writes `packages/shell/public/bundle-stats.json`:

```json
{
  "generatedAt": "2026-06-05T14:27:37.000Z",
  "chunks": [
    { "name": "shell",               "sizeBytes": 13312,  "gzipBytes": 4854 },
    { "name": "vendor-react",        "sizeBytes": 141312, "gzipBytes": 46540 },
    { "name": "plugin-hello-world",  "sizeBytes": 4473,   "gzipBytes": 2150 },
    { "name": "plugin-kitchen-sink", "sizeBytes": 8192,   "gzipBytes": 2774 }
  ]
}
```

This file is served as a static asset by Vite's dev server, so the **Architecture Dev Panel** (⚡ button, bottom-right in development) can fetch it and display live chunk sizes alongside each plugin in the Plugins tab and in the Bundle tab.

### Architecture Dev Panel

In development mode, a floating ⚡ button appears in the bottom-right corner. It opens a zero-production-footprint overlay (tree-shaken by Vite when `DEV=false`) with three tabs:

**Plugins tab** — live registry of all loaded plugins. Expand any plugin to see:
- Routes (clickable — navigates to that route)
- Theme token overrides with colour swatches
- Component overrides currently active in `ComponentOverrideRegistry`
- Chunk size from the last build (gz and raw)

**Layers tab** — the dependency-law diagram (your host app → @riai/canvas-shell → ui → contracts, plus the registered guest plugins) and a live **Plugin loading** breakdown (static/workspace vs remote/Module-Federation counts, read from the registry).

**Bundle tab** — live health checks derived from the running registry, plus chunk sizes. The `app` chunk drills down by source (framework vs React vs your code).

### Enforced by tests

The bundle boundaries are not just convention — they are enforced by `tests/bundle/dynamic-imports.test.ts`. See the [Testing](./testing.md#bundledynamic-importstestts) doc for the full rule set.
