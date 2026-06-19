# AGENTS.md — Riai Ui (built on Canvas)

**AI assistants: read this, then `canvas/AGENTS.md` for the full framework rules.**

- This is a **Canvas app**. Build features as **plugins** under `packages/`
  (`tsx canvas/packages/cli/src/index.ts new plugin <name> --outdir packages`) — they're
  auto-discovered. Don't edit `canvas/` (the installed framework) or `src/App.tsx` plumbing.
- Use the **built-in shell**; brand it via `CanvasProvider`'s `branding` prop in
  `src/App.tsx`. **Don't hand-roll a header/sidebar.**
- **UI rules:** `.github/instructions/ui.instructions.md` — keep components small
  (≲ 200 lines; split into components + hooks), reuse `@riai/canvas-ui` components + icons,
  style with design tokens (`var(--color-*)`), no Tailwind/MUI, no hardcoded colours.
- **Dependency Law / BFF auth / plugin contract:** `canvas/AGENTS.md` (source of truth).
  Plugins import only `@riai/canvas-ui` + `@riai/canvas-contracts` — never `@riai/canvas-shell`
  internals or another plugin; no `localStorage` token handling.

> These were seeded from Canvas at scaffold time. The canonical versions live in
> `canvas/.github/`; re-copy to refresh. See `canvas/docs/ai-instructions.md`.
