---
mode: agent
description: Scaffold a new guest plugin package for RIAI Canvas (Phase 1 — pnpm workspace). Asks for the plugin name and creates the full package structure.
---

You are scaffolding a new guest plugin for the Canvas shell. Follow these
steps exactly. Do not add extra features, dependencies, or patterns beyond what
is described here.

> **Prefer the CLI.** In a real workspace, the fast path is
> `tsx canvas/packages/cli/src/index.ts new plugin <name> --outdir packages` then
> `pnpm install` — consumer apps **auto-discover** plugins (no `PluginInitializer`
> edit). The manual steps below describe the in-repo framework path (how the
> hello-world / kitchen-sink demo plugins are wired) and the anatomy the CLI
> generates. Use them when working *inside the canvas framework repo itself*.

## Step 1 — Gather info

Ask the user for:
1. **Plugin name** — kebab-case, e.g. `ump-brief` or `mcp-console`. This becomes
   the package name (`@riai/canvas-<name>`) and folder name (`packages/plugins/<name>/`).
2. **Base path** — the URL prefix the plugin owns, e.g. `/ump` or `/mcp`.
   Must start with `/`. Must not conflict with existing plugin base paths.
3. **First route path** — the initial page path, e.g. `/ump/dashboard`.
4. **Nav label** — text shown in the sidebar, e.g. `UMP Brief`.
5. **Nav icon** — a single emoji, e.g. `📋`.
6. **Does this plugin need its own design tokens?** (yes/no) — if yes, ask for a
   primary colour hex value. We'll scaffold the `themeTokens` block.

## Step 2 — Create the package folder

Create `packages/plugins/<name>/` with these files:

### `packages/plugins/<name>/package.json`

```json
{
  "name": "@riai/canvas-<name>",
  "version": "0.0.1",
  "private": true,
  "description": "<Nav label> guest plugin for RIAI Canvas.",
  "exports": {
    ".": "./src/index.tsx"
  },
  "scripts": {
    "typecheck": "tsc --noEmit",
    "lint": "tsc --noEmit"
  },
  "peerDependencies": {
    "react": "^18.0.0",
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

### `packages/plugins/<name>/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "jsxImportSource": "react",
    "strict": true,
    "skipLibCheck": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "paths": {
      "@riai/canvas-ui": ["../../ui/src/index.ts"],
      "@riai/canvas-contracts": ["../../shell-contracts/src/index.ts"]
    }
  },
  "include": ["src"]
}
```

### `packages/plugins/<name>/plugin.config.json`

```json
{
  "id": "<name>",
  "name": "<Nav label>",
  "version": "0.0.1"
}
```

### `packages/plugins/<name>/src/index.tsx`

```tsx
import React from 'react';
import type { PluginModule } from '@riai/canvas-contracts';

// ── Page component ───────────────────────────────────────────────────────────

const <PascalName>Page: React.FC = () => (
  <div style={{ padding: 24 }}>
    <h1 style={{ fontSize: 24, fontWeight: 700, color: 'var(--riai-text-primary)' }}>
      <Nav label>
    </h1>
    <p style={{ fontSize: 14, color: 'var(--riai-text-secondary)', marginTop: 8 }}>
      This page was registered by <strong><name></strong> via its{' '}
      <code>RouteManifest</code>. The sidebar picked it up automatically.
    </p>
  </div>
);

// ── Plugin module ────────────────────────────────────────────────────────────

const pluginModule: PluginModule = {
  id: '<name>',

  routeManifest: {
    guestId: '<name>',
    basePath: '<basePath>',
    routes: [
      {
        path: '<firstRoutePath>',
        component: <PascalName>Page,
        navLabel: '<Nav label>',
        navIcon: '<emoji>',
      },
    ],
  },

  // Uncomment and populate if this plugin needs its own design tokens:
  // themeTokens: {
  //   '--riai-primary': '<primaryColour>',
  //   '--riai-primary-hover': '<darkerShade>',
  //   '--riai-primary-faint': '<lightTint>',
  //   '--riai-surface': '#ffffff',
  //   '--riai-text-primary': '#1a1a2e',
  // },

  onLoad: () => console.info('[<name>] loaded'),
  onUnload: () => console.info('[<name>] unloaded'),
};

export default pluginModule;

// Phase 2 compatibility — assigns to window.PluginModule for IIFE runtime loading
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).PluginModule = pluginModule;
}
```

If the user said yes to design tokens, uncomment and populate the `themeTokens`
block using the primary colour they provided. Derive `--riai-primary-hover` as a
10% darker shade and `--riai-primary-faint` as a very light tint (~5% opacity).

## Step 3 — Register with the shell

Make these two edits:

### Edit `packages/shell/package.json`

Add `"@riai/canvas-<name>": "workspace:*"` to the `dependencies` object.

### Edit `packages/shell/src/services/PluginInitializer.ts`

Add a `try/catch` registration block inside `registerStaticPlugins()`, following
the same pattern as the hello-world-plugin block. Use the plugin's `id` field
from `plugin.config.json` for the `PluginConfig`.

## Step 4 — Add Vite alias to shell

Edit `packages/shell/vite.config.ts` and `packages/shell/tsconfig.json` to add
an alias for `@riai/canvas-<name>` pointing to the plugin's source entry, following the
same pattern as the `@riai/canvas-example-plugin` entries.

## Step 5 — Install and verify

Run: `pnpm install`

Then verify:
- `pnpm -r lint` passes (tsc --noEmit across all packages)
- `pnpm test` passes (architecture tests validate the new plugin's contract)

## Rules to follow

- Do NOT install any new npm dependencies unless the user explicitly asks for them.
- Do NOT add MUI/styled-components to shell/ui code. Canvas styles with inline styles + CSS custom properties (`var(--riai-*)`), not Tailwind. (A plugin may use its own styling internally, but match the existing inline-style + token approach unless asked otherwise.)
- Do NOT add a BrowserRouter inside the plugin — the shell owns routing.
- Do NOT build Authorization headers — plugins call relative URLs; the BFF cookie handles auth.
- Do NOT import from `@riai/canvas-shell` internals — only `@riai/canvas-shell` (public barrel) and `@riai/canvas-contracts`.
- If the user asks for something that requires an open question to be answered first, flag it and point them to the relevant file in `questions/`.
