# Shell Services (Host APIs)

The shell owns the cross-cutting concerns so every app and plugin doesn't reinvent
them: bootstrap, auth, toasts, feature flags, routing, error handling, and dev tools.
This is the reference for those services.

Plugins consume them from `@canvas/contracts` / `@canvas/ui` — **never** from
`@canvas/shell` (that would break the dependency law). Host apps wire `CanvasProvider`
+ `AppRoutes` from `@canvas/shell`.

---

## CanvasProvider

The one-stop host provider. Resolves the auth adapter (via `VITE_CANVAS_AUTH`), wires
`AuthProvider` + `PluginRegistryProvider` + `ToastProvider` + feature flags, runs an
optional async `init`, and shows a `splash` until the whole boot completes.

```tsx
import { CanvasProvider } from '@canvas/shell';

<CanvasProvider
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
| `splash` | `ReactNode` | Loading screen shown for the entire boot. Defaults to a built-in branded splash. |
| `init` | `({ user }) => Promise<void> \| void` | Runs once after auth is ready, before the app renders. Errors are caught + logged. |
| `flags` | `Record<string, boolean>` | Feature flags, merged over `VITE_CANVAS_FLAGS`. |

Boot order: **adapter → auth loaded → `init` → app renders**.

---

## Auth — `useAuth()`

```tsx
import { useAuth } from '@canvas/contracts';
const { user, isAuthenticated, state, logout } = useAuth();
```

BFF cookie model — the browser never holds tokens; call APIs with relative URLs. Full
details in [auth.md](./auth.md).

---

## Toasts — `useToast()`

One shell-wide toast stack. No per-plugin toast libraries.

```tsx
import { useToast } from '@canvas/ui';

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
import { useFeatureFlag, useFlags } from '@canvas/contracts';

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
import { AppRoutes } from '@canvas/shell';

<AppRoutes
  layout={AppLayout}        // optional — your chrome; omit for the built-in sidebar+header
  notFound={MyNotFound}     // optional — overrides the built-in 404
  errorPage={MyError}       // optional — overrides the built-in error page
/>
```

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
import { useTheme } from '@canvas/ui';
const { themeMode, setThemeMode, toggleTheme } = useTheme();
```

Design tokens + base reset live in `@canvas/ui/src/styles.css` and ship automatically
with `ThemeProvider`. Plugins re-skin their own pages via `themeTokens` /
`componentOverrides` — see [design-language.md](./design-language.md).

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
