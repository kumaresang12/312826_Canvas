/**
 * Keycloak configuration loaded from runtime config or environment variables.
 * Runtime config (window.__RIAI_CONFIG__) takes precedence over build-time env vars,
 * enabling a single Docker image to be deployed across multiple environments.
 *
 * In production, /config.js is mounted from a Kubernetes ConfigMap.
 * For local development, use .env.local or .env.development files.
 */
import { getConfig, getRequiredConfig } from '@/config/runtime';

const url = getRequiredConfig('VITE_KEYCLOAK_URL', 'Keycloak');
const realm = getRequiredConfig('VITE_KEYCLOAK_REALM', 'Keycloak');
const clientId = getRequiredConfig('VITE_KEYCLOAK_CLIENT_ID', 'Keycloak');
const usePKCE = getRequiredConfig('VITE_USE_PKCE', 'Keycloak');
/** Empty = no kc_idp_hint (Keycloak shows default login / IdP chooser). Required in prod when using a broker IdP (see k8s configmap). */
const identityProvider = getConfig('VITE_KEYCLOAK_IDENTITY_PROVIDER').trim();

// Redirect URIs are app URLs; safe to default to localhost for local dev when unset
const redirectUri =
  getConfig('VITE_KEYCLOAK_REDIRECT_URI') ||
  getConfig('VITE_REDIRECT_URI') ||
  'http://localhost:3000/auth/callback';
const postLogoutRedirectUri =
  getConfig('VITE_KEYCLOAK_POST_LOGOUT_REDIRECT_URI') ||
  getConfig('VITE_POST_LOGOUT_REDIRECT_URI') ||
  'http://localhost:3000/auth/logout';

export const keycloakConfig = {
  url,
  realm,
  clientId,
  redirectUri,
  postLogoutRedirectUri,
  usePKCE,
  identityProvider,
} as const;
