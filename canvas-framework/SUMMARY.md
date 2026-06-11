# Canvas — Shell + Guest Framework (reference build)

**Read this first.** This is a working, reference implementation of the **Shell + Guest**
architecture from Camilo's analysis — built generically as a reusable framework
("Canvas"). It demonstrates, end-to-end, all three integration models the analysis laid
out (A → B → C), plus the cross-cutting shell services a host app needs.

It's a **pnpm-workspaces monorepo** (React 18 + TypeScript 5 + Vite 6). Nothing here is a
mock — every capability below is implemented and covered by tests (119 tests, plus an
opt-in generate→install→build e2e), and the MF path has been run host↔remote locally.

---

## TL;DR — the three models, and where each stands

| Model (from the analysis) | What it means | Status here |
|---|---|---|
| **A — Monorepo workspace** | Shell + guests as workspace packages, source-consumed, one build | ✅ Done (this repo) |
| **B — Published npm packages** | `@riai/canvas-*` published; a product app installs them as versioned deps and deploys independently | ✅ Proven — packages build to `dist` (ESM/CJS/`.d.ts`), and a standalone app builds + runs against the **built** packages |
| **C — Module Federation** | Shell (or any app) loads **remote** plugins at runtime from URLs (a "marketplace"), no host rebuild | ✅ Proven — a separately-built/served remote loads into a running shell with shared React |

The team's current build is essentially **C** (shell loads remotes). This repo proves C
works **and** adds B (a product like UMP can be its own deployable app that *consumes*
Canvas), so you get both: deploy the shell standalone with a marketplace of remotes,
**and** let product teams build apps on Canvas-as-a-package.

---

## What's in here

```
packages/
  shell-contracts/  @riai/canvas-contracts   — shared types + hooks (the seam): useAuth, usePlugins,
                                            useFeatureFlag, RouteManifest, PluginModule, RuntimeConfig
  ui/               @riai/canvas-ui          — components, ThemeProvider, toasts (useToast), design tokens
  shell/            @riai/canvas-shell       — host: AppRoutes, CanvasProvider, pluginRegistry, DevPanel,
                                            NotFound, auth adapters, routing, plugin lifecycle
  federation/      @riai/canvas-federation — createPluginConfig(): builds a plugin as an MF remote (Phase 2)
  create-app/       @riai/canvas-create-app  — app scaffolder
  cli/              @riai/canvas-cli         — dev CLI: canvas new workspace | new plugin | new app | list plugins
  plugins/
    hello-world-plugin/   skeleton guest
    kitchen-sink-plugin/  every-feature showcase (useAuth, requiredGroups, bypassLayout, overrides,
                          themeTokens, useToast, useFeatureFlag, GuestErrorBoundary crash demo)
tests/                architecture (dependency law) · bundle · cli/scaffold · shell · e2e (opt-in)
docs/                 full guides (see index below)
```

---

## The core idea

1. **Plugins register themselves.** A plugin exports a `PluginModule` (routes + nav). The
   shell reads it and wires the router + sidebar automatically — no shell edits.
2. **Plugins can reskin.** `componentOverrides` (swap a shared component globally) and
   `themeTokens` (scoped CSS-var overrides) — without touching the shell or other plugins.
3. **One enforced rule (the dependency law).** Plugins depend only on `@riai/canvas-contracts`
   and `@riai/canvas-ui` — **never** `@riai/canvas-shell`. Enforced by `tests/architecture/`. This is
   what makes plugins independently buildable and (Phase 2) independently deployable.

---

## Capabilities (all implemented)

- **Plugin auto-discovery** — drop a package in `packages/`, it's registered (no wiring).
- **Lazy plugins** — page components are `React.lazy` → code-split, fetched on navigation;
  the manifest (routes/overrides) loads eagerly so global overrides apply at boot.
- **Auth** — BFF-cookie model (browser holds no tokens) + an offline dev adapter; `useAuth`.
- **`CanvasProvider`** — one-stop host bootstrap: auth + plugin registry + toasts + feature
  flags, an async `init({ user })` hook, and a `splash` until boot completes.
