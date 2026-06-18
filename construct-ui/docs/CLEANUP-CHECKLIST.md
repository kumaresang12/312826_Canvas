# Cleanup checklist — legacy bridge, shims & Enterprise Memory migration

**Purpose:** Track **interim / temporary** code added while `web/` is hosted inside
`construct-ui` and Enterprise Memory (EM) moves from MF v1 (`canvasEmWeb`) to MF v2
(`enterprise-memory-admin/plugin`). Use this when removing bridge code after pages move
into `construct-ui/packages/*` or when deleting `web/`.

**Related docs:**

- [MIGRATION.md](./MIGRATION.md) — page-by-page strangler migration
- [packages/legacy/README.md](../packages/legacy/README.md) — legacy bridge overview
- [Enterprise Memory Federation Migration Spec](../../docs/specs/EnterpriseMemory-Federation-Migration-Spec.md) — EM MF v2 contract

**Legend:**

| Tag | Meaning |
|-----|---------|
| **INTERIM** | Delete once condition in “Remove when” is met |
| **KEEP** | Permanent — not cleanup |
| **EM-ONLY** | Can remove after EM gallery path is stable (before full `web/` deletion) |

---

## 1. Overview — what is temporary vs permanent

### Permanent (do **not** delete as part of “bridge cleanup”)

| Area | Location | Notes |
|------|----------|--------|
| Typed event bus | `riai-framework/packages/shell-contracts/src/events.ts` | Framework feature |
| `AuthProvider` `useOn('auth:required')` | `riai-framework/.../AuthProvider.tsx` | Framework feature |
| `registerConfiguredRemotePlugins()` | `riai-framework/.../PluginInitializer.ts` | Host API for `VITE_CANVAS_PLUGINS` |
| `@riai/contracts` package | `construct-ui/packages/contracts/` | Product contracts (may drop `remotePlugins.ts` later — see §3.2) |
| EM MF v2 entry | `312826_canvas-enterprise-memory/web/src/plugin.ts` | Remote `PluginModule` — **keep** |
| EM `createPluginConfig` vite setup | `312826_canvas-enterprise-memory/web/vite.config.ts` | **keep** |
| EM `emitCanvasEvent('auth:required')` | `312826_canvas-enterprise-memory/web/src/api/client.ts` | **keep** |
| EM conformance test | `312826_canvas-enterprise-memory/web/tests/plugin-contract.test.ts` | **keep** |

### Interim (this checklist)

Everything in §3–§6 exists because **`web/` is still the source of truth** and is aliased
into `construct-ui` without forking. When migration finishes, delete in the order below.

---

## 2. Recommended cleanup order

```text
Phase A — EM stable in construct-ui (gallery + remote)
  → EM repo dead code (§6)
  → construct-ui MF shims (§3.2)
  → web/ micro-frontend wiring (§5)

Phase B — Page migration (per MIGRATION.md)
  → Remove migrated routes from web/
  → Drop auth shims when no web auth callers remain (§3.1)

Phase C — Full cutover
  → Delete packages/legacy + all web aliases (§3.3, §4)
  → Delete web/ from monorepo (§5 final)
  → Trim @riai/contracts legacy helpers (§3.2)
```

---

## 3. `construct-ui` (312826_Canvas) — interim code to remove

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

### 3.2 Enterprise Memory / micro-frontend shims — **INTERIM (EM-ONLY)**

**Remove when:** Dashboard gallery & Canvas tabs load EM without redirecting `MicroFrontendHost` (e.g. gallery calls `usePlugins()` directly, or EM is a native `construct-ui/packages/*` plugin).

| File / config | Role |
|---------------|------|
| `packages/legacy/src/shims/micro-frontends/MicroFrontendHost.tsx` | Replaces web MF host; renders remote via `usePlugins()` + `getPluginEmbedComponent()` |
| `vite.config.ts` → `legacyMicroFrontendShim()` | Vite redirect: `web/.../MicroFrontendHost` → shim |
| `vite.config.ts` → `stubFederationRemotes()` | Stubs `import('canvasEmWeb/...')` so web bundle compiles |
| `packages/contracts/src/remotePlugins.ts` | `LEGACY_MICRO_FRONTEND_PLUGIN_IDS`, `getPluginEmbedComponent()` |
| `packages/contracts/src/index.ts` | Re-exports above |

**After removal:**

- Gallery / tabs should use shell plugin registry or a first-class plugin under `construct-ui/packages/enterprise-memory/` (or navigate to a plugin route).
- Delete `stubFederationRemotes` only after **`web/src/micro-frontends/registry.ts`** no longer references `canvasEmWeb` (§5).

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
| `src/plugins/index.ts` | Auto-discovers `packages/legacy` — remove legacy from glob or delete when empty |
| `src/App.tsx` comments | References to legacy catch-all — update |

