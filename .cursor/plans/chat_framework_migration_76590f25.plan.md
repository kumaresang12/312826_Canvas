---
name: Chat Framework Migration
overview: >-
  Branch feat/RIAI-0000-canvas-chat-integration. Part 1 (~85%) builds the empty
  reusable chat package with mocks. Part 2 (0%) moves real web/ chat behaviour over.
  Read the STATUS section first.
todos:
  - id: part1-pr
    content: Open PR for Part 1 (framework skeleton)
    status: pending
  - id: part1-f5-design
    content: Design team — real UI skin in Storybook (F5)
    status: pending
  - id: part1-d3-wire-contract
    content: Backend team — agree API type source (D3)
    status: pending
  - id: stage-minus-1
    content: "Part 2 START: Stage −1 — build test harness + record real sessions from web/"
    status: pending
  - id: stage-0-14
    content: Part 2 — Stages 0→14 (move real logic, cutover, delete web/)
    status: pending
  - id: ams-consume
    content: AMS imports @riai/canvas-shell/chat (after Stage 13)
    status: pending
isProject: false
---

# Chat migration — status & plan

**Branch:** `feat/RIAI-0000-canvas-chat-integration`  
**Updated:** 22 June 2026  
**Full specs:** `docs/specs/chat-migration/` (README → Spec 1 → Spec 2)

---

## START HERE — plain English

We are moving chat out of the old `web/` app into a reusable package so Journey, AMS, and other clients can share one implementation.

**The work splits into two big chunks:**

| | What it means | Progress |
|---|---|---|
| **Part 1** | Build the **empty reusable package** — folder structure, tests, Storybook, export path. Logic inside is mostly **fake/mock** for now. | **~85% done** |
| **Part 2** | **Move the real behaviour** from `web/` (`useSession`, `ChatPanel`, SSE, MCP, uploads, etc.) into that package, prove it matches the old app, then delete `web/`. | **0% — not started** |

**Simple analogy:** Part 1 = built a new house with correct floor plan, wiring stubs, and a "For Sale" sign (`@riai/canvas-shell/chat`). Part 2 = actually move the furniture from the old house (`web/`) and confirm nothing broke.

**The live app still runs on `web/` today.** Nothing in production has switched yet.

---

## Progress at a glance

```
Part 1 — Framework skeleton     [████████████████░░░░]  ~85%
Part 2 — Move real web/ logic   [░░░░░░░░░░░░░░░░░░░░]   0%
Overall migration               [████░░░░░░░░░░░░░░░░]  ~15%
```

---

## ✅ DONE (actually finished — you can verify on the branch)

These are **real, working, tested** — not mocks.

| # | What was built | Where |
|---|---|---|
| 1 | Generic event bus type `EventChannel<E>` | `riai-framework/packages/shell-contracts/src/channel.ts` |
| 2 | Chat package folder structure | `riai-framework/packages/shell/src/chat/` |
| 3 | Standalone npm export `@riai/canvas-shell/chat` (works without the host app) | `package.json` exports + build |
| 4 | Proof the chat bundle does **not** pull in router/auth | `tests/bundle/chat-isolation.test.ts` |
| 5 | Lint rule: chat code cannot import host code | `eslint.config.mjs` + arch tests |
| 6 | Storybook demo — default UI + "bring your own UI" example | `pnpm --filter @riai/canvas-shell storybook` (port 6007) |
| 7 | **411 automated tests passing** | `cd riai-framework && pnpm exec vitest run` |
| 8 | Decision: AMS uses compile-time import, **not** Module Federation (for now) | D4 deferred |

---

## ⚠️ LOOKS DONE BUT IS FAKE (skeleton only — do not treat as production-ready)

These files **exist and have tests**, but they use **mock/fake data**, not real backend behaviour. Part 2 replaces them.

| # | What exists today | What's wrong with it | Fixed in |
|---|---|---|---|
| 1 | `streamReducer.ts` | Handles ~5 SSE event types; real app has dozens | Part 2 Stage 3 |
| 2 | `chatStore.ts` | Wired to mock transport, not real API | Part 2 Stages 4, 6 |
| 3 | `backend.ts` | Fake assistant replies + fake streaming (`setInterval`) | Part 2 Stages 4, 5 |
| 4 | `JourneyEvent` types | Only **3** event types; real app has **~40** `window` events | Part 2 Stage 1 |
| 5 | Journey transforms (`fromApi`, `fromSteps`, etc.) | Simplified versions, not copied from `web/` | Part 2 Stage 2 |
| 6 | `DefaultChatJourney.tsx` | Placeholder UI (inline styles), not real design | Part 1 F5 + Part 2 Stage 9 |
| 7 | `ChatHostAdapter` / `ChatSideEffects` | Documented in specs, **not coded yet** | Part 2 Stage 1 |

