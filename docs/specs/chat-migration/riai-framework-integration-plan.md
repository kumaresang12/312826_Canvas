# RIAI Framework — Integration & Packaging Plan

> **Status:** Proposed. Source of truth for the *structural* changes to
> `312826_Canvas/riai-framework` needed to host the chat/journey feature as a
> reusable, standalone-embeddable capability.
> **Validated by:** the working POC in `/Documents/Reinvention AI/chat-journey-reference`
> (runnable, 22 passing tests). This spec promotes that proven shape into the
> real framework.
> **Companion spec:** `docs/specs/chat-migration/journey-migration-playbook.md` (how the `web/`
> code is actually moved in). This doc is the *container*; that doc is the
> *contents*.

---

## 0. Execution guide — read first (for the AI agent running this spec)

You are implementing the **framework container** for the chat/journey feature.
This is a self-contained brief; you are not expected to remember any prior
conversation.

**Orient yourself (read, in order):**
1. `312826_Canvas/CLAUDE.md` — workspace rules and the framework dependency law.
2. This spec, end to end.
3. The **proven reference implementation**:
   `/Users/billy.j.criddle/Documents/Reinvention AI/chat-journey-reference/`
   — a runnable, 22-test POC of exactly the shape you're landing. Read its
   `README.md` and `docs/06-PACKAGING.md`. **Its `src/packages/` is the literal
   starting code you port in (F3).**
4. The existing framework specs in `spec/` for prior intent.

**Target repo:** `312826_Canvas/riai-framework` (pnpm workspace,
`@riai/canvas-*` packages).

**Ground rules:**
- Work on a branch (or git worktree) of `312826_Canvas`. Never commit to the
  default branch.
- Keep the **agnostic core agnostic**: `@riai/canvas-contracts`,
  `@riai/canvas-ui`, and the shell *host* must not gain chat/journey-specific
  code. The chat feature lives in `shell/src/chat/**` only.
- The **boundary lint rule is law**: `shell/chat/**` must never import
  `shell/host/**` (§7). Add it early (F4) and keep it failing CI until satisfied.
- Co-locate vitest tests with source; a change ships with its test.
- Do **not** leave dev servers running in the background.
- One PR per F-step. Each PR states which acceptance items (§10) it satisfies.

**Scope of THIS spec's run = F1–F6 and F8** (§11). That builds the
empty-but-proven container + the standalone-embed proof.
- **F7 is a pointer to a separate run** — executing
  `docs/specs/chat-migration/journey-migration-playbook.md` (the actual `web/` logic move). Do NOT
  start it here.
- **F9 (construct-ui cutover)** happens at the end of the migration playbook
  (its Stage 14), not here.

**Definition of done for this run:** every box in §10 ticked, on a branch, with
the standalone-embed smoke app and bundle-analysis check green in CI.

**Suggested kickoff prompt (paste this into a fresh session):**
```
Execute docs/specs/chat-migration/riai-framework-integration-plan.md against 312826_Canvas/riai-framework.
First read its §0 execution guide and the chat-journey-reference POC it points to.
Do steps F1–F6 and F8 only (F7 and F9 are separate runs). Work on a new branch,
one PR per F-step, run the boundary lint + tests at each gate, and stop at the §10
acceptance checklist for my review. Do not start the migration playbook (Spec 2).
```

---

## 1. Purpose

The RIAI backend is a **universal orchestrator**: any client (construct-ui,
UMP, or an external integrator) gets a `chatId` and the same journey semantics.
The chat+journey UI is therefore the **canonical front-end client of that
backend** and must be:

1. consumed by `construct-ui` inside the full host, **and**
2. importable standalone by an external integrator who has only a backend
   config + a `chatId`, with **no host, router, or auth dragged in**.

This plan delivers both from **two packages** — no package sprawl — using
subpath exports. It is the decision recorded in
`chat-journey-reference/docs/06-PACKAGING.md`, applied to the real repo.

---

## 2. Current vs target

