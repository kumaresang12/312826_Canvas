# Design Language Questions

> These questions affect how plugin visual isolation works in practice.
> The `themeTokens` + `componentOverrides` mechanism is built — these questions
> determine how it gets *used*, not whether it exists.

---

## UMP-Brief Design Language

- [~] **Does UMP-Brief have a distinct visual identity from the Canvas shell?**  
  **Answered (Monday call to formally confirm):** Ji's decision is that UMP uses the same design language as Canvas — no separate Figma, no `@riai/ump-ui` package.  
  _Context: The original Accenture PowerPoint (written earlier) had listed a separate `@riai/ump-ui` based on Figma RIAI-4963 as a requirement. Ji's subsequent decision supersedes that. The PowerPoint reflects the earlier thinking, not the current direction._  
  - The `themeTokens` mechanism stays in the architecture — it costs nothing and will be needed when a future guest (e.g. `@riai/collaboration`) genuinely has its own visual brand
  - The `@riai/ump-ui` package is NOT planned
  - UMP plugins will use Canvas tokens (`cream-*`, `ink-*`, `--riai-primary` etc.) and `@riai/canvas-ui` components directly

- [ ] **Can UMP-Brief plugins import from `@riai/canvas-ui`, or just use the CSS tokens?**  
  The PowerPoint (now superseded for UMP) said guests must not import `@riai/canvas-ui`. Since Ji's decision means UMP shares the Canvas design language, this rule may be relaxed for UMP. Clarify on Monday — the answer affects the hello-world-plugin demo which currently imports from `@riai/canvas-ui`.

- [ ] **Does the shell chrome (sidebar, header) ever change appearance when a plugin page is active?**  
  Current model: shell chrome is always outside the `PluginScopeWrapper`, so it never inherits plugin tokens. If the shell chrome *should* change (e.g. sidebar accent colour changes per plugin), that requires a different approach (context-based token injection rather than DOM scoping).

---

## Component Overrides

- [ ] **Is the `componentOverrides` feature actually needed for the first real plugin?**  
  `ComponentOverrideRegistry` is built and tested. But does UMP-Brief (or any known plugin) actually need to replace a shell component? Or was this built speculatively?  
  _If the answer is "not yet" — we keep the infrastructure but don't need to document or train people on it until it has a real use case._

- [ ] **What components are expected to be overridable?**  
  The registry supports overriding any component by display name. In practice, which components would a plugin team actually want to replace? Without knowing this, we can't design the right override boundary.

---

## Styling Approach

- [ ] **Is Tailwind utility-only confirmed across all teams?**  
  Canvas shell is Tailwind-only (no CSS Modules, no styled-components, no MUI). Is UMP-Brief also expected to use Tailwind, or does their team have a different preference? If they use something else inside their plugin, the `themeTokens` CSS custom property model still works — but it's worth confirming.
