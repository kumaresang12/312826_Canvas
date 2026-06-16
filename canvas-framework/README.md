# Canvas

A plugin-based shell framework for React + TypeScript apps.

A **host app** (the shell) dynamically loads **guest plugins**. Each plugin ships
its own routes, components, design tokens, and lifecycle hooks — without touching
the shell's source code.

> 📋 **New here? Read [SUMMARY.md](./SUMMARY.md) first** — the hand-off overview (what this
> is, the A/B/C migration models, capabilities, status). Full guides live in [docs/](./docs/README.md).

> **This is the framework repo.** If you're building a new product on top of Canvas,
> start with [`canvas new workspace`](#create-a-new-product-workspace) rather than forking this repo.

---

## Repository structure

```
canvas/
  packages/
    shell/            @riai/canvas-shell     — host app: routing, auth, plugin lifecycle
    shell-contracts/  @riai/canvas-contracts — shared types + useAuth (no runtime deps)
    ui/               @riai/canvas-ui        — ThemeProvider, components, override registry
    federation/      @riai/canvas-federation — Vite config factory for MF plugins
    create-app/       @riai/canvas-create-app  — scaffold CLI: pnpm create @riai/canvas-app
    cli/              @riai/canvas-cli         — dev CLI: canvas new plugin | list plugins
    plugins/
      hello-world-plugin/   @riai/canvas-example-plugin  — skeleton guest plugin
      kitchen-sink-plugin/  @riai/canvas-kitchen-sink    — all contract features demo'd

  tests/
    architecture/     — dependency rule enforcement (static analysis)
    bundle/           — bundle boundary enforcement
    shell/            — PluginRegistry + service unit tests
    cli/              — CLI scaffold integration tests
```

---

## Quick start

```bash
# Install all workspace packages
pnpm install

# Start the Canvas demo shell (hello-world-plugin + kitchen-sink-plugin loaded)
pnpm --filter @riai/canvas-shell dev
```

Open [http://localhost:5173](http://localhost:5173). You'll see the shell with two
plugins registered — sidebar navigation, routes, component overrides, and group-gated routes all working.

---

## Create a new product (workspace)

This is the recommended way to build a product on Canvas. From the **canvas/ root**:

```bash
tsx packages/cli/src/index.ts new workspace <name>
```

This creates a self-contained workspace as a **sibling** of `canvas/`. The app
lives at the workspace root (the root `package.json` is both the app and the
pnpm workspace root), so `pnpm dev` just works:

```
<name>/
  canvas/                   ← copy of the framework (the "installed" version)
  src/                      ← your app: App.tsx, components/AppLayout.tsx, plugins/
  index.html
  vite.config.ts            ← aliases @riai/canvas-* to ./canvas/ source
  tsconfig.json
  package.json              ← the app AND the workspace root
  pnpm-workspace.yaml       ← wires canvas/packages/* + packages/* together
  packages/                 ← local plugins you build (created on demand)
```

`vite.config.ts` aliases `@riai/canvas-*` to the copied `canvas/` source, so there's
no build step and HMR works across the boundary. Then:

```bash
cd ../<name>
pnpm install
pnpm dev
```

**Migrating off the local copy** (once `@riai/canvas-*` is published to npm):
1. Delete `canvas/` from the workspace
2. Remove `canvas/packages/*` from `pnpm-workspace.yaml`
3. Set `@riai/canvas-*` deps to real semver versions
4. `pnpm install`

---

## Create a standalone app

For a shell app **without** the workspace framework copy (e.g. inside an existing
workspace, or a quick experiment):

```bash
tsx packages/cli/src/index.ts new app <app-name> [--outdir <path>]

# Examples:
tsx packages/cli/src/index.ts new app my-dashboard
tsx packages/cli/src/index.ts new app my-dashboard --outdir apps/
```

Generated structure:

```
my-dashboard/
  package.json              ← depends on @riai/canvas-shell, ui, contracts
  vite.config.ts
  src/
    App.tsx                 ← wires BrowserRouter + ThemeProvider + AppRoutes
    components/
      AppLayout.tsx         ← YOUR chrome (edit freely — must render <Outlet />)
    plugins/
      index.ts              ← register your plugins here
```

---

## Create a new plugin

```bash
tsx packages/cli/src/index.ts new plugin <name> [--outdir <path>]

# Examples:
tsx packages/cli/src/index.ts new plugin my-feature
tsx packages/cli/src/index.ts new plugin ump-brief --outdir packages/plugins
```

Generated structure:

```
my-feature-plugin/
  package.json          ← depends on @riai/canvas-contracts only (never @riai/canvas-shell)
  plugin.config.json    ← id, name, version (auto-discovered by shell's vite.config)
  vite.config.ts        ← uses createPluginConfig() from @riai/canvas-federation
  src/
    index.tsx           ← exports a PluginModule as default
    pages/
      MyFeaturePage.tsx ← route component
```

Then register it in your app's `src/plugins/index.ts`:

```ts
import MyFeaturePlugin from '@riai/canvas-my-feature';

export function registerPlugins(registry: PluginRegistry) {
  registry.registerStatic(
    { id: 'my-feature', name: 'My Feature', version: '0.0.1',
      metadata: { author: '', description: '' } },
    MyFeaturePlugin,
  );
}
```

---

## The CLI

```
canvas new workspace <name>                  Create a consumer workspace alongside canvas/
canvas new plugin    <name> [--outdir <path>]   Scaffold a plugin
canvas new app       <name> [--outdir <path>]   Scaffold a standalone shell app
canvas list plugins                          List plugins in packages/plugins/
canvas help                                  Show usage
```

Run any command via:
```bash
tsx packages/cli/src/index.ts <command>
```

---

## The dependency law

This is the most important rule. Violating it breaks code-splitting and creates
circular dependencies:

```
@riai/canvas-contracts  →  no dependencies at all
@riai/canvas-ui         →  no dependency on @riai/canvas-shell or @riai/canvas-contracts
@riai/canvas-shell      →  may depend on @riai/canvas-ui + @riai/canvas-contracts
plugins/*          →  @riai/canvas-ui + @riai/canvas-contracts only — NEVER @riai/canvas-shell
```

Plugins import from `@riai/canvas-contracts` (not `@riai/canvas-shell`) because the shell
dynamically imports plugins — a circular dep would break the entire Phase 2
Module Federation loading mechanism.

Enforced automatically by: `tests/architecture/dependency-rules.test.ts`

---

## Injectable chrome (the key extension point)

```tsx
// Your app's App.tsx
import { AppRoutes } from '@riai/canvas-shell';
import { MyLayout } from './components/MyLayout';

function App() {
  return (
    <BrowserRouter>
      <AppRoutes layout={MyLayout} />
    </BrowserRouter>
  );
}
```

`MyLayout` is your sidebar + header. It must render `<Outlet />` where plugin
pages appear. Everything else is yours. The `AppLayout.tsx` generated by
`canvas new workspace` / `canvas new app` is a working starting point.

---

## Running tests

```bash
pnpm test                           # all tests
pnpm test --reporter=verbose        # with test names
pnpm --filter @riai/canvas-shell typecheck  # TypeScript check
```

Test categories:
- **Architecture** — `tests/architecture/` enforces the dependency law statically
- **Bundle** — `tests/bundle/` ensures plugins use dynamic `await import()`, never static
- **Services** — `tests/shell/` tests PluginRegistry + ComponentOverrideRegistry
- **CLI** — `tests/cli/` integration tests for `canvas new workspace/plugin/app` and `canvas list`

---

## Auth

The shell supports two auth adapters, selected by `VITE_CANVAS_AUTH`:

| Value | Behaviour |
|---|---|
| `offline` (default) | Auto-authenticates as `dev@canvas.local` — no backend needed |
| `bff-cookie` | Production — calls `/v1/auth/me`, session via HttpOnly cookie |

The browser never holds tokens in production. The Canvas BFF injects them
server-side before forwarding to the API.

---

## Phase 2: Module Federation (remote plugins)

A host (the shell, or any app built on Canvas) loads **remote** plugins at runtime from
URLs — no host rebuild. The host reads a JSON **array of remotes** from
`VITE_CANVAS_PLUGINS` (or `window.__CANVAS_CONFIG__` in prod) and `registerRemote()`s each;
React is shared as a singleton so remotes don't ship their own.

```jsonc
// host .env.local — the "marketplace" list
VITE_CANVAS_PLUGINS=[{"id":"reports","entryPoint":"https://cdn.example.com/reports/remoteEntry.js","name":"Reports","version":"1.0.0","metadata":{"author":"","description":""}}]
```

A plugin builds into a remote via `createPluginConfig()` from `@riai/canvas-federation`
(`pnpm build` → `dist/remoteEntry.js`).

➡️ **Proven end-to-end with a local run-through in [docs/module-federation.md](./docs/module-federation.md).**
