# Module Federation — Remote Plugins (Phase 2)

Canvas can load plugins **at runtime, from a URL**, instead of bundling them at build
time. A host (the Canvas shell, or any app built on Canvas) reads a list of remote
plugin URLs from config and pulls each one in — a "marketplace" of independently-built,
independently-deployed modules.

This is **Phase 2**. Phase 1 (workspace packages / auto-discovery) keeps working
unchanged; remote plugins are additive.

**Prerequisite for remote plugin repos:** if your remote depends on published
`@riai/canvas-*` packages (e.g. `@riai/canvas-federation`, `@riai/canvas-contracts`)
from CodeArtifact — as Enterprise Memory does — authenticate first per
[consuming-packages.md](./consuming-packages.md). That includes browser SSO via
[MyApps](https://myapps.microsoft.com/signin/113614_952787156724_ACP_AWS_APP/3a5a118a-eea1-46dd-84cb-4ba437a8bd25?tenantId=e0793d39-0939-496d-b129-198edd916feb)
(account `952787156724`), then `aws login` and `aws codeartifact login` before
`npm ci` / `pnpm install`.

---

## How it works

| Piece | Role |
|---|---|
| `@riai/canvas-federation` → `createPluginConfig(id, entry)` | Builds a plugin into a **Module Federation remote** — emits `remoteEntry.js`, exposes `./plugin`, shares React as a singleton. |
| `index.html` (in the plugin) | The remote is built as a small app that *also* emits `remoteEntry.js`, so Vite needs an HTML entry. (`canvas new plugin` generates it.) |
| `VITE_CANVAS_PLUGINS` (env / runtime config) | A **JSON array of remotes** the host should load: `[{ id, entryPoint, name, version, metadata }]`. |
| `pluginRegistry.registerRemote(config)` | Initialises the MF runtime (shared React singleton), `loadRemote('<id>/plugin')` over the network, and registers the returned `PluginModule`. Loads ESM remotes via `type: 'module'`. |

The host loads remotes from `VITE_CANVAS_PLUGINS` automatically. Once loaded, a remote
plugin behaves exactly like a local one — its routes, `navLabel`, overrides, etc. all
work the same.

---

## Run it locally (end-to-end)

### 1. Build a plugin as a remote

A scaffolded plugin is already remote-ready (`vite.config.ts` uses `createPluginConfig`,
and an `index.html` is generated):

```bash
tsx canvas/packages/cli/src/index.ts new plugin remote-demo --outdir packages
pnpm install
( cd packages/remote-demo-plugin && pnpm build )   # → dist/remoteEntry.js
```

### 2. Serve the built remote (its own origin, with CORS)

The host fetches `remoteEntry.js` cross-origin, so the server must send CORS headers:

```bash
npx http-server packages/remote-demo-plugin/dist --cors -p 5200
# → serves http://localhost:5200/remoteEntry.js
```

> Quick alternative (no CORS needed): copy the remote's `dist/` into the host's
> `public/remotes/remote-demo/` and use a **same-origin** `entryPoint` like
> `/remotes/remote-demo/remoteEntry.js`.

### 3. Tell the host which remotes to load

Add to the host app's `.env.local` (the shell, or your `canvas new workspace` app):

```env
VITE_CANVAS_PLUGINS=[{"id":"remote-demo","entryPoint":"http://localhost:5200/remoteEntry.js","name":"Remote Demo","version":"1.0.0","metadata":{"author":"","description":""}}]
```

It's an **array** — list as many remotes as you like.

### 4. Run the host

```bash
pnpm dev
```

The remote loads at runtime and appears in the sidebar (any route with a `navLabel`).
Navigate to it — its page is served from the separately-built bundle, sharing the host's
single React instance.

---

## Enterprise Memory + construct-ui (reference setup)

This is the production pattern on `feat/RIAI-0000-package-pipeline-fix-v2`:

| Role | Repo | What it does |
|---|---|---|
| **Remote** | `312826_canvas-enterprise-memory` | Builds with `createPluginConfig()` → `remoteEntry.js`; depends on `@riai/canvas-federation` + `@riai/canvas-contracts` from CodeArtifact ([consuming-packages.md](./consuming-packages.md)) |
| **Host** | `construct-ui` (in `312826_Canvas`) | Reads `VITE_CANVAS_PLUGINS` and calls `registerRemote()` at startup |

### Local dev

```bash
# Terminal 1 — EM remote (after CodeArtifact auth — see consuming-packages.md)
cd 312826_canvas-enterprise-memory/web
npm run serve:remote
# → http://localhost:5174/remoteEntry.js

# Terminal 2 — construct-ui host
cd 312826_Canvas/construct-ui
pnpm dev
```

In `construct-ui/.env.local`:

```env
VITE_CANVAS_PLUGINS=[{"id":"enterprise-memory-admin","entryPoint":"http://localhost:5174/remoteEntry.js","name":"Enterprise Memory Admin","version":"0.1.0","metadata":{"author":"EM Team","description":"Enterprise Memory Admin dashboard"}}]
```

EM's Vite preview enables CORS, so the host can fetch `remoteEntry.js` cross-origin
without a dev-server proxy.

### Production

EM is deployed to `/riai/canvas-em-web/remoteEntry.js`. construct-ui's K8s ConfigMap
sets `window.__CANVAS_CONFIG__.VITE_CANVAS_PLUGINS` with that URL so the shell loads
EM at runtime — no host rebuild when EM updates.

---

## Who can be the host?

The host is simply *whoever loads the remotes*:

- **The Canvas shell, deployed standalone** — its `PluginInitializer` reads
  `VITE_CANVAS_PLUGINS` and loads them. This is the "Canvas + marketplace" model.
- **A product app built on Canvas** (`canvas new workspace`) — it can host its own
  marketplace too, either by setting `VITE_CANVAS_PLUGINS`, or by calling
  `pluginRegistry.registerRemote({ id, entryPoint })` inside `CanvasProvider`'s `init`:

  ```tsx
  import { pluginRegistry } from '@riai/canvas-shell';

  <CanvasProvider init={async () => {
    await pluginRegistry.registerRemote({
      id: 'reports', entryPoint: 'https://cdn.example.com/reports/remoteEntry.js',
      name: 'Reports', version: '1.0.0', metadata: { author: '', description: '' },
    });
  }}>
  ```

So a product app can both **consume Canvas as a package** (Option B) **and** load remote
modules at runtime (Option C).

---

## Production

In production the remote URLs come from runtime config, not a build-time `.env`:

```js
// window.__CANVAS_CONFIG__ (injected by your deploy / K8s ConfigMap)
window.__CANVAS_CONFIG__ = {
  VITE_CANVAS_PLUGINS: '[{"id":"reports","entryPoint":"https://cdn.example.com/reports/remoteEntry.js", ...}]'
};
```

Each remote is built (`pnpm build` in the plugin) and its `dist/` is deployed to a URL
your host can reach. Updating a remote = redeploy *it*; the host doesn't rebuild.

---

## Gotchas (all handled, but worth knowing)

- **Shared React singleton** — the host shares its React with remotes (via the MF
  runtime `shared` config) so there's never a second React / "invalid hook call".
- **ESM remotes** — Vite builds ESM `remoteEntry.js`; `registerRemote` loads them with
  `type: 'module'` (dynamic `import()`), not a classic `<script>`.
- **CORS** — a cross-origin remote must serve `Access-Control-Allow-Origin`.
- **Version skew** — host and remotes should agree on the shared React major; the
  singleton config pins `^18.3.1`.

See also: [consuming-packages.md](./consuming-packages.md) (CodeArtifact auth for
`@riai/canvas-*` in remote plugin repos), [creating-an-app.md](./creating-an-app.md),
[cli.md](./cli.md), [shell-services.md](./shell-services.md).
