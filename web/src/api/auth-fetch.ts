import { STORAGE_KEYS } from '../auth/authUtils';
import { getConfig } from '../config/runtime';
import { ROUTE_PATHS } from '../router/paths';
import { getRouteUrl } from '../utils/assets';

export const API_BASE_URL = getConfig('VITE_API_BASE_URL').replace(/\/$/, '');

const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';

function normalizeRouterPath(path: string): string {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const basename = baseUrl === '/' ? '' : baseUrl.replace(/\/$/, '');
  const normalizedPath = basename && path.startsWith(basename) ? path.slice(basename.length) || '/' : path;
  return normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`;
}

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
    const alreadyRedirecting = sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY) === '1';
    if (!alreadyRedirecting) {
      sessionStorage.setItem(SSO_REDIRECT_GUARD_KEY, '1');
      sessionStorage.setItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST, '1');
      const returnTo = normalizeRouterPath(
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      );
      localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, returnTo || ROUTE_PATHS.HOME);
      console.warn('[AuthFetch] Auth failure received. Redirecting to login.', {
        status: response.status,
        url: typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url,
        returnTo,
      });
      window.location.assign(getRouteUrl(ROUTE_PATHS.LOGIN));
    }
  }

  return response;
}
