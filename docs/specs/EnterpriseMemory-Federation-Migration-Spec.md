<!--
Description: Technical specification for migrating enterprise-memory from web micro-frontends to riai-framework Module Federation plugin contract, including the typed event bus design.
-->

# Enterprise Memory → Canvas Federation Migration

## Overview

This spec covers migrating `312826_canvas-enterprise-memory` from the legacy `web` micro-frontend wiring to the `riai-framework` plugin/federation contract. The outcome is that enterprise-memory can be loaded into `shell` and `construct-ui` via the standard `VITE_CANVAS_PLUGINS` environment variable, and all hardcoded `enterprise-memory-admin` references in `web/src/micro-frontends/` become deletable.

This migration also introduces the **typed event bus** — a framework-level `CanvasEventMap` + augmentation pattern for typed, discoverable plugin-to-shell and plugin-to-plugin events. This is the scalable long-term solution to event communication, replacing the raw `CustomEvent` string dispatch that existed before.

---

## 1. Problem Statement

The `web` application loads enterprise-memory as a micro-frontend, but this wiring is:

- **Hardcoded in 6 places** — `routes.tsx`, `DashboardGallery.tsx`, `Canvas.tsx`, `registry.ts`, `vite-env.d.ts`, `vite.config.ts` — making it impossible to add or remove the plugin without a code change and redeploy of `web`.
- **Protocol-incompatible with riai-framework** — `web` uses `@originjs/vite-plugin-federation` (Module Federation v1); `riai-framework` uses `@module-federation/vite` (Module Federation v2). The two protocols are not wire-compatible, so enterprise-memory cannot be loaded by the new shell at all today.
- **No standard contract** — the old system exposes an arbitrary named component (`canvasEmWeb/EnterpriseMemoryAdminApp`). The new shell expects a `PluginModule` default export with a `routeManifest`, enabling automatic sidebar and route registration.
- **Untyped event coupling** — enterprise-memory dispatches `new CustomEvent('canvas-auth-required')` as a bare string. Nothing enforces this name; it can drift silently.

---

## 2. Goals

- Enterprise-memory loads into `riai-framework/shell` via `VITE_CANVAS_PLUGINS` with no code changes to the shell.
- Enterprise-memory loads into `construct-ui` via the same mechanism.
- The plugin's sidebar entry, routing, and auth redirect behaviour all work correctly.
- Enterprise-memory developers can run `npm test` to validate their `PluginModule` export shape before pushing — without needing to spin up the full shell.
- The changes to `riai-framework` are minimal and generic (no domain-specific code in the framework).
- Event communication between plugins and the shell is typed and discoverable via `CanvasEventMap`.

## 3. Non-Goals

- Deleting `web/src/micro-frontends/` — that is a separate PR, done once EM is confirmed working in the new shell.
- Publishing `@riai/canvas-contracts`, `@riai/canvas-federation`, or `@riai/contracts` to an npm registry — tracked separately.
- Migrating any other micro-frontend from `web`.
- Changes to the enterprise-memory backend.

---

## 4. Background: How the Canvas Plugin System Works

### 4.1 Plugin phases

The `riai-framework` plugin system has two phases:

**Phase 1 (workspace plugins):** Plugins inside the `riai-framework` pnpm workspace are imported at compile-time and registered statically. Used for `hello-world-plugin`, `kitchen-sink-plugin`, etc.

**Phase 2 (Module Federation remotes):** External plugins are independently built and deployed. The shell discovers them at runtime via the `VITE_CANVAS_PLUGINS` environment variable — a JSON array of plugin configs, each with an `entryPoint` URL pointing to the plugin's `remoteEntry.js`. The shell calls `init()` + `loadRemote()` from `@module-federation/runtime` to dynamically load each plugin.

Every plugin — Phase 1 or Phase 2 — must export a `PluginModule` as default from its entry point:

```ts
interface PluginModule {
  id: string;
  routeManifest?: {
    guestId: string;
    basePath: string;
    routes: Array<{
      path: string;
      component: ComponentType;
      requiredGroups?: string[];   // Keycloak groups for access control
      bypassLayout?: boolean;      // Full-screen route (no sidebar/header)
      navLabel?: string;
      navIcon?: string;
    }>;
  };
  componentOverrides?: Record<string, ComponentType>;
  themeTokens?: Record<string, string>;  // Scoped CSS custom properties
  onLoad?: () => void;
  onUnload?: () => void;
}
```

