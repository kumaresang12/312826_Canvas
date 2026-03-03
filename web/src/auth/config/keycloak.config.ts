/**
 * Keycloak configuration loaded from environment variables.
 * Environment-specific URLs (Keycloak server, realm, client) must be set in .env.*
 * (e.g. .env.local, .env.dev, .env.production). No hardcoded IdP defaults — missing
 * required vars cause a fast-fail to avoid silently sending users to the wrong IdP.
 */
const env = import.meta.env;

const url = (env.VITE_KEYCLOAK_URL as string) ?? '';
const realm = (env.VITE_KEYCLOAK_REALM as string) ?? '';
const clientId = (env.VITE_KEYCLOAK_CLIENT_ID as string) ?? '';
const usePKCE = (env.VITE_USE_PKCE as string) ?? '';
const identityProvider = (env.VITE_KEYCLOAK_IDENTITY_PROVIDER as string) || undefined;
// Redirect URIs are app URLs; safe to default to localhost for local dev when unset
const redirectUri =
  (env.VITE_KEYCLOAK_REDIRECT_URI as string) || 'http://localhost:3000/auth/callback';
const postLogoutRedirectUri =
  (env.VITE_KEYCLOAK_POST_LOGOUT_REDIRECT_URI as string) || 'http://localhost:3000/auth/logout';

function requireKeycloakEnv(name: string, value: string): asserts value is string {
  if (!value || value.trim() === '') {
    throw new Error(
      `Missing required Keycloak env: ${name}. Set it in .env.local or your environment-specific .env file. ` +
        'Required: VITE_KEYCLOAK_URL, VITE_KEYCLOAK_REALM, VITE_KEYCLOAK_CLIENT_ID.'
    );
  }
}
requireKeycloakEnv('VITE_KEYCLOAK_URL', url);
requireKeycloakEnv('VITE_KEYCLOAK_REALM', realm);
requireKeycloakEnv('VITE_KEYCLOAK_CLIENT_ID', clientId);

export const keycloakConfig = {
  url,
  realm,
  clientId,
  redirectUri,
  postLogoutRedirectUri,
  usePKCE,
  identityProvider,
} as const;
