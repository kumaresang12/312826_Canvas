# 312826_Canvas — AI Coding Guide

This repo contains multiple sub-projects. Read the section for the area you are working in, then follow the pointer to the area-specific guide.

---

## Repo map

```
312826_Canvas/
├── riai-framework/    @riai/canvas-*  — product-agnostic Shell + Plugin framework (UI, publishable to npm)
├── construct-ui/      @riai/*         — RIAI product; consumes riai-framework via local file: links
├── web/                               — LEGACY. Frozen. Do not add features here.
├── backend/                           — Backend services (Node/Python)
├── collab/                            — Collaboration / real-time features
├── opa/                               — Open Policy Agent auth rules
└── vscode-fork/                       — Custom VS Code fork (editor)
```

---

## Where are you working?

| Area | Read this next |
|---|---|
| `riai-framework/` or `construct-ui/` — UI components, tokens, plugins | [`riai-framework/AGENTS.md`](riai-framework/AGENTS.md) |
| `backend/` | `backend/AGENTS.md` (if present) |
| `opa/` | `opa/AGENTS.md` (if present) |
| `web/` | Stop — this is frozen. Migrations go into `construct-ui/packages/legacy/`. |

---

## Universal rules (apply everywhere in this repo)

1. **Tests ship with every change.** Co-located next to source. No top-level `tests/` folder unless explicitly cross-cutting.
2. **No cross-repo relative paths.** `tailwind.config.js`, `vite.config.ts`, `tsconfig.json` must not use `../../sibling-repo/` paths. Shared config flows through `@riai/canvas-*` packages.
3. **`web/` is frozen.** Do not add features. Reference it only when migrating a page into `construct-ui`.
4. **Consumer repo PRs sequence after their Canvas dependency.** A PR in `312826_canvas-enterprise-memory` or `312826_ump` that depends on a framework change must wait for that Canvas PR to merge first.

---

## Further reading

- [`CONTRIBUTING.md`](CONTRIBUTING.md) — PR checklist, layer rules, sequencing
- [`riai-framework/docs/ai-instructions.md`](riai-framework/docs/ai-instructions.md) — how AI instructions are maintained and kept from going stale