The shell reads the `routeManifest` and automatically wires up React Router routes and sidebar entries. No shell code changes are needed to add a new plugin.

The `@riai/canvas-federation` package (`riai-framework/packages/federation`) provides `createPluginConfig(pluginId, entry)` — a Vite config factory that sets up Module Federation with the correct name, expose path (`./plugin`), and shared React singleton. Plugin teams use this in their `vite.config.ts`.

The `@riai/canvas-contracts` package (`riai-framework/packages/shell-contracts`) defines the `PluginModule` interface and provides hooks (`useAuth`, `usePlugins`, `useFeatureFlag`) that plugins can use to access framework state. Plugins import from `@riai/canvas-contracts` only — never from `@riai/canvas-shell`.

### 4.2 The typed event system

Plugins need to communicate with the shell (e.g. signal a 401 so the shell triggers logout) and, in future, with each other (e.g. notify that a collection was updated). A raw `CustomEvent` string dispatch works but creates invisible coupling — names can drift, payloads are untyped, and there is no central list of what events exist.

The solution is a **typed event catalog** with three layers:

```
@riai/canvas-contracts     CanvasEventMap — framework events every plugin can use
       ↑ augments
@riai/contracts       Product-level events specific to construct-ui
       ↑ optional devDependency (or local re-declaration)
plugin repos          Consume framework events directly; consume product events
                      via @riai/contracts OR a local augmentation declaration
```

**`CanvasEventMap`** is a TypeScript `interface` — intentionally chosen over a type alias so other packages can extend it via declaration merging without touching the framework:

```ts
// @riai/canvas-contracts
export interface CanvasEventMap {
  'auth:required': void;   // plugin API got 401/403 → shell should logout
  'auth:logout':   void;   // shell is logging out — plugins can clear caches
}
```

Product-level events (e.g. `'riai:tenant:scope-changed'`) belong in `@riai/contracts`, not `@riai/canvas-contracts`. Adding an event to the framework requires a PR to riai-framework; adding a product event only requires a change to `@riai/contracts`.

**Two APIs, one underlying mechanism** — both dispatch/listen via DOM `CustomEvent` (namespaced as `canvas:<event-name>`), which is natively shared across all Module Federation bundles via `window`. No singleton deduplication concerns:

```ts
// Works anywhere — React components, API clients, service workers
emitCanvasEvent('auth:required');

// React hook — auto-cleans up on unmount
useOn('auth:required', () => triggerLogout());
useOn('riai:tenant:scope-changed', ({ tenantId }) => refetch(tenantId)); // with product events
```

**For product events that a plugin needs but `@riai/contracts` isn't yet a published dependency**, the plugin declares a local augmentation file. This is a short-term workaround — when `@riai/contracts` is published, the local file is deleted and replaced with a single import:

```ts
// web/src/riai-events.d.ts  (short-term, owned by the plugin)
declare module '@riai/canvas-contracts' {
  interface CanvasEventMap {
    'riai:tenant:scope-changed': { tenantId: string; scope: string };
  }
}

// Future: delete the above and instead add to package.json devDeps:
// "@riai/contracts": "x.y.z"
// Then anywhere in the codebase: import '@riai/contracts';
```

---

## 5. What Enterprise-Memory Needs

### 5.1 State and auth dependencies

Enterprise-memory's frontend has **no Zustand store imports from Canvas** and does not call any riai-framework hooks. It manages all UI state locally with React `useState`. Auth is handled entirely by the session cookie (`credentials: 'include'` on all API calls); the backend reads the `canvas_bff_session` cookie from the shared Redis store.

The only framework coupling is a single DOM event dispatch in `web/src/api/client.ts`:

```ts
// Fired when any API call returns 401 or 403
window.dispatchEvent(new CustomEvent('canvas-auth-required'));
```

The old `web` shell listened for this event and redirected to login. The new shell does not currently handle it. This must be wired up — and this migration is the right moment to replace the raw string with the typed `emitCanvasEvent('auth:required')`.

Enterprise-memory does not currently use any product-level riai events, so no local augmentation file is needed now. The `riai-events.d.ts` pattern is described above for when it is needed in future.