### Current `riai-framework/packages`
| Package | Scope today |
|---|---|
| `@riai/canvas-contracts` (`shell-contracts/`) | TS interfaces only — the seam (auth, routes, plugin) |
| `@riai/canvas-ui` (`ui/`) | shared components + Tailwind tokens |
| `@riai/canvas-shell` (`shell/`) | host: auth, router, plugin lifecycle |
| `@riai/canvas-plugin-vite`, `plugins/`, `cli/`, `create-app/`, `federation/` | build/scaffold/runtime-loading |

### Target (delta only)
| Package | Change |
|---|---|
| `@riai/canvas-contracts` | **Add** a generic `EventChannel<E>` interface (types only). Nothing else. |
| `@riai/canvas-ui` | **Add** the RIAI design tokens + the dumb primitives chat/journey renderers need (migrated from `web/`), plus keep/confirm `ComponentOverrideRegistry`. |
| `@riai/canvas-shell` | **Add** an internal `chat/` feature tree (the chat+journey brains, backend client, default renderer, `ChatJourney` facade) and a generic `createEventChannel` impl. **Add a `./chat` subpath export.** Host stays at `.`. |
| others | unchanged |

**Net new packages: zero.** Net new published *entry points*: one (`@riai/canvas-shell/chat`).

> The agnostic core (`contracts`, `ui`, `shell`-host) stays agnostic so UMP and
> other consumers are unaffected. The chat feature is **backend-coupled,
> frontend-agnostic** and lives inside the shell as folders.

---

## 3. `@riai/canvas-contracts` changes

Add one generic, runtime-free interface (mirrors
`chat-journey-reference/.../contracts/channel.ts`):

```ts
// @riai/canvas-contracts
export interface EventChannel<E> {
  publish(event: E): void;
  subscribe(handler: (event: E) => void): () => void;
}
```

- Stays types-only — honours the existing "no runtime code in contracts" law.
- The concrete `createEventChannel<E>()` impl lives in `@riai/canvas-shell`
  (runtime), not here.
- RIAI domain event types (`JourneyEvent`, `ChatMessage`, `StrategyFlowDocument`)
  do **NOT** go here — they are product/backend vocabulary and live inside the
  shell's `chat/` tree.

**Decision point D1:** keep `EventChannel` in `@riai/canvas-contracts` (chosen —
it's the generic seam primitive) vs. inline it in the shell. Recommended:
contracts, because inter-feature messaging is a framework capability other
features (and UMP) will reuse.

---

## 4. `@riai/canvas-ui` changes

The design-system team's Untitled UI work lands here. For chat/journey we need:

- **Design tokens** migrated from `web/` (currently `cream-*`/`ink-*` Tailwind
  tokens — see `web/` Tailwind config) → the canonical token set in `canvas-ui`.
- **Dumb primitives** the renderers consume: `Surface`, `Card`, `Button`,
  `TextField`, `StatusDot`/badge, message `Bubble`, `Avatar`, `Dropdown`,
  `EllipseLoader`, `Toast` (the last three already exist in `web/` via
  `@reinvention-ai/canvas-core` — re-home them).
- **`ComponentOverrideRegistry`** confirmed present (already in the spec) so a
  consumer can swap a primitive globally without forking.

Rules (unchanged from framework law):
- `canvas-ui` has **no** dependency on shell or contracts.
- No business logic, no stores, no knowledge of chat/journey.

**Decision point D2:** the journey-flow canvas rendering (React Flow / xyflow
based, DOM-measured layout) — does the *graph renderer* live in `canvas-ui` as a
primitive, or in the shell's `chat/` tree as feature UI? Recommended: the
**generic graph/flow primitives** (node card, edge, pan/zoom container) go in
`canvas-ui`; the **journey-specific composition** (phase/step layout, which
node maps to what) stays in `chat/renderers`. See migration playbook Stage 10.

---

## 5. `@riai/canvas-shell` changes

### 5.0 Scope — Chat is the reusable unit; the journey canvas is a CONSUMER

The reusable thing is **Chat** (a conversation with the RIAI backend), NOT
chat+journey bundled. The **journey-flow canvas** (the strategy graph) is a
**consumer**: it subscribes to `JourneyEvent`, fetches/transforms the journey,
and renders the graph — and it lives in the **Journey product**
(`construct-ui` / journey plugin), not in `@riai/canvas-shell/chat`.

This is what makes the unit genuinely reusable: **AMS (a new MFE) wants the chat
surface, not a strategy-journey graph.** So the journey transforms + journey
store + canvas renderer are the *Journey consumer's* concern. (The POC and the
current branch colocate them under `shell/chat/journey/` for demonstration;
during migration they relocate to the consumer and `./chat` becomes chat-only.)

