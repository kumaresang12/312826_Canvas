# Creating & Building an App

This is the guide for **building a product on Canvas** — as opposed to
[building-a-plugin.md](./building-a-plugin.md) (contributing a guest plugin) or working
on the framework itself.

There are two ways to start:

| Command | Use it when |
|---|---|
| `canvas new workspace <name>` | **Recommended.** A product app with its own copy of the framework, as a sibling of `canvas/`. Self-contained; migrates cleanly to published `@riai/canvas-*` later. |
| `canvas new app <name> [--outdir <path>]` | A standalone shell app **without** the framework copy — e.g. inside an existing workspace, or a quick experiment. |

> The CLI runs via `tsx`. From the framework root: `tsx packages/cli/src/index.ts <command>`. Inside a generated workspace: `tsx canvas/packages/cli/src/index.ts <command>`. See [cli.md](./cli.md).

---

## 1. Create a workspace

From the **canvas/ framework root**:

```bash
tsx packages/cli/src/index.ts new workspace ump
```

This creates `../ump/` as a sibling of `canvas/`:

```
ump/
  canvas/                 a copy of the framework (the "installed" version)
  src/
    App.tsx               wires ThemeProvider + CanvasProvider (branding) + BrowserRouter + AppRoutes
    plugins/
      index.ts             auto-discovers packages/* and registers them
    main.tsx
    vite-env.d.ts
  packages/               local plugins you build (created on demand)
  index.html
  vite.config.ts          aliases @riai/canvas-* → ./canvas/ source (no build step; HMR works)
  scripts/bundle-stats.mjs
  package.json            the app AND the pnpm workspace root
  pnpm-workspace.yaml      wires canvas/packages/* + packages/* together
```

Then:

```bash
cd ../ump
pnpm install
pnpm dev          # http://localhost:5173
```

The app's `vite.config.ts` aliases `@riai/canvas-*` to the copied `canvas/` **source**, so
there's no build step for the framework and HMR works across the boundary.

---

## 2. The app entry — `src/App.tsx`

The generated `App.tsx` composes the provider stack:

```tsx
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@riai/canvas-shell';
import { ThemeProvider } from '@riai/canvas-ui';
import { registerPlugins } from './plugins';

registerPlugins(pluginRegistry);

const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

export function App() {
  return (
    <ThemeProvider initialTenant="default" initialMode="light">
      <CanvasProvider branding={{ appName: 'Ump' }}>
        <BrowserRouter>
          <AppRoutes />
          {showDevPanel && <DevPanel />}
        </BrowserRouter>
      </CanvasProvider>
    </ThemeProvider>
  );
}
```

- **`AppRoutes`** (no `layout` prop) renders the **built-in Canvas (RIAI) shell** —
  full-width header, collapsible plugin-driven sidebar, and per-route page layouts —
  plus all plugin routes, a built-in 404, and a top-level error boundary.
