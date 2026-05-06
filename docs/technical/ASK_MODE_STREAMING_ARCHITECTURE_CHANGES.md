# Ask Mode Streaming Architecture Changes

Copyright © 2026 Accenture. All rights reserved.
Author: chitresh.goyal

## Purpose

This document describes the architectural changes required to reduce Ask Mode latency across the current request path:

Canvas UI -> Canvas BFF -> Integration Hub (IH) -> Canvas BFF LLM transformation -> Canvas UI

The goal is not to change ownership of the flow. The goal is to preserve the current ownership model while removing avoidable buffering so that streaming starts earlier and remains live across the chain.

## Current Architecture

### Current request path

1. User enters a prompt in Canvas UI.
2. Canvas UI sends the request to Canvas BFF.
3. Canvas BFF forwards the request to IH.
4. IH generates an Ask Mode response.
5. Canvas BFF receives the IH response.
6. Canvas BFF performs a second-stage transformation using its own LLM logic.
7. Canvas BFF streams the transformed output to Canvas UI.

### Current flow diagram (as-is)

```mermaid
sequenceDiagram
	autonumber
	participant UI as Canvas UI
	participant BFF as Canvas BFF
	participant IH as Integration Hub
	participant BFFLLM as BFF Transformation LLM

	UI->>BFF: Prompt
	BFF->>IH: Ask Mode request
	Note over IH: Generates response (buffered / delayed emit)
	IH-->>BFF: Response stream (late/mostly complete)
	Note over BFF: WAIT (holds content before transform starts)
	Note over BFF: Accumulates IH content before transform
	BFF->>BFFLLM: Full/near-full IH content
	BFFLLM-->>BFF: Transformed stream
	BFF-->>UI: Stream transformed output
```

### What happens today

The current path is logically correct, but the latency profile is poor because the stream is not truly live end to end.

The practical behavior today is:

1. IH does not emit Ask Mode content incrementally to Canvas BFF as soon as tokens arrive.
2. Canvas BFF accumulates IH output before starting its own transformation stream.
3. Canvas UI sees streaming only after both upstream generation and downstream transformation have already incurred significant delay.

### Resulting user impact

- High time-to-first-visible-response in Canvas UI.
- Streaming appears late instead of immediate.
- Total response time is dominated by serialized stages instead of overlapped stages.
- Existing UI improvements only reduce part of the delay because upstream buffering still exists.

## Problem Statement

The latency problem is not caused by the existence of two generation stages alone.

The main problem is that the two stages are currently serialized:

- Stage 1: IH completes too much work before emitting useful stream content.
- Stage 2: Canvas BFF waits for IH output to be sufficiently complete before starting the transformation stream.

This means the architecture behaves like:

- Generate upstream
- Wait
- Transform downstream
- Then stream

Instead of:

- Stream upstream immediately
- Begin downstream work as early as safely possible
- Stream to UI continuously

## Architectural Goal

Preserve the current ownership model:

- IH remains the first-stage responder.
- Canvas BFF remains the second-stage transformer.
- Canvas UI remains the final streaming consumer.

But change the runtime behavior to:

- IH starts live streaming to Canvas BFF immediately.
- Canvas BFF starts its live output to Canvas UI as early as the transformation contract allows.
- Non-essential post-processing is removed from the critical path.

## Key Constraint

There is an important design constraint:

Canvas BFF can only start transformed streaming immediately if its transformation is incremental.

If the BFF transformation requires the full IH answer before it can generate the final user-facing output, then true end-to-end live transformation is not possible with the current contract.

Because of that, the architecture decision is not only about transport streaming. It is also about the shape of the transformation contract between IH and Canvas BFF.

## Recommended Architecture

### Recommendation summary

Adopt a two-part architecture change:

1. Make IH Ask Mode a true producer-side live stream.
2. Redefine the Canvas BFF transformation contract so it can begin before the full IH prose response is complete.

### Recommended target model

The preferred target architecture is:

1. IH retrieves context and begins emitting structured live stream events immediately.
2. Canvas BFF consumes these events in real time.
3. Canvas BFF begins its own output stream as soon as enough transformation input is available.
4. Canvas UI receives visible content almost immediately, while richer transformation continues in parallel.

This can be implemented in two acceptable target variants.

## Target Variant A: Incremental Transformation Contract

### Overview

IH continues to produce response content, but it must emit it in units that the Canvas BFF can transform safely without requiring the full final answer.

Examples of transformable units:

- sentence batches
- paragraph batches
- semantic blocks
- structured answer sections
- retrieval/context blocks with stable boundaries