### 5.2 Module Federation protocol

Enterprise-memory currently builds with `@originjs/vite-plugin-federation` (v1). The riai-framework shell uses `@module-federation/runtime`'s `loadRemote()` (v2). These are wire-incompatible — the new shell **cannot load** the current enterprise-memory build at all. Adopting `createPluginConfig()` from `@riai/canvas-federation` fixes this by switching to the v2 protocol.

### 5.3 Plugin entry point

The shell calls `loadRemote('enterprise-memory-admin/plugin')` and expects a `PluginModule` default export. Enterprise-memory currently exposes `./EnterpriseMemoryAdminApp` — a bare React component, not a `PluginModule`. A new `plugin.ts` entry must be created.

### 5.4 Self-mounting workaround

`EnterpriseMemoryAdminApp.tsx` uses `createRoot` to self-mount in production — a workaround for the old Canvas host's inability to share React properly. With `@riai/canvas-federation`'s React singleton sharing, this workaround is unnecessary. The new `plugin.ts` should wrap `EnterpriseMemoryAdminDashboard` directly, bypassing `EnterpriseMemoryAdminApp` entirely.

---

## 6. Required Changes

### 6.1 `riai-framework` — event system additions (4 files)

**Branch:** `feat/RIAI-0000-em-federation-migration` off `feat/RIAI-0000-ui-rearch-npm-packages`.

#### `riai-framework/packages/shell-contracts/src/events.ts` *(new file)*

The typed event catalog and the two public APIs (imperative + hooks):

```ts
import { useEffect, useCallback } from 'react';

/**
 * Typed catalog of all framework-level events.
 *
 * This interface is intentionally open for augmentation — product layers
 * (e.g. @riai/contracts) and plugin repos can extend it without touching
 * this package:
 *
 *   declare module '@riai/canvas-contracts' {
 *     interface CanvasEventMap {
 *       'riai:tenant:scope-changed': { tenantId: string; scope: string };
 *     }
 *   }
 *
 * Naming convention:
 *   Framework events:  'auth:*'  'nav:*'  'shell:*'
 *   Product events:    'riai:*'  (declared in @riai/contracts)
 *   Plugin events:     '<plugin-id>:*'
 */
export interface CanvasEventMap {
  /** A plugin's API call returned 401/403. Shell should trigger logout. */
  'auth:required': void;
  /** Shell is actively logging the user out. Plugins can react (clear caches, etc.). */
  'auth:logout': void;
}

type PayloadArgs<K extends keyof CanvasEventMap> =
  CanvasEventMap[K] extends void ? [] : [detail: CanvasEventMap[K]];

const prefix = 'canvas:';

/**
 * Emit a typed canvas event. Works in any context — React components,
 * API clients, service workers. No React required.
 */
export function emitCanvasEvent<K extends keyof CanvasEventMap>(
  event: K,
  ...args: PayloadArgs<K>
): void {
  window.dispatchEvent(
    new CustomEvent(`${prefix}${event}`, args.length ? { detail: args[0] } : undefined),
  );
}

/**
 * Subscribe to a typed canvas event inside a React component.
 * Listener is automatically removed when the component unmounts.
 *
 * @example
 * useOn('auth:required', () => clearLocalState());
 * useOn('riai:tenant:scope-changed', ({ tenantId }) => refetch(tenantId));
 */
export function useOn<K extends keyof CanvasEventMap>(
  event: K,
  handler: CanvasEventMap[K] extends void ? () => void : (detail: CanvasEventMap[K]) => void,
): void {
  useEffect(() => {
    const listener = (e: Event) =>
      (handler as (d: unknown) => void)((e as CustomEvent).detail);
    window.addEventListener(`${prefix}${event}`, listener);
    return () => window.removeEventListener(`${prefix}${event}`, listener);
    // handler is intentionally excluded — callers should memoize if needed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);
}

/**
 * Returns a stable emitter function for a typed canvas event.
 * Useful when you need to pass the emitter as a prop or callback.
 *
 * @example
 * const signalAuthRequired = useEmit('auth:required');
 * // ... later:
 * signalAuthRequired();
 */
export function useEmit<K extends keyof CanvasEventMap>(event: K) {
  return useCallback(
    (...args: PayloadArgs<K>) => emitCanvasEvent(event, ...args),
    [event],
  );
}
```

