# web/ — Legacy Source (not a standalone app)

> **This folder is source code only.** It no longer builds or deploys as a
> standalone application. The deployment target is now [`construct-ui`](../construct-ui).

## What this is

`web/` contains the original RIAI Canvas React source. It is consumed as a
legacy guest plugin by `construct-ui`, which wraps it in the `@riai/canvas-*`
framework shell.

`construct-ui`'s vite config aliases the old `web/src/auth/*` imports to the
framework shims in `construct-ui/packages/legacy/src/shims/auth/`, so `web/src`
itself is left untouched.

## What's been removed

As part of the rearchitecture, the following deployment artefacts were removed
from this folder — they now live in `construct-ui/`:

- `Dockerfile` → `construct-ui/Dockerfile`
- `k8s/` → `construct-ui/k8s/`
- `deploy/` → `construct-ui/deploy/`
- `nginx.conf` → `construct-ui/` (handled by its own container config)
- `index.html` → `construct-ui/index.html`
- CI workflow `build-canvas-web.yml` → `.old` (replaced by `build-construct-ui.yml`)

## What still works

| Command | Status |
|---|---|
| `pnpm typecheck` | ✅ Works |
| `pnpm test` | ✅ Works |
| `pnpm lint` | ✅ Works |
| `pnpm build` | ❌ Removed — build via `construct-ui` instead |
| `pnpm dev` | ❌ Removed — dev via `construct-ui` instead |

## To run / build

```bash
# From construct-ui/ — this is the correct build target
cd construct-ui
pnpm build      # production build
pnpm dev        # dev server (wraps web/ source via legacy-auth-shim)
```

## Migration status

Pages and components are being migrated from `web/src` into proper
`@riai/canvas-*`-shaped plugins in `construct-ui/packages/`. See
[construct-ui/docs/MIGRATION.md](../construct-ui/docs/MIGRATION.md) for the
current state.