### 5.1 Internal structure (folders, not packages)

```
shell/src/
  contracts/                createEventChannel impl  (uses @riai/canvas-contracts EventChannel)
  chat/                     ← the RIAI-reusable CHAT feature (the "./chat" export)
    contracts/              JourneyEvent + ChatMessage/SSEMessage + ChatHostAdapter + ChatSideEffects
    core/                   chat brain: streamReducer + chatStore + ChatHostAdapter PORT
    security/               secret masking (PAT/JWT), sanitize, SafeHtml, useSecureChatInput
    backend/                the RIAI backend client (implements the adapter: SSE + HTTP)
    renderers/              default chat skin (composer, message list, bubbles — from @riai/canvas-ui)
    features/               sub-features (mcp-ui, hitl, upload, artifacts, …)
    Chat.tsx                standalone chat facade  → "./chat" export
    index.ts                "./chat" entry
  host/                     existing host (auth/router/plugin lifecycle) → "." export

construct-ui/ (the Journey CONSUMER — not in the framework)
  journey transforms (fromApi/fromSteps/normalize) + journeyStore + the canvas renderer,
  subscribing to JourneyEvent. AMS is a second consumer (chat only, no canvas).
```

The chat **contracts** seam has three parts (all in `chat/contracts`, RIAI-
specific so NOT in the generic `@riai/canvas-contracts`):
- **`ChatHostAdapter`** — the network I/O port (`createMessageStream`, `getSession`,
  `getHistory`, optional HITL/rename). The store depends on it; the backend
  client implements it; a consumer (Journey, AMS) injects their own.
- **`ChatSideEffects`** — host callbacks for non-network reactions
  (`onConversationTitle`, `onMcpCanvasPayload`, `onStrategyFlowDocument`,
  `onHitlPending`). The clean seam for "chat tells the host something happened".
- **`JourneyEvent` + `EventChannel`** — the typed chat→consumer domain channel.

> Reaffirmed (supersedes the parallel plan): the chat **brain lives here in the
> shell**, exposed via `./chat`. It does **not** live in `@riai/canvas-ui` —
> `canvas-ui` is dumb components only and must not own stores/reducers (and
> can't, since it may not depend on `@riai/canvas-contracts` where the types
> live). `shell/chat` is the only placement consistent with the layer rules.

### 5.2 Subpath exports (the key mechanism)

```jsonc
// @riai/canvas-shell  package.json
"sideEffects": false,
"exports": {
  ".":      { "types": "./dist/host/index.d.ts", "import": "./dist/host/index.js" },
  "./chat": { "types": "./dist/chat/index.d.ts", "import": "./dist/chat/index.js" }
}
```

- `./chat` must **never** import from `host/`. Enforced by lint (§7).
- `sideEffects: false` + that rule ⇒ importing `@riai/canvas-shell/chat` tree-
  shakes the host out of an external client's bundle.

### 5.3 Build config

- The shell build (tsup/vite-lib) must emit **two entry bundles** (`host`,
  `chat`) with separate `.d.ts`. Update `@riai/canvas-plugin-vite` / the shell's
  build script for multi-entry.
- Validate tree-shaking with a bundle-analysis check: a fixture that imports
  only `@riai/canvas-shell/chat` must produce a bundle that contains **no**
  router/auth symbols (see acceptance §10).

### 5.4 Consumption model — Decision point D4 (DEFERRED, do not over-engineer now)

How a consumer gets chat:

- **Compile-time import** (supported today): a consumer `import`s
  `@riai/canvas-shell/chat`; the bundler includes chat in *that consumer's*
  bundle. This is how `construct-ui` consumes it and how any other MFE/app would
  via npm/workspace. **Zero extra work — it's what `./chat` already gives us.**
- **MF runtime-shared remote** (NOT built): chat exposed as a Module-Federation
  shared module, built/deployed once and shared across MFEs at runtime.

