# Testing

RIAI Canvas ships with a test suite designed to protect the architecture as the codebase grows and multiple teams contribute. Tests fall into two kinds, which live in **two places**:

- **Co-located unit/component tests** — a `*.test.ts` / `*.test.tsx` sitting **next to the source file it covers** (e.g. `AuthProvider.test.ts` beside `AuthProvider.tsx`). This is the default for anything tied to a single module, so coverage is visible per-file and the test moves with the code. **Rule: ship a test in the same change that adds the logic/component.**
- **Central `tests/`** — only **cross-cutting** suites that aren't tied to one source file: architecture rules, the CLI/scaffold output, bundle rules, and e2e.

> Pattern: prefer testing **pure functions**. Decision logic is deliberately extracted into exported pure helpers (`resolveRouteAccess`, `computeBuiltinVisibility`, `shouldRedirectToLogin`, …) so it can be unit-tested in the fast node environment without rendering. Reach for React Testing Library (`*.test.tsx`, jsdom) only when you must assert on rendered output. Co-located `*.test.*` files are excluded from each package's `tsc` build (see the `exclude` in the package `tsconfig.json`); vitest brings its own + RTL types.

---

## Running Tests

```bash
# Run all tests once
pnpm test

# Run in watch mode (re-runs on file save)
pnpm test:watch

# Run with coverage report
pnpm test:coverage

# Opt-in full pipeline: generate a workspace + plugin, install, and build (slow)
pnpm test:e2e
```

Tests run from the monorepo root via `vitest`. No package-level test commands are needed.

---

## Test Structure

Co-located (next to source, the default):

```
packages/shell/src/
├── auth/adapters/adapters.test.ts   — BffCookieAdapter + OfflineDevelopmentAdapter
├── providers/AuthProvider.test.ts   — shouldRedirectToLogin (SSO gate)
├── router/routes.test.ts            — resolveRouteAccess + computeBuiltinVisibility
└── services/registries.test.ts      — PluginRegistry + ComponentOverrideRegistry
```

Central (cross-cutting only):

```
tests/
├── architecture/
│   ├── dependency-rules.test.ts     — enforces the dependency law (scans ALL packages)
│   └── plugin-contract.test.ts      — validates every plugin's PluginModule shape
├── bundle/
│   └── dynamic-imports.test.ts      — enforces Rollup chunk boundary rules
├── cli/
│   └── scaffold.test.ts             — CLI + scaffold output (asserts GENERATED apps)
└── e2e/
    └── workspace.e2e.test.ts        — opt-in: real generate → install → `pnpm build`
```

The `cli/scaffold.test.ts` suite is the main guard that **generated apps stay
correct** — it runs the real CLI into temp dirs and asserts the output. The opt-in
`e2e` suite goes further and actually installs + builds a generated workspace
(`pnpm test:e2e`), so TypeScript/resolution errors in generated apps are caught in CI.

---

## Architecture Tests

These tests perform static analysis on source files. They don't run the code — they read it and enforce rules. They are the most important tests in the repo.

### `dependency-rules.test.ts`

Enforces the three-layer dependency law:

| Rule | What it checks |
|---|---|
| `@riai/canvas-contracts` has no deps | No source file in `shell-contracts/src` imports from `@riai/canvas-*` |
| `@riai/canvas-ui` has no shell deps | No source file in `ui/src` imports from `@riai/canvas-shell` or `@riai/canvas-contracts` |
| Plugins don't import `@riai/canvas-shell` | No plugin source file imports `@riai/canvas-shell` directly (only `@riai/canvas-contracts` and `@riai/canvas-ui` are allowed) |
| Shell sanity check | Shell actually uses both `@riai/canvas-ui` and `@riai/canvas-contracts` (verifies the test helper works) |

If any of these fail, someone has violated a package boundary. Fix the import, not the test.

### `bundle/dynamic-imports.test.ts`

Enforces the Rollup chunk boundaries that keep each plugin in its own separate JavaScript chunk. These are static analysis tests — they read source files without executing them.

| Rule | What it checks |
|---|---|
| No static plugin imports in shell | No file under `shell/src/` has a top-level `import` of a `@riai/canvas-*-plugin` package — only `await import()` is allowed |
| Plugins registered via dynamic import | `PluginInitializer.ts` registers every plugin with `await import('@riai/canvas-...')`, not a static import |
| Every dynamic import has a `manualChunks` entry | `vite.config.ts` names a `manualChunks` chunk for every plugin that `PluginInitializer` loads |
| No plugin imports a sibling plugin | No plugin source file imports from another `@riai/canvas-*-plugin` package |

**Why this matters:** if a plugin were statically imported, Rollup would bundle it into the shell's main chunk — every user downloads every plugin's code regardless of access. Dynamic imports with named `manualChunks` mean each plugin is a separate `.js` file that is only downloaded when the user actually navigates to a plugin-owned route (or has been granted access).

If you add a new plugin and register it in `PluginInitializer.ts`, you **must** also add a `manualChunks` entry for it in `vite.config.ts` — this test will fail until you do.

```ts
// vite.config.ts — manualChunks example
manualChunks(id) {
  if (id.includes('hello-world-plugin'))  return 'plugin-hello-world';
  if (id.includes('my-new-plugin'))       return 'plugin-my-new-plugin'; // ← add this
}
```

