# Building a plugin

A feature in {{APP_TITLE}} is a **plugin**: a package under `packages/` that
default-exports a `PluginModule`. Plugins are auto-discovered — you don't edit app code
to add one.

## 1. Scaffold it

```bash
pnpm canvas new plugin reports --outdir packages
pnpm install        # link the new workspace package
```

You get `packages/reports-plugin/` with `src/index.tsx` (the `PluginModule`),
`src/pages/ReportsPage.tsx`, and `plugin.config.json`.

## 2. The PluginModule

```ts
import type { PluginModule } from '@riai/canvas-contracts';
import { lazy } from 'react';

const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);

const plugin: PluginModule = {
  id: 'reports',
  routeManifest: {
    guestId: 'reports',
    basePath: '/reports',
    routes: [
      {
        path: '/reports',          // full path (not relative to basePath)
        component: ReportsPage,
        navLabel: 'Reports',       // shown in the sidebar; OMIT to hide from nav
        navIcon: 'grid',           // a @riai/canvas-ui icon name, or an emoji
        layout: 'standard',        // 'standard' (white card) | 'centered' | 'full-bleed'
        // requiredGroups: ['reports-admins'],  // gate access by Keycloak group
      },
    ],
  },
};

export default plugin;
```

- **Pages are lazy-loaded** (`React.lazy`) so each plugin is its own code-split chunk,
  fetched on navigation. Keep `componentOverrides` (if any) statically imported — they
  apply globally at boot.
- **`navLabel`** controls the sidebar. A route **without** `navLabel` is fully routable
  but **hidden from nav** — use this for detail pages (`/reports/:id`), callbacks, or a
  Support page the header button links to.
- **`navIcon`** accepts a `@riai/canvas-ui` icon name (`home`, `dashboard`, `clipboard`,
  `grid`, `folder`, `bot`, `bookmark`, `chat`, `shield`, `layers`, `users`, `sparkles`)
  or any emoji.
- **`layout`** picks the page style (see [customising-the-shell.md](./customising-the-shell.md)).

## 3. Multiple routes / hidden routes

```ts
routes: [
  { path: '/reports', component: ReportsList, navLabel: 'Reports', navIcon: 'grid' },
  { path: '/reports/:id', component: ReportDetail },          // hidden (no navLabel)
  { path: '/reports/admin', component: Admin, navLabel: 'Admin',
    requiredGroups: ['reports-admins'] },                     // group-gated
]
```

## 4. Auth in a plugin

The browser never holds tokens (BFF cookie model). Use `useAuth()` and call **relative**
API URLs — the cookie travels automatically; the BFF injects the bearer server-side.

```ts
import { useAuth } from '@riai/canvas-contracts';

function ReportsPage() {
  const { user, isAuthenticated } = useAuth();
  // fetch('/v1/reports')  ← relative URL, cookie sent automatically
}
```

Never build `Authorization` headers or read tokens from `localStorage`.

## 5. Disable a plugin per-environment

```bash
VITE_CANVAS_DISABLED_PLUGINS="reports"
```

## Keep plugins clean (and AI-friendly)

Keep components small (split into components + hooks — no 1,000-line files), reuse
`@riai/canvas-ui` and design tokens, and import only from `@riai/canvas-ui` / `@riai/canvas-contracts`.
See `.github/instructions/ui.instructions.md` (the rules AI assistants follow here too).
