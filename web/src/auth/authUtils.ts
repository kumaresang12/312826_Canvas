import { jwtDecode } from 'jwt-decode';

import { keycloakConfig } from './config/keycloak.config';
import { clearSessionTokens, loadSessionTokens, persistSessionTokens } from './services/sessionStoreAPI';

import type { IdTokenClaims, TokenData, User } from './types';

// In-memory cache
let accessToken: string | null = null;
let idToken: string | null = null;
let refreshToken: string | null = null;
let expiresAt: number | null = null;

// Token refresh buffer: refresh tokens 60 seconds before expiry
export const TOKEN_REFRESH_BUFFER_MS = 60_000;

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'access_token',
  ID_TOKEN: 'id_token',
  REFRESH_TOKEN: 'refresh_token',
  EXPIRES_AT: 'expires_at',
  PKCE_VERIFIER: 'pkce_code_verifier',
  PKCE_STATE: 'pkce_state',
  PKCE_TIMESTAMP: 'pkce_timestamp',
  AUTH_REDIRECT: 'auth_redirect_path',
} as const;

export { STORAGE_KEYS };

/**
 * Unified decoder for tokens
 * Accepts TokenData object and merges access + ID token claims
 */
export function decodeToken(tokens: TokenData | null | undefined): IdTokenClaims | null {
  if (!tokens) return null;

  let idClaims: IdTokenClaims | null = null;
  let accessClaims: IdTokenClaims | null = null;

  try {
    if (tokens.idToken) idClaims = jwtDecode<IdTokenClaims>(tokens.idToken);
  } catch (err) {
    console.error('[AuthUtils] Failed to decode ID token', err);
  }

  try {
    if (tokens.accessToken) accessClaims = jwtDecode<IdTokenClaims>(tokens.accessToken);
  } catch (err) {
    console.error('[AuthUtils] Failed to decode Access token', err);
  }

  if (!idClaims) return accessClaims || null;

  // Merge access token claims into ID token claims
  return {
    ...idClaims,
    realm_access: accessClaims?.realm_access || idClaims.realm_access,
    resource_access: accessClaims?.resource_access || idClaims.resource_access,
  };
}

export async function setTokens(tokens: TokenData): Promise<void> {
  // Validate tokens before storing
  if (!tokens.accessToken || !tokens.refreshToken || !tokens.idToken || !tokens.expiresIn) {
    console.error('[AuthUtils] Invalid token data received');
    throw new Error('Invalid token data');
  }

  console.info('[AuthUtils] Storing tokens:', {
    hasAccessToken: !!tokens.accessToken,
    hasRefreshToken: !!tokens.refreshToken,
    hasIdToken: !!tokens.idToken,
    expiresIn: tokens.expiresIn,
  });

  // Update in-memory cache
  accessToken = tokens.accessToken;
  idToken = tokens.idToken;
  refreshToken = tokens.refreshToken;
  expiresAt = Date.now() + tokens.expiresIn * 1000;

  // Persist token material server-side in Redis via session cookie.
  await persistSessionTokens(tokens);

  // Decode and log claims (for debugging, but don't store)
  const claims = decodeToken(tokens);
  if (claims) {
    console.info('[AuthUtils] Tokens stored:', {
      userId: claims.sub,
      email: claims.email,
      name: claims.name,
      realmRoles: claims.realm_access?.roles || [],
    });
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

export function getIdToken(): string | null {
  return idToken;
}

export function isTokenExpired(): boolean {
  if (!expiresAt) return true;
  return Date.now() >= expiresAt - TOKEN_REFRESH_BUFFER_MS;
}

export function getTokenExpiryTime(): number | null {
  return expiresAt;
}

export async function hydrateTokensFromSession(): Promise<boolean> {
  const sessionTokens = await loadSessionTokens();
  if (!sessionTokens) {
    accessToken = null;
    idToken = null;
    refreshToken = null;
    expiresAt = null;
    return false;
  }

  accessToken = sessionTokens.accessToken;
  idToken = sessionTokens.idToken;
  refreshToken = sessionTokens.refreshToken;
  expiresAt = Date.now() + sessionTokens.expiresIn * 1000;
  return true;
}

/**
 * Extract user data from hydrated JWT tokens in memory.
 * Decodes the ID token and access token to get current user information.
 */
export function getStoredUserData(): IdTokenClaims | null {
  // Get tokens from memory.
  const idToken = getIdToken();
  const accessToken = getAccessToken();

  // Need at least one token to decode user data
  if (!idToken && !accessToken) {
    return null;
  }

  // Use decodeToken which merges both tokens
  // decodeToken can handle partial token data (just ID token or just access token)
  const tokens: TokenData = {
    idToken: idToken || '',
    accessToken: accessToken || '',
    refreshToken: getRefreshToken() || '',
    expiresIn: 0, // Not needed for decoding, only for storage
  };

  return decodeToken(tokens);
}

export function getCurrentUser(): User | null {
  const userData = getStoredUserData();
  if (!userData) return null;

  const fullName =
    userData.name ||
    (userData.given_name && userData.family_name
      ? `${userData.given_name} ${userData.family_name}`.trim()
      : userData.given_name || userData.family_name || userData.preferred_username || 'User');

  return {
    id: userData.sub,
    email: userData.email,
    name: fullName,
    roles: getApplicationRoles(userData),
  };
}

export function getApplicationRoles(userData?: IdTokenClaims | null): string[] {
  if (!userData) return [];

  return userData.resource_access?.[keycloakConfig.clientId]?.roles || [];
}

export function getUserRoles(): string[] {
  return getCurrentUser()?.roles || [];
}

export function hasAnyRole(requiredRoles: string[]): boolean {
  const roles = getUserRoles();
  return requiredRoles.some((role) => roles.includes(role));
}

export function hasApplicationAccess(): boolean {
  return getUserRoles().length > 0;
}

export function clearTokens(): void {
  accessToken = null;
  idToken = null;
  refreshToken = null;
  expiresAt = null;

  // Clear auth session in backend (best effort) and local non-token keys.
  void clearSessionTokens();
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.ID_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.EXPIRES_AT);
  localStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT);
}

export function isUserAuthenticated(): boolean {
  return !!getRefreshToken() && !isTokenExpired();
}

export const hasValidSession = isUserAuthenticated;

export function hasAccessToken(): boolean {
  return !!getAccessToken();
}

export function requireAuth(): void {
  if (!isUserAuthenticated()) throw new Error('Authentication required');
}