> **Note (clears up a common conflation):** the framework packages
> (`shell`/`ui`/`contracts`) are **npm libraries consumed at compile time**.
> Module Federation in the shell is a *separate* mechanism — the shell as an
> **MF host loading plugin/MFE remotes at runtime** (Phase 2; `remotes` is
> currently empty). The packages are **not** "installed via MF".

**D4 — defer.** With only one MF use case (AMS), **do not** federate chat now.
Ship via compile-time import: **AMS imports `@riai/canvas-shell/chat` exactly
like `construct-ui` does.** Revisit MF-shared-chat only when multiple
independently-deployed MFEs use chat and the cost actually bites:

| If multiple MFEs bundle chat compile-time | The bite (revisit D4 then) |
|---|---|
| chat ships once **per MFE** | larger total download when several MFEs load together |
| each MFE pins its own chat version | runtime version drift between MFEs |
| update chat → **rebuild every MFE** | no independent chat redeploy |

Exposing chat as an MF shared/exposed singleton (the fix) is **additional
Phase-2 work** (shell `exposes`/`shared` config + singleton handling) — not in
scope now, but **called out so it doesn't ambush us later.**

**Why the package is primary, not MF (ties back to the founding requirement).**
The original goal was to expose the **brains** — `createChatStore`, hooks,
ports, reducer — *and* the override seams (`renderer` prop, tokens,
`ComponentOverrideRegistry`), so consumers reuse the logic and bring their own
UI/styles. That is fundamentally a **compile-time package API** (you compose
against hooks/stores in your own typed code, and inject overrides at build
time). MF can deliver a *rendered* remote at runtime but **cannot give you that
composable, typed, override-friendly surface** — so an MF-only path would lose
the brains-exposure capability we set out to build. Therefore:

- the **npm package is the source of truth** and already exposes the brains
  today (`@riai/canvas-shell/chat` → `createChatStore`, ports, reducer, default
  renderer, `renderer` override). This serves `construct-ui`, AMS, *and* the
  bring-your-own-UI case.
- **MF, when needed, is a thin standalone build that `exposes` selected entries
  from this same package** (the `<Chat/>` widget and/or the brains) — additive
  delivery, **not a second implementation**.
- you **cannot do MF-shared-chat well without the package existing first** — so
  building the package now and deferring MF is the correct order regardless.
  "Support both" = **package always; MF as an optional runtime wrapper over it.**

---

## 6. The RIAI backend wire-contract

`chat/backend/` is the **only** place that knows the backend's wire shape (SSE
event types, journey-details schema, drafts, versions, hitl, execute). Because
external integrators now depend on this, the wire types are a **published
contract** and must not drift.

**Decision point D3 (needs backend team):**
- (a) Hand-write the wire types in `chat/backend/wire.ts` and review on change, or
- (b) **Generate** them from the backend's OpenAPI/JSON-schema as part of CI
  (recommended). A drift between front-end assumptions and backend reality is
  exactly the class of bug the `web/` retry-loops (`useHierarchicalJourneyFlow`
  3× empty-phase retry) are papering over today.

The transport/journey-api **ports** (interfaces the brains depend on) live in
`chat/core` and `chat/journey`; the **client** that implements them lives in
`chat/backend`. Production wires real SSE-over-fetch + HTTP; tests wire fakes.

---

## 7. Dependency-boundary enforcement (the law as lint)

Add an architecture test so the internal boundaries can't rot (e.g.
`eslint-plugin-boundaries` or `dependency-cruiser`):

```
@riai/canvas-contracts   →  (nothing)
@riai/canvas-ui          →  (nothing internal)            ; NOT shell, NOT contracts
shell/contracts          →  @riai/canvas-contracts
shell/chat/contracts     →  shell/contracts
shell/chat/core          →  shell/chat/contracts          ; NOT renderers/host/journey
shell/chat/journey       →  shell/chat/contracts          ; NOT renderers/host/core
shell/chat/backend       →  shell/chat/{core,journey}     ; implements the ports
shell/chat/renderers     →  shell/chat/{core,journey}, @riai/canvas-ui
shell/chat/features/*    →  shell/chat/{core,journey,contracts}, @riai/canvas-ui
shell/chat (facade)      →  shell/chat/*                  ; the "./chat" composition root
shell/host               →  shell/chat, @riai/canvas-ui    ; the "." composition root
```

