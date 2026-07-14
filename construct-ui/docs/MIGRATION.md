# RIAI `web` → Canvas plugins — Migration Guide

**Audience:** any engineer (or an AI assistant they point at this file).
**Goal:** move every page of the legacy `web` app into the new Canvas plugin architecture in
`construct-ui`, rebuilt properly (tests, stories, examples, offline), until `web/` can be deleted.

> **How to use this with an AI:** open this file and say e.g. *"let's start migrating the
> marketplace"*. The AI should: find the page in the inventory (§4), read its real dependency tree
> in `web/src`, classify each dependency using the rule in §3, then follow the recipe in §5.

---

## 1. The model (where we are)

`construct-ui` runs the Canvas shell (`@riai/canvas-*`). The **entire live `web` app** is currently hosted by
one interim plugin, `packages/legacy` (`@riai/legacy`), which **references `../web` source** (it does
NOT copy it). See [`packages/legacy/README.md`](../packages/legacy/README.md).

```
web/  (LIVE source of truth, teams keep working here)
  │  referenced via aliases (@ → ../web/src, @reinvention-ai/canvas-core → ../web/library)
  ▼
construct-ui  ── @riai/legacy  (catch-all `*` plugin — hosts everything not yet migrated)
         ── packages/<feature>  (real migrated plugins — each owns its specific route)
```

**Strangler mechanism:** a migrated plugin registers its **specific** path (e.g. `/marketplace`).
React Router ranks it above the legacy `*`, so the shell serves the new plugin for that route
automatically — **no change to the legacy bridge**. The bridge shrinks as pages move out.

**Process (decided 2026-06-10):** push the bridge state to **main as the new source of truth** first
(web still intact → nobody breaks; everyone rebases onto it), then migrate + **delete from `web`
incrementally**, pushing and testing each unit. Do **not** copy web's code wholesale or delete `web/`
in one go. `web` standalone is being retired (construct-ui is the deploy target); each migration shrinks
`web` for real, and `web/` disappears when the last unit is out.

