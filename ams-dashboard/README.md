# AMS Dashboard (Canvas MF v2 remote)

Interim AMS plugin in `312826_Canvas` until it moves to its own repo (~days).
Full bridge/cleanup spec: [docs/specs/AmsDashboard-Federation-Migration-Spec.md](../docs/specs/AmsDashboard-Federation-Migration-Spec.md)
(same MF v2 pattern as [Enterprise Memory](../docs/specs/EnterpriseMemory-Federation-Migration-Spec.md)).

## Local dev

```bash
# 0. Once per machine — federation factory dist (EM spec prerequisite)
cd riai-framework/packages/federation && pnpm run build

# 1. AMS remote
cd ams-dashboard/ams-dashboard-plugin && pnpm run serve:remote   # :5175

# 2. construct-ui
cd construct-ui && pnpm dev   # :3000
```

**construct-ui `.env.local`** (same as EM):

```env
VITE_API_PROXY_TARGET=https://dev01.../riai/canvas-backend
VITE_DEV_SESSION_COOKIE=canvas_bff_session=<value>
VITE_CANVAS_PLUGINS=[...,{"id":"ams-dashboard","entryPoint":"/riai/ams-dashboard/remoteEntry.js",...}]
```

Test via construct-ui (`/home/ams-incidents` or AMS Canvas tab) — not bare `:5175`.

## Plugin contract

```bash
cd ams-dashboard/ams-dashboard-plugin && pnpm test
```

## Packages (same as EM repo)

| Package | Role |
|---|---|
| `@riai/canvas-contracts` | `dependencies` — `PluginModule`, types |
| `@riai/canvas-federation` | `devDependencies` — `createPluginConfig(id, entry)` |

In the **AMS own repo**, `vite.config.ts` imports `@riai/canvas-federation` directly (see EM spec §6.3).
While nested in this monorepo, `vite.config.ts` resolves the built `dist/index.js` until `file:` link includes `dist/`.
