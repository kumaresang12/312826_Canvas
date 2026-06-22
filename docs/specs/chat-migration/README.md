# Chat / Journey Feature — Status & Handoff

> Durable context for the chat+journey rearchitecture. Read this first if you're
> picking the work back up (human or AI). Last updated on branch
> `feat/RIAI-0000-canvas-chat-integration`.

---

## TL;DR — where we are

Migrating the legacy `web/` `/playground` strategy-journey + chat feature onto a
clean architecture: **headless brains (pure reducer + transforms + stores +
injectable ports) ↔ dumb renderer, joined by a typed `EventChannel`** that
replaces the legacy app's ~40 untyped `window` CustomEvents.

The work is split into **two parts**:

| Part | What | Status |
|---|---|---|
| **Part 1 — Framework integration** (Spec 1) | Build the host container in `riai-framework`: the seam, the chat feature skeleton, the standalone `./chat` export, linting, a Storybook workbench. | **Substantially done on this branch.** Remaining = 2 human gates. |
| **Part 2 — The migration** (Spec 2) | Replace the skeleton's *mock* logic with the real `web/` behaviour, stage by stage, validated against the live legacy app; then delete `web/`. | **NOT STARTED.** |

The architectural-risk parts (typed seam + host-free standalone export) are
**done and proven**. Part 2 is the large, careful grind that still lies ahead.

---

## For the team picking this up (authority + how to proceed)

**This branch + the two specs are the authoritative architecture for the chat
migration. Follow them.** You can complete the work end-to-end from here:
finish Part 1's open gates, then execute Part 2 (the migration playbook).

A parallel plan exists (`chat_framework_migration*.plan.md`). It converges with
this on ~80% (headless `createChatStore` + pure `streamReducer`, the typed
`JourneyEvent` channel, adapter/ports + DI, strangler + corpus/diff harness).
**Where it diverges from this architecture, this supersedes it** — most
importantly:

- **The chat brain lives in `@riai/canvas-shell/chat` (exposed via the `./chat`
  subpath), NOT in `@riai/canvas-ui`.** `@riai/canvas-ui` stays **dumb
  components only** (no stores, no reducers). Putting the store/reducer in
  `canvas-ui` also breaks the "ui must not depend on contracts" rule (the store
  needs the `SSEMessage`/`JourneyEvent` types) — `shell/chat` resolves that
  cleanly because the shell legitimately depends on both contracts and ui.

**Two improvements from that plan ARE adopted** (reflected in the specs):

1. **Chat-only scoping.** The reusable unit is **Chat** — not chat+journey
   bundled. The **journey-flow canvas is a *consumer*** that subscribes to
   `JourneyEvent` and renders the strategy graph; it lives in the Journey
   product (`construct-ui` / journey plugin), not in the chat export. **AMS is
   another consumer** that needs chat with no journey canvas. (On this branch
   the journey transforms/store currently sit in `shell/chat/journey/` — during
   migration they relocate to the Journey consumer; `@riai/canvas-shell/chat`
   becomes chat-only.)
2. **Security / secret-masking layer** (PAT/JWT masking, `useSecureChatInput`,
   `SafeHtml`, `sanitize`, `SecretMaskedNotification`) — a real `web/` feature
   the original plan here had missed. It belongs **inside the chat unit**
   (`shell/chat/security/`) — pure client-side behaviour, no API.

Also adopted: a **`ChatSideEffects`** host-callback interface (`onConversationTitle`,
`onMcpCanvasPayload`, `onStrategyFlowDocument`, `onHitlPending`) alongside the
network adapter and the typed channel — the formal seam for chat→host
reactions.

---

## The documents in this folder (sources of truth)

This folder (`docs/specs/chat-migration/`) is the single home for the chat
migration. Read in this order:

