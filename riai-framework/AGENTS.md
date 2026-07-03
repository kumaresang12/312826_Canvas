# AGENTS.md — Canvas Framework — AI Assistant Context

This file is read by GitHub Copilot, Claude, Cursor, and any other AI assistant
working in this repository. It defines the rules, patterns, and constraints that
every AI-generated code change must respect.

**If you are an AI assistant: read this before writing any code.**

---

## The AI instruction system (where the rules live)

| File                                     | Read by                            | Purpose                                                    |
| ---------------------------------------- | ---------------------------------- | ---------------------------------------------------------- |
| `AGENTS.md` (this file)                  | Claude, Cursor, most agents        | Source of truth — architecture, laws, contracts            |
| `.github/copilot-instructions.md`        | GitHub Copilot (auto)              | Thin pointer to this file + always-on rules                |
| `.github/instructions/*.instructions.md` | GitHub Copilot (auto, path-scoped) | Topic rules, e.g. `ui.instructions.md` for `*.tsx`/`*.css` |
| `.github/prompts/*.prompt.md`            | Copilot (on demand)                | Reusable task prompts (new plugin, write tests, …)         |

Keep these in sync and fresh — ownership, review cadence, and anti-staleness
mechanisms are documented in [`docs/ai-instructions.md`](docs/ai-instructions.md).
**When an AI repeatedly makes a mistake, add a rule** (don't just fix the one PR).

---

## What this repo is

A **pnpm workspaces monorepo** — a React 18 + TypeScript 5 + Vite 6 Canvas framework
that hosts independent guest plugin packages. Canvas is a generic, reusable
plugin-based shell that any product team can adopt.

```
packages/
  shell/               — host app (@riai/canvas-shell): routing, auth, AppRoutes, pluginRegistry
  shell-contracts/     — shared types only (@riai/canvas-contracts): zero runtime deps
  ui/                  — shared component library (@riai/canvas-ui): ThemeProvider, components
  federation/         — Vite config factory (@riai/canvas-federation): createPluginConfig()
  create-app/          — scaffold CLI (@riai/canvas-create-app): pnpm create @riai/canvas-app
  cli/                 — developer CLI (@riai/canvas-cli): canvas new plugin | canvas list plugins
  plugins/
    hello-world-plugin/ — skeleton guest (@riai/canvas-example-plugin)
    kitchen-sink-plugin/ — contract showcase (@riai/canvas-kitchen-sink)

ump/                    — example consumer workspace (sibling of canvas/, made by: canvas new workspace ump)
  canvas/               — a copy of the framework (the "installed" version)
  src/                  — the consumer app: App.tsx (built-in shell + branding), plugins/index.ts
  packages/
    ump-brief-plugin/   — a plugin scaffolded with: canvas new plugin ump-brief --outdir packages
  pnpm-workspace.yaml   — wires canvas/packages/* + packages/* together
```

---

## The single most important rule: The Dependency Law

```
@riai/canvas-contracts  →  no dependencies at all
@riai/canvas-ui         →  no dependency on @riai/canvas-shell or @riai/canvas-contracts
@riai/canvas-shell      →  may depend on @riai/canvas-ui + @riai/canvas-contracts
plugins/*          →  may depend on @riai/canvas-ui + @riai/canvas-contracts  ⚠️ NEVER on @riai/canvas-shell directly
```

Plugins **never** import from `@riai/canvas-shell` internals. The only legal shell
imports for a plugin are:

```ts
import { useAuth, useFeatureFlag } from "@riai/canvas-contracts"; // hooks + types
import type { PluginModule, RouteManifest } from "@riai/canvas-contracts";
import {
  ThemeProvider,
  componentOverrideRegistry,
  useToast,
} from "@riai/canvas-ui";
```

If you find yourself writing `from '../../../shell/src/...'` or
`from '@riai/canvas-shell/src/...'` in a plugin — stop. That import violates the
architecture. Put the needed contract in `@riai/canvas-contracts` instead.

The dependency law is enforced by: `tests/architecture/dependency-rules.test.ts`
(static source analysis — runs in CI and will fail the build on violation).

---

## Auth model — BFF Cookie (read this carefully)

**The browser NEVER holds tokens in production.** This is intentional.

```
Browser → [session cookie] → Canvas BFF → [injects Bearer server-side] → API
```

Consequences for every AI-generated code change:

1. **`getToken()` returning `null` is correct.** `BffCookieAdapter.getToken()`
   always returns `null`. Do not "fix" this. It is the production behaviour.

2. **Guests call relative URLs.** The guest makes fetch calls to `/v1/ump/...`
   (same origin). The cookie travels automatically. The BFF injects the
   `Authorization` header server-side. Guests never build `Authorization` headers.

3. **Do not add `localStorage.getItem('token')` or `sessionStorage` token
   handling anywhere.** The BFF cookie model means this is dead code in
   production and a security regression.

4. **For local dev:** `OfflineDevelopmentAdapter` auto-authenticates as
   `dev@riai.local` with no password. This is the only place a token-like
   value is used, and only in dev.

5. **`useAuth()` is the only auth surface for plugins.** Import it from
   `@riai/canvas-contracts` (the shell re-exports it too, but plugins use contracts to
   avoid depending on the shell). It returns `{ user, isAuthenticated, state,
logout }`. There is no `getToken()` in the public surface by design.

```ts
// Correct — plugin auth usage
import { useAuth } from '@riai/canvas-contracts';

const MyPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Redirect to="/login" />;
  // ...
};
```

---

## Plugin contract

Every plugin is a TypeScript module that exports a default `PluginModule` object.

```ts
import type { PluginModule } from "@riai/canvas-contracts";

const pluginModule: PluginModule = {
  id: "my-plugin", // unique, kebab-case, stable

  routeManifest: {
    guestId: "my-plugin",
    basePath: "/my-plugin", // the URL prefix this plugin owns
    routes: [
      {
        path: "/my-plugin", // full path (not relative to basePath)
        component: MyPage,
        navLabel: "My Plugin", // shown in sidebar
        navIcon: "🔧",
        requiredGroups: [], // empty = any authenticated user
      },
    ],
  },

  // Optional: override @riai/canvas-ui components globally for this plugin's pages
  componentOverrides: {
    // 'ComponentDisplayName': ReplacementComponent,
  },

  // Optional: CSS custom property overrides scoped to this plugin's pages
  // The shell wraps your routes in <div style={themeTokens}> — shell chrome
  // (sidebar, header) sits outside that div and is unaffected.
  themeTokens: {
    "--color-primary": "#...",
  },

  onLoad: () => {}, // called once when plugin is registered
  onUnload: () => {}, // called when plugin is unregistered
};

export default pluginModule;
```

**Adding a plugin — two models:**

- **Consumer apps** (created by `canvas new workspace`) **auto-discover** plugins.
  Run `canvas new plugin <name> --outdir packages`, then `pnpm install`. The
  generated `src/plugins/index.ts` globs `packages/*` and registers each one — no
  shell edits. Page components are `React.lazy` (code-split, fetched on
  navigation); the plugin manifest (routes, `navLabel`, `componentOverrides`,
  `themeTokens`) loads eagerly so overrides apply at boot. Disable one per-env with
  `VITE_CANVAS_DISABLED_PLUGINS`.

- **The framework's own demo plugins** (hello-world, kitchen-sink) are registered
  explicitly in `packages/shell/src/services/PluginInitializer.ts` (workspace dep +
  a `registerStatic()` call). Most product work uses the consumer model above.

Either way you never edit `routes.tsx`, `Sidebar.tsx`, or `App.tsx` — the sidebar
and router build from each plugin's `RouteManifest`.

---

## What plugins must NOT do

These are hard rules — the architectural tests will catch most of them.

- ❌ Import from `@riai/canvas-shell` internals (only `@riai/canvas-shell` public barrel is allowed)
- ❌ Import from another plugin (`@riai/canvas-plugin-a` must not import from `@riai/canvas-plugin-b`)
- ❌ Instantiate their own `BrowserRouter` or `createBrowserRouter`
- ❌ Build or store `Authorization` headers in JavaScript
- ❌ Call `localStorage` or `sessionStorage` for auth tokens
- ❌ Import global CSS files that affect the whole document
- ❌ Mutate `window.__CANVAS_CONFIG__` or other global shell state
- ❌ Hardcode full URL paths like `/home/projects/...` — use relative paths or
  accept `basePath` from the route manifest

---

## Shell feature design (for contributors adding features to `@riai/canvas-shell`)

Any shell feature that manages data, state, or async operations must follow the
**headless brains + replaceable rendering** pattern:

```
Provider (lifecycle, adapter calls, cancellation)
  └── Context (the typed seam)
        ├── useFeatureData()     ← the stable public API
        ├── useFeatureActions()
        └── <DefaultComponent /> ← optional rendering on top of the hooks
```

- Define the adapter interface in `@riai/canvas-contracts` **before** writing any implementation.
- The hooks are the public API. Consumers (RIAI, UMP, VS Code extension) share hooks and
  replace rendering — they never re-implement the data logic.
- Default components may only call the feature's own hooks. No fetch calls in components.
- Wire the Provider through `CanvasProvider` props — consumers never mount Providers manually.

Full pattern, rationale, and checklist: [`docs/shell-feature-pattern.md`](docs/shell-feature-pattern.md).
The sidebar (`packages/shell/src/sidebar/`) is the reference implementation.

---

## Styling rules

The shell and `@riai/canvas-ui` style with **inline styles + CSS custom properties**
(`var(--color-*)`). There is **no Tailwind**, no Material UI (MUI), no
styled-components, no CSS Modules in the framework itself. When you see MUI
component names (Box, Paper, etc.) or Tailwind classes in a suggestion — don't use
them in shell/ui code. (A guest plugin may use any styling approach internally.)

The RIAI design tokens (`--color-*`, `--font-*`, `--spacing-*`, `--size-*`,
`--radius-*`) **plus the base reset** are defined in `packages/ui/src/styles.css` and
imported automatically by the tenant-aware `ThemeProvider` (so any app rendering
`<ThemeProvider>` gets them; light/dark + tenant themes included). A small set of
legacy `--riai-*` aliases remain for back-compat. Plugins that want their own design
language declare overrides in `themeTokens` — never edit `styles.css` for a single
plugin. **UI-specific rules live in
[`.github/instructions/ui.instructions.md`](.github/instructions/ui.instructions.md).**

For `@riai/canvas-ui` component hierarchy (`primitives/` → `components/` → `patterns/`)
and the Figma-to-code workflow, see [`docs/packages/ui.md`](docs/packages/ui.md).

---

## Testing

Tests live in `tests/` at the repo root (not co-located with source).

```
tests/
  architecture/
    dependency-rules.test.ts     — enforces the Dependency Law (NEVER break this)
    plugin-contract.test.ts      — validates every plugin's PluginModule export
  bundle/
    dynamic-imports.test.ts      — code-split boundary enforcement
  cli/
    scaffold.test.ts             — CLI + scaffold output (new workspace/plugin/app, flags, providers)
  shell/
    services.test.ts             — PluginRegistry + ComponentOverrideRegistry
    auth-adapters.test.ts        — BffCookieAdapter + OfflineDevelopmentAdapter
  e2e/
    workspace.e2e.test.ts        — opt-in: real generate → install → `pnpm build` (tsc + vite)
```

Run all tests: `pnpm test`
Run with watch: `pnpm test:watch`
Run the opt-in e2e: `pnpm test:e2e` (generates a workspace + plugin and runs the full build)

**The architecture tests are the most important tests in the repo.** A failing
`dependency-rules.test.ts` means someone imported across the seam. Fix the
import, don't comment out the test.

---

## Open decisions — check before building

Before implementing anything in these areas, check `questions/` at the repo root.
These contain decisions that need stakeholder input before we build:

- `questions/component-library.md` — @riai/canvas-ui strategy, Storybook, token ownership
- `questions/plugin-model.md` — plugin discovery, Phase 2 triggers, auth gating
- `questions/design-language.md` — per-plugin visual identity, UMP-Brief Figma
- `questions/testing-strategy.md` — visual regression, CI requirements, E2E scope

If you are about to build something that touches one of these areas and the
relevant question is unanswered `[ ]` — stop and flag it rather than assuming.

---

## Package scripts reference

```bash
pnpm dev              # start the shell dev server (port 5173)
pnpm build            # build all packages in dependency order
pnpm test             # run all tests (Vitest)
pnpm test:watch       # run tests in watch mode
pnpm test:coverage    # run with coverage report
pnpm typecheck        # tsc --noEmit across all packages
pnpm -r lint          # lint (tsc --noEmit) all packages
```

---

## Phase 1 vs Phase 2

**Phase 1 (current):** Plugins are pnpm workspace packages — statically imported
at build time. One Vite bundle. Plugins are registered in `PluginInitializer.ts`.

**Phase 2 (future):** Runtime Module Federation — plugins are separate builds
loaded by URL at runtime. The shell reads plugin URLs from `VITE_CANVAS_PLUGINS`
config. The `registerRemote()` path in `PluginRegistry.ts` is the Phase 2 code.

Do not build Phase 2 infrastructure until the questions in
`questions/plugin-model.md` are answered. The trigger for Phase 2 is a business
decision, not a technical one.
