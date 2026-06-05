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
  VITE_COLLAB_WS_URL?: string;
  VITE_NOTIFICATION_API_URL?: string;
  VITE_NOTIFICATION_WS_URL?: string;
  VITE_TOOLS_URL?: string;
  VITE_X_API_KEY?: string;
  VITE_TENANT_ID?: string;
  /** Optional GET path for tenant branding (default: /v1/branding/config) */
  VITE_BRANDING_API_PATH?: string;
  /** When "true", fetch branding from API for all tenants (not only client) */
  VITE_BRANDING_FROM_API?: string;
  /** When "true", use in-app mock branding fixtures (src/mocks/clientBrandingFixtures.ts) */
  VITE_USE_MOCK_BRANDING?: string;
  /** Client palette preset: organic-sage | earth-tones (see clientBrandingPresets.ts) */
  VITE_CLIENT_BRANDING_PRESET?: string;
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

function isLocalHostName(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

const LOCAL_COLLAB_WS_FALLBACK = 'ws://localhost:8002';

/**
 * Resolve the WebSocket base URL for document collaboration.
 * Prefers explicit VITE_COLLAB_WS_URL and otherwise derives from
 * VITE_API_BASE_URL.
 */
export function getCollabWsBaseUrl(): string {
  const explicitCollabWsUrl = getConfig('VITE_COLLAB_WS_URL').trim();
  if (explicitCollabWsUrl) {
    // Normalize http(s):// → ws(s):// in case the runtime config value uses an
    // HTTP URL (e.g. when built from ${ENVIRONMENT_URL} in the k8s ConfigMap).
    return explicitCollabWsUrl
      .replace(/^http(s?):\/\//i, (_, s: string) => `ws${s}://`)
      .replace(/\/$/, '');
  }

  const apiBase = getConfig('VITE_API_BASE_URL').trim();
  if (apiBase) {
    try {
      const apiUrl = new URL(apiBase, window.location.origin);
      if (isLocalHostName(apiUrl.hostname)) {
        return LOCAL_COLLAB_WS_FALLBACK;
      }
      return apiUrl.origin
        .replace(/^http(s?):\/\//i, (_, s: string) => `ws${s}://`)
        .replace(/\/$/, '');
    } catch {
      return apiBase
        .replace(/^http(s?):\/\//i, (_, s: string) => `ws${s}://`)
        .replace(/\/$/, '');
    }
  }

  if (typeof window !== 'undefined' && isLocalHostName(window.location.hostname)) {
    return LOCAL_COLLAB_WS_FALLBACK;
  }

  return '';
}