#### `riai-framework/packages/shell-contracts/src/index.ts`

Add exports for the new event system:

```ts
export { CanvasEventMap, emitCanvasEvent, useOn, useEmit } from './events';
```

> After this change, rebuild the package: `npm run build` inside `packages/shell-contracts`.

#### `riai-framework/packages/shell/src/providers/AuthProvider.tsx`

Replace the raw `addEventListener` approach (previously proposed as `CANVAS_AUTH_REQUIRED_EVENT`) with `useOn`. Add the import and a single hook call after `useIdleSessionManager`:

```ts
import { useOn } from '@riai/canvas-contracts';

// Inside AuthProvider component body, after useIdleSessionManager:
useOn('auth:required', () => { void adapter?.logout(); });
```

This is cleaner than a manual `useEffect` + `addEventListener` because:
- `useOn` handles event namespacing (`canvas:auth:required`) automatically
- Cleanup is guaranteed
- It uses the typed catalog — the compiler will flag the call if `'auth:required'` is ever renamed or removed from `CanvasEventMap`

#### `riai-framework/tests/shell/auth-adapters.test.ts` *(extend existing)*

Add a test case verifying the `auth:required` → logout wiring. Example shape:

```ts
it('calls adapter.logout() when canvas:auth:required is dispatched', async () => {
  // render AuthProvider with a mock adapter
  // dispatch window CustomEvent('canvas:auth:required')
  // assert adapter.logout was called
});
```

---

### 6.2 `construct-ui` — `@riai/contracts` scaffold (4 files)

**Location:** `construct-ui/packages/contracts/` — inside the construct-ui workspace (which already has `packages/*` in its `pnpm-workspace.yaml`).

This package is `private: true` for now. It is not published. Its purpose at this stage is to establish the correct shape and augmentation pattern so product-level events have a proper home. When it is ready to publish, `private` is removed and `publishConfig` is added.

#### `construct-ui/packages/contracts/package.json`

```json
{
  "name": "@riai/contracts",
  "version": "0.0.1",
  "private": true,
  "description": "Product-level contracts for construct-ui — augments @riai/canvas-contracts with riai-specific event types and any other product-layer interfaces.",
  "type": "module",
  "exports": {
    ".": {
      "types": "./src/index.ts",
      "import": "./src/index.ts"
    }
  },
  "dependencies": {
    "@riai/canvas-contracts": "file:../../../riai-framework/packages/shell-contracts"
  }
}
```

> `exports` points directly at `src/` while the package is private — no build step needed yet. When publishing, this changes to `dist/` with a tsup build.

#### `construct-ui/packages/contracts/tsconfig.json`

```json
{
  "extends": "../../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "src",
    "outDir": "dist",
    "composite": true
  },
  "include": ["src"]
}
```

#### `construct-ui/packages/contracts/src/events.ts`

The augmentation file. This is where construct-ui declares product-level events. Empty for now — the structure is what matters:

```ts
/**
 * construct-ui product-level event augmentations.
 *
 * Extends CanvasEventMap from @riai/canvas-contracts with events that are specific
 * to construct-ui and meaningless to the framework itself.
 *
 * Naming convention: all construct-ui events are prefixed 'riai:'
 *
 * Usage in construct-ui:
 *   import '@riai/contracts';               // ensures augmentation is in scope
 *   emitCanvasEvent('riai:tenant:scope-changed', { tenantId, scope });
 *
 * Usage in plugins that need riai events (short-term, before @riai/contracts is published):
 *   Copy the specific event declarations into the plugin's own riai-events.d.ts
 *   and remove the copy once @riai/contracts becomes a devDependency.
 */
declare module '@riai/canvas-contracts' {
  interface CanvasEventMap {
    // Add construct-ui product events here as they are needed.
    // Example (uncomment and adapt when required):
    // 'riai:tenant:scope-changed': { tenantId: string; scope: string };
    // 'riai:project:selected': { projectId: string; projectName: string };
  }
}

export {};  // ensure this file is treated as a module, not a global script
```

#### `construct-ui/packages/contracts/src/index.ts`

