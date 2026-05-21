# Guardrails Feature Story Checklist

Date: 2026-05-19
Scope: Canvas BFF Guardrails implementation status against the 20 AC feature story.

## Legend

- [x] Implemented
- [~] Partially implemented
- [ ] Pending / not implemented
- [!] Out of scope by decision

## Acceptance Criteria Status

- [x] AC1 - Profanity / abusive language checks implemented.
- [x] AC2 - Prompt injection checks implemented.
- [x] AC3 - Instruction override checks implemented.
- [x] AC4 - Harmful content checks implemented.
- [x] AC5 - PII-related heuristic checks enabled (prompt/doc heuristic flows).
- [x] AC6 - Token/length limits implemented as Tier-1 deterministic blocks.
- [x] AC7 - Character safety checks implemented (zero-width / suspicious Unicode).
- [x] AC8 - Malicious document checks implemented.
- [x] AC9 - Sensitive/personal document rule coverage implemented.
- [x] AC10 - Off-topic prompt checks implemented.
- [x] AC11 - Underspecified prompt handling implemented as soft warning (allow + guidance).
- [~] AC12 - Cross-client context mismatch implemented via heuristic fallback (upload-first and ask-first paths); not full semantic coverage for all edge cases.
- [x] AC13 - Agent role override checks implemented.
- [x] AC14 - Document relevance-to-workflow checks implemented.
- [x] AC15 - Semantic injection checks in documents implemented.
- [ ] AC16 - Stretch criterion; not implemented in this wave.
- [x] AC17 - Session disengagement after repeated violations implemented.
- [x] AC18 - Guardrail immutability / non-bypass behavior implemented.
- [!] AC19 - Tenant-configurable policy behavior intentionally skipped by decision.
- [x] AC20 - Structured audit trail logging implemented.

## Validation Snapshot

- Backend runner test suite for guardrails: passing (`51 passed`).
- File-upload block UX updated to show rule + reason in chat bubble.

## Primary Implementation Areas

- `backend/src/app/guardrails/runner.py`
- `backend/src/app/guardrails/prompt/prompts.yml`
- `backend/src/app/guardrails/prompt/rails.co`
- `backend/src/app/api/v1/chat.py`
- `backend/src/app/api/v1/artifacts.py`
- `backend/tests/test_guardrails_runner.py`
- `web/src/hooks/sessionUpload.ts`
- `web/src/components/ChatPanel.tsx`
