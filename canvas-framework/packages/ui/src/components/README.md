# @riai/canvas-ui components

Presentational building blocks for the shell. **No router, no auth, no app
state** — the shell (`@riai/canvas-shell`) composes these and wires them up. Every
component here is *core but overrideable* via the `componentOverrideRegistry`.

## Folders

- **`shell-frame/`** — the shell *frame* that surrounds page content:
  - `HeaderBar` — slotted top bar (left / center / right)
  - `LogoImage`, `ThemeToggleButton`, `NotificationBell`, `SupportIcon` — header atoms
  - `Avatar` — user avatar
  - `HeroBackground` — centered hero/empty-state image behind a page
- **`Layout/`** — the content-area **page styles** (`PageLayout` + variants)
- **`HelloWorld/`** — sample/demo component

Icons live in `../icons` (inline SVG components, tinted via `currentColor`).

## Overriding

Two complementary mechanisms:

### 1. Component overrides (global, by name)
Replace a built-in everywhere it renders (shell + all plugins):

```ts
import { componentOverrideRegistry } from '@riai/canvas-ui';

// Replace ONE full-page style:
componentOverrideRegistry.register('StandardPageLayout', MyPanel, 'my-app');
// Names: StandardPageLayout | CenteredPageLayout | FullBleedPageLayout
//        PageLayout (the dispatcher → overrides all variants)
//        HeroBackground, HelloWorld, …

// Your component receives the same props (e.g. PageLayoutProps) and renders
// props.children plus whatever chrome/scroll/padding you want.
```

Plugins do this declaratively via `PluginModule.componentOverrides`.

### 2. Composition props (shell-level)
The composed chrome (Header/Sidebar/Layout) lives in `@riai/canvas-shell` because it
needs the router + auth. Swap whole regions there:

- `<AppRoutes layout={MyLayout} />` — replace the entire chrome.
- `<Layout header={MyHeader} sidebar={MySidebar} />` — replace one region.
- A route picks its content style with `RouteDefinition.layout`
  (`'standard' | 'centered' | 'full-bleed'`).
