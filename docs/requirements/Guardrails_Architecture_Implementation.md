# Guardrails - Requirements, Technical Architecture, and Implementation

## Metadata

| Field | Value |
|---|---|
| Document | Guardrails Architecture and Implementation |
| Source Requirement | Guardrails PM Story |
| Scope | Input guardrails for chat prompts and uploaded documents |
| Last Updated | 2026-05-21 |

## 1. Objective

As a platform user, every prompt and uploaded document must be validated before model invocation so the platform remains safe, compliant, and in scope.

This document consolidates:
- Requirement intent from the PM story.
- Technical architecture actually implemented.
- What is implemented now vs partial/pending.

## 2. Requirement Summary (from PM story)

## 2.1 In Scope

- Input guardrails for chat prompts and uploaded documents.
- Three-tier evaluation model with strict ordering:
  - Tier 1 deterministic checks first.
  - Tier 2 semantic/classifier checks second.
  - Tier 3 LLM-as-judge for ambiguous/high-stakes paths.
- Violation response patterns: hard block, sanitize, warn, disengage.
- Tenant-level configurability for selected controls.

## 2.2 Out of Scope (for this story)

- Agent tool-call validation.
- RAG pipeline guardrails.

## 2.3 Core Requirements by Tier

### Tier 1 - Deterministic code-layer checks

- Prompt checks: profanity/toxicity, injection signatures, override attempts, harmful patterns, PII/sensitive data, token/length, encoding/character safety.
- Document checks: malicious instructions and sensitive data detection.
- Requirement intent: fixed checks must be enforced in code, not only in prompts.

### Tier 2 - Semantic checks

- Prompt checks: relevance to scope, context consistency, adversarial intent, role override, approval bypass.
- Document checks: workflow relevance, semantic injection, sensitive/confidential data.
- Requirement intent: soft warn for underspecified prompts, no hard block for completeness.

### Tier 3 - LLM-as-judge

- Trigger only for ambiguous or high-stakes classifier outcomes.
- Keep latency impact low by sparse use.

## 3. Implemented Technical Architecture

## 3.1 System-level flow

```mermaid
flowchart LR
    UI["**Canvas UI**\nUser sends message\nfrom chat screen"]
    GR["**Guardrails**\nChecks scope, safety,\ncontext switch,\nand prompt injection"]
    BE["**Canvas Backend**\nLoads chat, project,\nuser and documents"]
    LLM["**LLM**\nGenerates\nresponse"]
    HB["**Hard Block**\nUnsafe or out of scope"]
    CC["**Confirmation Card**\nTopic changed — user confirms"]

    UI -->|"User message"| GR
    GR -->|"Allowed"| BE
    BE --> LLM
    LLM -.->|"Response streams back"| UI
    GR -->|"Unsafe"| HB
    HB -.-> UI
    GR -->|"Context switch"| CC
    CC -.->|"User confirms"| BE

    style GR fill:#fffbe6,stroke:#e6c84a
    style HB fill:#fde8e8,stroke:#e05c5c,color:#c0392b
    style CC fill:#fff3e0,stroke:#e6a817,color:#b7620a
    style LLM fill:#e8eaf6,stroke:#9fa8da
```

## 3.2 Guardrails internals (current implementation)

```mermaid
flowchart TB
    subgraph PromptRails[Prompt Rails Bundle]
      PC[prompt_classifier]
      PS[prompt_safety]
      PI[prompt_injection]
      HP[prompt_heuristic_pii]
      HJ[prompt_heuristic_jailbreak]
      HI[prompt_heuristic_injection]
    end

    subgraph DocRails[Document Rails Bundle]
      DC[doc_classifier]
      DI[doc_injection]
    end

    subgraph Runner[backend src app guardrails runner.py]
      C1[Character safety]
      C2[Length checks]
      C3[Session disengagement counter]
      D1[Decision normalization]
      D2[Enforcement shadow mode or block]
      D3[Audit logging]
      D4[Context switch confirmation behavior]
    end

    PromptRails --> D1
    DocRails --> D1
    C1 --> D1
    C2 --> D1
    C3 --> D1
    D1 --> D2 --> D3
    D1 --> D4
```

## 3.3 Chat request sequence

```mermaid
sequenceDiagram
    participant U as Canvas UI
    participant B as Backend API
    participant G as Guardrails Runner
    participant R as NeMo Rails
    participant I as Integration Hub / LLM

    U->>B: POST chat stream
    B->>B: Build workflow + doc + conversation context
    B->>G: check_user_prompt(...)

    G->>G: Tier 1 deterministic checks
    alt Tier 1 fail
      G-->>B: block decision
      B-->>U: SSE policy_reject
    else Tier 1 pass
      G->>R: run prompt rails flows
      R-->>G: rule or allow + reason
      alt context switch required
        G-->>B: requires_confirmation
        B-->>U: SSE context_switch_warning
      else blocked
        G-->>B: block decision
        B-->>U: SSE policy_reject
      else allowed or soft warning
        G-->>B: allow decision
        B->>I: forward message
        I-->>B: SSE response
        B-->>U: stream response (+ optional soft_warning event)
      end
    end
```

## 4. What We Have Implemented

Status below is based on current code and the implementation checklist.

## 4.1 Acceptance criteria coverage snapshot

- Implemented: AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC10, AC11, AC12, AC13, AC14, AC15, AC16, AC17, AC18, AC20.
- Intentionally skipped: AC19 (tenant-configurable policy behavior not implemented in this wave).

## 4.2 Key implemented behaviors

- Dual rails bundles to avoid prompt/doc cross-contamination.
- Tier 1 hard checks in code before rails calls:
  - Unsafe unicode and invisible character checks.
  - Prompt and document length ceilings.
  - Session disengagement threshold.
- Tier 2 rails checks with structured rule outputs and reason extraction.
- Heuristic actions for PII/jailbreak/injection.
- Context-switch detection and confirmation card flow (not immediate hard block).
- Soft warning path for underspecified prompts.
- Structured audit logging for every decision.
- Shadow mode and selective rule enforcement controls.
- Upload path guardrails and message path guardrails are both enforced.

## 4.3 Implementation evidence map

- Requirement source:
  - docs/requirements/Guardrails_PM_Story.md
- AC tracking source:
  - docs/requirements/guardrails-ac-implementation-checklist.md
- Core runner and decisions:
  - backend/src/app/guardrails/runner.py
- Rails bootstrap and custom actions:
  - backend/src/app/guardrails/__init__.py
- Prompt rails config:
  - backend/src/app/guardrails/prompt/prompts.yml
  - backend/src/app/guardrails/prompt/rails.co
- Document rails config:
  - backend/src/app/guardrails/doc/prompts.yml
  - backend/src/app/guardrails/doc/rails.co
- Backend integration points:
  - backend/src/app/api/v1/chat.py
  - backend/src/app/api/v1/artifacts.py
- Frontend handling for policy reject and context switch:
  - web/src/components/ChatPanel.tsx
  - web/src/hooks/sessionUpload.ts
  - web/src/hooks/useSSE.ts

## 5. Configuration and Rollout Controls (Implemented)

Current runtime controls include:
- guardrails_input_enabled
- guardrails_doc_enabled
- guardrails_enforce
- guardrails_enforced_rules
- guardrails_prompt_config_path
- guardrails_doc_config_path
- guardrails_max_doc_chars
- guardrails_max_prompt_chars
- guardrails_disengagement_threshold

These are defined in backend settings and support shadow rollout plus targeted enforcement.

