import { redirectToLoginDueToAuthFailure } from '../auth/redirectToLoginDueToAuthFailure';
import { getConfig } from '../config/runtime';
import { getSelectedWorkspaceId, getSelectedWorkspaceRoleId, initializeWorkspaceAccess } from '../workspace/workspaceAccess';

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
  if (!headers.has('Accept-Language')) {
    headers.set('Accept-Language', 'en');
  }

  if (!isAuthMeRequest(input)) {
    try {
      await initializeWorkspaceAccess();
    } catch {
      // Let the backend enforce authorization if workspace state is not ready.
    }
    const workspaceId = getSelectedWorkspaceId();
    if (workspaceId && !headers.has('X-Canvas-Workspace-Id')) {
      headers.set('X-Canvas-Workspace-Id', workspaceId);
    }
    const roleId = getSelectedWorkspaceRoleId();
    if (roleId && !headers.has('X-Canvas-Role-Id')) {
      headers.set('X-Canvas-Role-Id', roleId);
    }
  }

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
