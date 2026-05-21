import { getConfig } from '../../config/runtime';
import { authFetch } from '../../api/auth-fetch';

import type { User } from '../types';

interface AuthMeResponse {
  authenticated: boolean;
  user: User | null;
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

function getAppHomeUrl(): string {
  return `${getAppBaseUrl()}/home`;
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

  if (window.location.href !== getAppHomeUrl()) {
    window.location.assign(getAppHomeUrl());
  }

  return {
    id: resolvedId,
    email: wireUser.email ?? '',
    name: wireUser.name ?? wireUser.preferred_username ?? wireUser.email ?? 'User',
    roles: Array.isArray(wireUser.roles) ? wireUser.roles : [],
    tenant: wireUser.tenant,
  };
}

export function buildLoginUrl(returnTo: string, frontendOrigin?: string): string {
  const resolvedOrigin = frontendOrigin ?? sessionStorage.getItem(APP_ORIGIN_SESSION_KEY) ?? getAppBaseUrl();
  return buildUrl(`/login?return_to=${encodeURIComponent(returnTo)}&frontend_origin=${encodeURIComponent(resolvedOrigin)}`);
}

export function buildLogoutUrl(returnTo = '/'): string {
  return buildUrl(`/logout?return_to=${encodeURIComponent(returnTo)}`);
}