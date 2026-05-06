# Agent Mode Streaming Architecture Changes

Copyright © 2026 Accenture. All rights reserved.
Author: chitresh.goyal

## Purpose

This document captures the architecture changes needed to reduce Agent Mode latency while preserving the existing ownership model:

Canvas UI -> Canvas BFF -> Integration Hub (IH) Agent Mode -> Canvas BFF processing/persistence -> Canvas UI

The goal is to keep current service boundaries and improve first visible response time plus end-to-end streaming smoothness.

## Current Architecture

### Current request path

1. User sends Agent Mode prompt from Canvas UI.
2. Canvas BFF forwards the request to IH stream endpoint with `agentic_mode=true`.
3. IH processes Agent Mode logic (orchestrator, parsing, matching, metadata handling).
4. IH emits SSE events/chunks to Canvas BFF.
5. Canvas BFF filters/defer-handles selected events and finalizes response processing.
6. Canvas BFF streams final user-visible content and metadata to Canvas UI.

### Current flow diagram (as-is)

```mermaid
sequenceDiagram
    autonumber
    participant UI as Canvas UI
    participant BFF as Canvas BFF
    participant IH as Integration Hub
    participant ORCH as Agentic Orchestrator

    UI->>BFF: Agent prompt
    BFF->>IH: stream request (agentic_mode=true)
    IH->>ORCH: Run decision loop
    Note over IH,ORCH: In some branches: full decision loop first (non-streaming)
    ORCH-->>IH: Completed response / metadata
    IH-->>BFF: SSE chunks + events
    Note over BFF: Defers raw content and emits formatted output later
    BFF-->>UI: Formatted content + system events
```

## Evidence From Code

### IH bottlenecks and mixed streaming behavior

1. Agent Mode path still documents non-streaming orchestration before SSE conversion.
   - `journey_builder_service.py` states the full decision loop can run non-streaming, then convert to SSE.
2. Explicit branch comment confirms non-streaming decision loop usage.
   - `journey_builder_service.py` near agentic branch: "Use AgenticOrchestrator for decision loop (non-streaming)".
3. Additional branch introduces buffer-then-validate behavior.
   - `journey_builder_service.py` contains `_m1_buffer_mode` and comments saying buffer all SSE events, validate after stream, then yield.
4. IH also contains improved queue-based real-time event streaming in selected paths.
   - same file uses async queue and "Yield event immediately as it arrives".

### BFF bottlenecks on the critical path

1. BFF defers raw assistant content in streaming loop.
   - `_should_defer_assistant_content` and `_filter_deferred_sse_events` suppress `content` and `stream_end` in deferred mode.
2. BFF performs post-stream formatting/finalization before final emissions.
   - `stream_and_log_chat_completion` performs formatted output generation and `handleIHResponse` processing when stream reaches end marker.
3. BFF queues certain events until formatted response is emitted.
   - `_queue_post_format_events` and drain logic introduce intentional ordering delays.

## Problem Statement

Agent Mode latency is not a transport-only problem. It is a control-flow problem with mixed runtime modes:

- Some IH branches are streaming-first.
- Some IH branches are completion-first (orchestrate then stream).
- BFF often converts to formatted-first output by deferring raw assistant chunks.

This causes inconsistent first-token behavior and serialized wait periods.

## Architectural Goal

Preserve current ownership boundaries while making runtime behavior consistently streaming-first:

- IH should emit user-visible-safe incremental output and key state events as early as possible.
- BFF should not defer core user-visible content unless explicitly required by a declared contract rule.
- Persistence, enrichment, and heavy post-processing should move off the user-visible critical path.

## Recommended Architecture

### Recommended target model

1. IH Agent Mode adopts one dominant runtime contract: live stream first, no full-response gating on normal path.
2. IH emits typed stream events for state transitions and payloads.
3. BFF renders user-visible content incrementally and only defers where contract marks content as non-final.
4. Post-processing (persistence, payload sanitation, summary/title generation) remains asynchronous or trailing.

### Target flow diagram (streaming-first)

```mermaid
sequenceDiagram
    autonumber
    participant UI as Canvas UI
    participant BFF as Canvas BFF
    participant IH as Integration Hub
    participant ORCH as Agentic Orchestrator

    UI->>BFF: Agent prompt
    BFF->>IH: stream request (agentic_mode=true)
    IH->>ORCH: Incremental planning/matching
    ORCH-->>IH: State + content deltas
    IH-->>BFF: stream_start + typed events + content chunks (immediate)
    BFF-->>UI: Immediate live content/events
    par Background
        BFF->>BFF: Persist, sanitize payload, summaries, titles
    end
    IH-->>BFF: stream_end
    BFF-->>UI: stream_end
```

## Required Architectural Changes

### Change 1: Standardize IH Agent Mode stream contract

Define a versioned event contract for Agent Mode, including:

- `stream_start`
- `agentic_state_changed`
- `content_chunk`
- `workflow_parsed`
- `agent_matching_progress`
- `execution_payload_ready`
- `journey_context`
- `stream_end`
- `error`

### Change 2: Eliminate completion-first branches on normal path

For normal successful requests, avoid:

- full orchestrator completion before first content chunk
- full-SSE buffering then delayed flush

Keep gated buffering only for explicit integrity cases with clear fallback/timeout rules.

### Change 3: Reduce BFF deferred-content behavior

Refine defer logic so BFF only withholds content when:

- chunk is non-final by contract
- payload needs strict safety transform

Otherwise pass-through/incremental transform should begin immediately.

### Change 4: Move post-stream heavy work off critical path

Keep user-visible stream independent from:

- `handleIHResponse` persistence-heavy tasks
- payload reconstruction/sanitization
- title generation
- summary scheduling

### Change 5: Add per-hop observability

Track and emit metrics for:

- UI request start
- BFF request-out to IH
- IH first emitted content/event
- BFF first received content/event
- BFF first emitted user-visible chunk
- stream completion
- post-processing completion

## Phased Implementation Plan

### Phase 1: First-byte latency fix

- Disable completion-first agentic branch for standard conversations.
- Narrow BFF deferred-content behavior to strict exceptions only.
- Keep `stream_start` immediate at both IH and BFF.

### Phase 2: Contract and rendering alignment

- Introduce versioned Agent Mode stream event schema.
- Ensure IH emits transform-safe, incrementally renderable chunks.
- Update BFF renderer to prioritize incremental user-visible output.

### Phase 3: Hardening and consistency

- Move remaining heavy post-processing off critical path.
- Add fallback rules for contract violations.
- Roll out with observability gates and regression thresholds.

## Risks and Mitigations

### Risk: Inconsistent UI behavior during transition

Mitigation:

- contract versioning
- feature flag by tenant
- fallback to current mode on parser mismatch

### Risk: Incorrect ordering across content and system events

Mitigation:

- event ordering guarantees in contract
- monotonic event IDs
- minimal buffering windows with explicit deadlines

### Risk: Hidden payload handling regression

Mitigation:

- isolate execution payload event type from visible text stream
- test payload extraction/sanitization independently

## Final Recommendation

Yes, Agent Mode should get the same architecture-level treatment as Ask Mode.

Recommended decision:

1. Standardize on streaming-first Agent Mode runtime behavior.
2. Remove normal-path completion-first orchestration/buffering.
3. Reduce BFF deferred content and keep formatting/persistence off critical path.
4. Enforce a typed event contract with per-hop latency observability.

This is the minimum change set to achieve stable, low-latency Agent Mode streaming without changing product ownership boundaries.
