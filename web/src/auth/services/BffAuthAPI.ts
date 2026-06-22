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

  sessionStorage.removeItem('sso_redirect_in_progress');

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