**Shim discipline (so this isn't double effort):** `web` cannot import `@riai/canvas-*`. So **pages are
moved** into plugins and deleted from web (no bridge). Only **cross-cutting shared infra that
remaining web pages depend on** (auth, the API client) gets a thin **construct-ui-boundary shim** — the
only place that can wire still-in-web code to the framework. Those shims are few and transitional;
each is deleted when its last consuming page migrates. See **auth** below as the worked example.

### ✅ Done: auth (the first framework adoption + web shrink)

`construct-ui/vite.config.ts`'s `legacy-auth-shim` plugin redirects web's `useAuth` / `AuthProvider` /
`ProtectedRoute` to shims in `packages/legacy/src/shims/auth/` backed by the shell's
`@riai/canvas-contracts` `useAuth` (BffCookieAdapter / Offline dev). The now-dead web auth files
(`useAuth`, `AuthProvider`, `ProtectedRoute`, `useTokenRefresh`, `useIdleSessionManager`, `BffAuthAPI`,
`KeycloakAPI`, `pkce`) were **deleted from `web`**. Kept: `authUtils`, `keycloak.config`,
`AuthSkeletonScreen`, `AuthCallback`, `types` (still used by the login/callback/logout pages, which
migrate with the auth-page retirement). Follow-up: shim doesn't sync `notificationStore.setCurrentUser`
(avoids a circular import) → notifications won't populate until `notificationStore` migrates (no crash).

### ✅ Done: sidebar (shell now owns chrome; legacy sidebar suppressed)

The shell sidebar (`@riai/canvas-shell`) now owns the full navigation chrome — projects, chats,
favorites, archive, and federated remotes. The legacy `web/` sidebar is suppressed via the
`hideLegacyChrome` prop on `LegacyApp.tsx` (controlled by `VITE_NEW_SIDEBAR`). Key pieces:

- `construct-ui/src/sidebar/RiaiSidebarAdapter.ts` — implements `SidebarDataAdapter`, maps RIAI BFF
  endpoints to framework types (`ChatEntry`, `ProjectEntry`, `FavoriteEntry`).
- `construct-ui/src/sidebar/selectors.ts` — `selectRiaiRecentChats`, `selectServiceNowChats`,
  `selectCollabChats` partition the chat list by `created_from`/`type` (RIAI backend concepts, so
  these selectors live here, not in the framework).
- `construct-ui/src/components/AppSidebar.tsx` — overrides the shell's default sidebar to add RIAI
  product nav links (New Chat, Dashboard, Marketplace, Projects, Agents, Favorites) that are not
  driven by the plugin registry.
- `construct-ui/src/App.tsx` — wires `RiaiSidebarAdapter` into `<CanvasProvider sidebar={...}>`.

**Rollback:** set `VITE_NEW_SIDEBAR=false` to restore the legacy `web/` chrome instantly (no
redeploy needed). Omitting the variable or any other value keeps the new sidebar active.

**Still in `web/` pending QA sign-off and deletion (S6 of the sidebar spec):**
- `web/src/components/Sidebar.tsx` — the 2947-line legacy monolith
- `web/src/styles/app-shell/sidebar.scss`
- Sidebar-only hooks/stores (`useConversationTitleByChatStore`, `useSidebarGroupStore`, and any store
  only read by `Sidebar.tsx`)

**Known follow-ups** (tracked in the sidebar spec's validation checklist):
- Navigation state for `journey_id` items (click handlers for opening specific journeys/chats
  from the sidebar — `journey_ids` are on `ChatEntry` but the sidebar does not yet pass them
  to navigation).
- `createChat` surface in the sidebar (New Chat button behaviour for different chat types).
- Navigation state for `journey_id` items (click handlers for opening specific journeys/chats
  from the sidebar).

---

## 2. The three homes for code

Every file you touch ends up in exactly one of these. Picking correctly is the whole game.

| Home | What goes here | Examples |
|---|---|---|
| **`312826_Framework` (`@riai/canvas-*`)** | Product-agnostic. **Any** module (not just RIAI) would want it unchanged. Respects the Dependency Law. Lives at https://github.com/Accenture-NEU/312826_Framework | Generic UI primitives, the plugin/route contracts, shell capabilities, the canvas engine, generic hooks (`useDebounce`). |
| **`construct-ui/src/shared/`** (a RIAI-internal shared lib) | RIAI-specific, but used by **more than one** RIAI plugin. | RIAI API client, RIAI auth glue, cross-cutting stores (notifications, favorites), RIAI brand tokens/icons. |
| **The plugin itself** (`construct-ui/packages/<feature>/`) | Used by **only that one** page/feature. | A page's bespoke components, its page-specific store/hooks, its mock data. |

### The decision rule (apply to every dependency)

> **"Would a non-RIAI module want this, unchanged?"**
> - **Yes** → `312826_Framework` (contribute up; gate it against the Dependency Law + CI `dependency-rules.test.ts`).
> - **No, but ≥2 RIAI plugins need it** → `construct-ui/src/shared/`.
> - **No, only this feature uses it** → keep it inside the plugin.

When unsure, **start it in the plugin**; promote to `shared/` on the *second* consumer, and up to the
framework only when it's truly generic. Premature promotion to the framework is the main risk (it
re-pollutes the framework with product concerns).

---

## 3. Source layout to create in `construct-ui` (on first migration)

```
construct-ui/
  src/
    shared/            ← create on demand (RIAI-only shared code)
      api/             ← from web/src/api  (RIAI backend client)
      stores/          ← cross-cutting stores promoted here when a 2nd plugin needs them
      auth/            ← RIAI auth glue not handled by the shell
      icons/ theme/    ← RIAI brand assets (until/unless promoted to @riai/canvas-ui)
  packages/
    legacy/            ← the shrinking interim bridge
    marketplace/       ← migrated plugins, one per feature
    agents/
    ...
```

---

## 4. Page inventory & proposed plugins

From `web/src/router/paths.ts` + `routes.tsx`. **Effort:** S(≤1d) · M(2–4d) · L(~1wk) · XL(multi-wk).
"Blocked by" = shared infra that should be extracted first (§6).

### Migrate as plugins (product pages)

| Proposed plugin | Route(s) | web page(s) | Effort | Notes / coupling |
|---|---|---|---|---|
| `worklist` | `/worklist` | WorklistPage | **S** | Small, near-leaf. Good **first migration / reference recipe**. |
| `favorites` | `/favorites` | FavoritesPage | **M** | Large file but mostly self-contained; uses `useFavoritesStore` (promote to shared). |
| `marketplace` | `/marketplace` | MarketplacePage | **M** | Uses `marketplaceAgentsStore`, API client. |
| `collections` | `/collections`, `/archive` | CollectionsPage | **M** | Lists + archive variant. |
| `prompt-library` | `/prompt-library` | PromptLibrary | **M–L** | Big page; markdown rendering. |
| `support` | `/support` | HelpSupportPage (+ helpSupportData) | **M** | Mostly static data; candidate for the shell's built-in Support slot. |
| `home` | `/home` (+ `/early-preview`) | HomePage, EarlyPreviewPage | **M** | Could become the shell home (`/`) — see §7 note on reserved routes. |
| `dashboard` / `ams` | `/dashboard`, `/ams-incidents` | DashboardPage, AmsDashboardPage | **M** | `dashboard/` components, AMS session hydration store. |
| `agents` | `/agents`, `/agents/new`, `/agents/:id`, `/review-and-publish` | AgentsPage, AgentNewPage, AgentDetailPage, ReviewAndPublish | **L** | `agent-creation/` components; multi-route. |
| `projects` | `/projects`, `/projects/:id`, `/archive/:id` | ProjectsPage, **ProjectDetailPage (~128KB!)** | **XL** | Huge detail page; `project-configuration/` + `step-configuration/` components; deeply tied to stores. |
| `journey` / `canvas` | `/canvas`, `/strategy`, `/playground`, `/playground/:id` | CanvasPage, JourneyPage | **XXL** | **The core product.** Pulls `journey-flow/`, `canvas-workspace/`, `chat/`, `mcp/`, `collaboration/`, `llm-form-engine/`, `@reinvention-ai/canvas-core`, ~15 canvas/flow stores. A program in itself — do **after** the shared infra in §6. |

### Do NOT migrate as product plugins (retire / relocate)

| web page | Disposition |
|---|---|
| TypographyDemo, IconShowcasePage, DropdownDemo, SuccessToastExample, ExampleScreen, Loader | **Drop.** These are component demos → become **Storybook stories/examples in `@riai/canvas-ui`** (or the owning package), not routes. |
| LoginPage, AuthCallback, AuthLogoutPage, UnauthorizedPage | **Retire**, don't port. Auth becomes the shell's **BFF-cookie `CanvasProvider`/`useAuth`** (Phase 3.4). Keep them in the legacy bridge until auth is switched over. |
| NotFoundPage | **Drop** — the shell provides a 404 (overridable). |

---

## 5. The per-page migration recipe (AI-runnable)

Given a target (e.g. "marketplace"):

1. **Locate.** Find the route(s) in `web/src/router/routes.tsx` + `paths.ts` and the page file(s) in
   `web/src/pages/`. Record the **exact path(s)** the plugin must claim.
2. **Trace deps.** From the page file, follow imports and build the dependency tree:
   components, hooks, stores, contexts, `api/`, `@reinvention-ai/canvas-core`, icons, styles.
   (`grep -rn "from '" web/src/pages/MarketplacePage.tsx` and walk outward.)
3. **Classify** each dependency with the §3 rule → framework / `construct-ui/src/shared` / plugin-local.
   Write the classification down in the plugin's `README.md` before coding.
4. **Scaffold** the plugin:
   `pnpm canvas new plugin marketplace --outdir packages`
   then `pnpm install`. (Auto-discovered by `src/plugins/index.ts`.)
   The `canvas` CLI is `@riai/canvas-cli` from the Framework repo. If not installed, run:
   `tsx ../../312826_Framework/frontend/packages/cli/src/index.ts new plugin marketplace --outdir packages`
5. **Build the page** in the plugin, rebuilt to standard — don't just copy:
   - Page + plugin-local components/hooks/stores live in the plugin.
   - Shared deps imported from `@riai/canvas-ui` / `@riai/canvas-contracts` or `@/shared/*`.
   - **Add: unit tests, a Storybook story, an example/fixture, offline mock data**, and design-language
     isolation (`themeTokens` if it needs RIAI brand scoping).
6. **Register routes.** In the plugin's `PluginModule.routeManifest`, claim the page's specific
   path(s) with `navLabel`/`navIcon`. These override the legacy `*` automatically.
7. **Providers/state.** If the page needs RIAI contexts/stores, the plugin mounts them itself, or
   consumes a provider promoted to `construct-ui/src/shared` (mounted once in `App.tsx` or a shared layout).
   Avoid per-route provider remounts (mount above the routes).
8. **Verify parity** against the live legacy version (run both, compare). Confirm the shell now serves
   `/marketplace` from the new plugin (DevPanel shows it registered).
9. **Shrink `web`** (coordinated — see §7): once at parity and construct-ui is the deploy target, remove the
   page + now-unused deps from `web/` so the legacy bridge stops carrying it.
10. **Track.** Tick it off in §8 and note any code promoted to `shared/` or the framework.

**Definition of done (per page):** route served by the new plugin · tests + story + example present ·
parity with legacy confirmed · shared code classified & placed · page removed from `web` (or scheduled).

---

## 6. Shared infrastructure (extract these to unblock the heavy pages)

These are depended on by many pages; classify + extract them deliberately. The Projects and
Journey/Canvas clusters are **blocked** until the relevant ones land.

| web area | Files | Likely home | Notes |
|---|---|---|---|
| `@reinvention-ai/canvas-core` **UI primitives** (Button, Input, Dropdown, TextArea, Toast, Typography, IconButton, ChatTextArea, EllipseLoader) | `web/library/components` | **`@riai/canvas-ui`** (framework) | Generic; already shared with the VS Code fork → strong framework case. Reconcile with existing `@riai/canvas-ui` components. |
| `@reinvention-ai/canvas-core` **engine** (canvas-engine/events/state, nodes, connections, types) | `web/library/core,nodes,connections` | **framework** (e.g. a `@riai/canvas-canvas-engine` pkg) *or* `construct-ui/src/shared` | Used by web **and** vscode-fork. If other modules want a node/canvas engine → framework; if it's RIAI-journey-specific → shared. Decide when the journey plugin is tackled. |
| `mcp/` (MCP console, integration, schemas) | 30 files | **own plugin** `@riai/mcp` or framework `@riai/canvas-mcp` | Called out as a future guest. Big subsystem. |
| `collaboration/` (yjs) | 2 + `components/collaboration` | framework capability or `construct-ui/src/shared` | Real-time collab is generic → framework candidate. |
| `llm-form-engine/` (dynamic forms from LLM metadata) | 11 files | **own plugin** or framework | Future guest; self-contained-ish. |
| `chat/` (+ `components/chat`) | chat UI/hooks | shared or part of `journey` plugin | Coupled to canvas/playground. |
| `stores/` | 24 zustand stores | mostly **`construct-ui/src/shared/stores`**; canvas/flow/chat stores → `journey` plugin | Cross-cutting (notification, favorites) → shared; feature-specific → plugin. |
| `contexts/` | 9 | with their plugin, or `shared` | JourneyFlow* → journey; Projects → projects/shared; Theme → shell. |
| `api/` | 7 (session-api etc.) | **`construct-ui/src/shared/api`** | RIAI backend client. |
| `hooks/` | 24 | split: generic → framework; RIAI cross-cutting → `shared`; page-specific → plugin | e.g. `useAuth` → shell; format/util hooks → framework. |
| `icons/` | 87 | `@riai/canvas-ui` icons (generic) or `construct-ui/src/shared/icons` (brand) | |
| `utils/`, `theme/`, `styles/`, `constants/` | — | generic → framework; RIAI → `shared`; brand tokens → `@riai/canvas-ui` theme or shell branding | The `--riai-*` token rename is its own deferred task. |

---

## 7. Sequencing & `web` deletion

**Suggested order:**
1. **Reference recipe** — migrate `worklist` (smallest) end-to-end *with* tests + story to prove and
   document the pattern. Refine this guide from what you learn.
2. **Leaf/CRUD pages** — favorites, marketplace, collections, support, prompt-library, dashboard/ams.
   These parallelize across people/AIs once the recipe is solid.
3. **Shared infra** (§6) — `api`, cross-cutting stores, `@riai/canvas-ui` reconciliation of canvas-core
   primitives. Unblocks the heavy pages.
4. **Medium** — home, agents.
5. **Heavy** — projects (after its stores/components are placed).
6. **Core cluster** — journey/canvas/strategy/playground + mcp + collaboration + llm-form-engine +
   canvas engine. Treat as its own project.
7. **Auth switch** — replace bespoke login with the shell's BFF-cookie auth; retire the auth pages.
8. **Delete `web`** — once nothing references it: remove `web/`, the `../web` aliases in
   `construct-ui/{vite.config.ts,tsconfig.json,tailwind.config.js}` + the `sync-public-assets.mjs` source,
   the `@riai/legacy` bridge, and the `web`/`web/library` entries in the **root**
   `312826_Canvas/pnpm-workspace.yaml` + `package.json` scripts.

**Coordination note:** "remove a page from `web`" (step 9 of the recipe) affects anyone deploying/working
on `web` standalone. Do it only once **construct-ui is the deploy target** and the plugin is at parity.
Until the cutover, a migrated route is simply *also* served by its plugin (overriding legacy) while the
page still exists in `web` — that's fine; the shrink is a deliberate, coordinated step, not automatic.

---

## 8. Migration tracker

Tick as completed. (Keep this current — it's the at-a-glance effort/▢progress view.)

- [ ] `worklist` (reference recipe)
- [ ] `favorites`
- [ ] `marketplace`
- [ ] `collections`
- [ ] `support`
- [ ] `prompt-library`
- [ ] `dashboard` / `ams`
- [ ] `home`
- [ ] `agents` (+ review-and-publish)
- [ ] **shared infra**: `api`, cross-cutting stores, `@riai/canvas-ui` ← canvas-core primitives
- [ ] `projects` (+ project/step configuration)
- [ ] **canvas-core engine** placement decision (framework vs shared)
- [ ] `mcp`
- [ ] `collaboration`
- [ ] `llm-form-engine`
- [ ] `journey` / `canvas` / `strategy` / `playground` (core cluster)
- [x] **auth core** → shell BFF auth via `legacy-auth-shim` (web auth impl deleted) ✅
- [ ] auth finish: retire login/callback/logout pages + remaining `authUtils`/`keycloak.config`
- [ ] demos → Storybook stories in `@riai/canvas-ui`; drop demo routes
- [ ] **delete `web/`** + aliases + bridge + root workspace cleanup

---

## 9. How realistic is this? (honest assessment)

**Realistic — as a phased program, not a quick task.**

- **High confidence / AI-runnable today (~8 pages):** worklist, favorites, marketplace, collections,
  support, prompt-library, dashboard/ams, home. These are list/detail/CRUD pages with shallow shared
  deps. The recipe in §5 works; an AI can do most of one in a sitting, human-reviewed.
- **Moderate:** agents (multi-route), and the **shared-infra extraction** (§6) — needs judgement
  (the §3 classification) but is mechanical once decided.
- **Hard / human-led with AI assist:** **projects** (the ~128KB detail page) and especially the
  **journey/canvas core cluster** (canvas engine + chat + mcp + collaboration + llm-form-engine + ~15
  stores). This is the bulk of the real effort and can't be one-shot — it needs the shared infra in
  place first and careful state handling.

**What makes it work:** the strangler bridge means **nothing has to land at once** — every migrated
page is independently shippable and verifiable against live legacy, and the work parallelizes across
people once the reference recipe exists. **The main risk** is mis-placing shared code (over-promoting
RIAI specifics into the framework); the §3 rule + the Dependency-Law CI test guard against it.

**Bottom line:** the demos and ~8 leaf pages are genuinely "point an AI at it and go." The canvas
cluster is a multi-week effort regardless of tooling — plan it as its own track, gated behind the
shared-infra extraction.