Auto-discovers every directory in `packages/plugins/` that has a `plugin.config.json` and validates it:

| Check | What's verified |
|---|---|
| `plugin.config.json` | `id`, `name`, `version` present; version is valid semver |
| Default export | Exists, is an object |
| `id` field | Non-empty string |
| `id` matches config | `module.id === plugin.config.json.id` |
| `routeManifest` | If present: `guestId` non-empty, `basePath` starts with `/`, routes have `path` + `component` |
| Route paths | All start with `/` |
| `componentOverrides` | All values are functions |
| `onLoad` / `onUnload` | Are functions when present |
| No localhost `entryPoint` | Phase 1 plugins must not hardcode a localhost URL |

**When you add a new plugin, these tests run against it automatically.** No test code changes needed. If your plugin fails, fix the plugin — the tests are the spec.

---

## Shell Service Tests

### `services.test.ts`

Unit tests for `ComponentOverrideRegistry` and `PluginRegistry`.

**ComponentOverrideRegistry:**

- Returns `null` when nothing is registered
- Returns the registered component
- Resolves highest-priority override when multiple are registered
- Removes all overrides for a plugin on `unregisterPlugin()`
- Keeps other plugins' overrides when one plugin is removed
- Clears all overrides on `clear()`

**PluginRegistry:**

- `registerStatic` adds the plugin with `isLoaded: true`
- `onLoad` is called on registration
- `onUnload` is called on `unregister()`
- `onChange` listeners are notified on registration
- `onChange` listeners can be unsubscribed
- `getPlugin` returns the correct plugin
- `getPlugin` returns `undefined` for unknown ID
- Component overrides are wired to `componentOverrideRegistry` on registration

### `auth-adapters.test.ts`

Unit tests for both auth adapters, plus an interface conformance suite that runs against both.

**OfflineDevelopmentAdapter:**

- Not authenticated before `initialize()`
- Authenticated after `initialize()`
- `getUser()` returns a valid dev user
- `getToken()` returns a non-null string (dev stub token)
- `logout()` clears authentication

**BffCookieAdapter:**

- `getToken()` **always returns `null`** — this is a security contract test
- Authenticated when `/v1/auth/me` returns 200
- Not authenticated when `/v1/auth/me` returns 401
- Handles network failures gracefully (no throw)
- `logout()` is a **BFF redirect, not a fetch** (navigates to `{API}/logout`)
- Clears auth state after `logout()`

**Interface conformance (both adapters):**

- `initialize()` exists and resolves without throwing
- `isLoggedIn()` exists and returns a boolean
- `getToken()` exists and returns `string | null`
- `logout()` exists and resolves without throwing

---

## Writing Tests for Your Plugin

### Where to put them

Plugin-specific tests live inside the plugin package:

```
packages/plugins/my-plugin/
├── src/
│   └── index.tsx
└── src/__tests__/
    ├── MyPage.test.tsx       — component tests
    └── myUtils.test.ts       — utility tests
```

Add them to the Vitest `include` pattern if you want them picked up from the workspace root (`vitest.config.ts`), or run from within the plugin directory.

### Testing a page component

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@riai/canvas-shell';   // or mock the context directly

describe('MyPage', () => {
  it('renders the page heading', () => {
    render(
      <MemoryRouter>
        <MyPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /my plugin/i })).toBeInTheDocument();
  });
});
```

### Testing with auth

Mock the `AuthContext` directly rather than using a real adapter:

```tsx
import { AuthContext } from '@riai/canvas-shell/src/contexts/AuthContext';

const mockAuth = {
  user: { email: 'test@riai.com', groups: ['riai-users'] },
  isAuthenticated: true,
  state: 'loaded' as const,
  logout: vi.fn(),
};

render(
  <AuthContext.Provider value={mockAuth}>
    <MemoryRouter>
      <MyAuthGatedPage />
    </MemoryRouter>
  </AuthContext.Provider>
);
```

### Testing the plugin module itself

The architecture tests already validate structure. For behaviour (e.g. that `onLoad` performs expected side effects), test the module directly:

```ts
import { describe, it, expect, vi } from 'vitest';
import pluginModule from '../src/index';

describe('my-plugin module', () => {
  it('calls expected side effect on load', () => {
    const spy = vi.spyOn(console, 'info');
    pluginModule.onLoad?.();
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('my-plugin'));
  });
});
```

---

## Test Configuration

The workspace-level Vitest config is at `vitest.config.ts`:

```ts
// vitest.config.ts (root)
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // aliases point to package source files
  },
});
```

Tests run in Node — no browser or jsdom. The architecture and service tests don't need DOM APIs. If you're writing component tests (using React Testing Library), you'll need a separate vitest config for those that sets `environment: 'jsdom'`.

---

## CI

Run this before every merge:

```bash
pnpm typecheck   # all packages
pnpm test        # all test files
pnpm build       # verify production build
```

If `pnpm test` fails:
- Architecture test failures = a package boundary was violated. Fix the import.
- Plugin contract failures = a plugin is missing required fields. Fix the plugin.
- Service test failures = a registry behaviour changed unexpectedly. Investigate before merging.
