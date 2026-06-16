# Design Language & Visual Isolation

RIAI Canvas supports multiple guests with independent visual identities. A plugin can apply its own colour palette, typography, and component implementations to its pages without affecting the shell chrome (sidebar, header) or any other plugin.

This works through two complementary mechanisms: **`themeTokens`** and **`componentOverrides`**.

---

## The Isolation Model

```
┌─────────────────────────────────────────────────────────────────┐
│  Shell chrome (sidebar + header)                                │
│  Always uses shell tokens: --color-primary: #46afb8 (teal)      │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Plugin A page wrapper                                    │  │
│  │  style="--color-primary: #8B5CF6; --color-bg-default:..." │  │
│  │                                                           │  │
│  │  Plugin A page content — purple palette                   │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Plugin B page wrapper                                    │  │
│  │  style="--color-primary: #D97706; ..."                    │  │
│  │                                                           │  │
│  │  Plugin B page content — amber palette                    │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

The shell wraps each plugin's page routes in a `<div>` with the plugin's `themeTokens` set as inline CSS custom properties. CSS cascade does the rest — any component inside that `<div>` that references `var(--color-primary)` picks up the plugin's value, not the shell's.

Shell chrome sits outside these wrappers and is unaffected.

> **Token names.** The canonical tokens are the full RIAI set — `--color-*`,
> `--font-*`, `--spacing-*`, `--size-*`, `--radius-*` (ported from the RIAI web app,
> defined in `packages/ui/src/styles.css`). A small set of legacy `--riai-*` aliases
> still exist (e.g. `--riai-primary` → `var(--color-primary)`) for backward
> compatibility, but new code should use `--color-*`.

---

## `themeTokens` — Page-Level Token Scoping

Declare token overrides in your `PluginModule`. They apply to all of your plugin's routes.

```ts
const pluginModule: PluginModule = {
  id: 'my-plugin',
  themeTokens: {
    '--color-primary':        '#8B5CF6',   // purple brand
    '--color-primary-hover':  '#7C3AED',
    '--color-bg-default':     '#FAFAFE',   // page background
    '--color-bg-muted':       '#EDE9FE',   // cards, hover surfaces
    '--color-text-primary':   '#1a0533',
    '--color-text-secondary': '#5B21B6',
  },
  routeManifest: { ... },
};
```

### Common tokens

The full RIAI token set is defined in `packages/ui/src/styles.css`. Override any subset:

| Token | Default (light) | Usage |
|---|---|---|
| `--color-primary` | `#46afb8` (teal) | Brand colour — buttons, links, active nav |
| `--color-primary-hover` | `#38a3a5` | Hover state for primary elements |
| `--color-accent-gold` | `#e5c990` | Secondary/gold accent |
| `--color-bg-default` | `#fcfcfc` | Page background |
| `--color-bg-muted` | `#f5f8f8` | Cards, inputs, hover surfaces |
| `--color-bg-white` | `#ffffff` | Elevated surfaces (modals, the content card) |
| `--color-border-light` | `#eaeaea` | Borders and dividers |
| `--color-text-primary` | `#1e163c` | Body text |
| `--color-text-secondary` | `#74777a` | Labels, metadata, secondary text |
| `--color-text-tertiary` | `#9ca3af` | Disabled / faint text |
| `--color-danger` | `#ef4444` | Error states |
| `--color-warning` | `#f59e0b` | Warning states |
| `--color-success` | `#10b981` | Success states |
| `--gradient-reinvent` | teal→gold | Brand gradient (active nav badge, etc.) |

Beyond colours there are typography (`--font-*`), spacing (`--spacing-*`), sizing
(`--size-*`) and radius (`--radius-*`) tokens — see `packages/ui/src/styles.css`.

### Using tokens in your components

```tsx
const MyCard: React.FC = () => (
  <div style={{
    background: 'var(--color-bg-white)',
    border: '1px solid var(--color-border-light)',
    color: 'var(--color-text-primary)',
  }}>
    <button style={{ background: 'var(--color-primary)', color: '#fff' }}>
      Action
    </button>
  </div>
);
```

---

## `componentOverrides` — Global Component Replacement

When a plugin registers a component override, that override applies everywhere the component is rendered in the application — not just in the plugin's pages.

This is the correct mechanism for a guest with its own design system. Instead of wrapping every piece of shared UI in a custom wrapper, the plugin registers its own `Button`, `Card`, etc. implementations once, and all downstream renders use them.

```ts
import type { PluginModule } from '@riai/canvas-contracts';
import { MyButton, MyCard, MyTable } from './components';

const pluginModule: PluginModule = {
  id: 'my-plugin',
  componentOverrides: {
    Button: MyButton,
    Card: MyCard,
    Table: MyTable,
  },
};
```

