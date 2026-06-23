# `@riai/canvas-ui`

**Location:** `packages/ui/`

This is the shared component library for RIAI Canvas. Both the shell and guest plugins import from here. It contains UI primitives, the theme provider, and the component override registry.

---

## Rule

> **`@riai/canvas-ui` must not import from `@riai/canvas-shell` or `@riai/canvas-contracts`.**

This is enforced by `tests/architecture/dependency-rules.test.ts`. The library must be independently usable — it should not need to know anything about the shell, auth, or routing.

---

## What's Exported

```ts
// Components
export { HelloWorld } from './components/HelloWorld/HelloWorld';

// Page layouts — overrideable per variant (see components/README.md)
export { PageLayout, StandardPageLayout, CenteredPageLayout, FullBleedPageLayout } from './components/Layout/PageLayout';
export type { PageLayoutProps, PageLayoutVariant } from './components/Layout/PageLayout';

// Shell-frame chrome primitives (presentational; composed by @riai/canvas-shell)
export { HeaderBar, LogoImage, ThemeToggleButton, NotificationBell, Avatar, SupportIcon, HeroBackground } from './components/shell-frame/…';

// Icon library — inline SVG icons (currentColor) ported from RIAI web
export * from './icons';

// Asset helpers (public-folder URLs with BASE_URL handling)
export { img, getAssetUrl, getRouteUrl } from './assets';

// Theme — tenant-aware ThemeProvider (imports styles.css → RIAI tokens + base reset)
export { ThemeProvider, useTheme, getThemeByTenant, defaultTheme, reinventionTheme, accentureTheme } from './theme';
export type { ThemeMode, TenantId, ThemeConfig, UiThemeContextValue } from './theme';

// Toasts — shell-wide notification stack (wired by CanvasProvider; call from any plugin/page)
export { ToastProvider, useToast } from './toast/ToastProvider';
export type { ToastApi, ToastType, Toast } from './toast/ToastProvider';

// Component override registry
export { componentOverrideRegistry } from './overrides/services/ComponentOverrideRegistry';
```

See [`packages/ui/src/components/README.md`](../../packages/ui/src/components/README.md)
for the component folder map (`shell-frame/` chrome vs `Layout/` page styles) and the
override mechanisms.

> Note: `@riai/canvas-ui` exports its **source** (`exports: "./src/index.ts"`), consistent
> with `@riai/canvas-shell` and `@riai/canvas-contracts` — so consumer apps that resolve it via
> Vite aliases get types that always match the running source (no stale built `dist`).

---

## ThemeProvider

The tenant-aware `ThemeProvider` (ported from the real RIAI shell) applies the RIAI
design tokens as CSS custom properties on `<html>` and manages light/dark + tenant
themes. It wraps the whole app.

```tsx
import { ThemeProvider } from '@riai/canvas-ui';

<ThemeProvider initialTenant="default" initialMode="light">
  <App />
</ThemeProvider>
```

It sets **both** the `.light`/`.dark` class and the `data-theme` attribute on `<html>`,
and merges the active theme's `darkColors` over `colors` at runtime. The canonical
tokens are the full RIAI set in `@riai/canvas-ui/src/styles.css` (`--color-*`, `--font-*`,
`--spacing-*`, `--size-*`, `--radius-*`); e.g. `--color-primary: #46afb8` (teal).
A small set of legacy `--riai-*` aliases remain for back-compat.

### `useTheme()`

```tsx
import { useTheme } from '@riai/canvas-ui';

const { mode, setMode, currentTheme, tenantId, setTheme } = useTheme();
```

| Property | Type | Description |
|---|---|---|
| `mode` | `'light' \| 'dark'` | Current mode |
| `setMode(mode)` | `(mode: ThemeMode) => void` | Set light/dark |
| `tenantId` | `TenantId` | Active tenant (`'default'` / `'reinvention'` / `'accenture'` / …) |
| `setTheme(tenantId)` | `(id: TenantId) => void` | Switch tenant theme |
| `currentTheme` | `ThemeConfig` | The resolved theme object |

> Legacy aliases `themeMode` / `setThemeMode` / `toggleTheme` still work during the
> migration. Preferences persist to `localStorage` under `app-theme-mode` and
> `app-tenant-id`.

---

## Components

### `HelloWorld`

A skeleton component demonstrating the component override pattern. In a real application this would be your design system primitives — `Button`, `Card`, `Table`, etc.

```tsx
import { HelloWorld } from '@riai/canvas-ui';

<HelloWorld message="Custom message" accentColor="#46afb8" />
```

| Prop | Type | Default | Description |
|---|---|---|---|
| `message` | `string` | `'Hello from @riai/canvas-ui'` | Text to display |
| `accentColor` | `string` | `var(--color-primary)` | Override the accent colour |

The component checks `ComponentOverrideRegistry` first — if a plugin has registered an override for `'HelloWorld'`, that version is rendered instead.

---

## ComponentOverrideRegistry

The registry allows plugins to replace any `@riai/canvas-ui` component globally. When the shell renders a component that checks the registry, the plugin's version is used instead.

```ts
import { componentOverrideRegistry } from '@riai/canvas-ui';
```

### API

```ts
// Register an override (typically called by the shell when loading a plugin)
componentOverrideRegistry.register(
  'HelloWorld',         // component display name
  MyCustomComponent,    // replacement React component
  'my-plugin-id',       // plugin identifier (for cleanup)
  10,                   // priority (optional, default 0 — higher wins)
);

// Resolve the current override (used inside @riai/canvas-ui components)
const Component = componentOverrideRegistry.resolve<MyProps>('HelloWorld');

// Remove all overrides for a plugin (called on plugin unload)
componentOverrideRegistry.unregisterPlugin('my-plugin-id');
```

### How plugins use it

Plugins don't call the registry directly — they declare overrides in their `PluginModule`:

```ts
// packages/plugins/my-plugin/src/index.tsx
const pluginModule: PluginModule = {
  id: 'my-plugin',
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
registry.register('Button', PluginAButton, 'plugin-a', 0);   // lower priority
registry.register('Button', PluginBButton, 'plugin-b', 10);  // wins
```

See [design-language.md](../design-language.md) for the full picture of how overrides combine with `themeTokens`.

---

## Adding Components to `@riai/canvas-ui`

When adding a new shared component:

1. Create `packages/ui/src/components/MyComponent/MyComponent.tsx`
2. Export it from `packages/ui/src/index.ts`
3. Add override support if the component should be replaceable by plugins:

```tsx
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

export const MyComponent: React.FC<MyProps> = (props) => {
  const Override = componentOverrideRegistry.resolve<MyProps>('MyComponent');
  if (Override) return <Override {...props} />;

  // default implementation
  return <div>...</div>;
};
```

**Do not import from `@riai/canvas-shell` or `@riai/canvas-contracts` inside this package.** If a component needs auth or routing, it should receive those values as props.
