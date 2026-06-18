# Riai Ui — Documentation

Riai Ui is a product built on **Canvas** — a plugin-based application shell. The
shell gives you the chrome (header, sidebar, theming, auth, page layouts); **you build
features as plugins**. You rarely touch the app's wiring (`src/App.tsx`, routing) — you
add plugins and they appear automatically.

## Start here

| Guide | What it covers |
|---|---|
| [architecture.md](./architecture.md) | How the app fits together: the shell, plugins, and where your code goes |
| [building-a-plugin.md](./building-a-plugin.md) | The main workflow — scaffold a plugin, add routes/pages, hidden routes, auth |
| [customising-the-shell.md](./customising-the-shell.md) | Branding, page layouts, design tokens, configuration & auth |
| [MIGRATION.md](./MIGRATION.md) | Strangler migration: move each `web/` page into `packages/*` |
| [CLEANUP-CHECKLIST.md](./CLEANUP-CHECKLIST.md) | **Interim shims & bridge code to delete** after migration (auth, MF, legacy package) |

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:5173 (or the next free port)
```

## The `canvas` CLI

This app exposes the Canvas CLI through an npm script, so the commands below work the
same whether Canvas is currently the vendored `canvas/` copy or a published package:

```bash
pnpm canvas new plugin <name> --outdir packages   # scaffold a plugin
pnpm canvas list plugins                           # list installed plugins
pnpm canvas help
```

> **About the `canvas/` folder.** Until `@riai/canvas-*` is published to a registry, a copy
> of the framework is vendored at `canvas/` and the app resolves `@riai/canvas-*` to it (via
> Vite aliases). When the packages are published you delete `canvas/`, drop its entries
> from `pnpm-workspace.yaml`, point `@riai/canvas-*` at real versions, and update the
> `canvas` script to the published bin — nothing in `src/` changes. These docs use
> `pnpm canvas …` precisely so they stay correct across that move.
