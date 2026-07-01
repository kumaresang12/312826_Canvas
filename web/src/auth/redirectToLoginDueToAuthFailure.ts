import { ROUTE_PATHS } from '../router/paths';
import { clearCanvasTabPersistence } from '../stores/canvasSessionStore';
import { getRouteUrl } from '../utils/assets';

import { STORAGE_KEYS } from './authUtils';

/** Prevents duplicate full-page redirects when several API calls fail at once. */
export const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';

function normalizeRouterPath(path: string): string {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const basename = baseUrl === '/' ? '' : baseUrl.replace(/\/$/, '');
  const normalizedPath =
    basename && path.startsWith(basename) ? path.slice(basename.length) || '/' : path;
  return normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`;
}

/**
 * Auth session is invalid — clear playground tab persistence and redirect to login.
 * Called from auth-fetch / SSE when the BFF returns 401/403 (idle expiry, revoked cookie, etc.).
 */
export function redirectToLoginDueToAuthFailure(returnTo?: string): void {
  const alreadyRedirecting =
    sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY) === '1';
  if (alreadyRedirecting) return;

  clearCanvasTabPersistence();

  sessionStorage.setItem(SSO_REDIRECT_GUARD_KEY, '1');
  sessionStorage.setItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST, '1');

  const resolvedReturnTo = normalizeRouterPath(
    returnTo ??
      `${window.location.pathname}${window.location.search}${window.location.hash}`,
  );
  localStorage.setItem(
    STORAGE_KEYS.AUTH_REDIRECT,
    resolvedReturnTo || ROUTE_PATHS.HOME,
  );

  window.location.assign(getRouteUrl(ROUTE_PATHS.LOGIN));
}

/**
 * Idempotent backup on the login landing — clears tabs if redirect clear was missed.
 * Returns true when the session-expired flag was present (caller may show a toast).
 */
export function clearPlaygroundTabsIfSessionExpired(): boolean {
  const expired = sessionStorage.getItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST) === '1';
  if (expired) {
    clearCanvasTabPersistence();
  }
  return expired;
}