```ts
// Re-export everything from @riai/canvas-contracts so consumers can use
// @riai/contracts as a drop-in replacement for @riai/canvas-contracts.
export * from '@riai/canvas-contracts';

// Side-effect import — ensures the CanvasEventMap augmentation in
// events.ts is applied whenever @riai/contracts is imported.
import './events';
```

---

### 6.3 `312826_canvas-enterprise-memory/web` — 5 files

**Branch:** `feat/canvas-federation-migration` off `dev`.

**Prerequisite:** Both repos must be checked out as siblings in the same parent folder so `file:` references resolve. The expected layout is:

```
Documents/Reinvention AI/
  312826_Canvas/
  312826_canvas-enterprise-memory/
  ump-remote/
```

#### `web/package.json`

1. Add `@riai/canvas-contracts` to `dependencies`:
   ```json
   "@riai/canvas-contracts": "file:../../312826_Canvas/riai-framework/packages/shell-contracts"
   ```
2. Add `@riai/canvas-federation` and `vitest` to `devDependencies`:
   ```json
   "@riai/canvas-federation": "file:../../312826_Canvas/riai-framework/packages/federation",
   "vitest": "^2.1.0"
   ```
3. Remove `@originjs/vite-plugin-federation` from `devDependencies`.
4. Add a `test` script:
   ```json
   "test": "vitest run"
   ```

#### `web/vite.config.ts`

Replace the `federation(...)` plugin block with `createPluginConfig()` from `@riai/canvas-federation`. The rest of the config (CSS/postcss, proxy, port, build flags) is preserved in a `mergeConfig` layer:

```ts
import { mergeConfig, defineConfig, loadEnv } from 'vite';
import { createPluginConfig } from '@riai/canvas-federation';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';

function normalizeBasePath(basePath: string | undefined): string {
  if (!basePath || basePath === '/') return '/';
  const withLeadingSlash = basePath.startsWith('/') ? basePath : `/${basePath}`;
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

function createDevProxy(env: Record<string, string>) {
  const target = env.VITE_DEV_PROXY_TARGET || 'https://dev01.riai-le.accenture.com';
  const sessionCookie = env.VITE_DEV_SESSION_COOKIE?.trim();
  return {
    target,
    changeOrigin: true,
    secure: true,
    configure: (proxy) => {
      if (!sessionCookie) return;
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('Cookie', sessionCookie);
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const buildBasePath = normalizeBasePath(process.env.VITE_BASE_PATH);
  const env = loadEnv(mode, process.cwd(), '');
  const devProxy = createDevProxy(env);

  return mergeConfig(
    createPluginConfig('enterprise-memory-admin', './src/plugin.ts'),
    {
      base: command === 'build' ? buildBasePath : '/',
      css: {
        postcss: { plugins: [tailwindcss, autoprefixer] },
      },
      server: {
        port: 5174,
        strictPort: true,
        cors: true,
        origin: 'http://localhost:5174',
        proxy: {
          '/riai/canvas-em-backend': devProxy,
          '/riai/canvas-backend': devProxy,
        },
      },
      preview: {
        port: 5174,
        strictPort: true,
        cors: true,
        headers: { 'Access-Control-Allow-Origin': '*' },
      },
      build: {
        target: 'esnext',
        minify: false,
        cssCodeSplit: false,
      },
    },
  );
});
```

#### `web/src/plugin.ts` *(new file)*

The `PluginModule` entry point. Wraps `EnterpriseMemoryAdminDashboard` directly — no `createRoot` workaround needed since React is shared as a singleton by the new shell.

```ts
import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';
import { EnterpriseMemoryAdminDashboard } from './components/dashboard/EnterpriseMemoryAdminDashboard';

const EmbeddedDashboard: React.FC = () => <EnterpriseMemoryAdminDashboard embedded />;

const plugin: PluginModule = {
  id: 'enterprise-memory-admin',
  routeManifest: {
    guestId: 'enterprise-memory-admin',
    basePath: '/home/enterprise-memory-admin',
    routes: [
      {
        path: '/home/enterprise-memory-admin',
        component: EmbeddedDashboard,
        navLabel: 'Enterprise Memory',
        navIcon: '🧠',
      },
    ],
  },
};

export default plugin;
```

#### `web/plugin.config.json` *(new file)*

Plugin identity metadata, used by the conformance test:

