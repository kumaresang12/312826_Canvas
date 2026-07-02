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

## 5. Token enforcement — no unvalidated values from Figma

When implementing designs from Figma (via MCP or manually):

- **Map Figma tokens to existing CSS custom properties.** The semantic tokens in
  `packages/ui/src/styles/base/semantic-*.css` are the source of truth. Figma's
  `--colors/text/text-primary` maps to our `--color-text-primary`, etc.

- **NEVER introduce new color tokens without designer approval.** If Figma uses a
  color that doesn't exist in our token system, do NOT:
  - Hardcode the hex value
  - Create a new CSS custom property
  - Use a "close enough" token

  Instead, add a TODO comment and flag for design review:

  ```tsx
  // TODO(figma-review): Figma uses #7C3AED which has no token mapping.
  // Verify with design team: should this be --color-brand-600 or a new token?
  ```

- **Figma token → Code token mapping:**

  | Figma variable                     | Code token                      |
  | ---------------------------------- | ------------------------------- |
  | `--colors/text/text-primary`       | `var(--color-text-primary)`     |
  | `--colors/background/bg-primary`   | `var(--color-bg-primary)`       |
  | `--colors/border/border-secondary` | `var(--color-border-secondary)` |
  | `--spacing-md`                     | `var(--spacing-md)`             |
  | `--radius-sm`                      | `var(--radius-sm)`              |

- **If Figma shows an unmapped value, it's a design system gap — not a code problem.**
  Flag it, don't work around it with hardcoded values.

### Figma MCP output transformation

When using Figma MCP (`get_design_context`), the tool returns Tailwind-style code.
**You must transform it:**

1. **Convert Figma's `/` separator to our `-` convention:**
   - Figma: `var(--colors/text/text-primary)` → Code: `var(--color-text-primary)`
   - Figma: `var(--spacing-md,8px)` → Code: `var(--spacing-md)` (drop fallback)

2. **Strip Figma's inline fallback values** — our tokens are always defined.

3. **Do NOT copy Tailwind classes from Figma MCP output.** Transform to inline styles
   or our existing CSS patterns.

4. **Validate every color/spacing/radius value** against `semantic-light.css` and
   `semantic-dark.css`. If no match exists, flag it — don't invent.

## 6. Accessibility is not optional

- Use semantic elements (`button`, `nav`, `main`, headings) over clickable `div`s.
- Every `img` has `alt` (`alt=""` if decorative); icon-only buttons have `aria-label`;
  interactive elements are keyboard-reachable.

## 7. Plugin & dependency boundaries (UI-relevant)

- A plugin imports UI only from `@riai/canvas-ui` and types/hooks from `@riai/canvas-contracts` —
  **never** from `@riai/canvas-shell` internals or another plugin.
- Plugin page components are `React.lazy`/code-split (the scaffold sets this up). Keep
  globally-applied things (`componentOverrides`) statically imported.
- Don't create a `BrowserRouter`; the shell owns routing. Use `react-router-dom`
  `Link`/`useNavigate` and the route's `basePath` — no hardcoded absolute URLs.

## 8. When unsure

- Match the surrounding code's patterns. If a rule here blocks something you think is
  necessary, flag it in the PR rather than working around it — and propose updating
  these instructions (see [`docs/ai-instructions.md`](../../docs/ai-instructions.md)).
