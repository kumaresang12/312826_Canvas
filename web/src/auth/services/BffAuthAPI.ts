import { getConfig } from '../../config/runtime';

import type { User } from '../types';

interface AuthMeResponse {
  authenticated: boolean;
  user: User | null;
}

type AuthMeUserWire = Partial<User> & { sub?: string; preferred_username?: string };

const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');

function buildUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export function redirectToSsoLogin(returnTo: string): void {
  window.location.assign(buildLoginUrl(returnTo));
}

export async function getCurrentSessionUser(): Promise<User | null> {
  const frontendBase = window.location.origin;
  const response = await fetch(
    buildUrl(`/v1/auth/me?frontend_base=${encodeURIComponent(frontendBase)}`),
    {
    method: 'GET',
    credentials: 'include',
    },
  );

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

  return {
    id: resolvedId,
    email: wireUser.email ?? '',
    name: wireUser.name ?? wireUser.preferred_username ?? wireUser.email ?? 'User',
    roles: Array.isArray(wireUser.roles) ? wireUser.roles : [],
    tenant: wireUser.tenant,
  };
}

export function buildLoginUrl(returnTo: string): string {
  const frontendBase = window.location.origin;
  return buildUrl(
    `/login?return_to=${encodeURIComponent(returnTo)}&frontend_base=${encodeURIComponent(frontendBase)}`,
  );
}

export function buildLogoutUrl(returnTo = '/'): string {
  return buildUrl(`/logout?return_to=${encodeURIComponent(returnTo)}`);
}