```json
{
  "id": "enterprise-memory-admin",
  "name": "Enterprise Memory Admin",
  "version": "0.1.0"
}
```

#### `web/src/api/client.ts`

Replace the raw string event dispatch with the typed `emitCanvasEvent`:

```ts
// Add import at top of file
import { emitCanvasEvent } from '@riai/canvas-contracts';

// Replace (line ~80):
// window.dispatchEvent(new CustomEvent('canvas-auth-required'));
emitCanvasEvent('auth:required');
```

---

## 7. Testing Strategy

### 7.1 Framework unit tests (riai-framework)

The existing test suite in `riai-framework/tests/` covers plugin contract and auth adapter behaviour. Extend `tests/shell/auth-adapters.test.ts` with a test verifying the `auth:required` → logout wiring:

```ts
it('calls adapter.logout() when canvas:auth:required is dispatched', async () => {
  // Render AuthProvider with a mock adapter
  // Dispatch: window.dispatchEvent(new CustomEvent('canvas:auth:required'))
  // Assert: adapter.logout was called
});
```

Also add a unit test for `emitCanvasEvent` and `useOn` in a new `tests/shell/events.test.ts`:

```ts
it('emitCanvasEvent dispatches a CustomEvent with the namespaced key', () => { ... });
it('useOn receives the payload and cleans up on unmount', () => { ... });
```

Run the full suite from `riai-framework/`:
```bash
pnpm test
```

### 7.2 Plugin conformance test (enterprise-memory)

Add a lightweight vitest-based conformance test to `enterprise-memory/web`. This validates the `PluginModule` export shape without needing to spin up the shell — runs in ~1 second.

**`web/vitest.config.ts`** *(new file)*:

```ts
import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { environment: 'node' },
});
```

**`web/tests/plugin-contract.test.ts`** *(new file)*:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = resolve(__dirname, '..');

