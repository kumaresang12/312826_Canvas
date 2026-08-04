# GitHub Copilot Instructions — 312826_Canvas

This repo contains multiple sub-projects. The full AI coding guides are:

- **[`AGENTS.md`](../AGENTS.md)** — repo map + universal rules (read this first)
- **[`312826_Framework/AGENTS.md`](https://github.com/Accenture-NEU/312826_Framework/blob/main/AGENTS.md)** — UI, tokens, plugins, Figma workflow (read when working on `@riai/canvas-*` or `construct-ui/`)

---

## Always-on rules (apply everywhere)

1. **`web/` is frozen.** Do not add features. Migrations go into `construct-ui/packages/legacy/`.
2. **Plugins never import `@riai/canvas-shell` internals.** Only `@riai/canvas-contracts` and `@riai/canvas-ui`.
3. **Tests ship with every change.** Co-located next to source.
4. **Zero new CSS custom properties when building from Figma.** Every colour, spacing, radius, gradient, and typography value already exists in `@riai/canvas-ui`. Check `312826_Framework/frontend/packages/ui/src/styles/generated/` (or the installed `node_modules/@riai/canvas-ui/`) first.
5. **One Figma component → one React component with variant props.** Never create separate files for design variants (`CardCompact.tsx`, `CardMarketplace.tsx`, etc.).
6. **The auth model is BFF cookie — `getToken()` returning `null` is correct.** Do not add `localStorage` token handling.

For the full rules — dependency law, token translation, gradient naming, plugin contract — read the `AGENTS.md` files linked above.
