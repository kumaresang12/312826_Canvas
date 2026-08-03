/**
 * Stub — wire up to the construct-ui auth/router implementation.
 * Original: web/src/auth/redirectToLoginDueToAuthFailure.ts
 */

/** Prevents duplicate full-page redirects when several API calls fail at once. */
export const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';

/**
 * Auth session is invalid — redirect to login.
 * TODO: implement using construct-ui's auth/router infrastructure.
 */
export function redirectToLoginDueToAuthFailure(returnTo?: string): void {
  const alreadyRedirecting = sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY) === '1';
  if (alreadyRedirecting) return;

  sessionStorage.setItem(SSO_REDIRECT_GUARD_KEY, '1');

  const target = returnTo ?? `${window.location.pathname}${window.location.search}${window.location.hash}`;
  localStorage.setItem('auth_redirect', target);

  window.location.assign('/login');
}
