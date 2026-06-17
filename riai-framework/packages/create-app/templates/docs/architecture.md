# Architecture

{{APP_TITLE}} is a **Shell + Plugins** app.

```
┌──────────────────────────────────────────────────────────┐
│  Canvas shell  (header · sidebar · theming · auth · 404)   │
│                                                          │
│   ┌────────────────────────────────────────────────────┐  │
│   │  Your plugins (packages/*) — pages, routes, nav     │  │
│   └────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
            uses (types + UI), never the other way
   @riai/canvas-contracts   ·   @riai/canvas-ui   ·   @riai/canvas-shell
```

## The pieces

- **`@riai/canvas-shell`** — the running host: routing, auth, the header + sidebar chrome,
  page layouts, error boundaries. You consume it via `<AppRoutes />` + `<CanvasProvider>`
  in `src/App.tsx`; you don't edit its internals.
- **`@riai/canvas-ui`** — the shared component library: design tokens + `ThemeProvider`,
  icons, chrome primitives, toasts, the page-layout components, and the component
  override registry.
- **`@riai/canvas-contracts`** — types + hooks only (no runtime): `PluginModule`,
  `RouteManifest`, `useAuth`, `useFeatureFlag`, `usePlugins`.
- **Your plugins** — each is a package under `packages/` that default-exports a
  `PluginModule`. They're auto-discovered and registered at boot.

## Where your code goes

| You write… | …here |
|---|---|
| A feature (pages + routes) | a plugin in `packages/<name>-plugin/` |
| App branding / which shell options | `src/App.tsx` (`CanvasProvider` `branding`) |
| App-wide setup (load prefs, flags) | `CanvasProvider`'s `init` |
| Shared building blocks | reuse `@riai/canvas-ui`; only add app-local components when needed |

## The dependency rule

Plugins may import from **`@riai/canvas-ui`** and **`@riai/canvas-contracts`** — **never** from
`@riai/canvas-shell` internals, and never from another plugin. This keeps plugins
independently buildable (and ready for runtime/remote loading later). Build features as
plugins; don't reach into the shell.

## How a plugin reaches the screen

1. You scaffold a plugin under `packages/` (`pnpm canvas new plugin …`).
2. `src/plugins/index.ts` auto-discovers it (a glob over `packages/*`) and registers it.
3. The shell reads its `RouteManifest` → adds its routes to the router and any route
   with a `navLabel` to the sidebar. **No edits to app source.**

Next: [building-a-plugin.md](./building-a-plugin.md).
