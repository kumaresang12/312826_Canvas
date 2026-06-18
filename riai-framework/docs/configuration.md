# Configuration

RIAI Canvas uses a two-tier runtime configuration system. Values are read from `window.__CANVAS_CONFIG__` first (injected by the deployment pipeline) and fall back to `import.meta.env` (Vite build-time values from `.env` files).

This means the same build artefact can be deployed to different environments simply by changing a ConfigMap — no rebuild required.

---

## Reading Config in Code

```ts
import { getConfig } from '@riai/canvas-shell/src/config/runtime';

const authMode = getConfig('VITE_CANVAS_AUTH');  // → 'bff-cookie' | 'offline' | undefined
const apiUrl   = getConfig('VITE_CANVAS_API_URL');
```

`getConfig` reads `window.__CANVAS_CONFIG__?.[key]` first, then `import.meta.env[key]`.

> **Legacy RIAI fallback.** For keys that have a RIAI equivalent (currently
> `VITE_CANVAS_API_URL` ← `VITE_API_BASE_URL`), `getConfig` also falls back to the
> legacy `window.__RIAI_CONFIG__` / `import.meta.env` value. This lets a single
> deployment ConfigMap feed both the old `web` app and the new `construct-ui` product during the transition.

---

## All Config Keys

### Shell configuration

| Key | Values | Description |
|---|---|---|
| `VITE_CANVAS_AUTH` | `'bff-cookie'` \| `'offline'` | Auth adapter to use. Omit or set to `'offline'` for local dev. |
| `VITE_CANVAS_API_URL` | URL string | BFF base URL. Used by `BffCookieAdapter` for `/v1/auth/me` calls. |
| `VITE_CANVAS_BASE_PATH` | path string | Router base path (e.g. `'/canvas'`). Useful when the app is served from a sub-path. |
| `VITE_CANVAS_PLUGINS` | JSON string | Phase 2 only — JSON array of `PluginConfig` objects with `entryPoint` URLs. |
| `VITE_CANVAS_FLAGS` | JSON object | Feature flags, e.g. `{"new-dashboard":true}`. Read with `useFeatureFlag(name)` / `useFlags()` (merged with `CanvasProvider`'s `flags` prop). |
| `VITE_CANVAS_DISABLED_PLUGINS` | CSV string | Comma-separated plugin ids to skip during auto-discovery, e.g. `"ump-brief,reports"`. Disable a plugin per-env without deleting it. |
| `VITE_CANVAS_DEVPANEL` | `'false'` | Set to `'false'` to hide the dev-only ⚡ DevPanel overlay (on by default in dev). |

### Guest plugin configuration

Plugins add their own keys using the prefix `VITE_<PLUGIN_ID>_`:

```ts
// e.g. ump-brief plugin:
const umpApiUrl = getConfig('VITE_UMP_API_URL');
```

The `RuntimeConfig` interface in `@riai/canvas-contracts` uses an index signature (`[key: string]: string | undefined`) so any prefixed key is valid. Add named entries to `RuntimeConfig` if you want TypeScript autocomplete for your plugin's keys.

---

## Local Development (`.env` files)

Create a `.env.local` file in `packages/shell/` (git-ignored):

```env
# No VITE_CANVAS_AUTH = offline dev mode (auto-authenticates as dev@riai.local)
# VITE_CANVAS_AUTH=bff-cookie      # uncomment to test BFF flow against a local backend
# VITE_CANVAS_API_URL=http://localhost:8000
```

For local dev with a running BFF:

```env
VITE_CANVAS_AUTH=bff-cookie
VITE_CANVAS_API_URL=http://localhost:8000
```

The Vite dev server proxies `/v1/*` to `http://localhost:8000` (configured in `vite.config.ts`), so cookies flow correctly even across ports.

---

## Deployment (Kubernetes / ConfigMap)

In production, configuration is injected at container startup via an environment-variable-to-window script. The shell's `public/env-config.js.template` is rendered by the container entrypoint and served as `/env-config.js`.

```js
// public/env-config.js.template (rendered at startup)
window.__CANVAS_CONFIG__ = {
  "VITE_CANVAS_AUTH": "${VITE_CANVAS_AUTH}",
  "VITE_CANVAS_API_URL": "${VITE_CANVAS_API_URL}",
  "VITE_CANVAS_PLUGINS": "${VITE_CANVAS_PLUGINS}"
};
```

`index.html` loads this script before the app bundle, so config is available before React initialises.

**K8s ConfigMap example:**

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: riai-canvas-config
data:
  VITE_CANVAS_AUTH: "bff-cookie"
  VITE_CANVAS_API_URL: "https://api.riai.example.com"
  VITE_CANVAS_PLUGINS: ""
```

---

## Phase 2 Plugin Loading

When `VITE_CANVAS_PLUGINS` is set to a JSON array, the shell loads plugins at runtime instead of from compiled workspace packages:

```env
VITE_CANVAS_PLUGINS=[{"id":"ump-brief","entryPoint":"https://cdn.riai.example.com/ump-brief/plugin.js","name":"UMP Brief","version":"1.2.0","metadata":{"author":"UMP Team","description":"Brief management"}}]
```

The shell calls `PluginRegistry.registerRemote()` for each entry, injects a `<script>` tag pointing to the `entryPoint` URL, and reads `window.PluginModule` after the script loads.

Phase 2 requires the plugin to be built as an IIFE that assigns to `window.PluginModule`. This is handled by `packages/plugins/vite.config.ts` (the universal plugin build config).

---

## Vite Dev Server Proxy

The shell's `vite.config.ts` proxies API calls in development:

```ts
server: {
  proxy: {
    '/v1': {
      target: 'http://localhost:8000',
      changeOrigin: true,
    },
  },
},
```

This means all `/v1/*` requests from the browser are forwarded to `localhost:8000` during `pnpm dev`. The cookie is included transparently — this mirrors the production nginx/ingress proxy behaviour without CORS issues.

---

## TypeScript Autocomplete for Config Keys

To get TypeScript autocomplete when calling `getConfig()`, add your key to the `RuntimeConfig` interface in `packages/shell-contracts/src/config.ts`:

```ts
export interface RuntimeConfig {
  VITE_CANVAS_AUTH?: string;
  VITE_CANVAS_PLUGINS?: string;
  VITE_CANVAS_BASE_PATH?: string;
  VITE_CANVAS_API_URL?: string;
  // Add plugin-specific keys:
  VITE_UMP_API_URL?: string;
  [key: string]: string | undefined;  // allows arbitrary prefixed keys
}
```
