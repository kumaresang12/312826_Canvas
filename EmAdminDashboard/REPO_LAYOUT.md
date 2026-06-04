# Repository layout — `canvas-enterprise-memory`

This folder (`EmAdminDashboard/`) is staging code for a **separate repository** that is not created yet. **Do not move paths inside the Canvas monorepo** until that repo exists.

## Target repository

| Item | Value |
|------|--------|
| Repo name | `canvas-enterprise-memory` |
| Backend path | `riai/canvas-em-backend/` |
| Web path | `riai/canvas-em-web/` |
| CI workflows | `.github/workflows/` at **repo root** (source: `EmAdminDashboard/.github/workflows/`) |

## Monorepo mapping (today)

| Target path | Current path in Canvas monorepo |
|-------------|----------------------------------|
| `riai/canvas-em-backend/` | `EmAdminDashboard/backend/` |
| `riai/canvas-em-web/` | `EmAdminDashboard/web/` (when added) |

## When publishing the new repo

1. Create repo `canvas-enterprise-memory`.
2. Copy contents so backend lives at `riai/canvas-em-backend/` and web at `riai/canvas-em-web/`.
3. Copy `EmAdminDashboard/.github/workflows/*.yml` → `.github/workflows/` at repo root.
4. Run Alembic and app commands from `riai/canvas-em-backend/` (see `backend/README.md`).
5. `Dockerfile` and `docker-compose.yml` live with the backend tree; build from that directory.

CI path filters use `riai/canvas-em-backend/**` and `riai/canvas-em-web/**` — they apply once the split-repo layout is in place.
