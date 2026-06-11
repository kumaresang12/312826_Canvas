# GitHub Copilot — Repository Instructions (Canvas)

GitHub Copilot reads this file automatically for every request in this repo. It is a
**thin pointer** to the canonical AI guidance so the rules live in one place and don't
drift:

1. **[`AGENTS.md`](../AGENTS.md)** — the source of truth: architecture, the Dependency
   Law, the BFF auth model, the plugin contract, styling rules, testing. **Read it before
   writing code.**
2. **[`.github/instructions/ui.instructions.md`](./instructions/ui.instructions.md)** —
   UI-specific rules (auto-applied by Copilot when editing `*.tsx`/`*.css`).
3. **[`docs/`](../docs/)** — deep dives (creating-an-app, building-a-plugin,
   design-language, auth, configuration, shell-services).

## Always-on rules (the ones AI most often gets wrong here)

- **Dependency Law.** `contracts` → nothing; `ui` → nothing in shell/contracts; plugins →
  `@riai/canvas-ui` + `@riai/canvas-contracts` only, **never** `@riai/canvas-shell` internals or another
  plugin. Enforced by `tests/architecture/dependency-rules.test.ts`.
- **BFF auth.** The browser never holds tokens. `BffCookieAdapter.getToken()` returning
  `null` is correct — don't "fix" it. No `localStorage`/`sessionStorage` token handling.
  Plugins use `useAuth()` from `@riai/canvas-contracts` and call relative URLs.
- **Small components.** No 1,000-line "god components". Keep files ≲ 200 lines; split into
  components + hooks. (See the UI instructions — this is our #1 recurring AI mistake.)
- **Reuse, don't reinvent.** Use `@riai/canvas-ui` components, icons, and the built-in shell
  (branding + page layouts) before hand-rolling chrome or widgets.
- **Design tokens only.** Style with `var(--color-*)` / `--spacing-*` / `--size-*` etc.
  No hardcoded colours; no Tailwind/MUI/styled-components in framework or `@riai/canvas-ui` code.
- **Don't edit generated seams.** Never hand-edit `routes.tsx`/`Sidebar.tsx`/`App.tsx` to
  add a page — contribute a plugin `RouteManifest`.

If a suggestion conflicts with any of the above, prefer the rule and flag it in the PR.

> Maintaining these instructions (ownership, review cadence, anti-staleness): see
> [`docs/ai-instructions.md`](../docs/ai-instructions.md).
