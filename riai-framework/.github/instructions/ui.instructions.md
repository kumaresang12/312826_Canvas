---
applyTo: "**/*.tsx,**/*.jsx,**/*.css,**/*.scss"
owner: "@canvas-maintainers"
lastReviewed: "2026-06-08"
---

# UI Instructions (Canvas)

Rules for **any AI assistant** (GitHub Copilot, Claude, Cursor, …) writing UI in a
Canvas app or plugin. These exist because we've seen AI produce 1,000–3,000-line
"god components" and reinvent things the framework already provides. Follow them.

> Read [`AGENTS.md`](../../AGENTS.md) first for the architecture (the Dependency Law,
> BFF auth, plugin contract). These UI rules sit on top of it.

## 1. Keep components small and single-purpose
- A component file should be **≲ 200 lines**; a function/component **≲ 50 lines** of JSX.
  If you're past that, **stop and split** — don't keep appending.
- One component per file. Extract sub-sections into their own components, repeated
  markup into small presentational components, and logic into hooks/helpers.
- **Never** produce a multi-hundred-line component with dozens of `useState`/`useEffect`
  and deeply nested JSX. (The legacy `web/src/components/Canvas.tsx` — 3,000+ lines — is
  the anti-pattern we are explicitly avoiding.)

## 2. Separate logic from presentation
- Components render UI. Put data fetching, transforms, and state machines in **custom
  hooks** (`useThing()`) or plain functions, not inside the component body.
- Derive values during render; don't mirror props into state via `useEffect`. Keep
  effects few, small, and one-concern-each.

## 3. Reuse the library — don't reinvent
- Before building a button/input/icon/avatar/layout, check **`@riai/canvas-ui`** and its
  `components/README.md`. Use `@riai/canvas-ui` icons (`import { HomeIcon, … } from '@riai/canvas-ui'`)
  — **do not** paste raw `<svg>` or emoji where a named icon exists.
- Don't hand-roll app chrome (header/sidebar). Use the **built-in shell**; brand it via
  `CanvasProvider`'s `branding` prop; pick a page style with a route's `layout`
  (`'standard' | 'centered' | 'full-bleed'`); override a layout via
  `componentOverrideRegistry` — see [`design-language.md`](../../docs/design-language.md).

## 4. Style with design tokens — no ad-hoc values, no new styling deps
- Use the RIAI CSS custom properties: colours `var(--color-*)`, spacing `var(--spacing-*)`,
  sizing `var(--size-*)`, radius `var(--radius-*)`, fonts `var(--font-*)`. **No hardcoded
  hex colours or magic pixel numbers** in components.
- Framework + `@riai/canvas-ui` code uses inline styles / `styles.css` only — **no Tailwind,
  MUI, styled-components, or CSS Modules**. (A guest plugin may style its own pages
  however it likes, but still prefer tokens so it respects theme/tenant/dark mode.)
- Don't mutate global tokens from a component. Scope per-plugin theming via the plugin's
  `themeTokens`.

## 5. Accessibility is not optional
- Use semantic elements (`button`, `nav`, `main`, headings) over clickable `div`s.
- Every `img` has `alt` (`alt=""` if decorative); icon-only buttons have `aria-label`;
  interactive elements are keyboard-reachable.

## 6. Plugin & dependency boundaries (UI-relevant)
- A plugin imports UI only from `@riai/canvas-ui` and types/hooks from `@riai/canvas-contracts` —
  **never** from `@riai/canvas-shell` internals or another plugin.
- Plugin page components are `React.lazy`/code-split (the scaffold sets this up). Keep
  globally-applied things (`componentOverrides`) statically imported.
- Don't create a `BrowserRouter`; the shell owns routing. Use `react-router-dom`
  `Link`/`useNavigate` and the route's `basePath` — no hardcoded absolute URLs.

## 7. When unsure
- Match the surrounding code's patterns. If a rule here blocks something you think is
  necessary, flag it in the PR rather than working around it — and propose updating
  these instructions (see [`docs/ai-instructions.md`](../../docs/ai-instructions.md)).
