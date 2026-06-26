import type { RuntimeConfig, GetConfig } from '@riai/canvas-contracts';

declare global {
  interface Window {
    __CANVAS_CONFIG__?: Partial<RuntimeConfig>;
    /**
     * Legacy RIAI runtime config (the `web` app's ConfigMap shape). Read as a
     * fallback so a single deployment ConfigMap can feed both `web` and
     * the new `construct-ui` product during the transition.
     */
    __RIAI_CONFIG__?: Record<string, string | undefined>;
  }
}

/**
 * Maps a Canvas-native config key to its legacy RIAI equivalent. When a
 * VITE_CANVAS_* key is absent, we fall back to the mapped legacy key from
 * window.__RIAI_CONFIG__ / import.meta.env (the `web` app's naming).
 */
const LEGACY_KEY_MAP: Partial<Record<keyof RuntimeConfig, string>> = {
  VITE_CANVAS_API_URL: 'VITE_API_BASE_URL',
};

const present = (v: string | undefined): v is string => v != null && v !== '';

/**
 * Read a runtime config value.
 *
 * Precedence:
 *   1. window.__CANVAS_CONFIG__   (Canvas K8s ConfigMap)
 *   2. import.meta.env            (Canvas Vite .env / build-time)
 *   3. window.__RIAI_CONFIG__     (legacy RIAI ConfigMap, mapped key)
 *   4. import.meta.env[legacyKey] (legacy RIAI .env, mapped key)
 */
export const getConfig: GetConfig = (key) => {
  const win = typeof window !== 'undefined' ? window : undefined;

  const canvasRuntime = win?.__CANVAS_CONFIG__?.[key];
  if (present(canvasRuntime)) return canvasRuntime;

  const canvasEnv = import.meta.env[key] as string | undefined;
  if (present(canvasEnv)) return canvasEnv;

  const legacyKey = LEGACY_KEY_MAP[key as keyof RuntimeConfig];
  if (legacyKey) {
    const riaiRuntime = win?.__RIAI_CONFIG__?.[legacyKey];
    if (present(riaiRuntime)) return riaiRuntime;

    const riaiEnv = import.meta.env[legacyKey] as string | undefined;
    if (present(riaiEnv)) return riaiEnv;
  }

  return undefined;
};
