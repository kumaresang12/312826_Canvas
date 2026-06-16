# The Canvas CLI

`@riai/canvas-cli` is the developer CLI for scaffolding workspaces, apps, and plugins.

It runs via `tsx`:

```bash
# from the framework root
tsx packages/cli/src/index.ts <command>

# from inside a generated workspace (the framework is copied to canvas/)
tsx canvas/packages/cli/src/index.ts <command>
```

(When `@riai/canvas-*` is published, this becomes a `canvas` bin — the commands are the same.)

---

## Commands

```
canvas new workspace <name>                  Create a consumer workspace alongside canvas/
canvas new plugin    <name> [--outdir <p>]   Scaffold a plugin package
canvas new app       <name> [--outdir <p>]   Scaffold a standalone shell app (no canvas copy)
canvas list plugins                          List plugins in packages/plugins/
canvas help                                  Show usage
```

---

### `canvas new workspace <name>`

Run from the **framework root**. Creates `../<name>/` as a sibling of `canvas/`: a copy
of the framework, a scaffolded app at the workspace root, and a `pnpm-workspace.yaml`
wiring `canvas/packages/*` + `packages/*`. This is the recommended way to start a
product — see [creating-an-app.md](./creating-an-app.md).

```bash
tsx packages/cli/src/index.ts new workspace ump
cd ../ump && pnpm install && pnpm dev
```

The app is **flattened at the workspace root** (its `package.json` is both the app and
the pnpm workspace root), so `pnpm dev` / `pnpm build` just work.

---

### `canvas new plugin <name> [--outdir <path>]`

Scaffolds a plugin package: `package.json`, `plugin.config.json`, `vite.config.ts`
(Phase 2 Module Federation factory), a `RouteManifest` with a `navLabel`, and a
`React.lazy` page. In a consumer workspace, target `packages/`:

```bash
tsx canvas/packages/cli/src/index.ts new plugin my-feature --outdir packages
pnpm install
```

Consumer apps **auto-discover** the plugin (no registration edits). The default
`@riai/canvas-<name>` package scope is just a default — rename it for your product if you
like.

---

### `canvas new app <name> [--outdir <path>]`

Scaffolds a standalone Canvas shell app **without** copying the framework — for use
inside an existing workspace, or a quick experiment. Inside the framework monorepo it
gets `workspace:*` deps; elsewhere it gets semver ranges.

```bash
tsx packages/cli/src/index.ts new app my-dashboard --outdir apps/
```

---

### `canvas list plugins`

Lists the plugins found in `packages/plugins/` (id, name, version) by reading each
`plugin.config.json`. Run from a directory that has a `packages/plugins/`.

---

## What gets generated (app scaffold)

`canvas new workspace` / `canvas new app` produce:

- `src/App.tsx` — `ThemeProvider` → `CanvasProvider` (with `branding`) → `BrowserRouter` → `AppRoutes` (built-in RIAI shell; + dev-only `DevPanel`)
- `src/plugins/index.ts` — auto-discovery via `import.meta.glob('../../packages/*/src/index.tsx')`
- `public/` — the shell's default assets (Inter/Graphik fonts + logo/hero/gradient images), copied so a fresh app renders correctly (workspace flow)
- `src/vite-env.d.ts`, `scripts/bundle-stats.mjs`
- `vite.config.ts` — `@riai/canvas-*` aliases, `manifest: true`, `modulePreload: false`, and a `bundleBuckets` plugin for the DevPanel's `app` drill-down

> New apps use the **built-in shell** by default. To use your own chrome, add a
> component that renders `<Outlet />` and pass it: `<AppRoutes layout={MyChrome} />`.

See [creating-an-app.md](./creating-an-app.md) for the full workflow and
[shell-services.md](./shell-services.md) for the runtime APIs.
