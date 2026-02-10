// Read from env; fallbacks match backend .env Keycloak block (same realm/client/redirects)
const env = import.meta.env;

const DEFAULT_KEYCLOAK_URL = 'https://reinventionai-sandbox.accenture.com/keycloak';
const DEFAULT_REALM = 'eng-sandbox1';
const DEFAULT_CLIENT_ID = 'canvas-web';
const DEFAULT_REDIRECT_URI = 'http://localhost:3000/auth/callback';
const DEFAULT_POST_LOGOUT_URI = 'http://localhost:3000/auth/logout';

export const keycloakConfig = {
  url: (env.VITE_KEYCLOAK_URL as string) || DEFAULT_KEYCLOAK_URL,
  realm: (env.VITE_KEYCLOAK_REALM as string) || DEFAULT_REALM,
  clientId: (env.VITE_KEYCLOAK_CLIENT_ID as string) || DEFAULT_CLIENT_ID,
  redirectUri: (env.VITE_REDIRECT_URI as string) || DEFAULT_REDIRECT_URI,
  postLogoutRedirectUri:
    (env.VITE_POST_LOGOUT_REDIRECT_URI as string) || DEFAULT_POST_LOGOUT_URI,
} as const;

// Validate configuration
if (!keycloakConfig.url || !keycloakConfig.realm || !keycloakConfig.clientId) {
  console.warn('Missing required Keycloak configuration. Check your .env.local file.');
  console.warn(
    'Required variables: VITE_KEYCLOAK_URL, VITE_KEYCLOAK_REALM, VITE_KEYCLOAK_CLIENT_ID'
  );
}


