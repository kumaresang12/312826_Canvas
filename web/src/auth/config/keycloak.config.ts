/**
 * Keycloak configuration loaded from environment variables
 * All values should be set in .env.local file
 */
export const keycloakConfig = {
  url: import.meta.env.VITE_KEYCLOAK_URL || '',
  realm: import.meta.env.VITE_KEYCLOAK_REALM || '',
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID || '',
  redirectUri: import.meta.env.VITE_REDIRECT_URI || 'http://localhost:3000/auth/callback',
  postLogoutRedirectUri:
    import.meta.env.VITE_POST_LOGOUT_REDIRECT_URI || 'http://localhost:3000/auth/logout',
} as const;

// Validate configuration
if (!keycloakConfig.url || !keycloakConfig.realm || !keycloakConfig.clientId) {
  console.warn('Missing required Keycloak configuration. Check your .env.local file.');
  console.warn(
    'Required variables: VITE_KEYCLOAK_URL, VITE_KEYCLOAK_REALM, VITE_KEYCLOAK_CLIENT_ID'
  );
}
