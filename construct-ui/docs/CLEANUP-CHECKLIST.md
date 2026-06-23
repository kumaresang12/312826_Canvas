# Cleanup checklist — legacy bridge & Module Federation

**Purpose:** Track **interim / temporary** code added while `web/` is hosted inside
`construct-ui` and remote plugins are loaded via Module Federation (`VITE_CANVAS_PLUGINS`).
Use this when removing bridge code after pages move into `construct-ui/packages/*` or when
deleting `web/`.

**Related docs:**

- [MIGRATION.md](./MIGRATION.md) — page-by-page strangler migration
- [packages/legacy/README.md](../packages/legacy/README.md) — legacy bridge overview
- [Enterprise Memory Federation Migration Spec](../../docs/specs/EnterpriseMemory-Federation-Migration-Spec.md) — example remote plugin migration (reference only)

**Legend:**

| Tag | Meaning |
|-----|---------|
| **INTERIM** | Delete once condition in “Remove when” is met |
| **KEEP** | Permanent — not cleanup |
| **MF-SHIM** | Module Federation bridge only — remove when gallery/tabs use `usePlugins()` natively |

---

## 1. Overview — what is temporary vs permanent

### Permanent (do **not** delete as part of “bridge cleanup”)

| Area | Location | Notes |
|------|----------|--------|
| Typed event bus | `riai-framework/packages/shell-contracts/src/events.ts` | Framework feature |
| `AuthProvider` `useOn('auth:required')` | `riai-framework/.../AuthProvider.tsx` | Framework feature |
| `registerConfiguredRemotePlugins()` | `riai-framework/.../PluginInitializer.ts` | Host API for `VITE_CANVAS_PLUGINS` |
| `@riai/contracts` package | `construct-ui/packages/contracts/` | Product event augmentations only — no legacy MF helpers |
| Remote `plugin.ts` + `createPluginConfig` | Each remote plugin repo | Standard MF v2 entry — **keep per plugin** |
| Plugin conformance tests | Each remote `tests/plugin-contract.test.ts` | **keep per plugin** |

### Interim (this checklist)

Everything in §3–§5 exists because **`web/` is still the source of truth** and is aliased
into `construct-ui` without forking. When migration finishes, delete in the order below.

---

## 2. Recommended cleanup order

```text
Step A — Remote plugins stable in construct-ui (gallery + remote)
  → Remote repo MF v1 dead code (per-plugin; see plugin's own spec)
  → construct-ui MF shims (§3.2)
  → web/ micro-frontend wiring (§4)

Step B — Page migration (per MIGRATION.md)
  → Remove migrated routes from web/
  → Drop auth shims when no web auth callers remain (§3.1)

Step C — Full cutover
  → Delete packages/legacy + all web aliases (§3.3, §3.4)
  → Delete web/ from monorepo (§4 final)
```

---

## 3. `construct-ui` — interim code to remove

### 3.1 Auth shims — **INTERIM**

**Remove when:** No code under `web/src` imports `@/auth/hooks/useAuth`, `@/auth/context/AuthProvider`, or `@/auth/components/ProtectedRoute` (auth fully owned by shell / migrated plugins).

| File / config | Role |
|---------------|------|
| `packages/legacy/src/shims/auth/useAuth.ts` | Maps web `useAuth` shape → shell auth |
| `packages/legacy/src/shims/auth/AuthProvider.tsx` | Legacy AuthContext backed by shell |
| `packages/legacy/src/shims/auth/ProtectedRoute.tsx` | Route guard using shim auth |
| `packages/legacy/src/shims/auth/ProtectedRoute.test.tsx` | Tests for shim |
| `vite.config.ts` → `legacyAuthShim()` | Redirects web auth imports to shims |

**Also review:**

| File | Role | Remove when |
|------|------|-------------|
| `src/components/CanvasAuthBridge.tsx` | Listens for legacy `canvas-auth-required` string | All API clients use `emitCanvasEvent('auth:required')` and legacy `web` bridge is gone |

---

### 3.2 Module Federation shims — **INTERIM (MF-SHIM)**

**Remove when:** Dashboard gallery & Canvas tabs load remotes without redirecting `MicroFrontendHost` (e.g. gallery calls `usePlugins()` directly, or remotes are native `construct-ui/packages/*` plugins).

