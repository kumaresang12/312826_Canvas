

export const keycloakConfig = {
  url:'http://localhost:8080',
  realm:'Re.AI',
  clientId:'ReInvention.AI',
  redirectUri:'http://localhost:3000/auth/callback',
  postLogoutRedirectUri:'http://localhost:3000/auth/logout',
} as const;
 
// Validate configuration
if (!keycloakConfig.url || !keycloakConfig.realm || !keycloakConfig.clientId) {
  console.warn('Missing required Keycloak configuration. Check your .env.local file.');
}