---

### 3.4 Vite / build aliases to `../web` — **INTERIM**

**Remove when:** `packages/legacy` deleted and no `@/` or `@reinvention-ai/canvas-core` aliases point at `web/`.

| File | What to remove |
|------|----------------|
| `vite.config.ts` | `resolve.alias['@']`, `@reinvention-ai/canvas-core`, `@reinvention-ai/canvas-core/styles`; `server.fs.allow` for repo root if only needed for web; comments referencing “legacy product” |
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

## 4. `312826_Canvas/web/` — interim micro-frontend & EM wiring

**Remove when:** EM loads only via MF v2 from construct-ui; standalone `web` app is retired or EM entry is inlined in migrated Canvas plugin.

Spec non-goal (separate PR): *“Deleting `web/src/micro-frontends/`”* — this section is that PR.

### 4.1 Micro-frontend module (delete entire folder)

| File | Role |
|------|------|
| `web/src/micro-frontends/registry.ts` | EM registry, gallery items, `MICRO_FRONTEND_LOADERS`, tab listeners |
| `web/src/micro-frontends/MicroFrontendHost.tsx` | Old MF v1 host (`canvasEmWeb/EnterpriseMemoryAdminApp`) |

### 4.2 Call sites — update or delete references

| File | What references MF |
|------|-------------------|
| `web/src/components/dashboard/DashboardGallery.tsx` | `getMicroFrontendGalleryItems()`, `open-enterprise-memory-admin` event |
| `web/src/components/Canvas.tsx` | `MicroFrontendHost`, `registerMicroFrontendTabListeners`, `activeMicroFrontendId` |
| `web/src/components/canvas/CanvasEmbeddedTabContent.tsx` | `MicroFrontendHost` |
| `web/src/components/canvas/CanvasView.tsx` | Passes `activeMicroFrontendId` |
| `web/src/components/canvas/hooks/useCanvasDocTabs.ts` | Tab listeners, `microFrontendId` on tabs |
| `web/src/components/canvas/types.ts` | `microFrontendId?: MicroFrontendId` |
| `web/src/components/canvas/CanvasDocTabBar.tsx` | Tab UI for MF tabs |
| `web/src/router/routes.tsx` | `EnterpriseMemoryAdminPage` lazy import |
| `web/src/vite-env.d.ts` | `declare module 'canvasEmWeb/EnterpriseMemoryAdminApp'` |

**Replacement options (pick one per product decision):**

1. **Gallery dispatches nothing** — card navigates to shell plugin route or opens in-app panel via `usePlugins()` (requires construct-ui-native code, not web shim).
2. **EM becomes `construct-ui/packages/enterprise-memory/`** — gallery imports from plugin package; no registry.
3. **Keep gallery in migrated Canvas plugin** — move `DashboardGallery` into construct-ui with EM card wired to plugin registry.

### 4.3 Vite / scripts — MF v1 remote config

| File | What to remove |
|------|----------------|
| `web/vite.config.ts` | `buildFederationRemotes()` entry for `canvasEmWeb`; `buildMicroFrontendDevProxy()` for `/riai/canvas-em-web`; `@originjs/vite-plugin-federation` remotes for EM |
| `web/scripts/start-remotes.mjs` | Starts EM preview for old MF v1 dev loop |
| `web/vite.config.ts` `optimizeDeps.exclude` | `canvasEmWeb/EnterpriseMemoryAdminApp` |

### 4.4 Auth bridge in web (legacy event)

| File | Remove when |
|------|-------------|
| `web/src/auth/components/CanvasAuthBridge.tsx` | Superseded by shell `AuthProvider` + `emitCanvasEvent('auth:required')` everywhere |

---

## 5. `312826_canvas-enterprise-memory/web/` — EM repo cleanup

**Yes — EM repo has dead code to remove**, but **only after** construct-ui gallery path is verified and standalone `web` no longer loads `canvasEmWeb/EnterpriseMemoryAdminApp`.

### 5.1 Delete (MF v1 / self-mount workaround) — **EM-ONLY**

| File | Why it exists today | Remove when |
|------|---------------------|-------------|
| `web/src/EnterpriseMemoryAdminApp.tsx` | MF v1 expose `canvasEmWeb/EnterpriseMemoryAdminApp`; `createRoot` self-mount for old hosts | Gallery + remote use `plugin.ts` only; standalone dev uses dashboard directly (see §5.2) |

**Inside `EnterpriseMemoryAdminApp.tsx` (all obsolete after migration):**

- `createRoot` / ref-based self-mount (production workaround for non-shared React)
- Comment referencing `canvasEmWeb/EnterpriseMemoryAdminApp`

