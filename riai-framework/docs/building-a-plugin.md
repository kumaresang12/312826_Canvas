# Building a Plugin

A plugin is a workspace package that exports a `PluginModule` as its default export. The shell reads it and adds the plugin's routes to the router, its nav items to the sidebar, any `componentOverrides` to the `@riai/canvas-ui` registry, and wraps its pages in a `themeTokens` CSS scope — all without you touching `routes.tsx`, `Sidebar.tsx`, or `App.tsx`.

---

## The fast path (recommended)

In a workspace created by `canvas new workspace`, scaffolding a plugin is two commands:

```bash
# from the workspace root
tsx canvas/packages/cli/src/index.ts new plugin my-feature --outdir packages
pnpm install
```

That's it. The generated `src/plugins/index.ts` **auto-discovers** every package under `packages/` (via `import.meta.glob`) and registers it — no edits to app source. The plugin's page is generated as a `React.lazy` chunk (downloaded on navigation); its manifest (routes, `navLabel`, `componentOverrides`, `themeTokens`) loads eagerly so overrides apply at boot. Set `VITE_CANVAS_DISABLED_PLUGINS="my-feature"` to turn it off per-environment without deleting it.

Then edit `packages/my-feature-plugin/src/` to build your feature. The rest of this guide explains the anatomy of a plugin (what the scaffold generates) and the **manual** registration path used by the framework's own in-repo demo plugins (hello-world, kitchen-sink), which are wired explicitly in `PluginInitializer.ts` rather than auto-discovered.

---

## Anatomy of a plugin (what the scaffold generates)

### Step 1 — Create the package

```bash
mkdir -p packages/plugins/my-plugin/src
```

### `packages/plugins/my-plugin/plugin.config.json`

```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "0.1.0"
}
```

### `packages/plugins/my-plugin/package.json`

```json
{
  "name": "@riai/canvas-my-plugin",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "src/index.tsx",
  "peerDependencies": {
    "react": "^18.3.1",
    "@riai/canvas-ui": "workspace:*",
    "@riai/canvas-contracts": "workspace:*"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "react": "^18.3.1",
    "typescript": "^5.5.0"
  }
}
```

### `packages/plugins/my-plugin/tsconfig.json`

```json
{
  "extends": "../../shell/tsconfig.json",
  "compilerOptions": {
    "paths": {
      "@riai/canvas-ui": ["../../ui/src/index.ts"],
      "@riai/canvas-contracts": ["../../shell-contracts/src/index.ts"]
    }
  },
  "include": ["src"]
}
```

---

## Step 2 — Write the plugin module

### `packages/plugins/my-plugin/src/index.tsx`

```tsx
import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

// ── Page component ────────────────────────────────────────────────────────────

const MyPage: React.FC = () => (
  <div style={{ padding: 24 }}>
    <h1 style={{ color: 'var(--color-text-primary)' }}>My Plugin Page</h1>
    <p style={{ color: 'var(--color-text-secondary)' }}>
      This page was registered via RouteManifest — no shell code was changed.
    </p>
  </div>
);

// ── Plugin module export ──────────────────────────────────────────────────────

const pluginModule: PluginModule = {
  id: 'my-plugin',

  routeManifest: {
    guestId: 'my-plugin',
    basePath: '/my-plugin',
    routes: [
      {
        path: '/my-plugin',
        component: MyPage,
        navLabel: 'My Plugin',
        navIcon: '🔌',
      },
    ],
  },

  onLoad: () => console.info('[my-plugin] loaded'),
  onUnload: () => console.info('[my-plugin] unloaded'),
};

export default pluginModule;
```

---

## Step 3 — Register with the shell

### Add the dependency to the shell

In `packages/shell/package.json`, add to `dependencies`:

```json
{
  "dependencies": {
    "@riai/canvas-my-plugin": "workspace:*"
  }
}
```

### Add a Vite alias

In `packages/shell/vite.config.ts`, add to `resolve.alias`:

```ts
'@riai/canvas-my-plugin': resolve(__dirname, '../plugins/my-plugin/src/index.tsx'),
```

### Add a TypeScript path

In `packages/shell/tsconfig.json`, add to `compilerOptions.paths`:

```json
{
  "paths": {
    "@riai/canvas-my-plugin": ["../plugins/my-plugin/src/index.tsx"]
  }
}
```

### Register in PluginInitializer

In `packages/shell/src/services/PluginInitializer.ts`:

