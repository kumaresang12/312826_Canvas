# Customising the shell

{{APP_TITLE}} uses Canvas's built-in shell. You customise it at four levels — from a
one-line brand tweak to replacing the whole chrome.

## 1. Branding (most common)

Brand the shell via the `branding` prop on `<CanvasProvider>` in `src/App.tsx`. Every
field is optional and falls back to the Canvas defaults.

```tsx
<CanvasProvider
  branding={{
    appName: '{{APP_TITLE}}',
    logo: { lightSrc: '/logo.svg', darkSrc: '/logo-dark.svg' },  // put files in public/
    support: { href: '/support' },     // or null to hide the Support link
    showNotifications: false,          // toggle built-in header actions
  }}
>
```

## 2. Page layouts (per route)

Each route picks a content layout via `RouteDefinition.layout`:

| Variant | Look | Use for |
|---|---|---|
| `standard` (default) | white rounded "card" panel | dashboards, lists, forms |
| `centered` | centred max-width column on the app backdrop | home / landing |
| `full-bleed` | edge-to-edge on the backdrop | canvases, maps, embeds |

```ts
{ path: '/home', component: Home, layout: 'centered' }
```

## 3. Theming with design tokens

Style everything with the RIAI CSS custom properties — **no hardcoded colours**:

```tsx
<div style={{ background: 'var(--color-bg-white)', color: 'var(--color-text-primary)' }}>
  <button style={{ background: 'var(--color-primary)', color: '#fff' }}>Go</button>
</div>
```

Common tokens: `--color-primary` (brand), `--color-bg-default` / `--color-bg-white`,
`--color-text-primary` / `--color-text-secondary`, `--color-border-light`,
spacing `--spacing-*`, sizing `--size-*`, radius `--radius-*`. Light/dark and tenant
themes are handled by `ThemeProvider`. A plugin can scope its own palette via
`themeTokens` in its `PluginModule`.

## 4. Overriding chrome or a page layout (advanced)

Replace a built-in `@riai/canvas-ui` component everywhere via the override registry:

```ts
import { componentOverrideRegistry } from '@riai/canvas-ui';
componentOverrideRegistry.register('StandardPageLayout', MyPanel, '{{APP_NAME}}');
// names: StandardPageLayout | CenteredPageLayout | FullBleedPageLayout | HeroBackground | …
```

Or replace the **entire** chrome by passing your own component (it must render
`<Outlet />`): `<AppRoutes layout={MyChrome} />`.

## Configuration & auth

Runtime config comes from `VITE_CANVAS_*` env vars (a `.env.local` for local dev, or
`window.__CANVAS_CONFIG__` in production).

```env
# .env.local
# Offline dev auth (default): auto-signs-in as dev@riai.local, no backend.
# To use the real BFF cookie auth instead:
# VITE_CANVAS_AUTH=bff-cookie
# VITE_CANVAS_API_URL=https://your-bff.example.com
VITE_CANVAS_FLAGS={"new-thing":true}
```

- **`VITE_CANVAS_AUTH`** — `offline` (default; no backend) or `bff-cookie` (real BFF).
- **`VITE_CANVAS_API_URL`** — BFF base URL (used by `bff-cookie`).
- **`VITE_CANVAS_FLAGS`** — JSON feature flags, read via `useFeatureFlag(name)`.
- **`VITE_CANVAS_DISABLED_PLUGINS`** — CSV of plugin ids to skip.

With `bff-cookie`, the browser holds no tokens — it sends a session cookie and the BFF
injects the bearer server-side. Plugins just call relative URLs.
