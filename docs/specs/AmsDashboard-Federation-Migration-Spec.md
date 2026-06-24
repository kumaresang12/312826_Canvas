<!--
Description: Temporary AMS dashboard MF v2 integration in 312826_Canvas until the plugin moves to its own repo. Aligns with EnterpriseMemory-Federation-Migration-Spec.md (Billy).
-->

# AMS Dashboard → Canvas Federation Migration (Temporary)

## Status: **Temporary bridge · in progress** · Target: dedicated AMS repo (~days)

> **This is interim wiring only.** The `ams-dashboard/` folder, `web/` micro-frontend hooks,
> and construct-ui legacy shims documented here must be **removed or relocated** once AMS
> ships as an independent MF v2 remote (same end state as Enterprise Memory in
> [EnterpriseMemory-Federation-Migration-Spec.md](./EnterpriseMemory-Federation-Migration-Spec.md)).

---

## 1. Purpose

Load the AMS incident dashboard into `construct-ui` via **`VITE_CANVAS_PLUGINS`** and
`@module-federation/runtime` (MF v2), matching Billy's plugin contract:

- Remote exposes `./plugin` → default `PluginModule`
- Host loads via same-origin `entryPoint` (proxied in dev)
- Legacy `web/` gallery / Canvas tabs resolve through `MicroFrontendHost` + plugin registry

While AMS code still lives in this repo, it **aliases `web/src`** for chat/session/MCP deps.
That bridge goes away when AMS is self-contained in its own repo.

---

## 2. Constraints (same as EM migration)

| Constraint | AMS today |
|---|---|
| Target protocol | MF v2 (`@module-federation/vite` + `@module-federation/runtime`) |
| Host config | `VITE_CANVAS_PLUGINS` JSON — no shell code changes per plugin |
| Dev proxy path | `/riai/ams-dashboard/` → remote preview `:5175` |
| Remote `base` | `/riai/ams-dashboard/` (chunks must not load from `/assets/`) |
| Auth | Cookie session (`credentials: 'include'`, `/v1/auth/me`) — same as EM; `src/shims/useAuth.ts` replaces removed `web/src/auth/hooks/useAuth` in the AMS build |
| `web/` | MF registry + Canvas tab wiring until AMS confirmed; then delete like EM §10 |
| Framework | **No AMS-specific changes** — `createPluginConfig(pluginId, entry)` shares React only |

---

## 3. Packages (identical to EM repo)

AMS `package.json` matches Billy's EM spec (§6.3):

```json
{
  "dependencies": {
    "@riai/canvas-contracts": "file:../../312826_Canvas/riai-framework/packages/shell-contracts"
  },
  "devDependencies": {
    "@riai/canvas-federation": "file:../../312826_Canvas/riai-framework/packages/federation"
  }
}
```

**In the AMS own repo** (and EM repo today), `vite.config.ts` uses:

```ts
import { createPluginConfig } from '@riai/canvas-federation';
export default mergeConfig(createPluginConfig('ams-dashboard', './src/plugin.ts'), { ... });
```

**While AMS lives inside `312826_Canvas`**, `vite.config.ts` may import
`../../riai-framework/packages/federation/dist/index.js` because pnpm `file:` links here
sometimes omit `dist/` until federation is built. That is a **monorepo dev quirk**, not a
different protocol. After `pnpm run build` in `riai-framework/packages/federation`, the
`@riai/canvas-federation` package name works the same as EM.

Do **not** add `@riai/canvas-contracts` to MF `shared` in `createPluginConfig` or `PluginRegistry` — Billy's spec shares **React only**.

---

## 4. Files to remove when AMS moves out

### 4.1 Delete entire folder

| Path | Action |
|---|---|
| `ams-dashboard/` | Delete from `312826_Canvas` (plugin lives in new repo) |

### 4.2 `construct-ui/`

| Path | What to remove |
|---|---|
| `vite.config.ts` | `'amsDashboard'` from `FEDERATION_REMOTES`; `/riai/ams-dashboard` dev proxy |
| `packages/legacy/src/remotePlugins.ts` | `'ams-dashboard'` in `LEGACY_MICRO_FRONTEND_PLUGIN_IDS` |
| `packages/legacy/src/shims/micro-frontends/MicroFrontendHost.tsx` | `AmsDashboardPage` export |
| `.env.local` / deployment | `ams-dashboard` in `VITE_CANVAS_PLUGINS` |

### 4.3 `web/` (after AMS confirmed — mirror EM cleanup)

| Path | What to remove |
|---|---|
| `src/micro-frontends/registry.ts` | `ams-dashboard` app config + loader |
| `src/micro-frontends/MicroFrontendHost.tsx` | `AmsDashboardPage` export |
| `src/router/routes.tsx` | `/home/ams-incidents` route |
| `src/components/Canvas.tsx` | `microFrontendId: "ams-dashboard"` tab logic |
| `src/components/dashboard/DashboardGallery.tsx` | AMS gallery entry (registry-driven today) |

### 4.4 `.gitignore`

| Path | Notes |
|---|---|
| `web/src/**/*.d.ts` | Drop when AMS build no longer emits into `web/src` |

