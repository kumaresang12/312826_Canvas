import { getConfig } from '../../config/runtime';
import { authFetch } from '../../api/auth-fetch';
import { STORAGE_KEYS } from '../authUtils';

import type { User } from '../types';

interface AuthMeResponse {
  authenticated: boolean;
  user: User | null;
  access_token_expires_at?: string | null;
  refresh_token_expires_at?: string | null;
}

type AuthMeUserWire = Partial<User> & { sub?: string; preferred_username?: string };

const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');
const APP_ORIGIN_SESSION_KEY = 'canvas.app.origin';
const AUTH_ME_TIMEOUT_MS = window.location.hostname === 'localhost' ? 2000 : 8000;

// Mirrors the same guard in AuthProvider — bypasses all BFF session checks
// so local dev (no Canvas backend running) doesn't loop to /login.
const DEV_AUTH_BYPASS = import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS === 'true';

// Single-flight guard so a burst of 401s (e.g. several UMP calls failing at
// once) triggers exactly one SSO round-trip. Cleared in getCurrentSessionUser
// once a fresh session is confirmed. Shared by authFetch and the UMP client.
export const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';

function getAppBaseUrl(): string {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(normalizedBase, window.location.origin).toString().replace(/\/$/, '');
}

function buildUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export function redirectToSsoLogin(returnTo: string): void {
  const savedOrigin = sessionStorage.getItem(APP_ORIGIN_SESSION_KEY);
  const appOrigin = savedOrigin ?? getAppBaseUrl();
  if (!savedOrigin) {
    sessionStorage.setItem(APP_ORIGIN_SESSION_KEY, appOrigin);
  }
  window.location.assign(buildLoginUrl(returnTo, appOrigin));
}

/**
 * Single-flight SSO re-authentication trigger.
 *
 * Captures the current location as `return_to` (so the BFF callback lands the
 * user back where they were) and navigates into the SSO flow — but only once
 * per pending redirect, guarded by {@link SSO_REDIRECT_GUARD_KEY}. Safe to call
 * from many concurrent 401 handlers; subsequent calls no-op until the guard is
 * cleared on the next successful `/v1/auth/me`.
 *
 * Returns `true` if it initiated a redirect, `false` if one was already in
 * flight (callers can use this to decide whether to keep surfacing an error).
 */
export function triggerSsoReauth(returnTo?: string): boolean {
  if (DEV_AUTH_BYPASS) return false;
  if (sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY) === '1') {
    return false;
  }
  sessionStorage.setItem(SSO_REDIRECT_GUARD_KEY, '1');
  const target =
    returnTo ?? `${window.location.pathname}${window.location.search}${window.location.hash}`;
  redirectToSsoLogin(target || '/home');
  return true;
}

/**
 * Side-effect-free probe of the BFF session. Unlike getCurrentSessionUser this
 * does NOT redirect, navigate, or clear the redirect guard — it only answers
 * "is there a live server-side session right now?". Used by callers that must
 * decide whether a 401 is recoverable via re-login (no session) versus a real
 * authz/config failure (valid session) before triggering an SSO round-trip.
 *
 * `X-Skip-Sso-Redirect` keeps authFetch (if routed through it) from reacting.
 */
export async function hasValidBffSession(): Promise<boolean> {
  if (DEV_AUTH_BYPASS) return true;
  try {
    const res = await fetch(buildUrl('/v1/auth/me'), {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Skip-Sso-Redirect': '1' },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as AuthMeResponse;
    return Boolean(data?.authenticated);
  } catch {
    return false;
  }
}

export async function getCurrentSessionUser(): Promise<User | null> {
  const appOrigin = sessionStorage.getItem(APP_ORIGIN_SESSION_KEY) ?? getAppBaseUrl();
  if (!sessionStorage.getItem(APP_ORIGIN_SESSION_KEY)) {
    sessionStorage.setItem(APP_ORIGIN_SESSION_KEY, appOrigin);
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), AUTH_ME_TIMEOUT_MS);

  let response: Response;
  try {
    // Use authFetch to ensure 401 responses redirect to login automatically
    response = await authFetch(buildUrl('/v1/auth/me'), {
      method: 'GET',
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return null;
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error('Failed to load authenticated session');
  }

  const data = (await response.json()) as AuthMeResponse;
  if (!data.authenticated || !data.user) {
    return null;
  }

  const wireUser = data.user as AuthMeUserWire;
  const resolvedId = (wireUser.id ?? wireUser.sub ?? '').trim();
  if (!resolvedId) {
    return null;
  }

  sessionStorage.removeItem(SSO_REDIRECT_GUARD_KEY);

  if (data.access_token_expires_at) {
    sessionStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN_EXPIRES_AT, data.access_token_expires_at);
  }
  if (data.refresh_token_expires_at) {
    sessionStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN_EXPIRES_AT, data.refresh_token_expires_at);
  }

  return {
    id: resolvedId,
    email: wireUser.email ?? '',
    name: wireUser.name ?? wireUser.preferred_username ?? wireUser.email ?? 'User',
    roles: Array.isArray(wireUser.roles) ? wireUser.roles : [],
    groups: Array.isArray(wireUser.groups) ? wireUser.groups : [],
    tenant: wireUser.tenant,
  };
}

/**
 * Create or update the authenticated user in backend user store.
 * Uses the active cookie-backed session (and bearer token when available).
 */
export async function createOrUpdateCurrentUser(): Promise<void> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Skip-Sso-Redirect': '1',
  };

  const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  if (token && token.trim().length > 0) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }

  const response = await authFetch(buildUrl('/v1/users'), {
    method: 'POST',
    headers,
  });

  if (!response.ok) {
    throw new Error(`POST /v1/users failed with status ${response.status}`);
  }
}

export function buildLoginUrl(returnTo: string, frontendOrigin?: string): string {
  const resolvedOrigin = frontendOrigin ?? sessionStorage.getItem(APP_ORIGIN_SESSION_KEY) ?? getAppBaseUrl();
  return buildUrl(`/login?return_to=${encodeURIComponent(returnTo)}&frontend_origin=${encodeURIComponent(resolvedOrigin)}`);
}

export function buildLogoutUrl(returnTo = '/'): string {
  return buildUrl(`/logout?return_to=${encodeURIComponent(returnTo)}`);
}

/**
 * Refresh server-side BFF session tokens and return updated expiry metadata.
 */
export async function refreshBffSession(): Promise<AuthMeResponse | null> {
  try {
    const response = await authFetch(buildUrl('/v1/auth/refresh'), {
      method: 'POST',
      headers: { 'X-Skip-Sso-Redirect': '1' },
    });

    if (response.status === 401 || !response.ok) {
      return null;
    }

    const data = (await response.json()) as AuthMeResponse;
    if (data.access_token_expires_at) {
      sessionStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN_EXPIRES_AT, data.access_token_expires_at);
    }
    if (data.refresh_token_expires_at) {
      sessionStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN_EXPIRES_AT, data.refresh_token_expires_at);
    }
    return data;
  } catch {
    return null;
  }
}