describe('enterprise-memory-admin plugin contract', () => {
  let pluginConfig: { id: string; name: string; version: string };
  let pluginModule: unknown;

  beforeAll(async () => {
    pluginConfig = JSON.parse(readFileSync(resolve(ROOT, 'plugin.config.json'), 'utf8'));
    const mod = await import('../src/plugin.ts');
    pluginModule = (mod as { default: unknown }).default;
  });

  it('plugin.config.json has required fields', () => {
    expect(typeof pluginConfig.id).toBe('string');
    expect(pluginConfig.id.length).toBeGreaterThan(0);
    expect(pluginConfig.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('has a non-null object default export', () => {
    expect(pluginModule).toBeDefined();
    expect(typeof pluginModule).toBe('object');
    expect(pluginModule).not.toBeNull();
  });

  it('id is a non-empty string matching plugin.config.json', () => {
    const m = pluginModule as Record<string, unknown>;
    expect(typeof m['id']).toBe('string');
    expect(m['id']).toBe(pluginConfig.id);
  });

  it('routeManifest is structurally valid', () => {
    const m = pluginModule as Record<string, unknown>;
    const manifest = m['routeManifest'] as Record<string, unknown>;
    expect(typeof manifest['guestId']).toBe('string');
    expect((manifest['basePath'] as string)).toMatch(/^\//);
    const routes = manifest['routes'] as Array<Record<string, unknown>>;
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      expect(typeof route['path']).toBe('string');
      expect(typeof route['component']).toBe('function');
    }
  });
});
```

---

## 8. Local Verification Steps

After all changes are made:

```bash
# Step 1 — Install EM dependencies (picks up @riai/canvas-contracts and @riai/canvas-federation)
cd 312826_canvas-enterprise-memory/web
pnpm install

# Step 2 — Run conformance test (validates PluginModule shape, no server needed)
pnpm test

# Step 3 — Build the remote bundle
pnpm run build
# Expected: dist/remoteEntry.js created

# Step 4 — Serve the remote
pnpm run preview
# Expected: http://localhost:5174/remoteEntry.js accessible

# Step 5 — Add EM to the canvas shell's .env.local
# File: 312826_Canvas/riai-framework/packages/shell/.env.local
# Add enterprise-memory-admin to the VITE_CANVAS_PLUGINS JSON array:
VITE_CANVAS_PLUGINS=[
  {"id":"ump-remote","entryPoint":"http://localhost:5200/remoteEntry.js","name":"UMP Remote","version":"1.0.0","metadata":{"author":"UMP Team","description":"Loaded at runtime via Module Federation"}},
  {"id":"enterprise-memory-admin","entryPoint":"http://localhost:5174/remoteEntry.js","name":"Enterprise Memory Admin","version":"0.1.0","metadata":{"author":"EM Team","description":"Enterprise Memory Admin dashboard"}}
]

# Step 6 — Start canvas shell
cd 312826_Canvas
pnpm dev

# Step 7 — Open http://localhost:5173 and verify:
#   ✓ "Enterprise Memory" appears in the sidebar
#   ✓ Clicking it navigates to /home/enterprise-memory-admin
#   ✓ The dashboard renders (may show API errors without a running backend — that's expected)
#   ✓ No React errors in the browser console
#   ✓ No "createRoot" warnings (confirms the old self-mounting workaround is gone)
#   ✓ Simulating a 401 response dispatches canvas:auth:required and triggers logout
```

---

## 9. Dependencies and Prerequisites

| Dependency | Status | Notes |
|---|---|---|
| `@riai/canvas-contracts` dist rebuilt | Required | Run `npm run build` after adding `events.ts` |
| `@riai/canvas-federation` dist built | Already done | `dist/` exists on `feat/RIAI-0000-ui-rearch-npm-packages` |
| Both repos in same parent folder | Already done | Both are under `Documents/Reinvention AI/` |
| riai-framework tests passing before starting | Recommended | Run `pnpm test` from `riai-framework/` to establish baseline |
| `@riai/contracts` scaffold in place | Part of this spec | Created in `construct-ui/packages/contracts/` |

---

## 10. Out of Scope / Follow-up Work

0. **Remove the temporary MF v1 bridge in `construct-ui`** — a temporary wiring ([EnterpriseMemory-ConstructUI-TempBridge-Spec.md](./EnterpriseMemory-ConstructUI-TempBridge-Spec.md)) was added to unblock Enterprise Memory in construct-ui while this migration is in progress. Once this migration is complete and EM is confirmed loading via `@module-federation/runtime`, remove the bridge as part of this migration's final PR or the immediately-following cleanup:
   - Remove `@originjs/vite-plugin-federation` from `construct-ui/package.json`
   - Remove the `federationPlugin` block and its import from `construct-ui/vite.config.ts`
   - Remove `build.target: 'esnext'` from `construct-ui/vite.config.ts` (added solely for MF v1's top-level await)
   - Delete `construct-ui/src/federation.d.ts`

1. **Delete `web/src/micro-frontends/`** — separate PR once EM is confirmed working in the new shell.

2. **Publish `@riai/canvas-contracts`, `@riai/canvas-federation`, `@riai/contracts`** — `file:` references work locally but break in CI for teams without all repos checked out. The `riai-framework` root already has a `publish:packages` script. Once published, all `file:` references are replaced with versioned package references.

3. **Refactor `EnterpriseMemoryAdminApp.tsx`** — the self-mounting `createRoot` pattern is unused with the new shell. Remove or simplify in a follow-up cleanup PR.

4. **`window.__RIAI_CONFIG__` alignment** — EM reads runtime config from `window.__RIAI_CONFIG__`, canvas shell uses `window.__CANVAS_CONFIG__`. Each remote manages its own ConfigMap injection so this is not a blocker, but should be standardised.

5. **Populate `@riai/contracts` events** — as construct-ui adds product-level events (tenant scope, project selection, etc.), they are declared in `construct-ui/packages/contracts/src/events.ts`. Plugins that need them either add `@riai/contracts` as a devDep (once published) or maintain a local `riai-events.d.ts` augmentation file in the interim.

6. **Plugin-to-plugin events** — future plugins can emit and subscribe to their own namespaced events (`'enterprise-memory:collection-updated'`, etc.) using the same `emitCanvasEvent` / `useOn` API. No framework changes needed; just add the event to the appropriate `CanvasEventMap` augmentation.

---

## 11. Branches

| Repo | Base | Branch |
|---|---|---|
| `312826_Canvas` | `feat/RIAI-0000-ui-rearch-npm-packages` | `feat/RIAI-0000-em-federation-migration` |
| `312826_canvas-enterprise-memory` | `dev` | `feat/canvas-federation-migration` |
