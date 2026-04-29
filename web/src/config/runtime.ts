/**
 * Runtime Configuration Loader
 *
 * Provides runtime configuration that can be injected at deployment time
 * without rebuilding the application. This enables a single Docker image
 * to be deployed across multiple environments.
 *
 * Configuration sources (in priority order):
 * 1. window.__RIAI_CONFIG__ - Runtime config loaded from /config.js
 * 2. import.meta.env - Build-time Vite environment variables (fallback)
 *
 * In production, /config.js is mounted from a Kubernetes ConfigMap
 * that sets window.__RIAI_CONFIG__ with environment-specific values.
 */

declare global {
  interface Window {
    __RIAI_CONFIG__?: RuntimeConfig;
  }
}

export interface RuntimeConfig {
  VITE_API_BASE_URL?: string;
  VITE_NOTIFICATION_API_URL?: string;
  VITE_NOTIFICATION_WS_URL?: string;
  VITE_X_API_KEY?: string;
  VITE_TENANT_ID?: string;
  VITE_IH_TENANT_ID?: string;
  VITE_KEYCLOAK_URL?: string;
  VITE_KEYCLOAK_REALM?: string;
  VITE_KEYCLOAK_CLIENT_ID?: string;
  VITE_REDIRECT_URI?: string;
  VITE_KEYCLOAK_REDIRECT_URI?: string;
  VITE_POST_LOGOUT_REDIRECT_URI?: string;
  VITE_KEYCLOAK_POST_LOGOUT_REDIRECT_URI?: string;
  VITE_USE_PKCE?: string;
  VITE_KEYCLOAK_IDENTITY_PROVIDER?: string;
  /** WebSocket base URL for real-time document collaboration (ws:// or wss://).
   *  Defaults to VITE_API_BASE_URL with http(s) → ws(s) if not set. */
  VITE_COLLAB_WS_URL?: string;
  /** Set to "true" to enable realtime Yjs/WebSocket mode inside the editor. */
  VITE_COLLAB_REALTIME_ENABLED?: string;
}

/**
 * Get a configuration value from runtime config or build-time env.
 * Runtime config (window.__RIAI_CONFIG__) takes precedence.
 */
export function getConfig(key: keyof RuntimeConfig): string {
  // Check runtime config first
  const runtimeValue = window.__RIAI_CONFIG__?.[key];
  if (runtimeValue !== undefined && runtimeValue !== '') {
    return runtimeValue;
  }

  // Fall back to build-time Vite env
  const envValue = import.meta.env[key] as string | undefined;
  return envValue ?? '';
}

/**
 * Get a required configuration value. Throws if missing.
 */
export function getRequiredConfig(key: keyof RuntimeConfig, context?: string): string {
  const value = getConfig(key);
  if (!value || value.trim() === '') {
    const contextMsg = context ? ` for ${context}` : '';
    throw new Error(
      `Missing required configuration${contextMsg}: ${key}. ` +
        'Set it in /config.js (runtime) or .env file (build-time).'
    );
  }
  return value;
}

/**
 * Resolve the WebSocket base URL for document collaboration.
 * Uses VITE_COLLAB_WS_URL if set, otherwise derives it from VITE_API_BASE_URL
 * by replacing http(s) schemes with ws(s).
 */
export function getCollabWsBaseUrl(): string {
  const explicit = getConfig('VITE_COLLAB_WS_URL');
  if (explicit) return explicit.replace(/\/$/, '');

  const apiBase = getConfig('VITE_API_BASE_URL');
  if (apiBase) {
    return apiBase.replace(/^http(s?):\/\//i, (_, s: string) => `ws${s}://`).replace(/\/$/, '');
  }

  return '';
}

/** Returns true when realtime Yjs + WebSocket sync should be activated. */
export function isCollabRealtimeEnabled(): boolean {
  return getConfig('VITE_COLLAB_REALTIME_ENABLED').toLowerCase() === 'true';
}
