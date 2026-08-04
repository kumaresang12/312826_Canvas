# 312826_Canvas — AI Coding Guide

This repo contains multiple sub-projects. Read the section for the area you are working in, then follow the pointer to the area-specific guide.

---

## Repo map

```
312826_Canvas/
├── construct-ui/      @riai/*         — RIAI product; consumes @riai/canvas-* from CodeArtifact
├── web/                               — LEGACY. Frozen. Do not add features here.
├── backend/                           — Backend services (Node/Python)
├── collab/                            — Collaboration / real-time features
├── opa/                               — Open Policy Agent auth rules
└── vscode-fork/                       — Custom VS Code fork (editor)

312826_Framework/      @riai/canvas-*  — product-agnostic Shell + Plugin framework (separate repo)
                                         https://github.com/Accenture-NEU/312826_Framework
```

---

## Where are you working?

| Area | Read this next |
|---|---|
| `@riai/canvas-*` packages, tokens, plugins — framework code | [`312826_Framework/AGENTS.md`](https://github.com/Accenture-NEU/312826_Framework/blob/main/AGENTS.md) |
| `construct-ui/` — RIAI product, plugin development | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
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
- [`312826_Framework/docs/guides/ai-instructions.md`](https://github.com/Accenture-NEU/312826_Framework/blob/main/docs/guides/ai-instructions.md) — how AI instructions are maintained and kept from going stale