Hard rule, fail CI: **`shell/chat/**` must not import `shell/host/**`.** That
single rule is what guarantees the standalone export stays host-free.

---

## 8. `construct-ui` consumption

- The RIAI product mounts the host: `import { ... } from "@riai/canvas-shell"`.
- New RIAI features remain plugins in `construct-ui/packages/` per existing
  plan; the chat/journey capability is consumed from the shell, not duplicated.
- `construct-ui` keeps linking framework **source** locally (no npm round-trip).

---

## 9. Versioning & release

- One version line for `@riai/canvas-shell` covering both `.` and `./chat`.
- `@riai/canvas-ui` versioned independently (design-system cadence).
- External embedders pin `@riai/canvas-shell` and accept its cadence — the
  accepted trade for not maintaining a separate `@riai/chat` package (see
  packaging doc). Promotion of `chat/` to its own package is a future option
  triggered only by a concrete external versioning need.

---

## 10. Acceptance criteria (tickable)

- [ ] `@riai/canvas-contracts` exports `EventChannel<E>` (types only); no runtime added.
- [ ] `@riai/canvas-ui` exports the migrated tokens + the primitive set the renderers need; depends on nothing internal.
- [ ] `@riai/canvas-shell` builds two entries; `package.json` `exports` has `.` and `./chat`; `sideEffects:false`.
- [ ] Lint rule fails the build if `shell/chat/**` imports `shell/host/**`.
- [ ] A fixture importing only `@riai/canvas-shell/chat` bundles with **no** router/auth code (bundle-analyzer assertion).
- [ ] `<ChatJourney backend={...} chatId={...} />` renders standalone in a bare React app (no host) — smoke test app in CI.
- [ ] `construct-ui` mounts the host and renders the same feature; parity with the standalone embed.
- [ ] Backend wire types are either generated from schema (preferred) or under explicit review (D3 resolved).
- [ ] Decisions D1–D3 recorded with owners. **D4 (consumption model) explicitly DEFERRED** — compile-time import for now; revisit MF-shared-chat when >1 MFE uses chat (§5.4).

---

## 11. Staged checklist (sequencing)

1. [ ] **F1** — Add `EventChannel<E>` to `@riai/canvas-contracts`.
2. [ ] **F2** — Add `createEventChannel` impl to `shell/contracts`.
3. [ ] **F3** — **Port the proven POC chat tree as the skeleton.** Copy
   `chat-journey-reference/src/packages/canvas-shell/src/{contracts,chat,host}`
   into `shell/src/`, and the POC's `canvas-ui` primitives/tokens into
   `@riai/canvas-ui` (merging, not clobbering). Wire `chat/index.ts` + the
   `./chat` export in `package.json` and the build. The result compiles and
   runs with the POC's **mock** backend/transforms in place — that is expected.
   The migration playbook (Spec 2) then replaces each mock with real `web/`
   logic, stage by stage, verified against the legacy oracle. This gives Spec 2
   a running start where every stage is "swap a mock for real + prove parity",
   not "build from nothing".
4. [ ] **F4** — Add the boundary lint rule (start enforcing before code lands).
5. [ ] **F5** — Migrate tokens + primitives into `@riai/canvas-ui` (unblocks renderers; coordinate with design team).
6. [ ] **F6** — Resolve D1–D3; record **D4 as deferred** (compile-time consumption now; MF-shared-chat is a Phase-2 revisit — §5.4). **TODO: confirm D4 next** when the AMS MFE consumption model is firmed up.
7. [ ] **F7** — Hand off to `docs/specs/chat-migration/journey-migration-playbook.md` for the actual feature move (Stages 1→14). Each playbook stage lands inside the folders created in F3.
8. [ ] **F8** — Add the standalone-embed smoke app + bundle-analysis check to CI.
9. [ ] **F9** — Wire `construct-ui` to mount the host feature; remove the parallel `web/` route at cutover (playbook Stage 14).

> F1–F6 + F8 are the *framework* work in this spec. F7 is the bridge to the
> migration playbook, which does the heavy lifting.