**If someone imports `@riai/canvas-shell/chat` today, they get a working demo — not the real Journey chat.**

---

## ❌ NOT STARTED (zero work done)

### Part 1 — remaining wrap-up (small)

| # | Task | Who |
|---|---|---|
| 1 | Open PR for review | Engineering |
| 2 | Replace placeholder UI with real design system skin (F5) | Design (Andris) — Storybook is the workbench |
| 3 | Backend team picks API type source: generated from OpenAPI vs hand-written (D3) | Backend |

### Part 2 — the main migration (large — this is where ~85% of remaining effort lives)

**Nothing below has started.** The old `web/` code is still the only production implementation.

| Stage | What you build | Status |
|---|---|---|
| **−1** | **Test harness** — record real chat sessions from `web/`, build a diff tool to compare old vs new | ❌ **DO THIS FIRST** |
| 0 | Connect harness to the new skeleton; record how far off mock is from real | ❌ |
| 1 | Full type definitions + all ~40 typed events + adapter interfaces | ❌ |
| 2 | Copy real journey transform logic from `web/utils/` | ❌ |
| 3 | Copy real SSE message handling from `useSession.ts` (~900 lines) | ❌ |
| 4 | Real SSE network transport (replace mock streaming) | ❌ |
| 5 | Real journey API calls (draft, versions, execute step) | ❌ |
| 6–7 | Wire stores together; replace `window.dispatchEvent` with typed channel | ❌ |
| 8 | All sub-features: MCP, HITL, file upload, PAT masking, artifacts, titles, etc. | ❌ |
| 9–10 | Real chat UI + journey canvas UI | ❌ |
| 11 | Standalone embed with real backend | ❌ |
| 12 | Multi-tab chat sessions | ❌ |
| 13 | Wire into `construct-ui` (replace `web/` routing) | ❌ |
| 14 | Flip `/playground` to new code → delete `web/` | ❌ |

**AMS integration** happens after Stage 13 — import `@riai/canvas-shell/chat` like any npm package.

---

## What is still running in production today?

**Everything chat-related still lives in `web/`:**

| Legacy file | Lines | Role |
|---|---|---|
| `web/src/hooks/useSession.ts` | ~3,400 | Chat brain — streaming, state, side effects |
| `web/src/components/ChatPanel.tsx` | ~3,200 | Chat UI |
| `web/src/hooks/useSSE.ts` | — | SSE transport |
| `web/src/mcp/` | — | MCP inline rendering |
| `web/src/llm-form-engine/` | — | Metadata forms in chat |
| `web/src/chat/` | — | PAT/secret masking |

**None of this has been deleted or replaced in the live app yet.**

---

## Where code lives (target architecture)

One key change from the original plan: **the chat brain is NOT in `@riai/canvas-ui`.**

| Package | Role | Status |
|---|---|---|
| `@riai/canvas-shell/chat` | Chat brain (store, reducer) + default UI + export | Skeleton exists (mock) |
| `@riai/canvas-ui` | Dumb buttons/bubbles/tokens only — **no logic** | Design skin pending (F5) |
| `@riai/canvas-contracts` | Generic `EventChannel` type only | ✅ Done |
| `construct-ui/shared/chat/` | Journey/AMS adapters + side-effects | ❌ Not started |
| `web/` | Old monolith — **still production** | Delete at Stage 14 |

**AMS:** import `@riai/canvas-shell/chat` at build time. No Module Federation shared chat module yet.

---

## What to do next (in order)

1. **Open PR** — get Part 1 skeleton reviewed and merged.
2. **Design (F5)** — swap placeholder UI for real `@riai/canvas-ui` skin in Storybook.
3. **Backend (D3)** — agree how frontend API types stay in sync with backend.
4. **Start Part 2 Stage −1** — this is the engineering team's next coding task:
   - Add dev-only hooks in `web/` to dump chat state to JSON
   - Record ~20+ real backend sessions (SSE frames + API responses)
   - Build automated diff: replay session through old code vs new code, compare output
   - **Do not touch the new chat package until this harness exists**
