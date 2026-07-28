# Micro-Frontend & Module Federation Setup Guide

## Overview

This guide explains how enterprise-memory-admin and talent-acquisition are set up as module federation remotes in the Canvas platform, and how to convert a normal React project into a child micro-frontend plugin.

---

## Table of Contents

1. [Current Architecture](#current-architecture)
2. [How enterprise-memory-admin is Set Up](#how-enterprise-memory-admin-is-set-up)
3. [How talent-acquisition is Set Up](#how-talent-acquisition-is-set-up)
4. [Converting a React Project to a Micro-Frontend](#converting-a-react-project-to-a-micro-frontend)
5. [Integration Checklist](#integration-checklist)

---

## Current Architecture

The Canvas platform uses **Module Federation v2** (via `@module-federation/runtime`) to load external plugins (micro-frontends) at runtime. This enables:

- Independent builds and deployments
- No rebuild of the host (`web`) when plugins change
- Automatic route registration and sidebar integration
- Typed event communication between shell and plugins

### Two Plugin Phases

1. **Phase 1 (Workspace Plugins):** Built at compile-time from the `riai-framework` monorepo.
2. **Phase 2 (Module Federation Remotes):** External plugins built independently with their own vite config and deployed at a remote URL.

Current Phase 2 remotes:
- `enterprise-memory-admin` — deployed at `/riai/canvas-em-web/remoteEntry.js`
- `talent-acquisition` — deployed at `/riai/canvas-ta-web/remoteEntry.js`

---

## How enterprise-memory-admin is Set Up

### 1. Registry Entry (web/src/micro-frontends/registry.ts)

```typescript
export type MicroFrontendId = 'enterprise-memory-admin' | 'talent-acquisition';

export const MICRO_FRONTEND_APPS: MicroFrontendAppConfig[] = [
  {
    id: 'enterprise-memory-admin',
    remoteId: 'enterprise-memory-admin',
    // Remote entry URL — loaded at runtime with fallback to same-origin path
    remoteEntry:
      (import.meta.env.VITE_EM_REMOTE_URL as string | undefined)?.trim() ||
      `${typeof window !== 'undefined' ? window.location.origin : ''}/riai/canvas-em-web/remoteEntry.js`,
    packagePath: '../../312826_canvas-enterprise-memory/web',
    tabTitle: 'Enterprise Memory Admin',
    openEvent: 'open-enterprise-memory-admin',
    route: '/home/enterprise-memory-admin',
    gallery: { /* ... */ },
  },
  // ... more apps
];
```

**Key fields:**
- **`id`**: Unique identifier used as the `MicroFrontendId` type
- **`remoteId`**: Module Federation name (must match the `name` in `vite.config.ts`)
- **`remoteEntry`**: Full URL to `remoteEntry.js` file served by the remote
- **`packagePath`**: Relative path to the package (used in error messages)
- **`tabTitle`**: Display name in the UI
- **`openEvent`**: Custom event that triggers opening the micro-frontend
- **`route`**: Router path where the micro-frontend content is mounted
- **`gallery`**: Dashboard metadata for the gallery card

### 2. Loader Configuration (web/src/micro-frontends/registry.ts)

```typescript
type MicroFrontendLoader = () => Promise<{ default: ComponentType }>;

export const MICRO_FRONTEND_LOADERS: Record<MicroFrontendId, MicroFrontendLoader> = {
  'enterprise-memory-admin': async () => {
    const app = getMicroFrontendApp('enterprise-memory-admin');
    const component = await loadPlugin(app.remoteId, app.remoteEntry);
    return { default: component };
  },
};
```

**How it works:**
- `loadPlugin()` is from `@riai/canvas-federation/runtime`
- Takes the `remoteId` and `remoteEntry` URL
- Dynamically imports the remote module at runtime
- Returns a React component as the default export

### 3. Usage in MicroFrontendHost (web/src/micro-frontends/MicroFrontendHost.tsx)

```typescript
export function MicroFrontendHost({ appId }: MicroFrontendHostProps) {
  const app = getMicroFrontendApp(appId);
  const RemoteComponent = useMemo(() => lazy(MICRO_FRONTEND_LOADERS[appId]), [appId]);

  return (
    <RemoteErrorBoundary /* ... */>
      <Suspense fallback={<div>Loading {app.tabTitle}…</div>}>
        <RemoteComponent />
      </Suspense>
    </RemoteErrorBoundary>
  );
}
```

This component:
- Wraps the remote component in an error boundary
- Provides a loading suspense fallback
- Shows helpful error messages if the remote fails to load

---

## How talent-acquisition is Set Up

**Status:** ✅ **Now fully configured** (after this merge)

### Registration
Talent-acquisition is registered in `MICRO_FRONTEND_APPS` with:
```typescript
{
  id: 'talent-acquisition',
  remoteId: 'talent-acquisition',
  remoteEntry:
    (import.meta.env.VITE_TA_REMOTE_URL as string | undefined)?.trim() ||
    `${typeof window !== 'undefined' ? window.location.origin : ''}/riai/canvas-ta-web/remoteEntry.js`,
  packagePath: '../../312826_talent-acquisition/thr-ta-ui',
  tabTitle: 'Talent Acquisition',
  openEvent: 'open-talent-acquisition',
  route: '/home/talent-acquisition',
  gallery: { /* ... */ },
}
```

### Loader
Added to `MICRO_FRONTEND_LOADERS`:
```typescript
'talent-acquisition': async () => {
  const app = getMicroFrontendApp('talent-acquisition');
  const component = await loadPlugin(app.remoteId, app.remoteEntry);
  return { default: component };
}
```

This follows the **exact same pattern** as enterprise-memory-admin.

---

## Converting a React Project to a Micro-Frontend

To turn a normal React project into a child micro-frontend/plugin, follow these steps:

### Step 1: Install Framework Dependencies

In your `package.json`:

```json
{
  "dependencies": {
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "@riai/canvas-contracts": "file:path/to/riai-framework/packages/shell-contracts"
  },
  "devDependencies": {
    "@riai/canvas-federation": "file:path/to/riai-framework/packages/federation",
    "vitest": "^2.1.0",
    "@vitejs/plugin-react": "^4.x",
    "vite": "^6.x"
  }
}
```

### Step 2: Create Plugin Entry Point

Create `src/plugin.ts`:

```typescript
import type { PluginModule } from '@riai/canvas-contracts';
import React from 'react';

// Lazy-load your main component
const YourApp = React.lazy(() =>
  import('./YourApp').then((m) => ({ default: m.YourApp }))
);

/**
 * Plugin module definition.
 * This is what gets loaded by the client shell via Module Federation.
 */
export const plugin: PluginModule = {
  id: 'your-plugin-id', // must match vite.config.ts remoteId
  routeManifest: {
    guestId: 'your-plugin-id',
    basePath: '/home/your-plugin-id', // routes mounted under this prefix
    routes: [
      {
        path: '/', // relative to basePath
        component: YourApp,
        navLabel: 'Your Plugin', // sidebar label
        navIcon: 'icon-name', // optional icon name
        requiredGroups: ['admin'], // optional Keycloak groups for access control
        bypassLayout: false, // if true, renders full-screen (no sidebar/header)
      },
      // Add more routes as needed
    ],
  },
  /**
   * Optional: Override shell components
   * e.g., { 'toast-container': CustomToastContainer }
   */
  componentOverrides: {},

  /**
   * Optional: Theme tokens scoped to this plugin
   * e.g., { '--text-primary-plugin': '#1a202c' }
   */
  themeTokens: {},

  /**
   * Optional lifecycle hooks
   */
  onLoad: () => {
    console.log('Plugin loaded');
  },
  onUnload: () => {
    console.log('Plugin unloaded');
  },
};

export default plugin;
```

### Step 3: Create Plugin Metadata (plugin.config.json)

In the root of your project, create `plugin.config.json`:

```json
{
  "id": "your-plugin-id",
  "name": "Your Plugin Display Name",
  "version": "1.0.0",
  "description": "Brief description of what your plugin does",
  "author": "Your Team"
}
```

### Step 4: Configure Vite (vite.config.ts)

Use the `createPluginConfig()` helper from `@riai/canvas-federation`:

```typescript
import { defineConfig, mergeConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createPluginConfig } from '@riai/canvas-federation';
import tailwindcss from '@tailwindcss/vite';

export default mergeConfig(
  defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      modulePreload: false, // Required for Module Federation
    },
  }),
  defineConfig({
    plugins: [
      createPluginConfig(
        'your-plugin-id', // Must match plugin.ts id
        './src/plugin.ts'  // Entry point
      ),
    ],
  })
);
```

**Key points:**
- Use `createPluginConfig()` to set up Module Federation v2 correctly
- The first argument must match the `id` in `plugin.ts`
- Entry point must export the PluginModule as default
- Set `modulePreload: false` in build config

### Step 5: Host App Configuration

In the host app (e.g., `web/src/micro-frontends/registry.ts`):

#### A. Add to type definition:
```typescript
export type MicroFrontendId = 'enterprise-memory-admin' | 'talent-acquisition' | 'your-plugin-id';
```

#### B. Register in MICRO_FRONTEND_APPS:
```typescript
{
  id: 'your-plugin-id',
  remoteId: 'your-plugin-id',
  remoteEntry: process.env.VITE_YOUR_PLUGIN_REMOTE_URL ||
    `${window.location.origin}/path/to/remoteEntry.js`,
  packagePath: '../../path-to-your-project',
  tabTitle: 'Your Plugin',
  openEvent: 'open-your-plugin-id',
  route: '/home/your-plugin-id',
  gallery: {
    title: 'Your Plugin',
    thumbnailKind: 'your-plugin-id',
    group: 'recent',
  },
}
```

#### C. Add to MICRO_FRONTEND_LOADERS:
```typescript
'your-plugin-id': async () => {
  const app = getMicroFrontendApp('your-plugin-id');
  const component = await loadPlugin(app.remoteId, app.remoteEntry);
  return { default: component };
}
```

### Step 6: Build and Deploy

```bash
# Install dependencies
npm install

# Development
npm run dev

# Production build
npm run build

# Output will be in dist/
# Serve dist/remoteEntry.js at your remote entry URL
```

The `remoteEntry.js` file contains the Module Federation bootstrap and must be served at the URL specified in the host app's registry.

---

## Integration Checklist

### For Adding a New Micro-Frontend to web/:

- [ ] **Registry type** — add to `MicroFrontendId` union type in `registry.ts`
- [ ] **Registry entry** — add to `MICRO_FRONTEND_APPS` array
- [ ] **Loader** — add to `MICRO_FRONTEND_LOADERS` object
- [ ] **Remote URL** — set `VITE_YOUR_PLUGIN_REMOTE_URL` env var (or use default same-origin path)
- [ ] **Test** — ensure `MicroFrontendHost` loads without errors
- [ ] **Error boundary** — test error state with wrong remote URL

### For Converting a React Project to a Plugin:

- [ ] **package.json** — add `@riai/canvas-contracts`, `@riai/canvas-federation`
- [ ] **plugin.ts** — create entry point with PluginModule export
- [ ] **plugin.config.json** — create metadata file
- [ ] **vite.config.ts** — integrate `createPluginConfig()`
- [ ] **TypeScript** — use `PluginModule` from `@riai/canvas-contracts`
- [ ] **Build** — `npm run build` produces `dist/remoteEntry.js`
- [ ] **Deployment** — serve `dist/` folder at the remote entry URL
- [ ] **Host integration** — register in `web/src/micro-frontends/registry.ts`
- [ ] **Test loading** — open micro-frontend in host shell and verify routing

---

## Key Differences: legacy vs. Module Federation v2

| Aspect | Legacy (web v1) | Module Federation v2 |
|--------|-----------------|----------------------|
| **Build tool** | `@originjs/vite-plugin-federation` | `@riai/canvas-federation` + `@module-federation/vite` |
| **Protocol** | Module Federation v1 | Module Federation v2 @ `@module-federation/runtime` |
| **Entry point** | Bare React component | `PluginModule` with `routeManifest` |
| **Loading** | `import('canvasEmWeb/EnterpriseMemoryAdminApp')` | `loadPlugin(remoteId, remoteEntry)` |
| **Events** | Raw `CustomEvent` strings | Typed `emitCanvasEvent()` + `CanvasEventMap` |
| **Routing** | Manual in host | Automatic from `routeManifest` |

---

## Resources

- [Enterprise Memory Federation Migration Spec](../docs/specs/EnterpriseMemory-Federation-Migration-Spec.md)
- [Module Federation Documentation](../riai-framework/docs/module-federation.md)
- [Building a Plugin Guide](../riai-framework/docs/building-a-plugin.md)
- [@riai/canvas-contracts](../riai-framework/packages/shell-contracts)
- [@riai/canvas-federation](../riai-framework/packages/federation)