### 5.2 Refactor (do not delete whole app)

| File | Change |
|------|--------|
| `web/src/App.tsx` | Today: `return <EnterpriseMemoryAdminApp />`. **After cleanup:** render `EnterpriseMemoryAdminDashboard embedded` directly (same as `plugin.ts`) |
| `web/src/main.tsx` | Keep for standalone `npm run dev`; imports `federated.scss` — **keep** |
| `web/src/styles/federated.scss` | Update comment — remove `EnterpriseMemoryAdminApp` reference |

### 5.3 Keep permanently

| File | Role |
|------|------|
| `web/src/plugin.ts` | MF v2 `PluginModule` entry (`./plugin` expose) |
| `web/plugin.config.json` | Conformance test metadata |
| `web/vite.config.ts` | `createPluginConfig('enterprise-memory-admin', './src/plugin.ts')` |
| `web/vitest.config.ts` | Plugin contract tests |
| `web/tests/plugin-contract.test.ts` | Shape validation |
| `web/package.json` deps | `@riai/canvas-contracts`, `@riai/canvas-federation`, `@module-federation/vite` |

### 5.4 Optional later

| Item | Notes |
|------|--------|
| `@reinvention-ai/canvas-core` alias to `312826_Canvas/web/library` | Part of EM WIP to dedupe library — revisit when canvas-core lives in framework or shared npm package |
| `file:` paths to `312826_Canvas/riai-framework` | Replace with published `@riai/canvas-*` versions when packages are on registry |

---

## 6. Verification before each cleanup phase

### Phase A — EM gallery works without shims

- [ ] EM remote builds: `npm run build` in EM `web/`
- [ ] EM preview on `:5174`, `remoteEntry.js` reachable
- [ ] `VITE_CANVAS_PLUGINS` set in construct-ui
- [ ] construct-ui: open Journey → Dashboard gallery → EM card → dashboard renders in tab
- [ ] Shell sidebar does **not** show EM (no `navLabel` on plugin route)
- [ ] 401 from EM API triggers logout via `canvas:auth:required`

### Phase B — Auth shims removed

- [ ] Grep `web/src` for `@/auth/` — zero imports (or only deleted files)
- [ ] Protected routes use shell auth or plugin-local guards
- [ ] Remove `legacyAuthShim` from vite; `pnpm dev` still works

### Phase C — Legacy bridge removed

- [ ] All pages in [MIGRATION.md](./MIGRATION.md) inventory marked migrated
- [ ] `VITE_CANVAS_DISABLED_PLUGINS=legacy-web` no longer needed
- [ ] Delete `packages/legacy`, web aliases, `web/` from workspace
- [ ] construct-ui `pnpm build` + smoke test pass

---

## 7. Quick grep commands (find remaining interim code)

Run from repo root `312826_Canvas`:

```bash
# construct-ui shims & stubs
rg "legacyAuthShim|legacyMicroFrontendShim|stubFederationRemotes|shims/" construct-ui/

# web micro-frontend wiring
rg "canvasEmWeb|MicroFrontendHost|micro-frontends|microFrontendId" web/src/

# legacy auth event string
rg "canvas-auth-required" construct-ui/ web/
```

Run from `312826_canvas-enterprise-memory/web`:

```bash
# MF v1 leftovers in EM repo
rg "EnterpriseMemoryAdminApp|canvasEmWeb|createRoot" web/src/
```

---

## 8. Summary table

| Location | Interim? | Delete when |
|----------|----------|-------------|
| `construct-ui/packages/legacy/` | Yes | Full web migration complete |
| `construct-ui/.../shims/auth/` | Yes | No web auth imports remain |
| `construct-ui/.../shims/micro-frontends/` | Yes | Gallery uses plugin registry natively |
| `construct-ui/vite.config.ts` stubs/shims | Yes | Same as above |
| `@riai/contracts/remotePlugins.ts` | Yes | No legacy MF id mapping needed |
| `construct-ui/CanvasAuthBridge.tsx` | Yes | No `canvas-auth-required` listeners needed |
| `web/src/micro-frontends/` | Yes | EM + gallery migrated (spec §3 non-goal PR) |
| `web/vite.config.ts` canvasEmWeb remote | Yes | Standalone web retired or updated |
| EM `EnterpriseMemoryAdminApp.tsx` | Yes | Standalone dev uses dashboard; only `plugin.ts` exposed |
| EM `plugin.ts` + MF v2 vite config | **No** | Keep |
| riai-framework events + `registerConfiguredRemotePlugins` | **No** | Keep |

---

*Last updated: 2026-06-17 — reflects EM MF v2 migration + construct-ui MicroFrontendHost shim.*
