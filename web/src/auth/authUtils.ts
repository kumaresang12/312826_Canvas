import { jwtDecode } from 'jwt-decode';

import { keycloakConfig } from './config/keycloak.config';

import type { IdTokenClaims, TokenData, User } from './types';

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
  PKCE_VERIFIER: 'pkce_code_verifier',
  PKCE_STATE: 'pkce_state',
  PKCE_TIMESTAMP: 'pkce_timestamp',
  AUTH_REDIRECT: 'auth_redirect_path',
  LOGOUT_IN_PROGRESS: 'auth_logout_in_progress',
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

  // Persist to localStorage (tokens only, no user data)
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken);
  localStorage.setItem(STORAGE_KEYS.ID_TOKEN, tokens.idToken);
  localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken);
  localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, expiresAt.toString());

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
  // Check localStorage first to ensure we have the latest value
  const stored = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  if (stored) {
    accessToken = stored;
    return accessToken;
  }
  // If not in localStorage, clear in-memory cache
  accessToken = null;
  return null;
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
}

export function getIdToken(): string | null {
  // Check localStorage first to ensure we have the latest value
  const stored = localStorage.getItem(STORAGE_KEYS.ID_TOKEN);
  if (stored) {
    idToken = stored;
    return idToken;
  }
  // If not in localStorage, clear in-memory cache
  idToken = null;
  return null;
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

/**
 * Extract user data from JWT tokens instead of localStorage
 * Decodes the ID token and access token to get current user information
 * This ensures user data is always fresh from the token and not stale from localStorage
 */
export function getStoredUserData(): IdTokenClaims | null {
  // Get tokens from memory or localStorage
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
    groups: getApplicationGroups(userData),
  };
}

export function getApplicationRoles(userData?: IdTokenClaims | null): string[] {
  if (!userData) return [];

  return userData.resource_access?.[keycloakConfig.clientId]?.roles || [];
}

/**
 * Extract Keycloak group memberships from the token, stripping the leading
 * slash that the group-membership mapper emits by default.
 *
 * Example: claim `["/312826-RIAI-ump-N-marketeer", "/dev"]` → `["312826-RIAI-ump-N-marketeer", "dev"]`.
 *
 * RIAI-4147: coarse-grained gate. Fine-grained, dynamic group/role mapping is a follow-up.
 */
export function getApplicationGroups(userData?: IdTokenClaims | null): string[] {
  if (!userData?.groups) return [];

  return userData.groups.map((g) => g.replace(/^\//, ''));
}

export function getUserRoles(): string[] {
  return getCurrentUser()?.roles || [];
}

export function getUserGroups(): string[] {
  return getCurrentUser()?.groups || [];
}

export function hasAnyRole(requiredRoles: string[]): boolean {
  const roles = getUserRoles();
  return requiredRoles.some((role) => roles.includes(role));
}

export function hasAnyGroup(requiredGroups: string[]): boolean {
  const groups = getUserGroups();
  return requiredGroups.some((g) => groups.includes(g));
}

/**
 * Keycloak groups that grant access to UMP brief-authoring screens.
 * Mirrors the backend gate in briefing/auth.py.
 *
 *   312826-RIAI-ump-N-marketeer       — regular brief authors
 *   312826-RIAI-ump-N-platform_admin  — platform admins (full access)
 *
 * Use as `<ProtectedRoute requiredGroups={UMP_ACCESS_GROUPS}>` on every
 * UMP route.  Fine-grained role checks (e.g. approve-only for managers)
 * are a follow-up; roles stay reserved for that.
 */
export const UMP_ACCESS_GROUPS = [
  '312826-RIAI-ump-N-marketeer',
  '312826-RIAI-ump-N-platform_admin',
] as const;

export function hasApplicationAccess(): boolean {
  return getUserRoles().length > 0;
}

export function clearTokens(): void {
  accessToken = null;
  idToken = null;
  expiresAt = null;

  // Clear all auth-related storage (includes tokens, PKCE, and redirect path)
  Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));

  // Clean up legacy user_data if it exists (from previous implementation)
  localStorage.removeItem('user_data');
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
