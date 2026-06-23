# GitHub Copilot — Riai Ui

Read `AGENTS.md` and `canvas/AGENTS.md` before writing code. Always-on rules:

- Build features as **Canvas plugins** under `packages/`; never edit `canvas/`.
- Use the **built-in shell + branding**; reuse `@riai/canvas-ui` components + icons.
- **Design tokens only** — `var(--color-*)` / `--spacing-*` / `--size-*`; no Tailwind,
  MUI, styled-components, or hardcoded colours.
- **Keep components small** (≲ 200 lines) — split into components + hooks. No god components.
- Plugins import only `@riai/canvas-ui` + `@riai/canvas-contracts`, never `@riai/canvas-shell`
  internals or another plugin. No `localStorage`/`sessionStorage` token handling (BFF auth).

UI rules (auto-applied to `*.tsx`/`*.css`): `.github/instructions/ui.instructions.md`.
