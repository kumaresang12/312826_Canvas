import { getConfig } from '../../config/runtime';

import type { User } from '../types';

interface AuthMeResponse {
  authenticated: boolean;
  user: User | null;
}

type AuthMeUserWire = Partial<User> & { sub?: string; preferred_username?: string };

const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');
const APP_ORIGIN_SESSION_KEY = 'canvas.app.origin';

function buildUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export function redirectToSsoLogin(returnTo: string): void {
  const savedOrigin = sessionStorage.getItem(APP_ORIGIN_SESSION_KEY);
  const appOrigin = savedOrigin ?? window.location.origin;
  if (!savedOrigin) {
    sessionStorage.setItem(APP_ORIGIN_SESSION_KEY, appOrigin);
  }
  window.location.assign(buildLoginUrl(returnTo, appOrigin));
}

export async function getCurrentSessionUser(): Promise<User | null> {
  const appOrigin = sessionStorage.getItem(APP_ORIGIN_SESSION_KEY) ?? window.location.origin;
  if (!sessionStorage.getItem(APP_ORIGIN_SESSION_KEY)) {
    sessionStorage.setItem(APP_ORIGIN_SESSION_KEY, appOrigin);
  }

  const response = await fetch(buildUrl('/v1/auth/me'), {
    method: 'GET',
    credentials: 'include',
  });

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

  if (window.location.origin !== appOrigin || window.location.pathname !== '/home') {
    window.location.assign(`${appOrigin}/home`);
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
  const resolvedOrigin = frontendOrigin ?? sessionStorage.getItem(APP_ORIGIN_SESSION_KEY) ?? window.location.origin;
  return buildUrl(`/login?return_to=${encodeURIComponent(returnTo)}&frontend_origin=${encodeURIComponent(resolvedOrigin)}`);
}

export function buildLogoutUrl(returnTo = '/'): string {
  return buildUrl(`/logout?return_to=${encodeURIComponent(returnTo)}`);
}