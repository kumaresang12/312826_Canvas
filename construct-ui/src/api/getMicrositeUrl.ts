/**
 * Microsite URL for "About Reinvention" (opens in a new tab).
 *
 * Prod: `window.__RIAI_CONFIG__.VITE_MICROSITE_URL` from k8s config.js.
 * Local: `import.meta.env.VITE_MICROSITE_URL`.
 */
export function getMicrositeUrl(): string {
  const riaiCfg =
    (globalThis as { __RIAI_CONFIG__?: Record<string, string> }).__RIAI_CONFIG__ ?? {};
  const fromRuntime = String(riaiCfg.VITE_MICROSITE_URL ?? '').trim();
  const fromEnv = String(import.meta.env.VITE_MICROSITE_URL ?? '').trim();
  return (fromRuntime || fromEnv).replace(/\/$/, '');
}
