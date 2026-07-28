import { redirectToLoginDueToAuthFailure } from '../auth/redirectToLoginDueToAuthFailure';
import { getConfig } from '../config/runtime';
import { applyLocaleHeaders } from '../i18n/requestLocale';

export const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');

function isAuthMeRequest(input: RequestInfo | URL): boolean {
  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  try {
    const resolved = new URL(rawUrl, window.location.origin);
    return resolved.pathname.endsWith('/v1/auth/me') || resolved.pathname.endsWith('/auth/me');
  } catch {
    return rawUrl.includes('/v1/auth/me') || rawUrl.includes('/auth/me');
  }
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers ?? undefined);
  // BFF flow keeps tokens server-side. Ignore stale Bearer headers in legacy calls.
  headers.delete('Authorization');
  // Always override browser/default headers with the current header-picker locale.
  applyLocaleHeaders(headers);

  const skipSsoRedirect = headers.get('X-Skip-Sso-Redirect') === '1';
  headers.delete('X-Skip-Sso-Redirect');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });

  // Handle 401/403 auth failures - session expired or invalid.
  // Do not auto-redirect for /v1/auth/me so login page can render normally.
  if ((response.status === 401 || response.status === 403) && !skipSsoRedirect && !isAuthMeRequest(input)) {
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    console.warn('[AuthFetch] Auth failure received. Redirecting to login.', {
      status: response.status,
      url: typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url,
      returnTo,
    });
    redirectToLoginDueToAuthFailure(returnTo);
  }

  return response;
}
