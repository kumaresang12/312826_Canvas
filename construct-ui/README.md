# Construct UI

A Canvas shell application. **Full docs in [`docs/`](./docs/README.md)** —
architecture, building a plugin, and customising the shell.

## Getting started

```bash
pnpm install
pnpm dev
```

## Adding plugins

```bash
pnpm canvas new plugin my-feature --outdir packages
pnpm install
```

Plugins under `packages/` are auto-discovered — no edits to `src/`. See
[`docs/building-a-plugin.md`](./docs/building-a-plugin.md).

## Chrome

This app uses the built-in Canvas (RIAI) shell — header, collapsible
plugin-driven sidebar, and page layouts — out of the box.

- **Brand it** via the `branding` prop on `<CanvasProvider>` in `src/App.tsx`
  (app name, logo light/dark, Support link).
- **Pick a page style** per route with `RouteDefinition.layout`:
  `'standard'` (white card) | `'centered'` | `'full-bleed'`.
- **Override a page style** globally:
  `componentOverrideRegistry.register('StandardPageLayout', MyPanel, 'construct-ui')`.
- **Replace the whole chrome**: write a component that renders `<Outlet />`
  and pass it — `<AppRoutes layout={MyLayout} />`.
