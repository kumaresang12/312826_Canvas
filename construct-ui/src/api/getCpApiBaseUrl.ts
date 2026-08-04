/**
 * Control Plane API base URL — used for /v1/workspaces/my (tenant/workspace menu).
 *
 * Prod: `window.__RIAI_CONFIG__.VITE_CP_API_BASE_URL` from k8s config.js.
 * Local: `import.meta.env.VITE_CP_API_BASE_URL`.
 */
export function getCpApiBaseUrl(): string {
  const riaiCfg =
    (globalThis as { __RIAI_CONFIG__?: Record<string, string> }).__RIAI_CONFIG__ ?? {};
  // Treat empty string as unset so local .env cannot override an explicit blank config.
  const fromRuntime = String(riaiCfg.VITE_CP_API_BASE_URL ?? '').trim();
  const fromEnv = String(import.meta.env.VITE_CP_API_BASE_URL ?? '').trim();
  return (fromRuntime || fromEnv).replace(/\/$/, '');
}

/** Full URL for GET /v1/workspaces/my, or null when CP API base is not configured. */
export function getWorkspacesMyUrl(): string | null {
  const base = getCpApiBaseUrl();
  if (!base) return null;
  if (base.endsWith('/v1/workspaces/my')) return base;
  return `${base}/v1/workspaces/my`;
}
