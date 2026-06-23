# Enterprise Memory — construct-ui Temporary Bridge

## Status: **Removed** (2026-06-23) · Superseded by: [EnterpriseMemory-Federation-Migration-Spec.md](./EnterpriseMemory-Federation-Migration-Spec.md)

> The MF v1 bridge described in this document has been removed from `construct-ui`.
> Enterprise Memory now loads via `VITE_CANVAS_PLUGINS` and `@module-federation/runtime` (MF v2).
> This file is kept as historical context for what was tried and why it was reverted.

---

## 1. Purpose

`construct-ui` currently stubs out the `canvasEmWeb/EnterpriseMemoryAdminApp` federation import, so the Enterprise Memory dashboard renders nothing. This spec describes the **minimum change** to make it work in `construct-ui` without modifying `web/` or the Enterprise Memory repo at all.

This is a bridge, not an architecture. It keeps the existing MF v1 (`@originjs/vite-plugin-federation`) protocol that `web/` already uses and that the EM app already builds to. It is superseded — and these changes reverted — once the full federation migration spec is complete and EM is loading via `@module-federation/runtime` (MF v2) as a proper `PluginModule`.

---

## 2. Constraints

- **`web/` is frozen.** Zero changes to `web/` or anything it owns. It must continue to deploy and run unchanged on dev/prod.
- **`312826_canvas-enterprise-memory` is frozen.** No changes to the EM repo. It continues building with `@originjs/vite-plugin-federation` (MF v1) as it does today.
- **No new environment variables baked at build time.** The remote URL uses the same-origin path (`/riai/canvas-em-web/assets/remoteEntry.js`) so the same Docker image works on every environment without needing a per-environment rebuild.

---

## 3. How `web/` Does This Today

`web/vite.config.ts` uses `@originjs/vite-plugin-federation` (MF v1) as a **host**:

```ts
federation({
  name: 'reinvent-canvas',
  remotes: {
    canvasEmWeb: {
      external: '/riai/canvas-em-web/assets/remoteEntry.js',  // same-origin default
      externalType: 'url',
      format: 'esm',
      from: 'vite',
    },
  },
  shared: { react: { singleton: true, eager: true }, ... },
})
```

At runtime the browser fetches `remoteEntry.js` from the same host, which is the separately-deployed Enterprise Memory app. `web/src/micro-frontends/registry.ts` then calls `import('canvasEmWeb/EnterpriseMemoryAdminApp')` which resolves through that remote.

`construct-ui` includes `web/` source files via path aliases. When the `registry.ts` code runs in `construct-ui`, the same `import('canvasEmWeb/EnterpriseMemoryAdminApp')` fires — but `construct-ui` has no federation plugin, so `stubFederationRemotes()` intercepts it and returns the null stub.

The fix is to wire up the same MF v1 host config in `construct-ui` so the import resolves to the real remote instead of the stub.

---

## 4. Required Changes — 3 files, all in `construct-ui/`

### 4.1 `construct-ui/package.json` — add devDependency

```json
"@originjs/vite-plugin-federation": "^1.3.6"
```

Same version already used by `web/`. Check `web/package.json` for the pinned version and match it exactly to avoid any MF v1 runtime mismatch.

### 4.2 `construct-ui/vite.config.ts` — replace stub with real federation config

Two changes in this file:

**a) Remove `canvasEmWeb` from the stub list** (or delete `stubFederationRemotes` entirely since it only stubs `canvasEmWeb`):

```ts
// Before:
const FEDERATION_REMOTES = ['canvasEmWeb'];

// After: remove canvasEmWeb — the real federation plugin handles it now.
// If FEDERATION_REMOTES becomes empty, remove the stubFederationRemotes plugin and
// its entry in the plugins array entirely.
```

**b) Add the federation plugin** — configured as a host pointing at the same-origin EM remote:

```ts
import federation from '@originjs/vite-plugin-federation';

// In defineConfig plugins array, BEFORE react():
federation({
  name: 'construct-ui',
  filename: 'remoteEntry.js',   // construct-ui exposes nothing, but MF v1 requires this
  remotes: {
    canvasEmWeb: {
      external: '/riai/canvas-em-web/assets/remoteEntry.js',
      externalType: 'url',
      format: 'esm',
      from: 'vite',
    },
  },
  shared: {
    react:     { singleton: true, requiredVersion: '^18.3.0', eager: true },
    'react-dom': { singleton: true, requiredVersion: '^18.3.0', eager: true },
  },
}),
```