| File / config | Role |
|---------------|------|
| `packages/legacy/src/shims/micro-frontends/MicroFrontendHost.tsx` | Replaces web MF host; renders remote via `usePlugins()` + `getPluginEmbedComponent()` |
| `packages/legacy/src/remotePlugins.ts` | `LEGACY_MICRO_FRONTEND_PLUGIN_IDS`, `getPluginEmbedComponent()` — legacy id mapping |
| `vite.config.ts` → `legacyMicroFrontendShim()` | Vite redirect: `web/.../MicroFrontendHost` → shim |
| `vite.config.ts` → `stubFederationRemotes()` | Stubs MF v1 `import('remoteName/...')` so web bundle compiles |

**After removal:**

- Gallery / tabs should use shell plugin registry or first-class plugins under `construct-ui/packages/<feature>/`.
- Delete `stubFederationRemotes` only after **`web/src/micro-frontends/registry.ts`** no longer references MF v1 remote names (§4).

---

### 3.3 Legacy bridge package — **INTERIM (largest piece)**

**Remove when:** Every user-facing page lives in `construct-ui/packages/*` and `web/` is deleted.

| File / directory | Role |
|------------------|------|
| `packages/legacy/` (entire package) | Catch-all `*` plugin hosting whole `web` app |
| `packages/legacy/src/LegacyApp.tsx` | Old provider tree + styles |
| `packages/legacy/src/LegacyRoutes.tsx` | Re-hosts `web/src/router/routes` via `useRoutes` |
| `packages/legacy/src/index.tsx` | Registers `legacy-web` plugin |
| `packages/legacy/plugin.config.json` | Plugin metadata |
| `src/plugins/index.ts` | Auto-discovers `packages/legacy` |

---

### 3.4 Vite / build aliases to `../web` — **INTERIM**

**Remove when:** `packages/legacy` deleted and no `@/` or `@reinvention-ai/canvas-core` aliases point at `web/`.

| File | What to remove |
|------|----------------|
| `vite.config.ts` | `resolve.alias['@']`, `@reinvention-ai/canvas-core`, `@reinvention-ai/canvas-core/styles`; `server.fs.allow` for repo root if only needed for web |
| `tsconfig.json` | Paths to `../web/library`, `@/*` → web |
| `tailwind.config.js` | Content paths scanning `../web` |
| `scripts/sync-public-assets.mjs` | Copy from `web/public` |
| `Dockerfile` | `COPY web/...` layers for legacy aliases |
| Root `pnpm-workspace.yaml` | `"web"`, `"web/library"` entries (when web repo path gone) |

---

### 3.5 Env / config references — **INTERIM**

| File | Item |
|------|------|
| `.env.example` | `VITE_CANVAS_DISABLED_PLUGINS=legacy-web`, “Legacy web feature flags” section |
| `docs/MIGRATION.md` | Update tracker when items complete |

---

## 4. `312826_Canvas/web/` — interim micro-frontend wiring

**Remove when:** All remotes load via `VITE_CANVAS_PLUGINS` from construct-ui; standalone `web` app is retired.

### 4.1 Micro-frontend module (delete entire folder)

| File | Role |
|------|------|
| `web/src/micro-frontends/registry.ts` | Remote registry, gallery items, `MICRO_FRONTEND_LOADERS`, tab listeners |
| `web/src/micro-frontends/MicroFrontendHost.tsx` | Old MF v1 host |

### 4.2 Call sites — update or delete references

| File | What references MF |
|------|-------------------|
| `web/src/components/dashboard/DashboardGallery.tsx` | `getMicroFrontendGalleryItems()`, open events |
| `web/src/components/Canvas.tsx` | `MicroFrontendHost`, `registerMicroFrontendTabListeners`, `microFrontendId` |
| `web/src/components/canvas/CanvasEmbeddedTabContent.tsx` | `MicroFrontendHost` |
| `web/src/components/canvas/CanvasView.tsx` | Passes `activeMicroFrontendId` |
| `web/src/components/canvas/hooks/useCanvasDocTabs.ts` | Tab listeners, `microFrontendId` on tabs |
| `web/src/components/canvas/types.ts` | `microFrontendId?: MicroFrontendId` |
| `web/src/components/canvas/CanvasDocTabBar.tsx` | Tab UI for MF tabs |
| `web/src/router/routes.tsx` | Remote page lazy imports via `MicroFrontendHost` |
| `web/src/vite-env.d.ts` | `declare module 'remoteName/ExposedModule'` for MF v1 |