### 4.5 AMS remote bridge (delete with `ams-dashboard/`)

| Path | Role |
|---|---|
| `src/shims/useAuth.ts` | Cookie auth shim for removed `web/src/auth/hooks/useAuth` |
| `vite.config.ts` `legacyWebBridgeShim()` | Redirects `useAuth`, `router/routes` → `paths.ts`, inline `ProtectedRoute` passthrough |

---

## 5. Local dev

```bash
cd riai-framework/packages/federation && pnpm run build   # once, or after federation changes

cd ams-dashboard/ams-dashboard-plugin && pnpm run serve:remote   # :5175

cd construct-ui && pnpm dev   # :3000
```

**.env.local** (construct-ui):

```env
VITE_API_PROXY_TARGET=https://dev01.../riai/canvas-backend
VITE_DEV_SESSION_COOKIE=canvas_bff_session=<value>
VITE_CANVAS_PLUGINS=[
  {"id":"enterprise-memory-admin","entryPoint":"/riai/canvas-em-web/remoteEntry.js",...},
  {"id":"ams-dashboard","entryPoint":"/riai/ams-dashboard/remoteEntry.js",...}
]
```

Test: `/home/ams-incidents` or AMS tab on playground — **not** bare `:5175`.

---

## 6. Troubleshooting

### “Plugin error — legacy-web plugin encountered an unexpected error”

**This is NOT because AMS is in the same repo.** MF v2 does not care whether the remote
source lives in-repo or in `312826_canvas-enterprise-memory` — only that `remoteEntry.js`
is reachable at the proxied `entryPoint`.

That message is the shell **`GuestErrorBoundary`** around the **`legacy-web`** plugin (the
entire old `web` app hosted in construct-ui). Any **uncaught React error** inside legacy
routes — often when an AMS/EM remote **component throws during render** — bubbles up and
looks like “legacy-web failed”, even though the root cause is a remote.

**Checklist:**

1. **Remotes running** — `pnpm run serve:remote` for AMS (`:5175`) and EM (`:5174`) if both are in `VITE_CANVAS_PLUGINS`.
2. **Proxy returns 200** — open `http://localhost:3000/riai/ams-dashboard/remoteEntry.js` in the browser.
3. **Rebuild AMS after changes** — restart `serve:remote` (build is not hot-reloaded).
4. **Browser console** — look for the **first** red error (chunk 404, runtime exception, etc.).
5. **Plugin registry** — console should show `[PluginRegistry] ✓ Static plugin registered: ams-dashboard` or a load error with details.
6. **Session cookie** — set `VITE_DEV_SESSION_COOKIE` and restart construct-ui; APIs use `credentials: 'include'`.

After the latest shim update, AMS/EM render errors are caught by **`RemoteErrorBoundary`**
inside `construct-ui/packages/legacy/.../MicroFrontendHost.tsx` and show **“Unable to load
AMS Incident management”** instead of crashing all of legacy-web.

### AMS loads but remediation chat does not hydrate

Canvas (`web` bundle) and the AMS MF remote each have their **own JS heap**. Zustand stores
do not cross MF boundaries unless explicitly shared (we intentionally do **not** share
`@riai/canvas-contracts` per Billy's spec). Remediation bootstrap may need URL/query params
or DOM events until AMS is self-contained — track as follow-up.

---

## 7. References

- [EnterpriseMemory-Federation-Migration-Spec.md](./EnterpriseMemory-Federation-Migration-Spec.md) — authoritative MF v2 pattern (Billy)
- [EnterpriseMemory-ConstructUI-TempBridge-Spec.md](./EnterpriseMemory-ConstructUI-TempBridge-Spec.md) — historical MF v1 bridge (removed)
- [ams-dashboard/README.md](../ams-dashboard/README.md) — quick dev commands

---

## 8. Cleanup checklist

- [ ] AMS plugin builds from **new repo** with no `web/src` aliases
- [ ] `VITE_CANVAS_PLUGINS` points at deployed AMS `remoteEntry.js`
- [ ] Remove `ams-dashboard/` from `312826_Canvas`
- [ ] Remove construct-ui AMS proxy + stub + legacy shims (§4.2)
- [ ] Remove `web/` AMS wiring (§4.3)
- [ ] Confirm EM + AMS load via MF v2 only

---

## 9. Touched files (this bridge)

| Area | Files |
|---|---|
| Spec + README | this file, `ams-dashboard/README.md` |
| AMS remote | `ams-dashboard/ams-dashboard-plugin/` (`vite.config.ts`, `plugin.ts`, `src/shims/useAuth.ts`, pages, hooks) |
| construct-ui | `vite.config.ts`, `packages/legacy/src/remotePlugins.ts`, `.../MicroFrontendHost.tsx` |
| web | `src/micro-frontends/registry.ts`, `MicroFrontendHost.tsx`, `router/routes.tsx`, `Canvas.tsx` |
| gitignore | `.gitignore` (`web/src/**/*.d.ts`) |

No AMS-specific edits in `riai-framework` — same baseline as `feat/RIAI-0000-em-mf-v2-integration`.