### Naming convention

The key must match the display name used in `ComponentOverrideRegistry`. By convention this is the PascalCase component name as it appears in `@riai/canvas-ui` exports (e.g. `'HelloWorld'`, `'Button'`, `'DataTable'`).

### Override priority

If two plugins override the same component, priority determines which wins (higher number takes precedence):

```ts
// In PluginInitializer or explicitly:
componentOverrideRegistry.register('Button', MyHighPriorityButton, 'my-plugin', 10);
// vs default priority 0 from another plugin
```

In practice, only one guest plugin should be active for any given app view — priority is mainly needed during development when testing overrides alongside the skeleton.

### Override lifecycle

Overrides are registered when `PluginRegistry.registerStatic()` runs and cleaned up when `PluginRegistry.unregister()` is called. You don't need to manage this manually.

---

## Combining Both Mechanisms

For a guest with a distinct design language, use both together:

```ts
const pluginModule: PluginModule = {
  id: 'ump-brief',

  // Scope the colour palette to our pages
  themeTokens: {
    '--color-primary':      '#F59E0B',   // amber brand
    '--color-bg-default':   '#FFFBEB',
    '--color-text-primary': '#451A03',
  },

  // Replace shared components with our implementations
  componentOverrides: {
    // DataTable: UmpDataTable,  // our table with amber column headers
    // StatusBadge: UmpStatusBadge,
  },

  routeManifest: {
    guestId: 'ump-brief',
    basePath: '/briefs',
    routes: [
      { path: '/briefs', component: BriefsListPage, navLabel: 'Briefs', navIcon: '📋' },
      { path: '/briefs/:id', component: BriefDetailPage },
    ],
  },
};
```

Within `/briefs` and `/briefs/:id`, all `var(--color-primary)` references resolve to amber. The sidebar and header stay teal.

---

## Styling Approaches

Plugins can use any CSS approach they choose — the shell doesn't care:

| Approach | Works? | Notes |
|---|---|---|
| CSS custom properties via `themeTokens` | ✅ | Recommended for token-driven theming |
| Tailwind utility classes | ✅ | Configure Tailwind to use CSS variable utilities |
| CSS Modules | ✅ | Scoped by default — no conflicts |
| Plain inline styles | ✅ | Fine for simple cases |
| Styled-components / Emotion | ✅ | Works, but check bundle size impact |
| Global CSS class names | ⚠️ | Can conflict with shell styles — use sparingly and namespace aggressively |

The only constraint is: **don't override global shell token values from inside a component without using `themeTokens`**. If you directly mutate `document.documentElement.style.setProperty('--color-primary', ...)` from a plugin component, it affects the whole app, not just your pages.

---

## Overriding shell chrome & page layouts

`themeTokens` re-skin *your pages*; to change the **shell itself** there are two levers:

- **App branding** — set the logo, Support link and header actions via the `branding`
  prop on `CanvasProvider` (see [creating-an-app.md](./creating-an-app.md)). This is the
  normal way an app (e.g. `ump`) makes the shell its own.
- **Component overrides for chrome + layouts** — the same `componentOverrideRegistry`
  replaces built-in `@riai/canvas-ui` chrome/layout components by name. Notably the page
  layouts:

  ```ts
  import { componentOverrideRegistry } from '@riai/canvas-ui';
  // Replace ONE page style app-wide (shell + all plugins):
  componentOverrideRegistry.register('StandardPageLayout', MyPanel, 'my-app');
  // Names: StandardPageLayout | CenteredPageLayout | FullBleedPageLayout
  //        PageLayout (the dispatcher → all variants), HeroBackground, …
  ```

  A plugin can ship these in `componentOverrides` too. See
  `packages/ui/src/components/README.md` for the full list of overrideable components.

A route chooses *which* page style it gets via `RouteDefinition.layout`
(`'standard' | 'centered' | 'full-bleed'`).

---

## Dark Mode

The shell's tenant-aware `ThemeProvider` manages light/dark by setting **both** the
`.light`/`.dark` class and the `data-theme` attribute on `<html>`, and by merging the
theme's `darkColors` over `colors` at runtime (so `--color-*` resolve to their dark
values). Tokens you set in `themeTokens` apply in both modes. If you need dark-mode
awareness inside your own components, branch on the `.dark` class / `[data-theme="dark"]`
selector or read `useTheme().mode`. (A `darkThemeTokens` addition to the `PluginModule`
contract can be raised if per-plugin dark overrides are needed.)
