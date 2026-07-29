import { redirectToLoginDueToAuthFailure } from '../auth/redirectToLoginDueToAuthFailure';
import { getConfig } from '../config/runtime';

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

/**
 * Inject X-Workspace-Id and X-Role-Id from the RBAC store into every
 * backend request so the CpRbacMiddleware can enforce OPA decisions.
 * Imported lazily to avoid a circular dependency at module init time.
 */
function injectRbacHeaders(headers: Headers): void {
  try {
    // Lazy import — store is only available after React has bootstrapped.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useRbacStore } = require('../stores/rbacStore') as typeof import('../stores/rbacStore');
    const state = useRbacStore.getState();
    if (state.selectedWorkspaceId && !headers.has('X-Workspace-Id')) {
      headers.set('X-Workspace-Id', state.selectedWorkspaceId);
    }
    if (state.userRoles.length > 0 && !headers.has('X-Role-Id')) {
      headers.set('X-Role-Id', state.userRoles[0].role_id);
    }
  } catch {
    // Store not ready yet — headers will be absent; middleware handles gracefully.
  }
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers ?? undefined);
  // BFF flow keeps tokens server-side. Ignore stale Bearer headers in legacy calls.
  headers.delete('Authorization');
  if (!headers.has('Accept-Language')) {
    headers.set('Accept-Language', 'en');
  }

  injectRbacHeaders(headers);

  const skipSsoRedirect = headers.get('X-Skip-Sso-Redirect') === '1';
  headers.delete('X-Skip-Sso-Redirect');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });

  // Handle auth failures — session expired or invalid.
  // - 401 always means unauthenticated → redirect to login.
  // - 403 only redirects when the BFF signals it is an SSO/session issue
  //   (header X-Auth-Error: session). Plain authorization 403s (RBAC deny,
  //   workspace permission) must NOT redirect — they are permission errors,
  //   not authentication errors.
  const isAuthFailure =
    (response.status === 401) ||
    (response.status === 403 && response.headers.get('X-Auth-Error') === 'session');

  if (isAuthFailure && !skipSsoRedirect && !isAuthMeRequest(input)) {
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