The remote URL `/riai/canvas-em-web/assets/remoteEntry.js` is a same-origin path — the browser resolves it relative to the current host (`dev01.riai-le.accenture.com`). This works on every environment without any env var or rebuild.

**Important — `modulePreload: false` in build config:** `construct-ui/vite.config.ts` already has `build: { modulePreload: false }`. Keep this. MF v1 requires it.

### 4.3 `construct-ui/vite-env.d.ts` (or a new `src/federation.d.ts`) — add type declaration

`web/src/vite-env.d.ts` declares the `canvasEmWeb/EnterpriseMemoryAdminApp` module type so TypeScript doesn't error on the dynamic import. That declaration lives in `web/src/` and won't be picked up by `construct-ui`'s TypeScript project. Add an equivalent to `construct-ui`:

```ts
// construct-ui/src/federation.d.ts  (new file)

declare module 'canvasEmWeb/EnterpriseMemoryAdminApp' {
  import type { ComponentType } from 'react';
  const EnterpriseMemoryAdminApp: ComponentType;
  export default EnterpriseMemoryAdminApp;
}
```

---

## 5. What Does NOT Change

| Thing | Why untouched |
|---|---|
| `web/vite.config.ts` | Frozen — runs entirely separately, builds its own bundle |
| `web/src/micro-frontends/registry.ts` | The same file is imported into construct-ui via path alias — no copy needed |
| `312826_canvas-enterprise-memory` | Still builds with MF v1 / `@originjs/vite-plugin-federation` |
| Enterprise Memory k8s deployment | Still deployed independently at `/riai/canvas-em-web/` |
| construct-ui Docker image size | Federation v1 adds ~10 KB to the host bundle — negligible |

---

## 6. How it Works at Runtime

```
Browser → GET /riai/canvas-web/                  ← construct-ui (nginx)
           index.html loads construct-ui bundle
           
User clicks Enterprise Memory dashboard
           ↓
registry.ts: import('canvasEmWeb/EnterpriseMemoryAdminApp')
           ↓
MF v1 runtime fetches:
Browser → GET /riai/canvas-em-web/assets/remoteEntry.js   ← EM app (nginx, separate deployment)
           ↓
EM module loads, component renders
```

The ingress already routes `/riai/canvas-em-web` to the EM app's k8s Service. No infra changes needed.

---

## 7. Verification

After building and deploying:

1. Navigate to the construct-ui deploy URL
2. Open DevTools → Network tab, filter by `remoteEntry`
3. Click the Enterprise Memory dashboard card
4. Confirm the browser fetches `/riai/canvas-em-web/assets/remoteEntry.js` and gets a **real module** (not the `FederatedStub` null stub)
5. Confirm the Enterprise Memory UI renders
6. Confirm `web/` at its own deploy URL still works independently

Locally, to test end-to-end before deploying:
```bash
# Terminal 1 — serve EM remote
cd 312826_canvas-enterprise-memory/web
pnpm run preview   # serves remoteEntry.js at localhost:5174

# Terminal 2 — run construct-ui dev server
cd 312826_Canvas/construct-ui
VITE_MF_CANVASEMWEB_REMOTE_URL=http://localhost:5174/assets/remoteEntry.js pnpm dev
```

---

## 8. Exit Criteria (when to remove this spec's changes)

This temp bridge is removed — and these exact changes reverted — when ALL of the following are true:

1. Enterprise Memory has been migrated to MF v2 per the [full migration spec](./EnterpriseMemory-Federation-Migration-Spec.md) — i.e. it exports a `PluginModule` and builds with `@riai/canvas-federation`
2. `construct-ui` loads it via `VITE_CANVAS_PLUGINS` / `@module-federation/runtime`
3. The EM dashboard is confirmed working in construct-ui on dev
4. `web/src/micro-frontends/` has been deleted (separate PR per the migration spec's §3 non-goals)

At that point:
- Remove `@originjs/vite-plugin-federation` from `construct-ui/package.json`
- Remove the `federationPlugin` block and its import from `construct-ui/vite.config.ts`
- Remove `build.target: 'esnext'` from `construct-ui/vite.config.ts` — it was added solely because MF v1 generates top-level `await importShared(...)` which requires `esnext`; without the plugin it is no longer needed and Vite's default target can be restored
- Remove `construct-ui/src/federation.d.ts`
- The `stubFederationRemotes` plugin and `FEDERATION_REMOTES` const can be deleted entirely (no longer needed)
