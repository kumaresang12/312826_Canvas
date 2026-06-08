import type { RuntimeConfig, GetConfig } from '@canvas/contracts';

declare global {
  interface Window {
    __CANVAS_CONFIG__?: Partial<RuntimeConfig>;
  }
}

/**
 * Read a runtime config value.
 * Precedence: window.__CANVAS_CONFIG__ (K8s ConfigMap) → import.meta.env (Vite .env)
 */
export const getConfig: GetConfig = (key) =>
  window.__CANVAS_CONFIG__?.[key] ?? (import.meta.env[key] as string | undefined);
