# RIAI Canvas — Documentation

RIAI Canvas is a **Shell + Guest** monorepo. The shell is the host application — it owns authentication, navigation, and the plugin lifecycle. Guests are independent packages (plugins) that contribute pages, components, and their own design language without ever touching shell code.

---

## Quick Start

```bash
# Install dependencies
pnpm install

# Run the shell in development mode
pnpm dev

# Run all tests
pnpm test

# Typecheck all packages
pnpm typecheck
```

The dev server starts at **http://localhost:5173**. No backend is required — the shell auto-authenticates as `dev@riai.local` in local dev mode.

---

## Monorepo Structure

```
riai-canvas/
├── packages/
│   ├── shell-contracts/          @riai/canvas-contracts    — shared types + hooks (the seam)
│   ├── ui/                       @riai/canvas-ui           — components, ThemeProvider, toasts, tokens
│   ├── shell/                    @riai/canvas-shell        — host app: routing, auth, CanvasProvider
│   ├── federation/              @riai/canvas-federation  — createPluginConfig() (Phase 2 / MF)
│   ├── create-app/               @riai/canvas-create-app   — app scaffolder (buildAppFiles)
│   ├── cli/                      @riai/canvas-cli          — dev CLI: canvas new workspace|plugin|app
│   └── plugins/
│       ├── hello-world-plugin/   @riai/canvas-example-plugin — skeleton guest plugin
│       └── kitchen-sink-plugin/  @riai/canvas-kitchen-sink   — every-feature showcase
├── tests/
│   ├── architecture/             — dependency-law + plugin-contract static analysis
│   ├── bundle/                   — code-split boundary enforcement
│   ├── cli/                      — scaffold/CLI integration tests
│   ├── e2e/                      — opt-in full generate→install→build (pnpm test:e2e)
│   └── shell/                    — unit tests (services, auth adapters)
├── docs/                         — you are here
├── pnpm-workspace.yaml
└── vitest.config.ts
```

---

## Documentation Index

**Building a product on Canvas** (start here):

| Document | What it covers |
|---|---|
| [consuming-packages.md](./consuming-packages.md) | Install `@riai/canvas-*` from CodeArtifact — prerequisites, SSO setup, daily auth, CI wiring, troubleshooting |
| [creating-an-app.md](./creating-an-app.md) | Create a workspace/app, project layout, run setup before load, add plugins, build & deploy, migrate off the local copy |
| [cli.md](./cli.md) | The `canvas` CLI — `new workspace` / `new plugin` / `new app` / `list plugins` |
| [shell-services.md](./shell-services.md) | Host APIs: `CanvasProvider` (init/splash/flags), `useToast`, `useFeatureFlag`, the default 404 + error boundary, DevPanel |
| [building-a-plugin.md](./building-a-plugin.md) | Scaffolding & anatomy of a guest plugin |
| [module-federation.md](./module-federation.md) | Phase 2 — load remote plugins at runtime from URLs (the "marketplace"), incl. a local run-through |
| [design-language.md](./design-language.md) | Token scoping, component overrides, visual isolation |
| [auth.md](./auth.md) | BFF cookie model, auth adapters, using `useAuth()` |
| [configuration.md](./configuration.md) | `VITE_CANVAS_*` env vars, feature flags, runtime config, deployment |
| [ai-instructions.md](./ai-instructions.md) | AI assistant guardrails (Copilot/Claude/Cursor): the instruction files, how new apps get them, and how we keep them from going stale |

**Understanding / extending the framework:**

| Document | What it covers |
|---|---|
| [architecture.md](./architecture.md) | Layered design, package map, the dependency law, bundle/DevPanel |
| [packages/shell-contracts.md](./packages/shell-contracts.md) | The contract types + hooks every plugin depends on |
| [packages/ui.md](./packages/ui.md) | Component library, ThemeProvider, toasts, override registry |
| [packages/shell.md](./packages/shell.md) | Host app internals — auth, routing, plugin lifecycle, barrel exports |
| [testing.md](./testing.md) | Test suite structure, running tests, writing plugin tests |

---

## The Core Idea in Three Lines

1. **Plugins register themselves** — a plugin exports a `PluginModule` with a `routeManifest`. The shell reads it and automatically adds the plugin's pages to the router and sidebar. No shell code changes needed.
2. **Plugins can reskin the UI** — via `componentOverrides` (replace a shared component globally) and `themeTokens` (override CSS variables scoped to the plugin's pages).
3. **Plugins never import from `@riai/canvas-shell`** — they only consume `@riai/canvas-ui` and `@riai/canvas-contracts`. This boundary is enforced by architecture tests.

Start with [building-a-plugin.md](./building-a-plugin.md) if you want to ship something. Start with [architecture.md](./architecture.md) if you want to understand the full system.
