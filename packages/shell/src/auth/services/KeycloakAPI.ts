import { keycloakConfig } from '../config/keycloak.config';
import type { TokenResponse, UserInfo } from '../types';

/**
 * Build authorization URL for initiating OAuth flow
 * Supports both PKCE and non-PKCE flows based on configuration
 * Optionally redirects directly to a configured identity provider
 */
export function buildAuthorizationUrl(
  state: string,
  codeChallenge?: string,
  identityProvider?: string
): string {
  const realm = encodeURIComponent(keycloakConfig.realm);
  const authUrl = new URL(`${keycloakConfig.url}/realms/${realm}/protocol/openid-connect/auth`);

  authUrl.searchParams.append('client_id', keycloakConfig.clientId);
  authUrl.searchParams.append('redirect_uri', keycloakConfig.redirectUri);
  authUrl.searchParams.append('response_type', 'code');
  authUrl.searchParams.append('scope', 'openid profile email');
  authUrl.searchParams.append('state', state);

  // Add PKCE parameters only if enabled and codeChallenge is provided
  if (keycloakConfig.usePKCE && codeChallenge) {
    authUrl.searchParams.append('code_challenge', codeChallenge);
    authUrl.searchParams.append('code_challenge_method', 'S256');
  }

  // Add identity provider hint if configured
  // This tells Keycloak to redirect directly to the specified identity provider
  const idp = identityProvider || keycloakConfig.identityProvider;
  if (idp) {
    authUrl.searchParams.append('kc_idp_hint', idp);
  }

  return authUrl.toString();
}

/**
 * Exchange authorization code for tokens
 * Supports both PKCE and non-PKCE flows based on configuration
 */
export async function exchangeCodeForTokens(
  code: string,
  codeVerifier?: string
): Promise<TokenResponse> {
  const realm = encodeURIComponent(keycloakConfig.realm);
  const tokenUrl = `${keycloakConfig.url}/realms/${realm}/protocol/openid-connect/token`;

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: keycloakConfig.redirectUri,
    client_id: keycloakConfig.clientId,
  });

  // Add code_verifier only if PKCE is enabled and verifier is provided
  if (keycloakConfig.usePKCE && codeVerifier) {
    body.append('code_verifier', codeVerifier);
  }

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    credentials: "include",
    body: body.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Token exchange failed: ${error}`);
  }

  return response.json();
}

/**
 * Refresh access token using refresh token
 */
export async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const realm = encodeURIComponent(keycloakConfig.realm);
  const tokenUrl = `${keycloakConfig.url}/realms/${realm}/protocol/openid-connect/token`;

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: keycloakConfig.clientId,
  });

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    credentials: "include",
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error('Token refresh failed');
  }

  return response.json();
}

/**
 * Get user information from Keycloak
 */
export async function getUserInfo(accessToken: string): Promise<UserInfo> {
  const realm = encodeURIComponent(keycloakConfig.realm);
  const userInfoUrl = `${keycloakConfig.url}/realms/${realm}/protocol/openid-connect/userinfo`;

  const response = await fetch(userInfoUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    }, 
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error('Failed to fetch user info');
  }

  return response.json();
}

/**
 * Build logout URL for Keycloak SSO logout
 */
export function buildLogoutUrl(idTokenHint?: string): string {
  const realm = encodeURIComponent(keycloakConfig.realm);
  const logoutUrl = new URL(`${keycloakConfig.url}/realms/${realm}/protocol/openid-connect/logout`);

  if (idTokenHint) {
    logoutUrl.searchParams.append('id_token_hint', idTokenHint);
  }
  logoutUrl.searchParams.append('post_logout_redirect_uri', keycloakConfig.postLogoutRedirectUri);

  return logoutUrl.toString();
}
