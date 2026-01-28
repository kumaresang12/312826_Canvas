import { jwtDecode } from 'jwt-decode';

import type { User, TokenData, IdTokenClaims } from './types';

// In-memory cache
let accessToken: string | null = null;
let idToken: string | null = null;
let expiresAt: number | null = null;

// Token refresh buffer: refresh tokens 60 seconds before expiry
export const TOKEN_REFRESH_BUFFER_MS = 60_000;

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'access_token',
  ID_TOKEN: 'id_token',
  REFRESH_TOKEN: 'refresh_token',
  EXPIRES_AT: 'expires_at',
  USER_DATA: 'user_data',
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

export function setTokens(tokens: TokenData): void {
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
  expiresAt = Date.now() + tokens.expiresIn * 1000;

  // Persist to localStorage
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken);
  localStorage.setItem(STORAGE_KEYS.ID_TOKEN, tokens.idToken);
  localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken);
  localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, expiresAt.toString());

  // Decode and merge claims
  const claims = decodeToken(tokens);
  if (claims) {
    localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(claims));
    console.info('[AuthUtils] User data stored:', {
      userId: claims.sub,
      email: claims.email,
      name: claims.name,
      realmRoles: claims.realm_access?.roles || [],
    });
  }
}

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
  const stored = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  if (stored) accessToken = stored;
  return accessToken;
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
}

export function getIdToken(): string | null {
  if (idToken) return idToken;
  const stored = localStorage.getItem(STORAGE_KEYS.ID_TOKEN);
  if (stored) idToken = stored;
  return idToken;
}

export function isTokenExpired(): boolean {
  if (!expiresAt) {
    const stored = localStorage.getItem(STORAGE_KEYS.EXPIRES_AT);
    if (!stored) return true;
    expiresAt = parseInt(stored, 10);
  }
  return Date.now() >= expiresAt - TOKEN_REFRESH_BUFFER_MS;
}

export function getTokenExpiryTime(): number | null {
  if (expiresAt) return expiresAt;
  const stored = localStorage.getItem(STORAGE_KEYS.EXPIRES_AT);
  return stored ? parseInt(stored, 10) : null;
}

export function getStoredUserData(): IdTokenClaims | null {
  const data = localStorage.getItem(STORAGE_KEYS.USER_DATA);
  if (!data) return null;
  try {
    return JSON.parse(data) as IdTokenClaims;
  } catch {
    return null;
  }
}

export function getCurrentUser(): User | null {
  const userData = getStoredUserData();
  if (!userData) return null;
  return {
    id: userData.sub,
    email: userData.email,
    name: userData.name,
    roles: userData.realm_access?.roles || [],
  };
}

export function getUserRoles(): string[] {
  return getCurrentUser()?.roles || [];
}

export function hasAnyRole(requiredRoles: string[]): boolean {
  const roles = getUserRoles();
  return requiredRoles.some((role) => roles.includes(role));
}

export function clearTokens(): void {
  accessToken = null;
  idToken = null;
  expiresAt = null;

  // Clear all auth-related storage (includes tokens, PKCE, and redirect path)
  Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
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