1. **This file (`README.md`)** — status & handoff (where we are, what's left).
2. **Part 1 — Framework integration plan (this branch implements it):** [`riai-framework-integration-plan.md`](./riai-framework-integration-plan.md)
3. **Part 2 — Migration playbook (not started):** [`journey-migration-playbook.md`](./journey-migration-playbook.md)

- **Runnable POC (the proven pattern, 22 tests):** a separate project at
  `chat-journey-reference/` — a **local reference implementation, not in this
  repo** (ask Billy for access). Its `docs/01..06` explain the pattern + how the
  real `web/` feature works today. The in-repo realisation of it is the chat
  tree on this branch (`riai-framework/packages/shell/src/chat/`).

---

## Part 1 — what this branch contains (DONE)

In `riai-framework`:

- **F1 — the seam.** `EventChannel<E>` in `@riai/canvas-contracts` (`shell-contracts/src/channel.ts`).
- **F3 — the chat feature**, ported from the proven POC into `packages/shell/src/chat/`:
  - `contracts/` — `createEventChannel`, RIAI domain types, the `JourneyEvent` union (3 variants).
  - `core/` — `streamReducer` (pure), `chatStore`, transport **port** (+ tests).
  - `journey/` — pure transforms (`fromSteps`/`fromApi`/`normalize`/`selectors`), `journeyStore`, journey-api **port** (+ tests).
  - `backend.ts` — the RIAI backend client implementing both ports (**MOCK-backed** — see "the mocks" below).
  - `renderers/DefaultChatJourney.tsx` — **placeholder** skin (inline styles; pending F5).
  - `ChatJourney.tsx` — the standalone facade; `chat/index.ts` — the `./chat` entry.
- **`./chat` subpath export** — `package.json` exports `.` (host) and `./chat` (standalone); 2nd tsup entry; `sideEffects` set; **host-free bundle proven** (0 router/auth symbols in `dist/chat`).
- **F4 — `chat ↛ host` boundary**, enforced two ways: `tests/architecture/dependency-rules.test.ts` (CI gate) **and** eslint-plugin-boundaries (editor) — verified it fires on a planted violation.
- **F8 — isolation + smoke**: `tests/bundle/chat-isolation.test.ts` (entry-graph host-free) + `ChatJourney.smoke.test.tsx` (mounts standalone, no host).
- **eslint** across the whole framework (`eslint.config.mjs`, flat config, eslint 9 + typescript-eslint + react-hooks + boundaries). `pnpm lint` = **0 errors, 10 warnings** (pre-existing debt grandfathered to warn — incl. real conditional-hook bugs in `ui/Sidebar.tsx` + `HeroBackground.tsx` worth fixing).
- **Storybook** workbench for the chat renderers (`packages/shell/.storybook/`, dev-only, **not shipped**): `Chat Journey/Default UI` (Playground + States: Empty/Loading/Journey Flow/Ask Mode) and `Chat Journey/Custom UI` (Bring Your Own Renderer — a bespoke override example in `renderers/examples/`).
- Added dep: `zustand@^5` (matches `web/`).

### Validate this branch
```bash
cd 312826_Canvas/riai-framework
pnpm exec vitest run            # full suite — 411 passing
pnpm lint                       # 0 errors, 10 (grandfathered) warnings
pnpm --filter @riai/canvas-shell build   # ./chat bundle is host-free
pnpm --filter @riai/canvas-shell storybook   # visual workbench, port 6007
```

---

## Part 1 — what's LEFT (the human gates)

- **F5 — design team.** Replace the placeholder `DefaultChatJourney` with the real Untitled UI skin built from `@riai/canvas-ui` primitives/tokens. The Storybook stories are their workbench; the brains + renderer contract don't change. (Also: build the `canvas-ui` component set + update MIGRATION/design docs.)
- **F6 / D3 — backend team.** Decide the RIAI backend **wire-contract** source of truth — ideally generated from the backend's OpenAPI/schema so the front-end types can't drift. This is the anti-drift decision that the legacy retry-loops are papering over today.
- Commit this branch + open the PR.
- (Nice-to-have) fix the grandfathered eslint hook bugs and remove them from the legacy baseline in `eslint.config.mjs`.

---

## The mocks that must become real (the Part 1 → Part 2 bridge)

This is exactly what is *fake* right now and must be replaced during the migration:

| Mock today | Becomes | Spec 2 stage |
|---|---|---|
| `backend.ts` `planReply` (fake assistant) + canned journey + `setInterval` streaming | real **SSE-over-fetch transport** + real **journey HTTP client** | Stages 4, 5 |
| `streamReducer` handles ~5 event types | all real SSE event types (system_generated, mcp-ui, metadata, link, …) | Stage 3 |
| `journey/` transforms (simplified) | port the real `journeyFlowFromApi` / `fromSteps` / `normalize` / CRUD | Stage 2 |
| `contracts/types.ts` (simplified domain) | reconcile with real `web/` message/flow types (parts, reasoningThread, V3?) | Stages 1, 2 |
| `JourneyEvent` union (3 variants) | map ALL ~40 `window` events to typed channel events | Stage 1 |
| `DefaultChatJourney` placeholder | real canvas-ui skin | F5 |
| `journey/` colocated in `shell/chat` | **relocate to the Journey consumer** (chat-only scoping) | Stages 2, 13 |
| _(not present yet)_ security/masking layer | add `shell/chat/security/` (masking, sanitize, SafeHtml) | Stage 8 |
| _(not present yet)_ `ChatSideEffects` | add host-callback interface to contracts | Stage 1 |

---

## Part 2 — the migration (NOT STARTED) — how chat actually moves over

Driven entirely by **Spec 2** (`journey-migration-playbook.md`). The shape:

1. **Stage −1 — Pin the legacy (do FIRST).** There are no tests in `web/`, so the
   running app *is* the spec. Instrument `web/` to dump state snapshots, **record
   a corpus** of real backend sessions (SSE frames + HTTP responses), build a
   **differential harness** (replay each session through legacy vs new, diff the
   resulting state), and write characterization tests on the already-pure utils.
   This manufactures the oracle before anything is touched.
2. **Stages 0 → 13** — replace each mock with real `web/` behaviour, one PR per
   stage, each gated by the differential harness (no un-triaged diff vs legacy).
   Covers: streaming reducer, transport, journey API, stores, then the long tail
   (metadata forms, MCP-UI, HITL, file upload, artifacts, step execution, project
   context, version history, ask-mode, etc.), renderers, multi-tab/persistence,
   host integration in `construct-ui`.
3. **Stage 14 — Strangler cutover.** Route `/playground` to the new feature behind
   a flag, soak with it as default, then **delete `web/`** only once the §4
   traceability matrix (34 rows) is fully ticked + UAT signed off.

**Realistic expectation (agreed):** you get verifiable parity on the logic core
and a *measured, triaged* divergence list everywhere else — NOT provable 100%
parity (impossible against an untested source). The differential harness +
corpus pass-rate is the "are we on track" metric; the delete is the one
irreversible step and comes last.

**How Part 2 resumes:** in a fresh context window, run Spec 2 from its §0
execution guide — it starts at Stage −1 and won't advance until the harness is
green.

---

## Open decisions (need owners)

| ID | Decision | Owner |
|---|---|---|
| D1 | `EventChannel` home (chose: `@riai/canvas-contracts`) | ✅ done |
| D3 | Backend wire-contract: generated from schema vs hand-written | backend team |
| **D4** | **Consumption model: compile-time import vs MF-shared-chat remote** — **DEFERRED** (compile-time now; revisit when >1 MFE uses chat). **TODO: confirm next** as AMS MFE firms up. See Spec 1 §5.4. | eng |
| D-V3 | Keep the hierarchical V3 flow schema or collapse to flat | eng + product |
| D-MT | Multi-tab: ships in `./chat` or host-only | eng |
| F5 | canvas-ui design system + real skin | design team (Andris) |

---

## Next actions (ordered)

1. Commit this branch + open PR (Part 1).
2. F5 design-team handoff — Storybook is the workbench.
3. Resolve D3 (backend wire-contract) with the backend team.
4. Begin Part 2: Spec 2 **Stage −1** (pin the legacy oracle + differential harness).
5. Work the migration stages; strangler cutover; **delete `web/`** last.

**End state:** a rich, reusable `riai-framework` (used by `construct-ui` and external clients) with docs, stories, tests, linting, and confidence — and `web/` retired.
