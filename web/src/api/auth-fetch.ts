import { buildLoginUrl } from '../auth/services/BffAuthAPI';
import { getConfig } from '../config/runtime';

export const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');

const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers ?? undefined);
  // BFF flow keeps tokens server-side. Ignore stale Bearer headers in legacy calls.
  headers.delete('Authorization');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (response.status === 401) {
    const alreadyRedirecting = sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY) === '1';
    if (!alreadyRedirecting) {
      sessionStorage.setItem(SSO_REDIRECT_GUARD_KEY, '1');
      const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      window.location.assign(buildLoginUrl(returnTo || '/home'));
    }
  }

  return response;
}
