# Contributing to riai-framework

`riai-framework/` is the product-agnostic layer. Its packages are publishable to npm. The single hardest constraint when contributing here is: **nothing RIAI-specific enters this layer.**

If you find yourself adding a tenant ID, a product route, an EM/UMP reference, or anything that assumes a specific deployment — it belongs in `construct-ui/`, not here.

---

## Package Boundary Law

This is the most important rule. Architecture tests enforce it automatically, but you should check imports before raising a PR.

```
@riai/canvas-contracts  →  no dependencies at all
@riai/canvas-ui         →  no deps on shell or contracts
@riai/canvas-shell      →  depends on ui + contracts only
plugins                 →  peer deps on ui + contracts; NEVER import shell
```

**The boundary that's easy to miss:** `useAuth` is re-exported from both `@riai/canvas-shell` and `@riai/canvas-contracts`. Plugins must use the `@riai/canvas-contracts` import. The architecture test scans source files — a correct `package.json` is not sufficient.

**Why this matters for Module Federation:** if a plugin imports `@riai/canvas-shell`, the shell gets bundled into the plugin's remote entry. This creates two separate React roots, breaks the singleton, and causes "invalid hook call" errors at runtime.

---

## What Framework Packages Own

| Package                   | Owns                                                                      | Does NOT own                                             |
| ------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------- |
| `@riai/canvas-contracts`  | TypeScript interfaces and event types that define the plugin ↔ shell seam | Any implementation — no `.tsx`, no runtime code          |
| `@riai/canvas-ui`         | Design tokens, shared components, Tailwind preset                         | Product-specific components, RIAI styles                 |
| `@riai/canvas-shell`      | Auth, routing, plugin registry, layout, lifecycle                         | Product routes, tenant config, product-specific adapters |
| `@riai/canvas-federation` | Vite config factory for MF remotes, `registerConfiguredRemotePlugins()`   | Knowledge of which specific remotes exist                |

---

## Modifying `@riai/canvas-contracts`

`shell-contracts` is the seam between shell and plugins. Changes here affect all consumers.

**Add to contracts when:**

- Defining a new lifecycle hook that plugins can implement (`onLoad`, `onUnload`, etc.)
- Adding to `CanvasEventMap` for a framework-level event (auth, routing)
- Extending `PluginModule` with a new optional field

**Do NOT add to contracts:**

- Product-level event types (those go in `construct-ui/packages/contracts/`)
- Implementation code — `shell-contracts` is interfaces only
- Anything that creates a runtime dep (`shell-contracts` has zero deps)

---

## Modifying `@riai/canvas-shell`

Shell changes are high-blast-radius. They affect every app built on Canvas.

Before merging a shell change:

- Run `pnpm typecheck` across the full monorepo
- Run `pnpm test` — architecture tests will catch boundary violations
- Check that `construct-ui` still builds (`pnpm build` inside `construct-ui/`)

New shell exports must be re-evaluated: is this something a plugin should ever call? If yes, it probably belongs on `@riai/canvas-contracts` instead.

---

## Adding a New Package

1. Scaffold under `riai-framework/packages/`
2. Name it `@riai/canvas-<name>` and add it to `riai-framework/pnpm-workspace.yaml`
3. Confirm its position in the dependency law — write the rule comment at the top of `package.json`
4. Add it to the architecture test in `tests/architecture/dependency-rules.test.ts`
5. Export it from the top-level `riai-framework/index.ts` if it's a public package

---

## TypeScript Configuration Standards

### `paths` Without `baseUrl`

**Use `paths` without `baseUrl` in tsconfig.json** (TypeScript 4.1+ behavior):

```json
{
  "compilerOptions": {
    "paths": { "@/*": ["./src/*"] }
  }
}
```

**Do NOT add `baseUrl`:**

```json
{
  "compilerOptions": {
    "baseUrl": ".", // ❌ Avoid — triggers deprecation warnings
    "paths": { "@/*": ["./src/*"] }
  }
}
```

**Why:** TypeScript 4.1+ (Nov 2020) made `baseUrl` optional when using `paths`. Paths now resolve relative to the tsconfig.json location automatically. Adding `baseUrl` triggers VSCode warnings that it's a legacy feature designed for AMD module loaders and not recommended for modern projects.

**If you see review comments suggesting to add `baseUrl`:** This is outdated advice from pre-4.1 behavior. Modern TypeScript (5.0+) with `"moduleResolution": "bundler"` does not need it. Verify with `pnpm run typecheck` — if it passes, the config is correct.

---

## Tests

Co-locate unit and component tests next to the source file they cover:

```
packages/shell/src/providers/
├── AuthProvider.tsx
└── AuthProvider.test.tsx
```

Central `tests/` is for cross-cutting suites only:

- `tests/architecture/` — dependency law, plugin contract shape (scans all packages)
- `tests/bundle/` — Rollup chunk boundary rules
- `tests/cli/` — scaffold output tests
- `tests/e2e/` — full generate → install → build pipeline

A test must ship in the same PR as the logic it covers.

See [testing.md](testing.md) for the full test guide, patterns, and running instructions.

---

## Module Federation Contributions

If you're adding to `@riai/canvas-federation` or changing how remote plugins load:

- `createPluginConfig(id, entry)` is the canonical factory — consumer repos call this via `mergeConfig`. Keep it stable.
- `registerConfiguredRemotePlugins()` reads `VITE_CANVAS_PLUGINS` JSON. If you add error handling or loading behaviour here, it must be tested.
- Any Vite plugin (e.g. CSS asset map patches) added to support plugin building must live here in the framework CLI — not copy-pasted into consumer repos. If a consumer repo had to work around a framework gap, the workaround belongs back here.
- Workaround Vite plugins that do string-replacement on generated output must throw/warn loudly when the target string is not found — silent no-ops hide CSS regressions in CI.

See [module-federation.md](module-federation.md) for end-to-end setup and gotchas.

---

## Running the Full Check

Before raising a PR against `riai-framework/`:

```bash
pnpm typecheck   # all packages
pnpm test        # architecture tests, unit tests, contract tests
pnpm build       # production build
```

From `construct-ui/` (to verify the consumer still works):

```bash
pnpm typecheck
pnpm build
```

If an architecture test fails: fix the import, not the test.
If a plugin contract test fails: fix the plugin shape, not the test.
