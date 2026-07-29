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
  VITE_CP_API_BASE_URL?: string;
  VITE_EM_API_BASE_URL?: string;
  VITE_OPA_URL?: string;
  VITE_MICROSITE_URL?: string;
  VITE_COLLAB_WS_URL?: string;
  VITE_NOTIFICATION_API_URL?: string;
  VITE_NOTIFICATION_WS_URL?: string;
  VITE_TOOLS_URL?: string;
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
  VITE_CANVAS_AMS_DASHBOARD?: string;
  VITE_CANVAS_EM_DASHBOARD?: string;
  VITE_PROJECT_RBAC_DEMO_MODE?: string;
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

  // Fall back to build-time Vite env.
  const envValue = import.meta.env[key] as string | undefined;
  if (envValue !== undefined && envValue !== '') {
    return envValue;
  }

  return '';
}

export function getBooleanConfig(key: keyof RuntimeConfig): boolean {
  const value = getConfig(key).trim().toLowerCase();
  return value === 'true' || value === '1' || value === 'yes' || value === 'on';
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
