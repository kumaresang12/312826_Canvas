# Component Library Questions

> These questions block any real work on `packages/ui` beyond the skeleton.
> Do not add components, set up Storybook, or design tokens until these are answered.

---

## `@riai/canvas-ui` — Who can import it?

The original Accenture PowerPoint said `@riai/canvas-ui` is shell-only and guests must never import it. Ji's subsequent decision that UMP shares the Canvas design language means this rule may need to be relaxed specifically for UMP plugins.

- [ ] **Can UMP-Brief plugins import from `@riai/canvas-ui`?**  
  The hello-world-plugin currently does this as a demo. If the answer is yes, `@riai/canvas-ui` effectively becomes a shared component library (not shell-only). The dependency rule in AGENTS.md and the architecture tests should then reflect that guests _may_ import `@riai/canvas-ui`.  
  If the answer is still no (guests bring their own UI, just share the tokens), the hello-world demo should be updated and the rule stays.  
  _This is a cheap clarification on Monday — the code handles either case._

---

## Strategy

- [ ] **Does the team actually want a shared component library?**  
  Right now `@riai/canvas-ui` is a skeleton — `ThemeProvider`, `useTheme`, `HelloWorld` (placeholder), and `ComponentOverrideRegistry`. There are no real UI components in it. Is building a shared component library a goal, or will each team (Canvas shell, UMP-Brief) write Tailwind inline as they go?

- [ ] **Who owns `@riai/canvas-ui`?**  
  Is there a dedicated design system team? Or is this a shared contribution model where both teams (Canvas shell + any guest plugin teams) contribute? Or is it just the shell team?

- [ ] **What is the relationship between `@riai/canvas-ui` and UMP-Brief's Figma design?**  
  UMP-Brief appears to have a distinct visual identity (separate Figma). Does UMP-Brief's plugin consume `@riai/canvas-ui` components and override them, or does it bring its own component set entirely? The current `themeTokens` + `componentOverrides` contract supports both — but we need to know which model is expected.

---

## Tooling

- [ ] **Storybook (or equivalent)?**  
  Camilo's analysis did not mention Storybook or any component development environment. Before setting it up: is there enough in `@riai/canvas-ui` to warrant it? The right trigger is "we have 3+ real components and multiple consumers" — we're not there yet.  
  _Options when ready:_ Storybook 8 in `packages/ui/`, scoped to that package only.

- [ ] **Is there a Figma design file for the Canvas shell itself?**  
  The current `cream-*` / `ink-*` Tailwind tokens were inferred from the brief. Is there a Figma source of truth for the Canvas design language, or are we defining it here?

---

## Tokens

- [ ] **Are `cream-*` and `ink-*` the confirmed token names?**  
  These were named based on the brief description ("warm cream background", "dark ink text"). If there's a Figma or brand guide with actual token names, those should replace them.

- [ ] **Who owns the `--riai-primary`, `--riai-surface` etc. CSS custom properties?**  
  Currently defined in `packages/shell/src/index.css`. If plugins have their own design tokens (like the purple hello-world demo), are those plugin-owned or does the design system team approve them?
