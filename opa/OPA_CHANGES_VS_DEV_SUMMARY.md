# OPA Repo Changes vs dev

## Scope
- Repository: 312826_OPA
- Comparison: `feat/RIAI-0000-OPA-Arushi` vs `origin/dev`
- Focus: Project RBAC policy package, metadata endpoint, and test coverage

## Executive Summary
This branch introduces a complete project-scope RBAC policy module for Canvas in OPA, wires it into the global decision aggregator, adds a metadata endpoint for canonical project roles, and provides a dedicated Bruno test suite covering AC1-AC10 scenarios plus validation/pass-through behavior.

## What Changed

### 1) New project access policy
- Added `opa/policies/authz/v1/access/project.rego`.
- Implements canonical role-permission matrix:
  - `owner`: full project governance including archive/delete and view-all visibility.
  - `editor`: edit/manage/create without archive/delete or view-all.
  - `member`: view/create scoped permissions only.
- Enforces required `project.permission` and role presence checks.
- Returns deterministic `matched_roles` and structured denial reasons.
- Includes pass-through behavior when `input.project` is absent for composition safety.

### 2) Decision pipeline integration
- Updated `opa/policies/authz/v1/decision.rego` to include:
  - `project_access`: `data.authz.v1.access.project.result`
- Effect: project RBAC participates in unified allow/deny decision and reason aggregation.

### 3) Project role metadata endpoint
- Added `opa/policies/authz/v1/meta/project_roles.rego`.
- Exposes canonical role list and role-permission map for downstream consumers (Canvas backend/UI alignment).
- Returns policy metadata payload with deterministic sorting.

### 4) Documentation and test artifacts
- Updated architecture and run docs:
  - `CODEBASE.md`
  - `RUNNING_BRUNO.md`
- Added Bruno folder + full project RBAC test collection under:
  - `bruno_collection/SecurityAndGovernanceControlPlanePolicy/20-Project-RBAC/`

## Metrics (from git diff)

### Overall
- Files changed: 23
- Lines added: 1,202
- Lines deleted: 3

### By area
- Policy files: 3 files, +255 / -0
- Bruno test assets: 18 files, +858 / -0
- Documentation: 2 files, +89 / -3

### Test coverage footprint
- New Bruno test cases: 17
- Coverage intent:
  - Positive authorization cases (owner/editor/member allowed actions)
  - Negative authorization cases (forbidden actions by role)
  - Non-member/no-role denial behavior (AC8)
  - Required-field and policy pass-through behavior

### Commit volume
- 3 commits ahead of `origin/dev` on this branch.

## Business/Leadership Impact
- Establishes OPA as source of truth for project RBAC decisions.
- Enables consistent policy enforcement across products via centralized decision contract.
- Improves auditability through structured denial reasons and role-match output.
- De-risks rollout with explicit, scenario-based Bruno coverage for acceptance criteria.

## Risk and Watch Items
- Policy versioning/governance should be formalized as additional project permissions evolve.
- Canvas fallback permission matrix must be continuously synchronized with this Rego policy.
- Recommended follow-up: CI gate to run Project-RBAC Bruno suite on every policy change.

## Suggested Manager Narrative
"OPA now includes a dedicated project RBAC module integrated into the global decision engine, plus metadata and scenario-based tests. The branch adds 17 targeted test cases and over 1.2k LOC of policy/test/documentation work, creating a production-ready policy foundation for Canvas project authorization."