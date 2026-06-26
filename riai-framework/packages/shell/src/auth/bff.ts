import { getConfig } from '../config/runtime';

/**
 * BFF auth helpers — pure URL builders + the SSO redirect. Ported from
 * web/src/auth/services/BffAuthAPI.ts (the real RIAI shell).
 *
 * Kept free of any authFetch import so api/auth-fetch.ts can depend on it
 * (for the 401/403 → SSO redirect) without a circular dependency. The
 * session-fetch logic (/v1/auth/me) lives in BffCookieAdapter.
 */

/** sessionStorage: the app origin captured for the BFF `frontend_origin` param */
const APP_ORIGIN_SESSION_KEY = 'canvas.app.origin';
/** sessionStorage guard so we only kick off one SSO redirect at a time */
export const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';
/** sessionStorage: marks a logout in progress (so init() doesn't re-login) */
export const LOGOUT_IN_PROGRESS_KEY = 'canvas.logout.in_progress';

// --- Non-DOM-safe helpers (so the adapter/auth-fetch work under SSR + tests) ---

/** sessionStorage access that no-ops when unavailable (SSR / test env). */
export const sessionGet = (key: string): string | null => {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
};
export const sessionSet = (key: string, value: string): void => {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
};
export const sessionRemove = (key: string): void => {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
};

/** Browser navigation that no-ops when there is no window (SSR / test env). */
export const navigateTo = (url: string): void => {
  if (typeof window !== 'undefined') window.location.assign(url);
};

/** BFF base URL (VITE_CANVAS_API_URL, falling back to legacy VITE_API_BASE_URL). */
export function getApiBaseUrl(): string {
  return (getConfig('VITE_CANVAS_API_URL') ?? '').replace(/\/$/, '');
}

/** Build an absolute BFF URL for a path (e.g. '/v1/auth/me'). */
export function buildApiUrl(path: string): string {
  return `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}

/** The app's own base URL (honours Vite BASE_URL), used as `frontend_origin`. */
export function getAppBaseUrl(): string {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  return new URL(normalizedBase, origin).toString().replace(/\/$/, '');
}

export function buildLoginUrl(returnTo: string, frontendOrigin?: string): string {
  const resolvedOrigin = frontendOrigin ?? sessionGet(APP_ORIGIN_SESSION_KEY) ?? getAppBaseUrl();
  return buildApiUrl(
    `/login?return_to=${encodeURIComponent(returnTo)}&frontend_origin=${encodeURIComponent(resolvedOrigin)}`,
  );
}

export function buildLogoutUrl(returnTo = '/'): string {
  return buildApiUrl(`/logout?return_to=${encodeURIComponent(returnTo)}`);
}

/** Redirect the browser to the BFF SSO login, preserving where to return to. */
export function redirectToSsoLogin(returnTo: string): void {
  const savedOrigin = sessionGet(APP_ORIGIN_SESSION_KEY);
  const appOrigin = savedOrigin ?? getAppBaseUrl();
  if (!savedOrigin) {
    sessionSet(APP_ORIGIN_SESSION_KEY, appOrigin);
  }
  navigateTo(buildLoginUrl(returnTo, appOrigin));
}
