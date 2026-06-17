/**
 * Runtime configuration contract.
 *
 * Values are read from window.__CANVAS_CONFIG__ (K8s ConfigMap injected at deploy)
 * falling back to import.meta.env (Vite build-time / .env files for local dev).
 *
 * Naming convention: all keys must be prefixed VITE_CANVAS_ or VITE_<GUEST>_
 * to avoid collisions as more guests are added.
 */
export interface RuntimeConfig {
  /** Auth adapter to use: 'bff-cookie' (prod) | 'offline' (local dev) */
  VITE_CANVAS_AUTH?: string;
  /** JSON array of remote plugin configs for Phase 2 runtime loading */
  VITE_CANVAS_PLUGINS?: string;
  /** Base path prefix for the shell router (e.g. '/canvas') */
  VITE_CANVAS_BASE_PATH?: string;
  /** BFF base URL — used by BffCookieAdapter */
  VITE_CANVAS_API_URL?: string;
  /** Feature flags as a JSON object of name → boolean (read via useFeatureFlag) */
  VITE_CANVAS_FLAGS?: string;
  /** Comma-separated plugin ids to skip during auto-discovery */
  VITE_CANVAS_DISABLED_PLUGINS?: string;
  /** Set to 'false' to hide the dev-only DevPanel overlay */
  VITE_CANVAS_DEVPANEL?: string;
  /**
   * Legacy RIAI BFF base URL (the `web` app's key). Read as a fallback for
   * VITE_CANVAS_API_URL so one ConfigMap can feed both apps. Prefer
   * VITE_CANVAS_API_URL for new config.
   */
  VITE_API_BASE_URL?: string;
  /** Allow arbitrary guest-prefixed keys */
  [key: string]: string | undefined;
}

export type GetConfig = (key: keyof RuntimeConfig) => string | undefined;
