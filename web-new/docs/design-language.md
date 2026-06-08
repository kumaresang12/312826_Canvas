# Design Language & Visual Isolation

RIAI Canvas supports multiple guests with independent visual identities. A plugin can apply its own colour palette, typography, and component implementations to its pages without affecting the shell chrome (sidebar, header) or any other plugin.

This works through two complementary mechanisms: **`themeTokens`** and **`componentOverrides`**.

---

## The Isolation Model

```
┌─────────────────────────────────────────────────────────────────┐
│  Shell chrome (sidebar + header)                                │
│  Always uses shell tokens: --riai-primary: #1976d2              │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Plugin A page wrapper                                    │  │
│  │  style="--riai-primary: #8B5CF6; --riai-surface: #F5F3FF" │  │
│  │                                                           │  │
│  │  Plugin A page content — purple palette                   │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Plugin B page wrapper                                    │  │
│  │  style="--riai-primary: #D97706; ..."                     │  │
│  │                                                           │  │
│  │  Plugin B page content — amber palette                    │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

The shell wraps each plugin's page routes in a `<div>` with the plugin's `themeTokens` set as inline CSS custom properties. CSS cascade does the rest — any component inside that `<div>` that references `var(--riai-primary)` picks up the plugin's value, not the shell's.

Shell chrome sits outside these wrappers and is unaffected.

---

## `themeTokens` — Page-Level Token Scoping

Declare token overrides in your `PluginModule`. They apply to all of your plugin's routes.

```ts
const pluginModule: PluginModule = {
  id: 'my-plugin',
  themeTokens: {
    '--riai-primary':        '#8B5CF6',   // purple brand
    '--riai-primary-hover':  '#7C3AED',
    '--riai-primary-faint':  '#F5F3FF',
    '--riai-surface':        '#FAFAFE',
    '--riai-surface-variant':'#EDE9FE',
    '--riai-text-primary':   '#1a0533',
    '--riai-text-secondary': '#5B21B6',
  },
  routeManifest: { ... },
};
```

### Available tokens

These are the tokens defined in `packages/ui/src/styles.css`. Override any subset:

| Token | Default (light) | Usage |
|---|---|---|
| `--riai-primary` | `#1976d2` | Brand colour — buttons, links, active nav |
| `--riai-primary-hover` | `#1565c0` | Hover state for primary elements |
| `--riai-primary-faint` | `#e3f2fd` | Backgrounds, badges, subtle highlights |
| `--riai-surface` | `#ffffff` | Page background |
| `--riai-surface-variant` | `#f5f5f5` | Cards, inputs, secondary surfaces |
| `--riai-surface-elevated` | `#ffffff` | Modals, dropdowns |
| `--riai-divider` | `#e0e0e0` | Borders and dividers |
| `--riai-text-primary` | `#1a1a1a` | Body text |
| `--riai-text-secondary` | `#666666` | Labels, metadata, secondary text |
| `--riai-text-disabled` | `#9e9e9e` | Disabled states |
| `--riai-error` | `#d32f2f` | Error states |
| `--riai-warning` | `#f57c00` | Warning states |
| `--riai-success` | `#388e3c` | Success states |

### Using tokens in your components

```tsx
const MyCard: React.FC = () => (
  <div style={{
    background: 'var(--riai-surface)',
    border: '1px solid var(--riai-divider)',
    color: 'var(--riai-text-primary)',
  }}>
    <button style={{ background: 'var(--riai-primary)', color: '#fff' }}>
      Action
    </button>
  </div>
);
```

With Tailwind (using CSS variable utilities):

```tsx
// In tailwind.config.js, extend colors:
// colors: { 'riai-primary': 'var(--riai-primary)' }

<button className="bg-riai-primary text-white">Action</button>
```

---

## `componentOverrides` — Global Component Replacement

When a plugin registers a component override, that override applies everywhere the component is rendered in the application — not just in the plugin's pages.

This is the correct mechanism for a guest with its own design system. Instead of wrapping every piece of shared UI in a custom wrapper, the plugin registers its own `Button`, `Card`, etc. implementations once, and all downstream renders use them.

```ts
import type { PluginModule } from '@canvas/contracts';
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

The key must match the display name used in `ComponentOverrideRegistry`. By convention this is the PascalCase component name as it appears in `@canvas/ui` exports (e.g. `'HelloWorld'`, `'Button'`, `'DataTable'`).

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
    '--riai-primary':      '#F59E0B',   // amber brand
    '--riai-surface':      '#FFFBEB',
    '--riai-text-primary': '#451A03',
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

Within `/briefs` and `/briefs/:id`, all `var(--riai-primary)` references resolve to amber. The sidebar and header stay blue.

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

The only constraint is: **don't override global shell token values from inside a component without using `themeTokens`**. If you directly mutate `document.documentElement.style.setProperty('--riai-primary', ...)` from a plugin component, it affects the whole app, not just your pages.

---

## Dark Mode

The shell's `ThemeProvider` manages light/dark mode via the `data-theme` attribute on `<html>`. If your plugin uses CSS tokens that should respond to dark mode, you can extend the shell's dark mode overrides by also declaring dark variants. Currently there is no dark-mode override mechanism in `themeTokens` — the values apply in both modes. If you need dark-mode awareness, use a CSS class or media query within your own components, or raise the need for a `darkThemeTokens` addition to the `PluginModule` contract.
