# Shell Services (Host APIs)

The shell owns the cross-cutting concerns so every app and plugin doesn't reinvent
them: bootstrap, auth, toasts, feature flags, routing, error handling, and dev tools.
This is the reference for those services.

Plugins consume them from `@riai/canvas-contracts` / `@riai/canvas-ui` — **never** from
`@riai/canvas-shell` (that would break the dependency law). Host apps wire `CanvasProvider`
+ `AppRoutes` from `@riai/canvas-shell`.

---

## CanvasProvider

The one-stop host provider. Resolves the auth adapter (via `VITE_CANVAS_AUTH`), wires
`AuthProvider` + `PluginRegistryProvider` + `ToastProvider` + feature flags, runs an
optional async `init`, and shows a `splash` until the whole boot completes.

```tsx
import { CanvasProvider } from '@riai/canvas-shell';

<CanvasProvider
  branding={{ appName: 'Ump', logo: { lightSrc: '/logo.svg' } }} // optional — brand the shell
  splash={<MySplash />}                 // optional — defaults to a built-in splash
  flags={{ 'new-dashboard': true }}     // optional — merged over VITE_CANVAS_FLAGS
  init={async ({ user }) => {           // optional — runs after auth, before render
    await loadPreferences(user?.id);
  }}
>
  <BrowserRouter><AppRoutes /></BrowserRouter>
</CanvasProvider>
```

