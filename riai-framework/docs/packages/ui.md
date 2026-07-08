# `@riai/canvas-ui`

**Location:** `packages/ui/`

This is the shared component library for RIAI Canvas. It implements the **Untitled UI Pro** design language via a three-layer CSS token cascade, React Aria-backed primitives, and shell-level patterns (sidebar, header bar). Both the shell and guest plugins import from here.

**Design source of truth:** [Re.AI design-system-sandbox on Figma](https://www.figma.com/design/YedwqNMLAzgFqbJvQRYhNU/Re.AI-design-system-sandbox) — library: _Re.AI UUI – PRO VARIABLES (v8.0)_.

---

## Rule

> **`@riai/canvas-ui` must not import from `@riai/canvas-shell` or `@riai/canvas-contracts`.**

This is enforced by `tests/architecture/dependency-rules.test.ts`. The library must be independently usable — it should not need to know anything about the shell, auth, or routing.

---

## Token System

The design token cascade lives in `src/styles/`:

| File                       | Purpose                                                                                                                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base/neutral-palette.css` | Primitive palette — neutrals, red, amber, green, blue. Never referenced by components directly.                                                                                                          |
| `base/semantic-light.css`  | Semantic tokens for light mode — `--color-text-primary`, `--color-bg-brand-solid`, etc.                                                                                                                  |
| `base/semantic-dark.css`   | Dark mode overrides. Applied via `.dark-mode` class on `<html>`.                                                                                                                                         |
| `base/untitled-ui.css`     | Tailwind v4 `@theme` block — typography scale, spacing, radius, shadows, brand ramp (`--color-brand-*`). Also includes the full semantic token set duplicated as `@theme` vars and dark-mode inversions. |
| `globals.css`              | Entry point — imports all of the above in order.                                                                                                                                                         |

**Rule: components use semantic tokens (`var(--color-text-primary)`) — never primitive palette values (`var(--color-neutral-900)`) directly.** This ensures dark mode and tenant theming work automatically.

---

## What's Exported

```ts
// Primitives (Untitled UI Pro components, React Aria-backed)
export { Alert } from "./primitives/alert";
export { Avatar } from "./primitives/avatar";
export { Badge } from "./primitives/badge";
export { Button } from "./primitives/button";
export { Checkbox } from "./primitives/checkbox";
export { Dropdown } from "./primitives/dropdown";
export { FeaturedIcon } from "./primitives/featured-icon";
export { RadioGroup } from "./primitives/radio-group";
export { TextField } from "./primitives/text-field";
export { Toggle } from "./primitives/toggle";
export { Tooltip } from "./primitives/tooltip";

// Shell patterns (compose primitives into full UI regions)
export { Sidebar } from "./patterns/sidebar";
export { HeaderBar } from "./patterns/header-bar";
export { LandingPage } from "./patterns/landing-page";
export { PageLayout } from "./patterns/page-layout";
export { ErrorBoundary, GuestErrorBoundary } from "./patterns/error-boundary";
export { NotFoundPage } from "./patterns/not-found";

// Icon library — @untitledui/icons re-exported for consumer convenience
export * from "./icons";

// Component override registry
export { componentOverrideRegistry } from "./overrides/services/ComponentOverrideRegistry";
```

> Note: `@riai/canvas-ui` exports its **source** (`exports: "./src/index.ts"`), consistent
> with `@riai/canvas-shell` and `@riai/canvas-contracts` — so consumer apps that resolve it via
> Vite aliases get types that always match the running source (no stale built `dist`).

---

## Component Hierarchy

The `src/` folder uses a three-tier hierarchy. When implementing components from Figma or creating new UI elements, place them in the correct tier:

| Folder        | What belongs here                                                                                                                                                      | Examples                                                           |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `primitives/` | Atomic, single-purpose UI elements. No business logic, no composition of other primitives. Pure design system building blocks that map 1:1 to Figma's base components. | Button, Badge, Avatar, TextField, Checkbox, Toggle, Tooltip, Alert |
| `components/` | Composed elements built from primitives. May have light presentational logic. Domain-agnostic — reusable across any plugin.                                            | MetricCard, DataTable, Toast, Modal, Tabs                          |
| `patterns/`   | Layout and structural components. App chrome, navigation, page templates. May depend on routing, context, or shell integration.                                        | Sidebar, HeaderBar, PageLayout, ErrorBoundary, NotFound            |

### Figma → Code Placement

When implementing a Figma component:

| Figma layer                                    | Code folder   |
| ---------------------------------------------- | ------------- |
| "Buttons", "Inputs", "Badges", "Icons"         | `primitives/` |
| "Cards", "Modals", "List items", "Tables"      | `components/` |
| "Navigation", "Layouts", "Headers", "Sidebars" | `patterns/`   |

**Decision test:** _"Can this be used standalone without knowing about Canvas shell or plugins?"_

- Yes → `primitives/` or `components/`
- No (depends on routing, auth, shell context) → `patterns/`

### File structure per component

```
primitives/button/
  button.tsx          # Implementation
  button.css          # Scoped styles (tokens only, no hardcoded values)
  button.stories.tsx  # Storybook story (required)
  button.test.tsx     # Unit tests (optional, can be in tests/)
  index.ts            # Re-export
```

Export the component from `packages/ui/src/index.ts` to make it available as `import { Button } from '@riai/canvas-ui'`.

---

## ComponentOverrideRegistry

The registry allows plugins to replace any `@riai/canvas-ui` component globally. When the shell renders a component that checks the registry, the plugin's version is used instead.

```ts
import { componentOverrideRegistry } from "@riai/canvas-ui";
```

### API

```ts
// Register an override (typically called by the shell when loading a plugin)
componentOverrideRegistry.register(
  "HelloWorld", // component display name
  MyCustomComponent, // replacement React component
  "my-plugin-id", // plugin identifier (for cleanup)
  10, // priority (optional, default 0 — higher wins)
);

// Resolve the current override (used inside @riai/canvas-ui components)
const Component = componentOverrideRegistry.resolve<MyProps>("HelloWorld");

// Remove all overrides for a plugin (called on plugin unload)
componentOverrideRegistry.unregisterPlugin("my-plugin-id");
```

### How plugins use it

Plugins don't call the registry directly — they declare overrides in their `PluginModule`:

```ts
// packages/plugins/my-plugin/src/index.tsx
const pluginModule: PluginModule = {
  id: "my-plugin",
  componentOverrides: {
    HelloWorld: MyCustomHelloWorld,
    // Table: MyCustomTable,
    // Button: MyCustomButton,
  },
};
```

The shell's `PluginRegistry.registerStatic()` reads these and calls `componentOverrideRegistry.register()` for each one automatically.

### Priority

When two plugins register an override for the same component, the one with the higher `priority` value wins. Default priority is `0`.

```ts
registry.register("Button", PluginAButton, "plugin-a", 0); // lower priority
registry.register("Button", PluginBButton, "plugin-b", 10); // wins
```

See [design-language.md](../design-language.md) for the full picture of how overrides combine with `themeTokens`.

---

## Adding Components to `@riai/canvas-ui`

All new primitives must come from the [Figma design source](#figma-to-code-workflow) — don't invent component APIs from scratch. Follow the structure below, then wire up Code Connect when the component is stable.

### Folder structure

```
packages/ui/src/primitives/<component-name>/
├── <component-name>.tsx        # implementation
├── <component-name>.stories.tsx  # Storybook story (required — ships in same PR)
├── <component-name>.test.tsx   # vitest test (required — ships in same PR)
└── index.ts                    # re-exports
```

### Implementation checklist

1. **Design context first.** Pull the component from Figma using `get_design_context` (see [Figma-to-code workflow](#figma-to-code-workflow)) before writing any code.
2. **React Aria for interactive components.** Use `react-aria-components` as the accessibility layer. The scaffold for most primitives looks like:

```tsx
import { SomeAriaComponent } from "react-aria-components";

export function MyComponent({
  variant = "primary",
  size = "md",
  ...props
}: MyComponentProps) {
  return (
    <SomeAriaComponent
      {...props}
      className={`ui-mycomponent ui-mycomponent--${variant}`}
    />
  );
}
```

3. **Semantic tokens only.** Use `var(--color-text-primary)`, `var(--color-bg-brand-solid)`, etc. Never hardcode hex values or reference primitive palette vars directly.
4. **Icons from `@untitledui/icons`.** Import named icons: `import { CheckCircle } from '@untitledui/icons'`. Do not inline raw SVG.
5. **Export from `src/index.ts`** and add a `// TODO(figma-code-connect)` stub (see existing primitives for the format).
6. **Ship a Storybook story and a vitest test in the same PR** — this is enforced at review.

**Do not import from `@riai/canvas-shell` or `@riai/canvas-contracts` inside this package.** If a component needs auth or routing, it should receive those values as props.

---

## Figma-to-Code Workflow

The design source is the [Re.AI design-system-sandbox Figma file](https://www.figma.com/design/YedwqNMLAzgFqbJvQRYhNU/Re.AI-design-system-sandbox). The design team uses the **Re.AI UUI – PRO VARIABLES (v8.0)** library (a customised Untitled UI Pro). Token names in that library map directly to the CSS vars in this package.

### Using Claude Code with the Figma MCP

The Figma MCP is available in Claude Code when you open this repo. The workflow for migrating a Figma component to code:

1. **Find the component in Figma.** Right-click the component → _Copy link to selection_. You'll get a URL like:
   `https://www.figma.com/design/YedwqNMLAzgFqbJvQRYhNU/...?node-id=123-456`

2. **Pull design context in Claude Code:**

   ```
   Get the design context for this Figma node: <paste URL>
   Then implement it as a new @riai/canvas-ui primitive.
   ```

   Claude will call `get_design_context`, receive the generated code + a screenshot, match token names to the existing CSS vars, and scaffold the component using the patterns already in `src/primitives/`.

3. **Review the scaffold.** Check:
   - Token names resolved correctly (they should — the naming is aligned)
   - Icons are from `@untitledui/icons` (the generated code may reference Figma image assets — swap these for named icon imports)
   - Props match the Figma component's variants (size, color, state)

4. **Wire Code Connect** once the component is stable. Each primitive has a `// TODO(figma-code-connect)` comment with the Figma component name and file key. When ready:
   ```bash
   pnpm add -D @figma/code-connect
   npx figma connect create <figma-url>
   ```
   This creates a `<Component>.figma.tsx` file alongside the component. Fill in the prop mappings, then run `npx figma connect publish` to push to Figma.

### Known gaps to watch for

| Gap                        | What to do                                                                                                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Icons**                  | Figma uses Fluent System Icons; code uses `@untitledui/icons`. When `get_design_context` outputs image URLs for icons, manually substitute the nearest `@untitledui/icons` equivalent. A formal icon alignment spec is planned — see the issue tracker. |
| **Figma-only components**  | `Tag`, `Horizontal tabs`, `Card` (generic), and chat components exist in Figma but not yet in code. Scaffold these as net-new primitives when assigned.                                                                                                 |
| **Figma name ≠ code name** | `Input field` in Figma = `TextField` in code. `Dropdown menu` = `Dropdown`. `Buttons/Button` = `Button`. Use the Figma name in Code Connect mappings; keep the code name as-is.                                                                         |