5. Work Stages 0 → 14 one PR at a time (details in `journey-migration-playbook.md`).
6. Stage 14: switch `/playground` to new code, soak test, delete `web/`.

---

## How to verify what's done today

```bash
cd riai-framework
pnpm exec vitest run                              # 411 tests — Part 1 skeleton
pnpm lint                                         # 0 errors
pnpm --filter @riai/canvas-shell build            # chat bundle builds, host-free
pnpm --filter @riai/canvas-shell storybook        # visual demo on port 6007
```

---

## Reference — detailed specs (read when implementing)

| Document | When to read |
|---|---|
| `docs/specs/chat-migration/README.md` | Status handoff from Billy's branch |
| `docs/specs/chat-migration/riai-framework-integration-plan.md` | Part 1 details (F1–F8 steps) |
| `docs/specs/chat-migration/journey-migration-playbook.md` | Part 2 stage-by-stage execution guide |

---

## Reference — feature checklist (Part 2 completion tracker)

Every row must be ✅ before `web/` is deleted. **All rows are ❌ today** except row 31 (standalone embed skeleton).

| # | Feature (from old web/ app) | Stage |
|---|---|---|
| −1 | Test harness + session corpus | −1 |
| 1 | Session create/resume + route bootstrap | 13 |
| 2 | SSE transport (send, abort, retry, offline) | 4 |
| 3 | Stream → messages reducer | 3 |
| 4 | Reasoning / thinking thread | 8.a |
| 5 | Inline metadata forms | 8.b |
| 6 | MCP-UI rendering | 8.c |
| 7 | HITL prompts | 8.d |
| 8 | File upload | 8.e |
| 9 | Conversation title + rename | 8.f |
| 10 | Artifacts (PPT/DOCX) | 8.g |
| 11 | Step execution + progress | 8.h |
| 12 | Project context boundary | 8.i |
| 13 | Version history | 8.j |
| 14 | Agent/model selectors | 8.k / 12 |
| 15 | Reactions, copy, thumbs | 8.l |
| 16 | AMS remediate flow | 8.m |
| 17–21 | Journey transforms + CRUD | 2 |
| 22 | Journey draft API + retry | 5 |
| 23 | Typed events replace ~40 window events | 1 / 7 |
| 24 | documentFreeze during execution | 7 |
| 25 | Ask-mode (markdown/video/image) | 3 / 7 |
| 26 | Journey canvas graph UI | 10 |
| 27–29 | Doc tabs, multi-tab, persistence | 12 |
| 30 | Stop-stream button | 4 |
| 31 | Standalone embed (no host) | 11 — ⚠️ skeleton only |
| 32 | construct-ui integration | 13 |
| 33 | Default chat renderer (all message types) | 9 |
| 34 | Cutover + delete web/ | 14 |
| 35 | PAT/JWT secret masking | 8.n |
| 36 | ChatHostAdapter + ChatSideEffects interfaces | 1 |
| 37 | AMS as chat-only consumer | 8.m / 13 |

---

## Reference — open decisions

| ID | Question | Status | Owner |
|---|---|---|---|
| D1 | Where does EventChannel live? | ✅ contracts package | — |
| D3 | API types: generated or hand-written? | ❌ Open | Backend |
| D4 | Module Federation shared chat? | ✅ Deferred — compile-time import for now | Eng |
| D-V3 | Keep V3 journey schema or simplify? | ❌ Open | Eng + Product |
| D-MT | Multi-tab inside chat package or host only? | ❌ Open | Eng |
| F5 | Real design system skin | ❌ Open | Design |

---

## Reference — original plan vs current architecture

The 19 June plan put chat logic in `@riai/canvas-ui`. **The branch changed this:**

| Topic | Old plan | Current (follow this) |
|---|---|---|
| Chat store/reducer | `@riai/canvas-ui/chat/` | `@riai/canvas-shell/chat/core/` |
| Chat types | `shell-contracts/chat.ts` | `shell/chat/contracts/` |
| UI components | `@riai/canvas-ui` with logic | `@riai/canvas-ui` dumb only |
| Journey canvas | Bundled with chat | Separate consumer in construct-ui |

---

## Definition of done (whole project)

- [ ] Part 1 PR merged + F5 skin + D3 decided
- [ ] Test harness green on recorded real sessions
- [ ] All 37 feature rows above checked off
- [ ] construct-ui matches old `web/` behaviour (UAT signed off)
- [ ] `web/` chat/journey code deleted
- [ ] AMS imports `@riai/canvas-shell/chat`