### Required changes

#### 1. Introduce stable stream event types between IH and BFF

IH should stream explicit event types rather than relying primarily on free-form content replay.

Recommended events:

- `stream_start`
- `context_started`
- `context_block`
- `answer_started`
- `answer_chunk`
- `answer_section_completed`
- `canvas_hint`
- `stream_end`
- `error`

These events should be semantically meaningful and versioned.

#### 2. Define chunk stability rules

Canvas BFF should not transform arbitrary partial tokens if the output is likely to be rewritten heavily.

Instead, IH should emit transform-safe units with one of these guarantees:

- append-only content
- section-complete content
- chunk-finalized content

Without this, the BFF will either duplicate content or need expensive rollback logic.

#### 3. Move BFF transformation from full-response mode to chunk-aware mode

Canvas BFF transformation must change from:

- input: full IH content
- output: transformed stream

To:

- input: ordered chunk stream from IH
- output: transformed chunk stream to UI

This requires stateful chunk processing, not final-response-only processing.

#### 4. Separate persistence from streaming

Neither IH nor Canvas BFF should block user-visible streaming on:

- final content assembly
- logging
- metadata persistence
- journey draft persistence
- title generation
- canvas artifact generation

These should run after stream emission or in background tasks where possible.

### Benefits

- Preserves current ownership model.
- Allows earlier first byte to Canvas UI.
- Reduces serialized latency.
- Avoids a full redesign of responsibilities.

### Risks

- Highest implementation complexity.
- Requires careful chunk semantics.
- Increased risk of duplicated or inconsistent transformed output if chunk boundaries are not stable.
- More state management in Canvas BFF.

## Target Variant B: Structured Upstream Output, Final Rendering in BFF

### Overview

This is the cleaner option if the BFF transformation must remain authoritative.

Instead of IH streaming user-facing prose as the primary artifact, IH should stream structured intermediate data that the BFF can use to build the final answer progressively.

Examples:

- retrieved evidence blocks
- ranked source snippets
- semantic answer outline
- normalized context payloads
- answer plan sections

Canvas BFF then performs the user-facing generation using that structure rather than waiting for a completed IH prose answer.

### Required changes

#### 1. Change IH output contract

IH Ask Mode should stream intermediate structured artifacts rather than final polished prose as the main payload.

#### 2. Make Canvas BFF the final answer constructor

Canvas BFF should begin final generation as soon as it has enough structured context.

#### 3. Keep canvas artifact generation parallel

Canvas-specific side outputs should continue independently and should not block first user-visible answer text.

### Benefits

- Cleaner separation of responsibilities.
- Better fit for a second-stage LLM transformation architecture.
- Lower risk than attempting to rewrite free-form streamed prose in real time.
- Easier long-term governance of prompts and output shape.

### Risks

- Requires API contract change between IH and BFF.
- Larger functional change than pure streaming fixes.
- May require updates to observability and debugging workflows.

## Recommended Decision for MTA

### Primary recommendation

Approve a phased redesign toward Variant B, with an immediate Phase 1 fix from Variant A.

This gives the best balance of short-term latency gain and long-term architectural clarity.

### Why this is the best choice

If Canvas BFF must remain the final transforming authority, then the cleanest architecture is for IH to stream structured upstream artifacts, not a full user-facing answer that BFF must wait to rewrite.

Trying to do real-time rewriting of arbitrary streamed prose is technically possible but operationally fragile.

## Phased Implementation Plan

## Phase 1: Immediate Latency Fix

### Objective

Reduce avoidable buffering without changing business ownership.

### Changes

- Make IH Ask Mode emit live content immediately instead of buffering and replaying.
- Remove or narrow any BFF logic that suppresses upstream assistant content purely for final formatting purposes.
- Ensure `stream_start` is emitted immediately at each hop.
- Move persistence and summary generation out of the critical path.

### Expected outcome

- Lower time-to-first-byte from IH to BFF.
- Lower time-to-first-visible-content in UI.
- Partial improvement even before contract redesign.

## Phase 2: Contract Redesign Between IH and BFF

### Objective

Allow BFF to start its transformation before IH has completed a full prose answer.

### Changes

- Introduce versioned stream event schema.
- Change IH Ask Mode output to stable semantic chunks or structured context units.
- Update BFF transformation logic to consume incremental upstream events.

### Expected outcome

- True overlapped streaming.
- Reduced serialized wait between IH and BFF stages.
- More predictable behavior under load.

## Phase 3: Parallelization and Critical-Path Cleanup

### Objective

