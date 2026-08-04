# Customising the shell

Construct UI uses Canvas's built-in shell. You customise it at four levels — from a
one-line brand tweak to replacing the whole chrome.

## 1. Branding (most common)

Brand the shell via the `branding` prop on `<CanvasProvider>` in `src/App.tsx`. Every
field is optional and falls back to the Canvas defaults.

```tsx
<CanvasProvider
  branding={{
    appName: 'Construct UI',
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
componentOverrideRegistry.register('StandardPageLayout', MyPanel, 'construct-ui');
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
injects the bearer server-side. Plugins just call relative URLs. This is a **same-origin
model**: it works when the frontend is deployed to the same origin as the BFF (dev01,
staging, prod). For local dev against a remote BFF, use `offline` mode instead — or run
the BFF locally on `http://localhost:8000` (the proxy default).

## 5. Sidebar configuration

The shell owns the sidebar. `construct-ui` wires it up with a RIAI-specific data adapter and
a custom nav component.

### Wiring the adapter (`src/App.tsx`)

Pass a `RiaiSidebarAdapter` instance to `<CanvasProvider>` via the `sidebar` prop:

```tsx
import { RiaiSidebarAdapter } from './sidebar/RiaiSidebarAdapter';

<CanvasProvider
  // ... existing auth + branding config
  sidebar={{
    adapter: new RiaiSidebarAdapter(apiClient),
    sections: {
      archived: true,   // opt in; off by default in the framework
    },
  }}
>
```

`RiaiSidebarAdapter` (`construct-ui/src/sidebar/RiaiSidebarAdapter.ts`) implements the
framework's `SidebarDataAdapter` interface from `@riai/canvas-contracts`. It maps RIAI BFF
endpoints (`/conversations`, `/projects`, `/favorites`) to the `ChatEntry` / `ProjectEntry` /
`FavoriteEntry` types the shell expects. Keeping this in `construct-ui` (not the framework)
is deliberate — the endpoint paths and response shapes are RIAI-specific.

### Custom nav sidebar (`src/components/AppSidebar.tsx`)

RIAI uses `AppSidebar.tsx` to override the shell's default sidebar component. The shell's
built-in nav section populates from the plugin registry, but RIAI's top-level nav links
(New Chat, Dashboard, Marketplace, Projects, Agents, Favorites) are product decisions, not
plugin registrations — they must be present regardless of which plugins are loaded.

`AppSidebar.tsx` is passed to the shell via the layout prop:

```tsx
<AppRoutes layout={AppLayout} />
// AppLayout renders <AppSidebar /> in the sidebar slot
```

The adapter-backed data sections (recent chats, projects, favorites) are still driven by the
headless hooks from `@riai/canvas-shell/sidebar`; `AppSidebar` composes those sections around
the hardcoded RIAI nav links.

### Chat selectors (`src/sidebar/selectors.ts`)

Three selectors partition the flat `allChats` array returned by the adapter into the groups
the sidebar renders:

- `selectRiaiRecentChats` — standard RIAI conversations (default `created_from`)
- `selectServiceNowChats` — chats where `created_from === 'servicenow_remediate'`
- `selectCollabChats` — chats where `type === 'collab-chat'`

These selectors live in `construct-ui`, not the framework, because `created_from` and the
ServiceNow source value are RIAI backend concepts. The framework's `ChatEntry` type carries
the raw fields; the product decides what to do with them.

### Rollback toggle

The new sidebar is on by default. To revert to the legacy `web/` chrome (e.g. during QA
rollback), set:

```env
VITE_NEW_SIDEBAR=false
```

Any other value (or omitting the variable entirely) keeps the new sidebar active. This is
wired in `construct-ui/packages/legacy/src/LegacyApp.tsx` via the `hideLegacyChrome` prop —
setting `VITE_NEW_SIDEBAR=false` restores the legacy sidebar without a redeploy. The toggle
will be removed once QA signs off and `web/src/components/Sidebar.tsx` is deleted.
