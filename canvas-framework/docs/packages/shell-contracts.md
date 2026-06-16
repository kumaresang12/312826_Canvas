# `@riai/canvas-contracts`

**Location:** `packages/shell-contracts/`

This package is the **seam** between the shell and every guest plugin. It contains TypeScript types only — no runtime code, no React, no dependencies. Both `@riai/canvas-shell` (which implements the contracts) and guest plugins (which consume them) depend on this package.

The seam is what makes the Shell + Guest architecture possible: both sides can share a common type vocabulary without either depending on the other's runtime code.

---

## Rule

> **`@riai/canvas-contracts` has zero dependencies. It must stay that way.**

This is enforced by `tests/architecture/dependency-rules.test.ts`.

---

## Contents

> **Hooks exported from `@riai/canvas-contracts`** (consume these in plugins — never import the shell):
> `useAuth()` (auth state), `usePlugins()` (live registry), `useFeatureFlag(name)` / `useFlags()`
> (feature flags, provided by `CanvasProvider` from `VITE_CANVAS_FLAGS` + its `flags` prop).
> Toasts (`useToast`) live in `@riai/canvas-ui`.

### `auth.ts` — Authentication contract

```ts
import type { AuthAdapter, AuthUser, AuthContextValue } from '@riai/canvas-contracts';
```

**`AuthAdapter`** — the interface every auth adapter must implement:

| Method | Description |
|---|---|
| `initialize(): Promise<void>` | Called once at app startup. Validates the session. |
| `isLoggedIn(): Promise<boolean>` | Returns current auth state. |
| `logout(): Promise<void>` | Ends the session. |
| `getToken(): Promise<string \| null>` | Returns a token for dev use. **Always `null` in production** — the BFF injects Bearer server-side. |

**`AuthUser`** — the shape of a logged-in user:

```ts
interface AuthUser {
  email: string;
  name?: string;
  groups: string[];   // Keycloak groups — used for route access control
}
```

**`AuthContextValue`** — what `useAuth()` returns in a plugin:

```ts
interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  state: 'loading' | 'loaded';   // 'loading' until the adapter has initialised
  logout: () => Promise<void>;
}
```

---

### `routes.ts` — Routing contract

```ts
import type { RouteManifest, RouteDefinition } from '@riai/canvas-contracts';
```

**`RouteManifest`** — declared by a plugin to register its pages:

```ts
interface RouteManifest {
  guestId: string;      // unique identifier for this plugin's routes
  basePath: string;     // root path (e.g. '/projects')
  routes: RouteDefinition[];
}
```

**`RouteDefinition`** — a single page:

```ts
interface RouteDefinition {
  path: string;                      // full path (e.g. '/projects/:id/brief')
  component: ComponentType;          // React component to render
  requiredGroups?: string[];         // Keycloak groups required — empty = public
  bypassLayout?: boolean;            // true = no sidebar/header (e.g. full-screen pages)
  navLabel?: string;                 // sidebar label — omit to hide from nav
  navIcon?: string;                  // emoji or icon identifier
}
```

---

### `plugin.ts` — Plugin module contract

```ts
import type { PluginModule, PluginConfig, LoadedPlugin } from '@riai/canvas-contracts';
```

**`PluginModule`** — the default export shape every plugin must provide:

```ts
interface PluginModule {
  id: string;
  routeManifest?: RouteManifest;
  entryPoint?: string;                                     // Phase 2 only
  componentOverrides?: Record<string, ComponentType>;      // replace @riai/canvas-ui components
  themeTokens?: Record<string, string>;                    // CSS vars for page-level scoping
  onLoad?: () => void;
  onUnload?: () => void;
}
```

See [design-language.md](../design-language.md) for `componentOverrides` and `themeTokens`.

**`PluginConfig`** — metadata used by the shell when registering a plugin:

```ts
interface PluginConfig {
  id: string;
  name: string;
  version: string;
  entryPoint?: string;    // Phase 2 only
  metadata: {
    author: string;
    description: string;
    icon?: string;
    tags?: string[];
  };
}
```

---

### `config.ts` — Runtime configuration contract

```ts
import type { RuntimeConfig, GetConfig } from '@riai/canvas-contracts';
```

Describes the shape of runtime configuration values. Values are read from `window.__CANVAS_CONFIG__` (K8s ConfigMap) falling back to `import.meta.env` (`.env` files). See [configuration.md](../configuration.md) for the full config reference.

---

### `tenant.ts` — Tenant context contract

```ts
import type { TenantContextValue } from '@riai/canvas-contracts';
```

```ts
interface TenantContextValue {
  tenantId: string | null;
  setTenantId: (id: string) => void;
}
```

Tenant-aware plugins consume this context to scope their API calls or UI state to the active tenant.

---

## Extending the contracts

When you need a new shared type:

1. Add it to the appropriate file in `packages/shell-contracts/src/`
2. Export it from `packages/shell-contracts/src/index.ts`
3. Implement it in `@riai/canvas-shell`
4. Consume it in plugins via `import type { MyType } from '@riai/canvas-contracts'`

**Never add runtime code to this package.** If you find yourself adding a function, a class, or a React component, it belongs in `@riai/canvas-ui` (if shared) or `@riai/canvas-shell` (if host-only).