- **Shell services** — `useToast` (notification stack), `useFeatureFlag`/`useFlags`,
  a built-in **404 page** and **top-level error boundary** (+ per-plugin `GuestErrorBoundary`
  so one plugin crashing never takes down the app). All overridable.
- **Feature flags + plugin enablement** — `VITE_CANVAS_FLAGS`, `VITE_CANVAS_DISABLED_PLUGINS`.
- **DevPanel** (dev-only ⚡) — live plugin registry, dependency-law diagram, plugin-loading
  breakdown, and bundle sizes (incl. drilling the `app` chunk into framework vs React vs your code).
- **Design-language isolation** — per-plugin tokens/overrides; tokens + reset ship with `ThemeProvider`.

---

## How to use it

**Run the demo shell** (hello-world + kitchen-sink loaded):
```bash
pnpm install
pnpm dev          # http://localhost:5173  — open the ⚡ DevPanel
```

**Create a product app** (Option A/B consumer):
```bash
tsx packages/cli/src/index.ts new workspace my-product   # → ../my-product (app + canvas)
cd ../my-product && pnpm install && pnpm dev
```

**Add a plugin** (auto-discovered, code-split):
```bash
tsx canvas/packages/cli/src/index.ts new plugin my-feature --outdir packages
pnpm install
```

**Publish Canvas as packages (Option B):**
```bash
# point @canvas at your private registry (.npmrc), then:
pnpm build               # builds all four packages to dist
pnpm publish:packages    # publishes contracts, ui, federation, shell
# a product app then installs "@riai/canvas-shell": "^x" etc. — no vendored copy.
```

**Load remote plugins at runtime (Option C / marketplace):** build a plugin as a remote,
serve its `remoteEntry.js`, and list it in `VITE_CANVAS_PLUGINS` — see
[docs/module-federation.md](./docs/module-federation.md) for the full local run-through.

---

## Relationship to the analysis

Built against Camilo's requirements (R1–R8). Delivered: the `@riai/canvas-contracts` seam,
design-language isolation (overrides + tokens), runtime isolation (error boundaries),
multi-guest readiness, no-big-bang migration path, and A→B→C all proven.

**Deliberate deviations (worth knowing):**
- **Naming** `@riai/*` → `@riai/canvas-*` (made it a generic, reusable framework).
- **No separate `@riai/ump-ui`** — per the later "force one design language + allow overrides"
  decision, guests reskin via `componentOverrides`/`themeTokens` on the shared `@riai/canvas-ui`.
- **The shell uses inline styles + CSS custom properties — not Tailwind.**

---

## Honest status / open follow-ups

- **Publishing** is wired and proven locally (built packages, `publish:packages` script), but
  the actual `npm publish` to a **private registry** needs your registry + credentials.
- **CLI scaffold for the B model** — `new workspace` currently vendors a Canvas *source copy*
  (great for dev-against-source); a "create an app that depends on the *published* `@riai/canvas-*`"
  scaffold mode is the natural next step once published.
- **Optional shell services not built** (deferred in the analysis too): `useModal`/`useConfirm`,
  breadcrumbs, `useShellNavigate`/base-path, analytics, i18n, an inter-plugin event bus. The
  contract pattern makes adding them mechanical.
- **BFF token-exchange (audience-scoped tokens)** is backend work — out of scope for this UI
  framework, which is ready for it via the auth-adapter abstraction.

---

## Docs

Start in [docs/README.md](./docs/README.md). Highlights:
- [creating-an-app.md](./docs/creating-an-app.md) — build a product on Canvas
- [building-a-plugin.md](./docs/building-a-plugin.md) — anatomy of a guest plugin
- [module-federation.md](./docs/module-federation.md) — remote plugins (Phase 2), with a local run-through
- [shell-services.md](./docs/shell-services.md) — CanvasProvider, toasts, flags, 404/error boundary, DevPanel
- [cli.md](./docs/cli.md) · [configuration.md](./docs/configuration.md) · [auth.md](./docs/auth.md)
- [architecture.md](./docs/architecture.md) · [design-language.md](./docs/design-language.md) · [testing.md](./docs/testing.md)
- `AGENTS.md` — rules/patterns for AI assistants working in the repo
