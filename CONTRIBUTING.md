# Contributing to 312826_Canvas

This repo contains three distinct layers. Understanding which layer your change belongs to is the most important thing you can do before raising a PR.

| Layer | Path | Rule |
|---|---|---|
| Framework | `riai-framework/` | Product-agnostic. `@riai/canvas-*` packages. No RIAI business logic. |
| Product | `construct-ui/` | RIAI-specific. Consumes framework via local `file:` links. |
| Legacy | `web/` | Frozen. Migration target only. Do not add features here. |

Consumer repos (`312826_canvas-enterprise-memory`, `312826_ump`, etc.) sit outside this repo and depend on the framework packages via `file:` paths until they are published to npm.

---

## Before You Raise a PR — Quick Checklist

Work through this before opening your PR. If anything is a "no", fix it first.

### Is your change in the right layer?
- [ ] RIAI-specific logic is in `construct-ui/`, not `riai-framework/`
- [ ] Framework changes have no product-specific imports, IDs, or references
- [ ] `web/` changes are migration-only (no new features added)

### Package boundaries
- [ ] Plugins import from `@riai/canvas-contracts` and `@riai/canvas-ui` only — never `@riai/canvas-shell`
- [ ] `@riai/canvas-contracts` (`shell-contracts/`) has no deps on other `@riai/canvas-*` packages
- [ ] `@riai/canvas-ui` has no deps on shell or contracts
- [ ] `@riai/contracts` (`construct-ui/packages/contracts/`) contains only event type augmentations — no migration helpers or interim shims

### Tests
- [ ] Tests are co-located next to the source file (e.g. `AuthProvider.test.tsx` beside `AuthProvider.tsx`)
- [ ] Tests are NOT in a top-level `tests/` folder unless explicitly cross-cutting (architecture rules, CLI scaffold, bundle, e2e)
- [ ] This PR ships a test with the logic it introduces

### No cross-repo relative paths
- [ ] `tailwind.config.js`, `vite.config.ts`, `tsconfig.json` do not use `../../sibling-repo/` paths
- [ ] Shared config (tokens, presets) flows through `@riai/canvas-*` packages — not raw relative paths

### PR sequencing (consumer repos only)
- [ ] If this PR depends on a Canvas framework change, that Canvas PR is already merged
- [ ] If the Canvas PR is still open, this PR is marked `[DRAFT]` and the dependency is stated in the description

### Code quality
- [ ] No commented-out code without an explanation
- [ ] No unexplained removal of existing features (removals need a reason in the PR description)

---

## Where New Things Go

| What you're building | Where it goes |
|---|---|
| New RIAI page / feature | New plugin in `construct-ui/packages/` |
| Shared UI component or token | `riai-framework/packages/ui/` |
| New typed event | Augment `CanvasEventMap` in `construct-ui/packages/contracts/src/events.ts` |
| Auth or routing logic | `riai-framework/packages/shell/` |
| New plugin scaffold or CLI command | `riai-framework/packages/cli/` |
| Migration of a `web/` page | `construct-ui/packages/legacy/` first, then a clean plugin |
| Interim migration shim | `construct-ui/packages/legacy/src/shims/` — not in `@riai/contracts` |

---

## PR Sequencing — Consumer Repos

Consumer repo PRs (EM, UMP) use `file:` paths to reference `riai-framework` packages. This means:

1. **Canvas framework PR → merged to target branch first**
2. **Framework packages rebuilt on that branch**
3. **Consumer repo PR raised, pointing at the merged framework state**

A consumer PR raised before its Canvas dependency is merged cannot be meaningfully tested and will need to be rebased. If early visibility is needed, mark it `[DRAFT]` and state the dependency explicitly in the description.

---

## Detailed Docs

| Topic | Document |
|---|---|
| Framework contribution rules (dependency law, architecture tests, package boundaries) | [riai-framework/docs/contributing.md](riai-framework/docs/contributing.md) |
| Plugin anatomy and checklist | [riai-framework/docs/building-a-plugin.md](riai-framework/docs/building-a-plugin.md) |
| Test placement and running tests | [riai-framework/docs/testing.md](riai-framework/docs/testing.md) |
| Module Federation — remote plugins (Phase 2) | [riai-framework/docs/module-federation.md](riai-framework/docs/module-federation.md) |
| Strangler migration process | [construct-ui/docs/MIGRATION.md](construct-ui/docs/MIGRATION.md) |
| Interim cleanup tracker | [construct-ui/docs/CLEANUP-CHECKLIST.md](construct-ui/docs/CLEANUP-CHECKLIST.md) |
| Architecture spec | [spec/riai-canvas-architecture.md](spec/riai-canvas-architecture.md) |
| Framework vs product separation | [spec/canvas-riai-separation-plan.md](spec/canvas-riai-separation-plan.md) |
