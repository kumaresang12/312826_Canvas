/**
 * BFF base URL for construct-ui API calls.
 *
 * Production injects values via `window.__CANVAS_CONFIG__` (k8s config.js) — Vite
 * `import.meta.env.VITE_*` is empty in the built image. Reading only import.meta.env
 * sends sidebar fetches to `/v1/...` on the canvas-web origin (404).
 *
 * TODO: replace with `import { getApiBaseUrl } from '@riai/canvas-shell'` once the
 * framework exports it publicly.
 */
export function getApiBaseUrl(): string {
  const canvasCfg =
    (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const riaiCfg =
    (globalThis as { __RIAI_CONFIG__?: Record<string, string> }).__RIAI_CONFIG__ ?? {};
  const raw =
    canvasCfg.VITE_CANVAS_API_URL ??
    riaiCfg.VITE_API_BASE_URL ??
    import.meta.env.VITE_CANVAS_API_URL ??
    import.meta.env.VITE_API_BASE_URL ??
    '';
  return String(raw).replace(/\/$/, '');
}
