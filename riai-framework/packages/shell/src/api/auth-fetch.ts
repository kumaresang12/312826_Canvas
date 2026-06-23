import { redirectToSsoLogin, sessionGet, sessionSet, SSO_REDIRECT_GUARD_KEY } from '../auth/bff';

/**
 * Auth-aware fetch wrapper, ported from web/src/api/auth-fetch.ts (the real
 * RIAI shell) and adapted to the plugin shell:
 *   - Always sends cookies (credentials: 'include') — the BFF reads the session.
 *   - Strips any Authorization header (the BFF injects Bearer server-side).
 *   - On 401/403, redirects to the BFF SSO login (instead of an in-app login
 *     route), preserving the current location as `return_to`.
 *   - Skips the redirect for /v1/auth/me (so the initial session check can
 *     resolve to "not authenticated" without bouncing) and when the caller
 *     sets the `X-Skip-Sso-Redirect: 1` header.
 */

function isAuthMeRequest(input: RequestInfo | URL): boolean {
  const rawUrl =
    typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  try {
    const resolved = new URL(rawUrl, origin);
    return resolved.pathname.endsWith('/v1/auth/me') || resolved.pathname.endsWith('/auth/me');
  } catch {
    return rawUrl.includes('/v1/auth/me') || rawUrl.includes('/auth/me');
  }
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers ?? undefined);
  // BFF flow keeps tokens server-side. Ignore stale Bearer headers in legacy calls.
  headers.delete('Authorization');

  const skipSsoRedirect = headers.get('X-Skip-Sso-Redirect') === '1';
  headers.delete('X-Skip-Sso-Redirect');

  const response = await fetch(input, { ...init, credentials: 'include', headers });

  // 401/403 → session expired or invalid. Redirect to SSO login, except for
  // /v1/auth/me (lets the login state resolve) or when explicitly skipped.
  if (
    (response.status === 401 || response.status === 403) &&
    !skipSsoRedirect &&
    !isAuthMeRequest(input)
  ) {
    const alreadyRedirecting = sessionGet(SSO_REDIRECT_GUARD_KEY) === '1';
    if (!alreadyRedirecting) {
      sessionSet(SSO_REDIRECT_GUARD_KEY, '1');
      const returnTo =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}${window.location.hash}` || '/'
          : '/';
      console.warn('[authFetch] Auth failure — redirecting to SSO login.', {
        status: response.status,
        returnTo,
      });
      redirectToSsoLogin(returnTo);
    }
  }

  return response;
}
