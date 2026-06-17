# @riai/legacy — the interim bridge to the old `web` app

This package lets **construct-ui** (the new Canvas-framework product) run the **entire existing
`web` application today**, while we incrementally migrate it into the new modular plugin
architecture. It is deliberately temporary.

## Why this exists (read this first)

We are moving the RIAI UI onto the Canvas framework (`@riai/canvas-*`). We are **not** rewriting it
in a big bang, and we are **not** copying `web`'s code in here. Instead:

- **`web/` stays the single source of truth.** Teams keep working in `web/` on their own
  branches exactly as before. Nothing about their workflow changes.
- **construct-ui *references* `web` from source** (via Vite aliases — see below) and hosts it as a
  single catch-all Canvas plugin. So construct-ui always reflects the latest `web` automatically.
- **Pages are migrated one at a time** out of this bridge into proper `@riai/canvas-*` plugins — rebuilt
  the right way (unit tests, Storybook stories, examples, offline support, design-language
  isolation, etc.).
- **`web/` is deleted only at the very end**, once every page has been migrated and nothing
  references it anymore.

> ⚠️ Do **not** copy `web/` source into this package, and do **not** delete `web/`. Doing either
> would fork or orphan everyone's in-flight branches. The whole point is that `web` remains live
> and shared until migration is complete.

## How it works

construct-ui's `vite.config.ts` + `tsconfig.json` alias the old app's import roots to `../web` source:

| Alias | Resolves to |
|---|---|
| `@/*` | `../web/src/*` |
| `@reinvention-ai/canvas-core` | `../web/library/index.ts` |
| `@reinvention-ai/canvas-core/styles` | `../web/library/styles/index.css` |

The legacy app's npm deps (monaco, bpmn, yjs, …) resolve from `web/node_modules` — this package
declares no deps of its own. Public assets are mirrored from `web/public` by
`construct-ui/scripts/sync-public-assets.mjs` on `predev`/`prebuild`.

> **These shims are LEGACY-ONLY — do NOT copy them into new plugins.** They exist solely because
> the old `web` code calls `useAuth()` expecting web's *shape* (`status`, `userInfo`, `refreshSession`).
> A **new** `@riai/canvas-*` plugin just does `import { useAuth } from '@riai/canvas-contracts'` and uses the
> shell's shape directly — the core auth is wired once by `CanvasProvider` in `construct-ui/src/App.tsx`
> and reaches every plugin. The shims get deleted when the legacy auth consumers are gone.

This package itself is just **glue**:

- `src/index.tsx` — a `PluginModule` registering a single catch-all route
  `{ path: '*', bypassLayout: true, component: React.lazy(LegacyApp) }`. The shell's overridable
  built-ins (`computeBuiltinVisibility`) let this `*` own the whole path space.
- `src/LegacyApp.tsx` — the old provider tree (`ThemeProvider → AuthProvider → ProjectsProvider`)
  wrapping `LegacyRoutes`. Brings the old app's styles + monaco env.
- `src/LegacyRoutes.tsx` — re-hosts the old `web` route config via **`useRoutes`** (not
  `createBrowserRouter`) so it nests under the Canvas shell's `BrowserRouter` (no second router).

`bypassLayout: true` because the legacy app brings its own chrome (sidebar/header); we don't draw
the Canvas shell chrome on top of it.

## The migration path (how this package shrinks to nothing)

1. Pick a page from `web`. Rebuild it as a standalone `@riai/canvas-*` plugin under `construct-ui/packages/<feature>`
   — with tests, stories, examples, proper design-language isolation.
2. The new plugin registers its **specific** path (e.g. `/agents`). React Router ranks it above this
   bridge's `*`, so the shell renders the new plugin for that route automatically — no change here.
3. Repeat. As pages move out, this bridge covers fewer and fewer routes.
4. When every page has been migrated, this package + the `../web` aliases + `web/` itself are removed.

**Full per-page migration guide:** [`construct-ui/docs/MIGRATION.md`](../../docs/MIGRATION.md) — the page
inventory, where shared code goes (framework vs `construct-ui/src/shared` vs plugin-local), the step-by-step
recipe, sequencing, and a tracker. Point an AI at it: *"let's start migrating the marketplace."*
See also `spec/canvas-riai-separation-plan.md` (repo root) for the overall program.

## Running

From `construct-ui/`: `pnpm dev`. The **first** start is slow — Vite pre-bundles the old app's heavy
deps (monaco/pdfjs/mermaid) once; it's cached after. Full functionality needs the backend on
`:8000` (dev server proxies `/v1 /api /login /logout`).

## Known interim rough edges

- Old `web` smell: 3 `import X from "/images/*.svg"` (public-asset imports) work in dev but break a
  strict production build — fixed when those pages are migrated.
- Dev-only `window` stubs from `web/src/main.tsx` (triggerJourneyEvent, __injectMcpUI, …) are not
  reproduced here; you may see harmless console warnings before a page wires the real impl.
