# AMS Dashboard (Canvas MFE)

Phase 2 Module Federation remote for the AMS incident dashboard. Lives in this repo for now; will move to a dedicated repo later (update `packagePath` in `web/src/micro-frontends/registry.ts` and `VITE_CANVAS_PLUGINS` when that happens).

## Local dev

```bash
# Terminal 1 — AMS remote
cd ams-dashboard/ams-dashboard-plugin
pnpm install
pnpm run serve:remote   # http://localhost:5175/remoteEntry.js

# Terminal 2 — construct-ui (add ams-dashboard to VITE_CANVAS_PLUGINS)
cd construct-ui
pnpm dev
```

Chat/MCP/session code is bridged to `web/src` via Vite aliases until the chat framework migration cutover.

## Plugin contract

```bash
cd ams-dashboard/ams-dashboard-plugin
pnpm test
```