Ensure only user-visible text stays on the critical path.

### Changes

- Run canvas artifact generation in parallel.
- Run persistence, title generation, and analytics asynchronously.
- Emit non-critical metadata after content starts.

### Expected outcome

- Maximum reduction in end-user latency.
- Better perceived responsiveness.
- Cleaner operational separation of streaming versus bookkeeping.

## Explicit Architectural Changes Needed

### Change 1: Define a streaming contract as a first-class API

Current behavior relies too much on implicit SSE content semantics.

The new architecture requires a documented streaming contract between IH and Canvas BFF with:

- event names
- payload schemas
- ordering guarantees
- chunk completion guarantees
- retry and error behavior
- versioning strategy

### Change 2: Separate user-visible stream path from processing path

User-visible streaming must be isolated from:

- storage
- audit decoration beyond minimal metadata
- summarization
- final transcript reconciliation
- canvas document generation

### Change 3: Introduce stream-safe transformation boundaries

Canvas BFF needs a well-defined answer to this question:

What is the smallest upstream unit that can be transformed and emitted without requiring future rewrite?

Until this is formally defined, BFF cannot truly stream transformed content immediately.

### Change 4: Introduce stream observability at hop boundaries

The architecture should add metrics for:

- UI request timestamp
- BFF request-out to IH
- IH first-byte emitted
- BFF first-byte received from IH
- BFF first-byte emitted to UI
- final content completion time
- canvas artifact completion time

Without these metrics, future performance discussions will remain qualitative instead of measurable.

### Change 5: Define fallback behavior explicitly

When upstream chunking cannot be transformed safely, BFF must have an explicit fallback mode:

- either forward raw upstream content
- or wait for a stable unit boundary
- or downgrade to delayed final transform mode

This decision should be part of the architecture, not hidden in implementation behavior.

## Non-Goals

The following are not required for this change:

- replacing Canvas BFF with a direct UI-to-IH path
- eliminating the BFF transformation step entirely
- changing Ask Mode product semantics
- redesigning the Canvas UI rendering model

## Risks and Mitigations

### Risk: Duplicate or unstable transformed output

Mitigation:

- use stable chunk boundaries
- define append-only chunk contract
- avoid token-level downstream rewriting

### Risk: Increased complexity in BFF stream state

Mitigation:

- centralize stream state machine
- separate streaming orchestration from persistence logic
- version the event contract

### Risk: Operational difficulty debugging two live streams

Mitigation:

- log event envelopes with correlation IDs
- add per-hop timing metrics
- record upstream and downstream stream milestones

## Decision Summary for MTA

### What should be approved

Approve the following architectural direction:

1. IH Ask Mode must become a true live stream producer.
2. Canvas BFF must stop depending on the fully completed IH prose answer before starting output whenever the contract permits earlier transformation.
3. The IH-to-BFF interface must be formalized as a versioned streaming contract with stable semantic chunking or structured context events.
4. Persistence, summarization, and canvas-side enrichment must move off the critical response path wherever possible.

### Recommended implementation order

1. Immediate producer-side streaming fix in IH.
2. BFF critical-path cleanup and defer reduction.
3. Streaming contract redesign.
4. Incremental transformation support in BFF.
5. Full observability and rollout hardening.

## Final Recommendation

For MTA approval, the recommended architectural position is:

Keep the existing business flow, but redesign the runtime contract so the pipeline is streaming-first instead of completion-first.

In short:

- keep Canvas UI -> BFF -> IH -> BFF -> UI
- remove upstream buffering
- redesign the IH -> BFF contract for transform-safe incremental consumption
- move non-user-visible work off the critical path

That is the minimum architecture change set required to achieve meaningful Ask Mode latency reduction without changing product ownership boundaries.

## Target flow diagram (streaming-first)

```mermaid
sequenceDiagram
	autonumber
	participant UI as Canvas UI
	participant BFF as Canvas BFF
	participant IH as Integration Hub
	participant BFFLLM as BFF Transformation LLM

	UI->>BFF: Prompt
	BFF->>IH: Ask Mode request
	IH-->>BFF: stream_start + context/answer chunks (immediate)
	Note over BFF: Starts transform when first stable unit arrives
	BFF->>BFFLLM: Incremental transform-safe chunks
	par User-visible stream
		BFFLLM-->>BFF: Transformed chunk(s)
		BFF-->>UI: Immediate live stream
	and Non-critical background work
		BFF->>BFF: Persist/log/summary/canvas metadata async
	end
	IH-->>BFF: stream_end
	BFF-->>UI: stream_end
```