**Replacement options (pick one per product decision):**

1. **Gallery uses `usePlugins()`** — cards read from shell plugin registry; no `web` registry.
2. **Remote becomes `construct-ui/packages/<feature>/`** — gallery imports from plugin package.
3. **Gallery moves to migrated Canvas plugin** — wired to plugin registry in construct-ui.

### 4.3 Vite / scripts — MF v1 remote config

| File | What to remove |
|------|----------------|
| `web/vite.config.ts` | MF v1 `remotes` entries, dev proxy paths for remote previews |
| `web/scripts/start-remotes.mjs` | Starts remote previews for old MF v1 dev loop |

### 4.4 Auth bridge in web (legacy event)

| File | Remove when |
|------|-------------|
| `web/src/auth/components/CanvasAuthBridge.tsx` | Superseded by shell `AuthProvider` + `emitCanvasEvent('auth:required')` everywhere |

---

## 5. Remote plugin repositories (per-plugin cleanup)

Each remote plugin in its own repo (or folder) may carry **MF v1 leftovers** from before
`createPluginConfig()` + `plugin.ts`. Clean up **per plugin** after construct-ui gallery path
is verified — do not fold plugin-specific steps into this checklist.

**Typical pattern (see your plugin's migration spec for details):**

| Remove | Keep |
|--------|------|
| MF v1 expose + self-mount workaround (`createRoot` entry) | `src/plugin.ts` (`PluginModule` default export) |
| `canvasEmWeb/...` style imports | `createPluginConfig('<plugin-id>', './src/plugin.ts')` |
| Duplicate app wrapper only used for MF v1 | `plugin.config.json`, conformance test, `remoteEntry.js` build |

---

## 6. Verification before each cleanup step

### Step A — Remote plugins work without shims

- [ ] Remote builds: `pnpm run build` in plugin package
- [ ] Preview serves `remoteEntry.js` on configured port
- [ ] `VITE_CANVAS_PLUGINS` set in construct-ui `.env.local`
- [ ] construct-ui: gallery tile → remote renders in tab
- [ ] 401 from remote API triggers logout via `canvas:auth:required`

### Step B — Auth shims removed

- [ ] Grep `web/src` for `@/auth/` — zero imports (or only deleted files)
- [ ] Remove `legacyAuthShim` from vite; `pnpm dev` still works

### Step C — Legacy bridge removed

- [ ] All pages in [MIGRATION.md](./MIGRATION.md) inventory marked migrated
- [ ] Delete `packages/legacy`, web aliases, `web/` from workspace
- [ ] construct-ui `pnpm build` + smoke test pass

---

## 7. Quick grep commands

Run from repo root `312826_Canvas`:

```bash
# construct-ui shims & stubs
rg "legacyAuthShim|legacyMicroFrontendShim|stubFederationRemotes|shims/" construct-ui/

# web micro-frontend wiring
rg "MicroFrontendHost|micro-frontends|microFrontendId" web/src/

# legacy auth event string
rg "canvas-auth-required" construct-ui/ web/
```

---

## 8. Summary table

| Location | Interim? | Delete when |
|----------|----------|-------------|
| `construct-ui/packages/legacy/` | Yes | Full web migration complete |
| `construct-ui/.../shims/auth/` | Yes | No web auth imports remain |
| `construct-ui/.../shims/micro-frontends/` | Yes | Gallery uses plugin registry natively |
| `packages/legacy/src/remotePlugins.ts` | Yes | No legacy MF id mapping needed |
| `construct-ui/vite.config.ts` stubs/shims | Yes | Same as above |
| `construct-ui/CanvasAuthBridge.tsx` | Yes | No `canvas-auth-required` listeners needed |
| `web/src/micro-frontends/` | Yes | Remotes + gallery migrated |
| `web/vite.config.ts` MF v1 remotes | Yes | Standalone web retired or updated |
| Remote `plugin.ts` + MF vite config | **No** | Keep (per plugin) |
| riai-framework events + `registerConfiguredRemotePlugins` | **No** | Keep |

---

*Last updated: 2026-06-22 — Module Federation–focused; plugin-specific steps live in each plugin's migration spec.*
