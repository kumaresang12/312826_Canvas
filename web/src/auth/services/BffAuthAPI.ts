import { getConfig } from '../../config/runtime';

import type { User } from '../types';

interface AuthMeResponse {
  authenticated: boolean;
  user: User | null;
}

const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');

function buildUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export function redirectToSsoLogin(returnTo: string): void {
  window.location.assign(buildLoginUrl(returnTo));
}

export async function getCurrentSessionUser(): Promise<User | null> {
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
  return data.authenticated ? data.user : null;
}

export function buildLoginUrl(returnTo: string): string {
  return buildUrl(`/login?return_to=${encodeURIComponent(returnTo)}`);
}

export function buildLogoutUrl(returnTo = '/'): string {
  return buildUrl(`/logout?return_to=${encodeURIComponent(returnTo)}`);
}