- **`CanvasProvider`** is the one-stop host provider — it resolves the auth adapter,
  wires auth + plugin-registry + toasts + feature flags, runs an optional async
  `init`, shows a `splash` until boot, and takes the **`branding`** for the shell
  (app name, logo, Support link — see §4). Pass **`auth`** to control the login gate:
  by default unauthenticated users are bounced to SSO; `auth={{ autoLogin: false,
  loginPath: '/' }}` renders your own login landing instead — see
  [auth.md](./auth.md#login-ux--auto-redirect-vs-your-own-landing).
- **`DevPanel`** is the dev-only ⚡ overlay (stripped from production).

See [shell-services.md](./shell-services.md) for the full host API.

---

## 3. Run setup before the app loads (`init` + `splash`)

Most apps need to fetch something before first render — user preferences, feature
flags, tenant config. Do it in `CanvasProvider`, not in your own `App.tsx`, so the
ordering (after auth, with the user) and the loading screen are consistent:

```tsx
<CanvasProvider
  splash={<MySplash />}                       // optional — defaults to a built-in splash
  init={async ({ user }) => {                 // runs once after auth, before app renders
    await loadPreferences(user?.id);
  }}
>
```

Boot order: **adapter resolved → auth loaded → `init({ user })` → app renders**, with
one consistent splash the whole time.

---

## 4. Brand the shell, pick page layouts, or replace the chrome

By default the app uses the **built-in RIAI shell**. You customise it at three levels:

**Brand it** — the `branding` prop on `CanvasProvider` (all fields optional, fall back
to RIAI defaults):

```tsx
<CanvasProvider
  branding={{
    appName: 'Ump',
    logo: { lightSrc: '/logo.svg', darkSrc: '/logo-dark.svg' },
    support: { href: '/support' },   // or null to hide the Support link
    showNotifications: false,         // toggle built-in header actions
  }}
>
```

**Pick a page layout per route** — `RouteDefinition.layout` in a plugin's manifest:

```ts
{ path: '/dashboard', component: Dashboard, layout: 'standard' }     // white card (default)
{ path: '/home',      component: Home,      layout: 'centered' }     // centred + hero backdrop
{ path: '/canvas',    component: Canvas,    layout: 'full-bleed' }   // edge-to-edge + hero backdrop
```

**Override a page style globally** — register a replacement in the component override
registry (e.g. `'StandardPageLayout' | 'CenteredPageLayout' | 'FullBleedPageLayout'`):

```ts
import { componentOverrideRegistry } from '@riai/canvas-ui';
componentOverrideRegistry.register('StandardPageLayout', MyPanel, 'ump');
```

**Replace the whole chrome** — write a component that renders `<Outlet />` and pass it:

```tsx
<AppRoutes layout={MyLayout} />
```

---

## 5. Add a plugin (auto-discovered)

```bash
tsx canvas/packages/cli/src/index.ts new plugin my-feature --outdir packages
pnpm install
```

That's it. `src/plugins/index.ts` globs `packages/*` and registers each plugin — **no
edits to app source**. The plugin's page is code-split (`React.lazy`, fetched on
navigation); its manifest (routes, `navLabel`, `componentOverrides`, `themeTokens`)
loads eagerly so global overrides apply at boot. Routes with a `navLabel` show up in
the sidebar automatically.

Disable a plugin per-environment without deleting it:

```bash
VITE_CANVAS_DISABLED_PLUGINS="my-feature"
```

Full plugin guide: [building-a-plugin.md](./building-a-plugin.md).

---

## 6. Shell services your pages & plugins can use

Imported from `@riai/canvas-contracts` / `@riai/canvas-ui` — never from `@riai/canvas-shell`:

| Hook | From | Purpose |
|---|---|---|
| `useAuth()` | `@riai/canvas-contracts` | Current user, auth state, logout |
| `useToast()` | `@riai/canvas-ui` | Fire toasts into the shell-wide stack |
| `useFeatureFlag(name)` / `useFlags()` | `@riai/canvas-contracts` | Read feature flags |
| `usePlugins()` | `@riai/canvas-contracts` | Live registry of loaded plugins |
| `useTheme()` | `@riai/canvas-ui` | Light/dark theme state |

See [shell-services.md](./shell-services.md).

---

## 7. Configuration

Feature flags, auth mode, disabled plugins, the DevPanel toggle, and plugin config are
all environment-driven (`VITE_CANVAS_*`, or `window.__CANVAS_CONFIG__` in production).
See [configuration.md](./configuration.md).

A `.env.local` in the workspace root is the simplest local override, e.g.:

```env
VITE_CANVAS_FLAGS={"new-dashboard":true}
# VITE_CANVAS_AUTH=bff-cookie    # default is offline dev auth
```

---

## 8. Build & deploy

```bash
pnpm build      # tsc -b && vite build, then writes bundle-stats.json (postbuild)
pnpm preview    # serve the production build locally
```

The build code-splits each plugin into its own chunk and writes `bundle-stats.json`
so the DevPanel's **Bundle** tab shows real chunk sizes — including a breakdown of the
`app` chunk into framework vs React vs your code.

---

## 9. Migrating off the local Canvas copy

The `canvas/` copy is the "installed framework". When `@riai/canvas-*` is published to npm:

1. Delete `canvas/` from the workspace.
2. Remove the `canvas/packages/*` lines from `pnpm-workspace.yaml`.
3. Set the `@riai/canvas-*` deps in `package.json` to real semver versions (e.g. `^1.0.0`).
4. `pnpm install`.

Nothing in `src/` changes — that's the point of the package boundary.