| Prop | Type | Description |
|---|---|---|
| `branding` | `ShellBranding` | Brands the built-in shell — `appName`, `logo` (light/dark src), `support` link, header-action toggles. Omitted fields fall back to RIAI defaults. |
| `splash` | `ReactNode` | Loading screen shown for the entire boot. Defaults to a built-in branded splash. |
| `init` | `({ user }) => Promise<void> \| void` | Runs once after auth is ready, before the app renders. Errors are caught + logged. |
| `flags` | `Record<string, boolean>` | Feature flags, merged over `VITE_CANVAS_FLAGS`. |
| `sidebar` | `SidebarConfig` | Wires the sidebar data layer. See [Sidebar data](#sidebar-data) below. |

Boot order: **adapter → auth loaded → `init` → app renders**.

### Sidebar data

Pass a `SidebarConfig` to `CanvasProvider` to activate the sidebar data layer:

```tsx
import { CanvasProvider } from '@riai/canvas-shell';
import { myAdapter } from './sidebar/myAdapter';

<CanvasProvider
  sidebar={{
    adapter: myAdapter,              // SidebarDataAdapter implementation
    sections: { archived: true },   // optional: override section visibility
    federatedSectionLabel: 'Tools', // optional: label for the federated-remotes section
  }}
>
  <BrowserRouter><AppRoutes /></BrowserRouter>
</CanvasProvider>
```

`SidebarConfig` shape (from `@riai/canvas-contracts`):

| Field | Type | Description |
|---|---|---|
| `adapter` | `SidebarDataAdapter` | Connects the sidebar to your backend. Implement the fetch and action methods. |
| `sections` | `Partial<Record<SidebarSectionKey, boolean>>` | Override which sections are visible. See the [section defaults table](./packages/shell.md#section-visibility-defaults). |
| `federatedSectionLabel` | `string` | Display label for the `FederatedRemotesSection`. |

The `SidebarDataAdapter` interface and the headless hooks (`useSidebarData`, `useSidebarActions`, `useFederatedSidebar`) are documented in full in [packages/shell.md — Sidebar](./packages/shell.md#sidebar).

---

## Auth — `useAuth()`

```tsx
import { useAuth } from '@riai/canvas-contracts';
const { user, isAuthenticated, state, logout } = useAuth();
```

BFF cookie model — the browser never holds tokens; call APIs with relative URLs. Full
details in [auth.md](./auth.md).

---

## Toasts — `useToast()`

One shell-wide toast stack. No per-plugin toast libraries.

```tsx
import { useToast } from '@riai/canvas-ui';

const toast = useToast();
toast.success('Saved');
toast.error('Upload failed');
toast.info('Heads up');
toast.warning('Careful');
const id = toast.show('info', 'Custom', { duration: 0 }); // 0 = sticky
toast.dismiss(id);
```

`ToastProvider` is wired automatically by `CanvasProvider` — you just call the hook.

---

## Feature flags — `useFeatureFlag()` / `useFlags()`

```tsx
import { useFeatureFlag, useFlags } from '@riai/canvas-contracts';

if (useFeatureFlag('new-dashboard')) { /* ... */ }
const all = useFlags(); // Record<string, boolean>
```

Flags come from `VITE_CANVAS_FLAGS` (a JSON object) merged with `CanvasProvider`'s
`flags` prop. Use this to gate features *inside* a plugin/page; use a route's
`requiredGroups` to gate *access* by Keycloak group.

### Disabling a whole plugin

```bash
VITE_CANVAS_DISABLED_PLUGINS="ump-brief,reports"
```

Auto-discovery skips those plugin ids — disable per-environment without deleting code.

---

## Routing & error handling — `AppRoutes`

```tsx
import { AppRoutes } from '@riai/canvas-shell';

<AppRoutes
  layout={MyChrome}         // optional — your own chrome component (must render <Outlet/>);
                            //   omit to use the built-in RIAI shell (header + sidebar)
  notFound={MyNotFound}     // optional — overrides the built-in 404
  errorPage={MyError}       // optional — overrides the built-in error page
/>
```

- **Built-in shell (default)** — omit `layout` and you get the RIAI chrome: full-width
  header (branded via `CanvasProvider`), collapsible plugin-driven sidebar, and per-route
  page layouts (`standard`/`centered`/`full-bleed`, chosen via `RouteDefinition.layout`).
- **Default 404** — any unmatched route renders the built-in `NotFound` (gradient 404,
  attempted path, "Back to home"), inside the layout chrome. Override with `notFound`.
- **Top-level error boundary** — an uncaught render error in the layout/shell shows a
  "Something went wrong" page (reload + back-home). Override with `errorPage`.
- **Per-plugin isolation** — each plugin's routes are also wrapped in a
  `GuestErrorBoundary`, so a render error in one plugin shows a small "Plugin error" in
  *its* page area only; the sidebar, header, and other plugins keep working.

---

## Theme — `useTheme()`

```tsx
import { useTheme } from '@riai/canvas-ui';
const { mode, setMode, currentTheme, tenantId, setTheme } = useTheme();
// mode: 'light' | 'dark'; setTheme(tenantId) switches tenant theme.
// (legacy aliases themeMode/setThemeMode/toggleTheme still work during migration)
```

The tenant-aware `ThemeProvider` ships the RIAI design tokens + base reset (in
`@riai/canvas-ui/src/styles.css`) automatically. Tokens are the full RIAI set
(`--color-*`, `--font-*`, `--spacing-*`, `--size-*`, `--radius-*`); light/dark is driven
by merging `darkColors`, and tenants (`default`/`reinvention`/`accenture`) by `setTheme`.
Plugins re-skin their own pages via `themeTokens` / `componentOverrides`, and apps brand
the shell via `CanvasProvider`'s `branding` prop — see [design-language.md](./design-language.md).

---

## DevPanel

A dev-only ⚡ overlay (bottom-right), stripped from production builds. Three tabs:

- **Plugins** — live registry; expand a plugin for routes, theme tokens, overrides, and
  (after a build) its chunk size.
- **Layers** — the dependency-law diagram (your app → shell → ui → contracts + plugins)
  and a live "Plugin loading" breakdown (static vs Module-Federation).
- **Bundle** — chunk sizes; the `app` chunk drills down into framework vs React vs your
  code.

Wired into the generated app dev-only; toggle with `VITE_CANVAS_DEVPANEL=false`.

---

## What the shell does NOT own (yet)

These are intentionally not provided — build them in your app or raise a request:
`useModal`/`useConfirm`, breadcrumbs, `useShellNavigate`/base-path helpers, analytics,
i18n, and an inter-plugin event bus. See the README's roadmap notes.