```ts
async registerStaticPlugins(): Promise<void> {
  // ... existing plugins ...

  try {
    const { default: myPluginModule } = await import('@riai/canvas-my-plugin') as { default: PluginModule };
    pluginRegistry.registerStatic({
      id: myPluginModule.id,
      name: 'My Plugin',
      version: '0.1.0',
      metadata: {
        author: 'Your Team',
        description: 'What this plugin does',
        icon: '🔌',
      },
    }, myPluginModule);
  } catch (err) {
    console.warn('[PluginInitializer] my-plugin not available:', err);
  }
},
```

### Install and run

```bash
pnpm install
pnpm dev
```

Your plugin will appear in the sidebar and its route will be accessible. The shell rebuilds automatically.

---

## Step 4 — Add more routes (optional)

A plugin can register multiple routes. Routes with no `navLabel` don't appear in the sidebar but are still accessible via direct navigation or programmatic `navigate()` calls.

```ts
routeManifest: {
  guestId: 'my-plugin',
  basePath: '/my-plugin',
  routes: [
    {
      path: '/my-plugin',
      component: MyListPage,
      navLabel: 'My Plugin',          // appears in sidebar
      navIcon: 'grid',                // @riai/canvas-ui icon name (real SVG); or an emoji
      layout: 'standard',             // page style: 'standard' | 'centered' | 'full-bleed'
    },
    {
      path: '/my-plugin/:id',
      component: MyDetailPage,        // no navLabel = not in sidebar nav
    },
    {
      path: '/my-plugin/settings',
      component: MySettingsPage,
      navLabel: 'Settings',
      requiredGroups: ['riai-admins'], // only shown to admins
    },
  ],
},
```

**`navIcon`** accepts a `@riai/canvas-ui` icon name for a real SVG icon (e.g. `home`,
`dashboard`, `clipboard`, `grid`, `folder`, `bot`, `bookmark`, `chat`, `shield`,
`layers`, `users`, `sparkles`) — anything else (e.g. an emoji) renders as-is.
The active item's icon is shown in the shell's teal→gold gradient badge.

**`layout`** picks the page style the shell wraps your page in (default `'standard'`,
the white card): `'centered'` (centred column + hero backdrop) or `'full-bleed'`
(edge-to-edge + hero backdrop). To restyle a layout globally, override it via the
component registry — see [design-language.md](./design-language.md).

---

## Step 5 — Use auth in your plugin (optional)

```tsx
import { useAuth } from '@riai/canvas-contracts';

const MyPage: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();

  if (!isAuthenticated) return <p>Not logged in</p>;

  return (
    <div>
      <p>Hello, {user?.email}</p>
      <button onClick={logout}>Sign out</button>
    </div>
  );
};
```

> **Note:** To use `useAuth`, your plugin needs `@riai/canvas-shell` as a peer dependency. Add it to `peerDependencies` in your plugin's `package.json`. The architecture test will flag a direct `@riai/canvas-shell` import in source code — `useAuth` is the approved path via the public barrel.

---

## Step 6 — Apply a design language (optional)

If your plugin has its own visual design, declare token overrides and/or component overrides:

```ts
const pluginModule: PluginModule = {
  id: 'my-plugin',

  // CSS vars scoped to this plugin's pages only
  themeTokens: {
    '--color-primary': '#8B5CF6',
    '--color-bg-default': '#F5F3FF',
    '--color-text-primary': '#1a0533',
  },

  // Replace @riai/canvas-ui components with your own versions
  componentOverrides: {
    HelloWorld: MyCustomHelloWorld,
  },

  routeManifest: { ... },
};
```

See [design-language.md](./design-language.md) for the full guide.

---

## Plugin checklist

Before opening a PR with a new plugin, verify:

- [ ] `plugin.config.json` exists with `id`, `name`, `version`
- [ ] Default export is a `PluginModule` with `id` matching `plugin.config.json`
- [ ] All route `path` values start with `/`
- [ ] Plugin does not import directly from `@riai/canvas-shell` internal files
- [ ] Plugin is registered in `PluginInitializer.ts`
- [ ] Vite alias and TS path are added to the shell config
- [ ] `pnpm test` passes (the plugin contract tests auto-discover your plugin)

---

## Reference: `hello-world-plugin`

The fully working example lives at `packages/plugins/hello-world-plugin/`. It demonstrates:

- Route manifest with a single page
- `componentOverrides` replacing the `HelloWorld` component
- `themeTokens` scoping a purple palette to the plugin's pages
- `onLoad`/`onUnload` lifecycle hooks

Read it as your canonical template.
