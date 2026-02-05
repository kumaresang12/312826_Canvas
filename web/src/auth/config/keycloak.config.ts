export const keycloakConfig = {
  url: 'https://reinventionai-sandbox.accenture.com/keycloak',
  realm: 'eng-sandbox1',
  clientId: 'canvas-web',
  redirectUri: 'http://localhost:3000/auth/callback',
  postLogoutRedirectUri: 'http://localhost:3000/auth/logout',
} as const;

// Validate configuration
if (!keycloakConfig.url || !keycloakConfig.realm || !keycloakConfig.clientId) {
  console.warn('Missing required Keycloak configuration. Check your .env.local file.');
}
