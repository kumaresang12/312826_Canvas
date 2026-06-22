# Journey & Chat — Migration Playbook (web/ → riai-framework)

> **Status:** Proposed execution plan.
> **Goal:** capture **every** behaviour of the `web/` `/playground` journey+chat
> feature and re-implement it on the new architecture
> (`docs/specs/chat-migration/riai-framework-integration-plan.md`), as a **stage-by-stage checklist
> an AI model can execute, tick off, and validate at each gate.**
> **Reference implementation of the pattern:** `chat-journey-reference/`.
> **Not a refactor of the god components.** A ground-up re-build of the same
> behaviour behind a clean seam, with the legacy app kept as the live oracle
> until cutover.

---

## 0. Execution guide — read first (for the AI agent running this spec)

Self-contained brief; assume no memory of any prior conversation.

**Prerequisite:** `docs/specs/chat-migration/riai-framework-integration-plan.md` (Spec 1) is already
done — i.e. `312826_Canvas/riai-framework/packages/shell/src/chat` exists as the
ported **POC skeleton**, compiling with **mock** backend/transforms, with the
`./chat` export and the `chat/** ↛ host/**` boundary lint enforced. If that is
not true, stop and run Spec 1 first.

**Orient yourself (read, in order):**
1. `312826_Canvas/CLAUDE.md`.
2. Spec 1 (`docs/specs/chat-migration/riai-framework-integration-plan.md`) — what was already landed.
3. This spec, end to end — especially §2 (the differential harness) and §4 (the matrix).
4. The reference POC: `/Users/billy.j.criddle/Documents/Reinvention AI/chat-journey-reference/`
   (the shape you're filling in) and its `docs/01-HOW-THE-REAL-FEATURE-WORKS.md`.
5. The legacy source under `312826_Canvas/web/src` (the oracle — see §1 inventory).

**The core mental model of this migration:** Spec 1 landed the skeleton with
*mock* logic. Your job per stage is to **replace a mock with the real `web/`
behaviour and prove the replacement matches the legacy app** via the
differential harness (§2). It is "swap mock → real + prove parity", not "build
from scratch". The legacy app is the spec; there are no existing tests, so
**Stage −1 manufactures the oracle before anything is touched.**

**Ground rules:**
- Branch/worktree of `312826_Canvas`; never the default branch.
- One PR per stage (or per Stage-8 sub-feature). Small, revertible.
- Co-located vitest tests ship with every change.
- The boundary lint (`chat/** ↛ host/**`) stays green.
- No background dev servers left running.
- **Never advance past a stage whose validation gate (§2) is not green.**

**Definition of done:** §6 — the §4 matrix fully ticked (Code + Corpus-clean +
Triaged), differential harness clean across the corpus, UAT signed off, legacy
deleted post-soak.

**Suggested kickoff prompt (paste this into a fresh session):**
```
Execute docs/specs/chat-migration/journey-migration-playbook.md. Confirm Spec 1 is done first.
Read its §0 execution guide, §2 differential harness, and §1 source inventory.
Start with Stage −1 (pin the legacy: instrument web/, record the corpus, write
characterization tests) and do NOT proceed to Stage 0 until the differential
harness is green on the corpus. Work on a new branch, one PR per stage, and stop
at each stage's validation gate for my review. Keep the §4 traceability matrix
updated in your PRs.
```

---

## 0a. How to use this document

1. Work **top to bottom**. Each stage depends on the ones before it.
2. Each stage has: **Goal → Source → Target → Tasks (checkboxes) → Validation
   gate → AI notes.** Do not advance until the validation gate is green.
3. The **legacy `web/` feature is the oracle.** "Validated" = the universal gate
   in **§2.1**: type + unit + **corpus-clean** (differential diff vs legacy) +
   coverage-gap reviewed. Every stage gate below means exactly that.
4. One PR per stage (or per sub-feature inside Stage 8). Small, reviewable,
   revertible.
5. The **traceability matrix (§4)** is the master "nothing left behind" list.
   Every row must end checked.

### Conventions
- `TARGET = 312826_Canvas/riai-framework/packages/shell/src/chat` unless noted.
- `web/` = `312826_Canvas/web/src`.
- ☑ a task only when its code + its test both exist and pass.

---

## 1. Source inventory — the complete surface to capture

This is the full footprint of the feature. Nothing outside this list is in
scope; nothing inside it may be silently dropped.

### Entry & host
- `web/pages/JourneyPage.tsx` — session bootstrap, route/`location.state` juggling.
- `web/components/AppShell.tsx` — layout, tabs, the chat↔canvas bus, SessionWorker fan-out.
- `web/components/ChatPanel.tsx` — chat UI + embedded clients (upload, PPT, downloads, version, context).

### Brains / logic
- `web/hooks/useSession.ts` — chat brain (streaming state machine, bootstrap, persistence).
- `web/hooks/useSSE.ts` — SSE transport.
- `web/hooks/useHierarchicalJourneyFlow.ts`, `components/canvas/hooks/useCanvasJourneyState.ts`,
  `useCanvasDocTabs.ts`, `useCanvasPanelState.ts`, `useCanvasStreamSync.ts`, `useCanvasController.ts`.
- `web/hooks/useJourneyStatusSync.ts`.

### Pure transforms (already React-free — lift first)
- `web/utils/journeyFlowFromApi.ts`, `journeyFlowFromSteps.ts`, `journeyFlowTypes.ts`,
  `journeyFlowTypesV3.ts` (`migrateToV3`, V3 query/tree/progress helpers),
  `journeyFlow.ts`, `journeyFlowCrud.ts`, `journeyFlowStepUpdates.ts`, `journeyCanvasRefresh.ts`.
- `web/utils/streamMetadataDetector.ts`, `processStreamedJSON`, `parseLinkContent`, `sessionHelpers.ts`.

### Canvas rendering
- `web/components/journey-flow/`: `HierarchicalJourneyFlowView.tsx` (~6.3k lines),
  `HierarchicalJourneyFlowMode.tsx`, `PhaseToPhaseEdge`, `PhaseToStepEdge`, `StepToStepEdge`,
  `JourneyElapsedTimer`, `JourneyFlowEmptyState`, `JourneyFlowTextEmptyState`, `HitlActionModal`.
- `web/components/canvas/`: `CanvasView`, `CanvasDocTabBar`, `CanvasEmbeddedTabContent`,
  `CanvasToasts`, `canvasPanelSteps`, `initialDocTabs`, `types`, `constants`.

### MCP-UI subsystem
- `web/mcp/`: `McpRenderer` + all `Mcp*` components, `canvasOrchestrator.ts`,
  `mcpUiKindClassifier.ts`, `mcpComponentRegistry.tsx`, `useMcpValidator.ts`, `useMcpParser.ts`,
  `McpDocumentViewer`, `McpVideoRenderer`, `McpImageRenderer`.

### Security / secret masking (chat UX behaviour — pure client-side, no API)
- `web/src/chat/utils/{secretPatterns,secretMasking,sanitize}.ts`,
  `web/src/chat/hooks/useSecureChatInput.ts`,
  `web/src/components/chat/{SecretMaskedNotification,SafeHtml,SecretWarningBadge}.tsx`,
  `ChatPanel` bubble `maskSecrets()`. → captured in Stage 8.n. (NOTE: the
  *project-settings PAT field* is a different, out-of-scope feature.)

### Stores (26 total; journey/chat-relevant subset)
`strategyFlowStore`, `stepProgressStore`, `canvasSessionStore`, `useCanvasStore`,
`useCanvasTabStore`, `useCanvasRuntimeStore`, `useCanvasHostStore`(+registry),
`useChatSessionRuntimeStore`, `useDraftStreamStore`, `useFlowKindStore`, `useHitlStore`,
`useTabContentStore`, `useTabUiStore`, `useTabMetadataStore`, `conversationTitleStore`,
`conversationTitleByChatStore`, `rightPanelStore`, `useEntitySyncStore`,
`useAmsSessionHydrationStore`, `playgroundDashboardStore`, `notificationStore`.

### API modules & endpoints
- `web/api/session-api.ts`: `POST /v1/chat-sessions`, `GET /v1/chat-sessions/{id}`,
  `GET …/{id}/history`, `…/archived…`, `POST …/rename/{id}`, `POST …/{id}/custom`,
  `…/{id}/custom-assistant`, **`POST …/{id}/stream`** (SSE), journeys:
  `GET/PUT /v1/journeys/{id}/draft`, `GET /v1/journeys/{id}/versions[/{versionId}]`,
  `POST /v1/journeys/execute/step`, `…/template`, `GET /v1/journeys/{id}` (details).
- `web/api/artifacts-api.ts`: `POST /v1/artifact/upload`, `GET /v1/artifact/presigned-url`, `…/artifacts/{id}`.
- `web/api/canvas-client.ts`, `agent-api.ts` (`/v1/ih-models`, agents), `notifications-api.ts`, `auth-fetch.ts`.

### The seam — window CustomEvents to replace with typed channel events
`llm-system-event`, `journey-execute-content`, `journey-execute-stream-end`,
`journey-resume-requested`, `journey-version-saved`, `conversation-title-detected`,
`metadata-detected`, `hitl-mcp-message`, `mcp-hitl-submit`, `inject-mcp-ui`,
`step-agent-assigned-stream`, `step-agent-assigned-local-chat`, `send-user-prompt`,
`project-saved`, `project-saved-send-to-chat`, `project-context-boundary-removed`,
`assistant-thinking-start`, `assistant-thinking-stop`, `artifact-ingestion-status`,
`system-generated-video`, `youtube-video`, `open-canvas-mcp-tab`, `project-configuration`,
`canvas-save-as-project-requested`, `auto_generate_ppt` (llm-system-event subtype),
`ask_mode_context`/`ask_mode_videos`/`ask_mode_images` (llm-system-event subtypes),
`journey_created`/`journey_updated`/`ingestion_status` (system_generated subtypes).

---

## 2. The validation harness — differential testing against the legacy oracle

> **Why this section is the backbone.** The codebase has **no tests**, so there
> is no written definition of "correct" — the running `web/` app *is* the spec,
> and no one has fully read it. Therefore we cannot *prove* 100% parity. The
> realistic, honest goal is to **drive unknown divergence down to a measured,
> triaged, signed-off level.** The mechanism is differential testing: run the
> same recorded backend session through **both** the legacy code and the new
> code and diff the resulting state. This is built in **Stage −1**, before any
> logic is touched, and it is the spine of every stage gate thereafter.

### 2.1 The universal stage gate
A stage is **not done** until ALL of these are green (this replaces per-stage
"validate against fixtures" — every gate below means this):
1. **Type** — `tsc --noEmit` + boundary lint (`chat/** ↛ host/**`).
2. **Unit** — co-located vitest for the stage's pure functions / reducer / wiring (no DOM).
3. **Corpus-clean** — the **differential harness** (2.3) shows **no un-triaged
   diff** between legacy and new across every corpus session that exercises this
   stage's code.
4. **Coverage gap reviewed** — new-code coverage under corpus replay is measured
   (2.4); any unhit branch is either covered by a new corpus case or logged as a
   known gap.

### 2.2 Pin the legacy oracle (done in Stage −1)
- Instrument legacy to emit comparable **state snapshots** at well-defined points
  (end-of-stream, post-journey-load, post-step-execute): dump the legacy
  `SessionData` (messages/parts/reasoningThread) and the `strategyFlowStore`
  document + `stepProgressStore` to JSON, behind a dev flag. This shim is
  throwaway but is what makes legacy diffable.
- Record a **corpus** of real backend sessions at the seam (raw SSE frames +
  the HTTP responses for `journey-details`/`draft`/`versions`/`execute`).
  Corpus **size and variety = your coverage** — aim for many sessions across
  every pipeline AND deliberately weird/error/edge interactions, not 8 happy
  paths.
- Write **characterization tests on the already-pure utils** (`journeyFlowFromApi`,
  `fromSteps`, `normalize`, CRUD) now, against the legacy code. They become the
  new implementation's tests verbatim.

### 2.3 The differential harness
For each recorded corpus session:
```
record  →  replay frames through LEGACY (via the shim)  →  snapshot_legacy.json
        →  replay same frames through NEW (the stage's code) →  snapshot_new.json
        →  structural diff(snapshot_legacy, snapshot_new)
```
A clean diff = parity for that session. A non-empty diff is either fixed or sent
to the **triage log** (2.5). The harness runs in CI and reports a **corpus
pass-rate** — the headline "are we on track / aligned" metric throughout the
migration.

### 2.4 Coverage under replay
Measure code coverage of the **new** implementation while replaying the corpus.
Unhit branches in the new code = behaviour the corpus doesn't exercise = risk.
Either add a corpus session that hits it, or log it as a known gap. (You cannot
measure "% of legacy behaviour", but you can measure "% of new behaviour the
oracle actually exercised" — that's the honest proxy.)

### 2.5 Divergence triage log
Every diff the harness surfaces is classified and recorded (a living table in
the migration's tracking doc):
| Session | Divergence | Class | Action |
|---|---|---|---|
| … | … | **regression** / **acceptable improvement** (legacy bug we won't reproduce) / **intentional drop** (dead code) | fix / accept+note / accept+note |
This is a **human decision gate** (product + leads sign off acceptable/drop) —
not automatable. It is also where "we found behaviour not in the matrix" gets a
new §4 row.

### 2.6 What this does and does NOT give you
- **Does:** genuine, measurable parity on the logic core (transforms, reducer,
  store wiring) via byte-level diffs; a continuous alignment metric; a *known,
  triaged* list of every divergence everywhere else.
- **Does NOT:** prove 100% behavioural parity (impossible against an untested
  source), or catch divergence in paths the corpus never exercises (hence
  corpus breadth + coverage review + UAT are all required, not optional).

---

## 3. The stages

> Target folders are those created/ported in framework spec **F3** (the POC
> skeleton with mock logic). Each stage = a PR. Each gate = the universal gate
> (§2.1). Most stages are **"replace a mock with the real `web/` behaviour and
> prove it matches the legacy oracle."**
>
> **Scope — chat is the reusable unit; the journey-flow canvas is a CONSUMER.**
> The extracted/reusable thing is **Chat** (`@riai/canvas-shell/chat`). The
> journey-flow canvas (the strategy graph) is a *consumer* that subscribes to
> `JourneyEvent` and renders — it lives in the **Journey product**
> (`construct-ui` / journey plugin), so AMS and other MFEs can reuse chat without
> it. The journey transforms/store still get migrated + tested (Stage 2), but
> their **home is the consumer**, not the chat export.

### Stage −1 — Pin the legacy (DO THIS BEFORE ANYTHING ELSE)
**Goal:** manufacture the oracle and the differential harness while the legacy
still runs. Without this you are rewriting 8k untested lines blind.
**Source:** `web/useSSE.ts`, `web/hooks/useSession.ts`, `strategyFlowStore`,
`stepProgressStore`, the pure utils in §1.
- [ ] Add the dev-flag **state-snapshot shim** to legacy (2.2): dump
  `SessionData` + flow document + step progress to JSON at end-of-stream /
  post-journey-load / post-execute.
- [ ] Add the dev-flag **frame recorder** at the seam: capture raw SSE frames +
  the related HTTP responses (`journey-details`, `draft`, `versions`, `execute`,
  `upload`) per session.
- [ ] **Record the corpus**: many sessions across every pipeline + deliberately
  weird/error/edge cases. Store under `chat/__corpus__/`. (Breadth = coverage.)
- [ ] Build the **differential harness** (2.3): `runLegacy` (replay via shim) vs
  `runNew`, structural diff, CI corpus pass-rate report.
- [ ] Write **characterization tests on the pure utils** (2.2) against legacy.
- [ ] Stand up the **divergence triage log** (2.5) and the §4 matrix tracker.
**Gate:** harness runs in CI; legacy snapshots are reproducible; pure-util
characterization tests pass; corpus recorded and committed.
**AI note:** this stage touches `web/` only (adds dev-flag instrumentation) and
the harness — it does not modify the new chat tree. Treat the corpus as the
project's most valuable asset; everything downstream is measured against it.

### Stage 0 — Scaffolding & harness wiring
**Goal:** the new chat tree (the F3 POC skeleton) is under the harness.
- [ ] Confirm Spec 1 F1–F6 + F8 done (channel, ported skeleton, `./chat` export, boundary lint, smoke app).
- [ ] Point the differential harness's `runNew` at the new chat stores/facade.
- [ ] Baseline: the **mock** skeleton will diff heavily against legacy — that is
  expected and is exactly the punch-list Stages 1→8 burn down.
- [ ] CI runs typecheck + unit + boundary lint + corpus diff (as a tracked metric, not yet green).
**Gate:** harness wired to both sides; baseline diff captured as the starting backlog.

---

### Stage 1 — Domain contracts + the seam
**Goal:** the typed vocabulary every later stage agrees on.
**Source:** `journeyFlowTypes.ts`, `journeyFlowTypesV3.ts`, message types in `useSession.ts` (`ChatMessage`, `parts[]`, `reasoningThread`, `canvasData`), the window-event list (§1).
**Target:** `chat/contracts/{types,events}.ts`.
- [ ] Port `ChatMessage` + `MessagePart` (text/link/metadata/mcp-ui/artifact) + `reasoningThread` types.
- [ ] Port flow types: `StrategyFlowDocument` (flat) + decide V3 fate (see Stage 2 D-V3).
- [ ] Define the **`JourneyEvent` union** — one variant per real window-event subtype that crosses the chat↔consumer seam (`journey_created`, `journey_updated`, `steps_detected`, `ask_mode_context`, `ask_mode_videos`, `ask_mode_images`, `step_execute_content`, `step_execute_end`, `ingestion_status`, `hitl_message`, `inject_mcp_ui`, …). Each maps to a row in §1's event list.
- [ ] `JourneyChannel = EventChannel<JourneyEvent>`.
- [ ] Define the host seam: **`ChatHostAdapter`** (network I/O port — `createMessageStream`, `getSession`, `getHistory`, optional HITL/rename) and **`ChatSideEffects`** (host callbacks — `onConversationTitle`, `onMcpCanvasPayload`, `onStrategyFlowDocument`, `onHitlPending`). The consumer (Journey, AMS) injects these; the chat brain never imports a backend or a consumer store.
**Gate:** typecheck; the event union has a documented 1:1 mapping to the §1 window events (table in the PR).
**AI note:** produce the window-event→JourneyEvent mapping table as the PR description; a reviewer signs it off — this is the contract.

---

### Stage 2 — Pure journey transforms (lift + characterize)
**Goal:** move the already-pure flow logic across unchanged and prove parity.
**Source:** `journeyFlowFromApi.ts`, `journeyFlowFromSteps.ts`, `journeyFlowTypes.ts` (`normalizeStrategyFlowDocument`, `validateStrategyFlow`), `journeyFlowCrud.ts`, `journeyFlow.ts`, `journeyFlowStepUpdates.ts`, `journeyFlowTypesV3.ts` (`migrateToV3` + helpers).
**Target:** the **Journey consumer** (`construct-ui` journey side) — these are the consumer's reaction to `JourneyEvent`, NOT part of `@riai/canvas-shell/chat`. (The branch currently colocates them under `shell/chat/journey/`; relocate as part of chat-only scoping. They remain pure + tested either way.)
- [ ] Lift `journeyDetailsToFlowDocument` (fromApi); characterization test vs captured `journey-details` fixtures.
- [ ] Lift `stepsToFlowDocument` (fromSteps); test vs captured steps fixtures.
- [ ] Lift `normalize` (edge derivation from `mapStepId`) + `validate`; test.
- [ ] Lift CRUD (`insertStepAt`, `removeStep`, `moveStepTo`, `reorderSteps`, `buildDraftAfterStepAdd/Delete`); test each.
- [ ] **Decision D-V3:** keep the V3 hierarchical model + `migrateToV3`, or collapse to flat? (V3 `execution` tree is defined-but-unused in `web/`; `stepProgressStore` is the real execution overlay.) Record decision; if kept, lift `migrateToV3` + V3 helpers with tests; if dropped, document why and the data implications.
**Gate:** every lifted function has a characterization test passing against real `web/` fixtures (byte-identical output).
**AI note:** do NOT "improve" these while lifting — identical behaviour first; cleanups are a later, separate PR.

---

### Stage 3 — The streaming reducer (the hard extraction)
**Goal:** turn `useSession`'s ~20-ref / ~900-line `handleSSEMessage` into a pure `(state, streamEvent) => state` reducer.
**Source:** `useSession.ts` `handleSSEMessage`, `handleSSEComplete`, the typing-queue logic, `streamMetadataDetector.ts`, `processStreamedJSON`, `parseLinkContent`.
**Target:** `chat/core/streamReducer.ts` + helpers.
Break down by SSE event type — one task + test each:
- [ ] `stream_start` → empty streaming assistant message.
- [ ] `content` → append text; strip ` ```json ` blocks; `<ConversationTitle>` extraction → emits a title signal (Stage 8.f).
- [ ] **metadata** detection → split inline `<metadata>` form blocks into `parts` (Stage 8.b); emits `metadata-detected` signal.
- [ ] `system_generated` → build `reasoningThread` (subjects, `journey_source` mode/model/links); detect `journey_created`/`journey_updated`/`ingestion_status` → emit journey signals.
- [ ] `link` → link part (merge into `journey_source` when present).
- [ ] `mcp-ui` → classify (`mcpUiKindClassifier`): `mdRenderer`→ask-mode signal; video/image→ask signals; canvas-placement→canvas signal; form/table→MCP_UI part (Stage 8.c).
- [ ] `stream_end`/`strem_end` (handle the backend typo) → finalize, parse trailing JSON steps array → `steps_detected` signal, `time_taken_ms`.
- [ ] `error` → error state.
- [ ] First-stream-buffer vs typing-queue rendering: model the data side as the reducer; keep the 18ms typing **animation** in the renderer/transport (presentation), not the reducer.
**Gate:** replay each captured SSE fixture through the reducer; assert final `messages`/`parts`/`reasoningThread` equal what `web/` produced for that fixture.
**AI note:** this is the highest-risk stage. Do it event-type by event-type, each with its own fixture replay test. The reducer must be pure (frozen-input test).

---

### Stage 4 — Transport port + real SSE backend client
**Goal:** SSE delivery behind an injectable port.
**Source:** `useSSE.ts`, the `POST /v1/chat-sessions/{id}/stream` call, abort/stop, online/offline, auto-retry-on-500.
**Target:** `chat/core/transport.ts` (port) + `chat/backend/sseTransport.ts` (impl).
- [ ] Define `ChatTransport` port (matches POC).
- [ ] Implement SSE-over-fetch: request shaping (`message`, `model`, `ask_mode`, `share_project_context`, `overrideUrl/overrideBody` for templates), frame parsing, `[DONE]`/`stream_end` termination, AbortController.
- [ ] Port stop-stream (`useChatSessionRuntimeStore.requestStopStream`) as transport `cancel`.
- [ ] Port auto-retry-on-500 (debounced) + online/offline handling.
**Gate:** a contract test drives the transport against a mock fetch emitting a captured fixture; asserts it yields the same `TransportEvent` sequence the reducer expects.

---

### Stage 5 — Journey API port + real journey client
**Goal:** all journey HTTP behind an injectable port.
**Source:** `session-api.ts` journey calls, `useHierarchicalJourneyFlow.ts` (drafts + 3× empty-phase retry), versions, execute/step, template.
**Target:** `chat/journey/journeyApi.ts` (port) + `chat/backend/journeyClient.ts` (impl).
- [ ] `getJourneyDetails(id)` (`GET /v1/journeys/{id}`).
- [ ] `getDraft(id)` / `putDraft(id, doc)` (`/v1/journeys/{id}/draft`) — incl. the empty-phase retry (and file a backend ticket; see Risk R3).
- [ ] `getVersions(id)` / `getVersion(id, vId)` (`/v1/journeys/{id}/versions…`).
- [ ] `executeStep(...)` (`POST /v1/journeys/execute/step`) — SSE; feeds Stage 8.h.
- [ ] `getDraftFromTemplate(...)` (`/v1/journeys/template`).
**Gate:** contract tests vs captured JSON fixtures; types match the wire-contract decision (framework D3).

---

### Stage 6 — chat store wiring
**Goal:** compose reducer + transport + channel.
**Source:** the orchestration parts of `useSession.ts` (sendMessage, addUser/AssistantMessageOnly, metadata submit, message construction).
**Target:** `chat/core/chatStore.ts`.
- [ ] `createChatStore({ sessionId, channel, transport, idGen })` (POC shape).
- [ ] `sendMessage` (text/model/options), `startTextStreamOnly`, `addUserMessageOnly`, `addAssistantMessageOnly`, `handleMetadataSubmit`, `reset`, `retry`.
- [ ] Publish journey signals from `system` transport events onto the channel.
**Gate:** store wiring test with a synchronous fake transport (POC `chatStore.test.ts` extended): user msg added, reply streamed, correct `JourneyEvent`s published.

---

### Stage 7 — journey store wiring (the channel subscriber)
**Goal:** the canvas brain — channel events → canvas state. Replaces `useEmitStrategyFlowFromChat` + the canvas `window` listeners.
**Source:** `AppShell.useEmitStrategyFlowFromChat`, `useCanvasJourneyState.ts`, `strategyFlowStore`, `useFlowKindStore`, `documentFreeze` logic.
**Target:** `chat/journey/journeyStore.ts`.
- [ ] Subscribe to channel: `steps_detected`→fromSteps; `journey_created`/`journey_updated`→`getJourneyDetails`→fromApi; `ask_mode_context`→markdown view; `ask_mode_videos/images`→media views.
- [ ] Port `documentFreeze` (block SSE overwrites during execution) + `flowRevision` + `collapsedStepIds`.
- [ ] Per-tab journeyId resolution (keep tab isolation from `useCanvasJourneyState`) — but see Stage 12 for where multi-tab really lives.
**Gate:** journeyStore test (POC shape) across all event types + a `documentFreeze` test.

---

### Stage 8 — Sub-feature capture (the long tail — NONE optional)

Each is its own PR with its own checklist + tests. Implement as
`chat/features/<name>/` with a clear seam (a channel event type and/or a store
slice and/or a renderer slot). The traceability matrix (§4) tracks these.

#### 8.a Reasoning thread ("thinking" trace)
- [ ] `reasoningThread` building (subjects, content, `journey_source` mode/model/links, "Done" + `time_taken_ms`).
- [ ] `assistant-thinking-start/stop` → a thinking-loader signal.
**Gate:** fixture replay reproduces the thread for a captured stream.

#### 8.b Inline metadata forms (LLMForm)
**Source:** `streamMetadataDetector`, `metadata-detected`, `LLMFormProvider`/`useLLMForm`, `DynamicFormRenderer`, `FormMessagePlugin`, `useMetadataFormStore`.
- [ ] Parser splits `<metadata>` blocks into form parts (pure; test).
- [ ] Form registration + submit (`handleMetadataSubmit`) as a feature slice.
- [ ] Input guard: reject ` ```xml `/`'''xml` unless containing `<metadata>` (port from `ChatPanel.handleSend`).
**Gate:** a captured metadata stream renders the right form parts; submit produces the right follow-up send.

#### 8.c MCP-UI subsystem
**Source:** all of `web/mcp/` (`McpRenderer`, `Mcp*`, `canvasOrchestrator`, `mcpUiKindClassifier`, `useMcpValidator`, `useMcpParser`, registry), `inject-mcp-ui`, `open-canvas-mcp-tab`.
- [ ] Port `mcpUiKindClassifier` (pure; test) → drives Stage 3 `mcp-ui` branch.
- [ ] Port the MCP component set + registry as renderer-side feature UI (canvas-ui primitives where possible).
- [ ] Port `canvasOrchestrator` (`handleCanvasPayload`) as a channel-driven canvas feature (`open-canvas-mcp-tab` → canvas tab signal).
- [ ] `inject-mcp-ui` (external SSE injection) → a transport/feature entry point.
- [ ] Doc/video/image renderers (`McpDocumentViewer`, `McpVideoRenderer`, `McpImageRenderer`).
**Gate:** captured MCP-UI fixtures render the correct components; validator tests (`McpValidation.test.tsx`) ported and green.

#### 8.d HITL (human-in-the-loop)
**Source:** `useHitlStore`, `HitlActionModal`, `hitl-mcp-message`, `mcp-hitl-submit`, `POST /v1/hitl/response`, pending-store reconciliation.
- [ ] HITL message → channel event → store slice (pending map).
- [ ] `HitlActionModal` as feature UI; submit → `hitl/response` via a port.
- [ ] Pending reconciliation (temp id ↔ db id) ported + tested.
**Gate:** captured HITL fixture drives modal + a stubbed response round-trip.

#### 8.e File upload
**Source:** `ChatPanel.uploadFiles` (FormData → `POST /v1/artifact/upload` → manual SSE parse → `processSSEMessage`), `useSession` upload actions (`addFileUploadMessages`, `startUploadStream`, `clearUploadStreaming`, `failUploadStream`), `sessionUpload.ts`.
- [ ] Upload client behind a port; SSE parse reuses Stage 3/4 machinery (no second hand-rolled parser).
- [ ] Upload message lifecycle as a store slice + file-bubble renderer.
- [ ] Combined text+file / file-only / text-only bootstrap branches (from `useSession` journey-bootstrap).
**Gate:** captured upload fixture reproduces file bubbles + stream.

#### 8.f Conversation title
**Source:** `<ConversationTitle>` extraction in stream, `conversation-title-detected`, `POST /v1/chat-sessions/rename/{id}`, `conversationTitleStore`/`byChat`, `useEntitySyncStore`.
- [ ] Title extraction in reducer → title signal (Stage 3).
- [ ] Title store slice + rename port + entity-sync emit.
**Gate:** captured stream sets the title + triggers rename.

#### 8.g Artifacts (PPT/DOCX)
**Source:** `ArtifactCard`, `FileBubbleWithDownload`, `GET /v1/artifact/presigned-url`, `forceDownloadFromUrl`, `auto_generate_ppt` (`POST /v1/tools/invoke`), `appendPPTArtifactMessage`, `artifact-ingestion-status`.
- [ ] Artifact message part + card renderer.
- [ ] Presigned-URL fetch + download as a `useArtifactDownload` helper/port.
- [ ] Auto-PPT generation flow behind a port (tool invoke).
**Gate:** captured artifact fixture renders a card + download stub works.

#### 8.h Step execution + progress overlay
**Source:** `journey-execute-content`/`-stream-end`, `POST /v1/journeys/execute/step`, `stepProgressStore` (parses `Step: N started/completed/failed`), `useIsStepLocked`, `JourneyElapsedTimer`, the Run button in `HierarchicalJourneyFlowView`.
- [ ] Execute-step SSE (Stage 5) → execution channel events → `stepProgress` store slice.
- [ ] Status overlay on the flow doc (separate from `definitionStatus`).
- [ ] Step-lock during run; elapsed timer.
**Gate:** captured execution fixture drives step statuses idle→running→done/failed.

#### 8.i Project context boundary
**Source:** `ChatPanel` context-boundary logic, `add/removeChatHistoryProjectContext`, `project-context-boundary-removed`, temp-id↔uuid reconciliation, `extractContextDescriptionFromMarkdown`, `project-saved-send-to-chat`.
- [ ] Context add/remove behind a port + store slice.
- [ ] Boundary id reconciliation ported + tested (position→content→recency fallback).
**Gate:** unit tests for reconciliation; behaviour parity on a captured case.

#### 8.j Version history
**Source:** `getJourneyVersions`/`getJourneyVersion`, `journey-version-saved`, restore → `normalizeStrategyFlowDocument` → `setDocument`.
- [ ] Versions list + restore behind the journey port (Stage 5).
- [ ] Version-history renderer panel.
**Gate:** captured versions fixture lists + restores.

#### 8.k Agent / model selectors
**Source:** agent dropdown + `BrainModelMenu`, `GET /v1/ih-models`, `useTabUiStore` persistence of agent/model per tab.
- [ ] Model/agent options behind a port; selection store slice (per tab, Stage 12).
**Gate:** options load; selection persists across tab switch (Stage 12 dependency).

#### 8.l Reactions, copy, send-prompt
**Source:** copy, thumbs (`thumbVoteByMessageId`, local-only), `shouldShowReactions` rules, `send-user-prompt`, `mcp reactions defer` memo.
- [ ] Reaction visibility rules ported (pure; test) → renderer flags.
- [ ] `send-user-prompt` → store `sendMessage`.
**Gate:** reaction-visibility unit tests.

#### 8.m AMS remediate flow
**Source:** `useAmsSessionHydrationStore`, `useAmsHydrationRequest`, `amsChatSessionId`, `open-ams-dashboard`.
- [ ] AMS bootstrap path as a feature (guarded session selection).
**Gate:** the AMS bootstrap case behaves as in `web/` (no extra tab).

#### 8.n Security / secret masking (chat unit; pure client-side, no API)
**Source:** `web/src/chat/utils/{secretPatterns,secretMasking,sanitize}.ts`, `web/src/chat/hooks/useSecureChatInput.ts`, `web/src/components/chat/{SecretMaskedNotification,SafeHtml,SecretWarningBadge}.tsx`, `ChatPanel` bubble `maskSecrets()`.
**Target:** `chat/security/` + `chat/hooks/` + masking in the chat renderer.
- [ ] Secret pattern registry + `maskSecrets`/detect/vault (pure; test).
- [ ] `useSecureChatInput` composer hook: paste `ghp_…` → masked display, real value in private vault, `resolveBeforeSend()` restores the real token for the adapter (never logged/shown).
- [ ] Bubble render runs `maskSecrets()` so historical messages never show raw secrets.
- [ ] `sanitize` + `SafeHtml` — only `SafeHtml` may use `dangerouslySetInnerHTML` in chat surfaces (XSS rule).
- [ ] Decide `SecretWarningBadge`: wire or delete.
**Gate:** unit tests for masking/sanitize; corpus/manual check that a pasted PAT is masked in UI but the real value reaches the adapter.
**AI note:** this is a real `web/` behaviour the migration MUST preserve — pure client-side, lives in the chat unit, no backend changes.

---

### Stage 9 — Default chat renderer
**Goal:** the dumb chat skin from `@riai/canvas-ui`.
**Source:** `ChatPanel.tsx` minus all logic (the §8 features supply data via store slices).
**Target:** `chat/renderers/` (POC `DefaultChatJourney` chat side, expanded).
- [ ] Message list (all part kinds: text, link, metadata form, MCP_UI, artifact, file bubble, reasoning thread).
- [ ] Composer (textarea, file attach, agent/model selectors, send/stop), empty states, thinking loader, toasts.
- [ ] DS coupling only via `@riai/canvas-ui` + `ComponentOverrideRegistry`.
**Gate:** component/story tests render each message-part kind from fixed store state, no logic in the component.

---

### Stage 10 — Journey canvas renderer (in the Journey CONSUMER, not the chat unit)
**Goal:** the dumb canvas skin — built **in the Journey product** (`construct-ui` / journey plugin), subscribing to `JourneyEvent`. It is **not** part of `@riai/canvas-shell/chat` (chat-only scoping); AMS and other chat consumers never pull this in. **Note: layout is NOT pure** (DOM-measured, React Flow) — it stays in the renderer.
**Source:** `HierarchicalJourneyFlowView.tsx` (decompose the 6.3k-line god view), `HierarchicalJourneyFlowMode`, edges, `JourneyFlowEmptyState`.
- [ ] Phase/SubPhase/Step card components (dumb; read store).
- [ ] Custom SVG edges (`PhaseToPhase/PhaseToStep/StepToStep`).
- [ ] React Flow container (pan/zoom/drag) + the two view modes (horizontal waterfall / vertical reorder).
- [ ] DOM-measured layout (`buildSectionNodes`, ResizeObserver) lives here, behind a `useFlowLayout` hook.
- [ ] Empty/loading/ask-mode views.
**Gate:** stories render a fixed `StrategyFlowDocument` in both modes; no fetching/transform inside the component (it consumes the journey store only).
**AI note:** decompose by extracting leaf components first (cards, edges), then layout hook, then the container — each its own commit. Do not port the embedded SSE/CRUD/HITL that currently lives in this file (those are Stages 5/8 — the view becomes a pure consumer).

---

### Stage 11 — ChatJourney facade + `./chat` export
**Goal:** the standalone, host-free entry.
**Target:** `chat/ChatJourney.tsx` + `chat/index.ts`.
- [ ] `ChatJourney({ backend, chatId, renderer? })` builds channel + both stores from the real backend client; default renderer = Stages 9+10.
- [ ] `chat/index.ts` exports facade + headless brains + renderer contract (POC shape).
- [ ] Boundary lint confirms `chat/**` does not import `host/**`.
**Gate:** the standalone smoke app (framework F8) renders the full feature with no host; the three pipelines work end-to-end against captured fixtures.

---

### Stage 12 — Multi-tab + per-tab persistence (shell-level)
**Goal:** the SessionWorker fan-out + per-tab caches — but as a clean session manager, not in a god component.
**Source:** `AppShell` SessionWorker pattern + `knownChatIds`, `useTabContentStore`, `useTabUiStore`, `useTabMetadataStore`, `useCanvasTabStore`, restore↔persist effects, `canvasSessionStore`.
**Target:** `chat/session-manager/` (or `host/` if product-specific — decide D-MT).
- [ ] A session-manager store keyed by `chatId` that owns N chat+journey store instances.
- [ ] Per-tab persistence behind a `PersistenceAdapter` port (localStorage impl now; pluggable later).
- [ ] Tab lifecycle: create / select / close / restore (port `handleCreate/Select/CloseChatTab`).
- [ ] Canvas DocTabs (`CanvasDocTabBar`, `useCanvasDocTabs`, tab types: journey/documentViewer/agentCreation/mcp/dashboard).
**Gate:** open 2 sessions, switch, confirm each restores its messages + canvas + agent/model selection; close behaves; no "journey bleed-through".
**AI note:** **the single ChatJourney facade (Stage 11) stays the unit**; the session manager mounts/curates many of them. Decide D-MT: does multi-tab ship inside `./chat` (so embedders get tabs too) or only in the host? Recommended: a separate `./chat/multi` subpath so single-embed stays lean.

---

### Stage 13 — Host integration in construct-ui
**Goal:** RIAI product renders the feature via the shell host.
- [ ] `construct-ui` mounts the host region that uses the session manager + `ChatJourney`.
- [ ] Wire real backend config (base URL, auth) from runtime config.
- [ ] Port `JourneyPage` session-bootstrap behaviour (route `:chatSessionId`, `location.state` initial message/files, dashboard intent) into the host route — but as thin routing over the session manager, not the old 447-line effect soup.
**Gate:** parity scenario suite passes in construct-ui vs `web/` for the documented journeys.

---

### Stage 14 — Strangler-fig cutover
**Goal:** move traffic, then delete legacy.
- [ ] Route `/playground` to the new feature behind a flag; legacy reachable at a fallback route.
- [ ] Run the parity scenario suite (§2) new vs legacy; sign-off per scenario.
- [ ] Flip default to new; monitor.
- [ ] Delete `web/` journey/chat surface (§1 files) once parity holds for an agreed soak period.
**Gate:** every traceability-matrix row (§4) checked; legacy deleted; no regressions in the soak window.

---

## 4. Traceability matrix (the master "nothing left behind" list)

Every behaviour → the stage that captures it → done. Each row carries **three**
states (per §2): **Code** (implemented + unit-tested), **Corpus-clean** (no
un-triaged diff vs legacy across corpus sessions that exercise it), **Triaged**
(any divergence classified + signed off). A row is done only when all three are
ticked. **All rows must end fully ticked.**

| # | Behaviour (from `web/`) | Stage | Code | Corpus-clean | Triaged |
|---|---|---|---|---|---|
| −1 | Legacy oracle + corpus + differential harness | −1 | ☐ | ☐ | ☐ |
| 1 | Session create/resume + route/state bootstrap | 13 | ☐ | ☐ | ☐ |
| 2 | SSE streaming transport (start/content/link/end, abort, retry, offline) | 4 | ☐ | ☐ | ☐ |
| 3 | Streaming → message/parts reducer | 3 | ☐ | ☐ | ☐ |
| 4 | Reasoning thread / thinking trace | 8.a | ☐ | ☐ | ☐ |
| 5 | Inline metadata forms (LLMForm) | 8.b | ☐ | ☐ | ☐ |
| 6 | MCP-UI rendering + classifier + orchestrator + validator | 8.c | ☐ | ☐ | ☐ |
| 7 | HITL prompts + modal + response | 8.d | ☐ | ☐ | ☐ |
| 8 | File upload + bubbles + bootstrap branches | 8.e | ☐ | ☐ | ☐ |
| 9 | Conversation title detect + rename + entity sync | 8.f | ☐ | ☐ | ☐ |
| 10 | Artifacts (PPT/DOCX) cards, presigned download, auto-PPT | 8.g | ☐ | ☐ | ☐ |
| 11 | Step execution SSE + progress overlay + step lock + timer | 8.h | ☐ | ☐ | ☐ |
| 12 | Project context boundary add/remove + id reconciliation | 8.i | ☐ | ☐ | ☐ |
| 13 | Version history list + restore | 8.j | ☐ | ☐ | ☐ |
| 14 | Agent/model selectors + per-tab persistence | 8.k / 12 | ☐ | ☐ | ☐ |
| 15 | Reactions/copy/thumbs + send-user-prompt | 8.l | ☐ | ☐ | ☐ |
| 16 | AMS remediate flow | 8.m | ☐ | ☐ | ☐ |
| 17 | journey-from-API transform (authoritative) | 2 | ☐ | ☐ | ☐ |
| 18 | journey-from-steps transform (preview) | 2 | ☐ | ☐ | ☐ |
| 19 | normalize/validate (edge derivation) | 2 | ☐ | ☐ | ☐ |
| 20 | Draft CRUD (insert/remove/move/reorder, after-add/delete) | 2 / 5 | ☐ | ☐ | ☐ |
| 21 | V3 hierarchical model + migrateToV3 (or documented drop) | 2 | ☐ | ☐ | ☐ |
| 22 | journey draft GET/PUT + empty-phase retry | 5 | ☐ | ☐ | ☐ |
| 23 | chat→canvas seam (typed channel replaces ~40 window events) | 1 / 7 | ☐ | ☐ | ☐ |
| 24 | documentFreeze / flowRevision / collapsed steps | 7 | ☐ | ☐ | ☐ |
| 25 | Ask-mode (markdown / video / image on canvas) | 3 / 7 | ☐ | ☐ | ☐ |
| 26 | Canvas flow rendering (cards, edges, 2 modes, pan/zoom, layout) — **in the Journey consumer, not the chat unit** | 10 | ☐ | ☐ | ☐ |
| 27 | Canvas DocTabs + tab types | 12 | ☐ | ☐ | ☐ |
| 28 | Multi-tab sessions (SessionWorker fan-out) | 12 | ☐ | ☐ | ☐ |
| 29 | Per-tab persistence (content/ui/metadata caches) | 12 | ☐ | ☐ | ☐ |
| 30 | Stop-stream | 4 | ☐ | ☐ | ☐ |
| 31 | Standalone embed (no host) | 11 | ☐ | ☐ | ☐ |
| 32 | Host mount in construct-ui | 13 | ☐ | ☐ | ☐ |
| 33 | Default chat renderer (all part kinds) | 9 | ☐ | ☐ | ☐ |
| 34 | Strangler cutover + legacy deletion | 14 | ☐ | ☐ | ☐ |
| 35 | Security / secret masking (PAT/JWT mask, useSecureChatInput, SafeHtml, sanitize) | 8.n | ☐ | ☐ | ☐ |
| 36 | Host seam: ChatHostAdapter (network) + ChatSideEffects (callbacks) | 1 | ☐ | ☐ | ☐ |
| 37 | AMS as a chat consumer (chat without journey canvas) | 8.m / 13 | ☐ | ☐ | ☐ |

> If a behaviour is discovered during migration that isn't a row here, **add a
> row** before implementing it. The matrix is the definition of "every single
> bit."

---

## 5. Risk register / known hard parts

| ID | Risk | Mitigation |
|---|---|---|
| R1 | The streaming reducer (Stage 3) is the highest-complexity extraction. | Event-type-by-event-type, each with a fixture replay test. No big-bang. |
| R2 | `HierarchicalJourneyFlowView` is 6.3k lines mixing layout/SSE/CRUD/HITL/Monaco. | Stage 10 only takes the *rendering*; SSE/CRUD/HITL are pulled to Stages 5/8 first, so the view becomes a pure consumer. |
| R3 | Backend persistence race (the 3× empty-phase draft retry) | Keep the retry in Stage 5; file a backend ticket to fix root cause; wire-contract generation (framework D3) surfaces drift. |
| R4 | Two flow schemas (flat + V3) with a mostly-synthetic sub-phase layer. | Decision D-V3 in Stage 2 — collapse if possible; otherwise lift verbatim with tests. |
| R5 | ~40 untyped window events; some are cross-feature, some intra-canvas. | Stage 1 mapping table is reviewed + signed off; intra-canvas ones may stay component-local, cross-feature ones become typed channel events. |
| R6 | Hidden coupling via direct `store.getState()` mutations across files. | Boundary lint + the channel force explicit seams; characterization tests catch behavioural drift. |
| R7 | Multi-tab persistence feedback loops (the `isRestoringCanvasRef` guard). | Stage 12 models it as an explicit session-manager store, not ref-guarded effects. |

---

## 6. Definition of done (whole migration)

**The goal is measured, triaged divergence — NOT provable 100% parity** (§2.6
explains why the latter is impossible against an untested source). "Done" means:

- [ ] Traceability matrix (§4) fully ticked — every row **Code + Corpus-clean + Triaged**.
- [ ] Differential harness **green across the whole corpus**: every legacy↔new
      diff is either zero or has a signed-off entry in the triage log (2.5) —
      **no un-triaged divergence remains.**
- [ ] New-code coverage under corpus replay reviewed; remaining gaps logged and
      accepted by leads (2.4).
- [ ] All stage gates green; boundary lint (`chat/** ↛ host/**`) enforced in CI.
- [ ] Standalone `<ChatJourney/>` embed works with no host (framework F8 app).
- [ ] construct-ui renders parity with legacy for the scenario suite.
- [ ] **UAT sign-off** by the product/leads on the shadow build (the irreducible
      human pass — catches perceptual/timing divergence no diff catches).
- [ ] `web/` journey/chat surface (§1) deleted **only after** an agreed soak
      period with the new path as default and no regressions.
- [ ] Decisions D-V3, D-MT, and framework D1–D3 recorded with owners.

### Honest expectation to set with stakeholders
- **High confidence / verifiable parity:** the logic core — transforms, the
  streaming reducer, store wiring (byte-level corpus diffs).
- **Good + known:** everything else — a *triaged* list of intentional
  differences (bugs fixed, dead code dropped) plus UAT sign-off, rather than a
  guarantee of identical behaviour. The residual risk is **measured**, not zero.
