import { triggerSsoReauth } from '../auth/services/BffAuthAPI';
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

  if (response.status === 401 && !skipSsoRedirect && isAuthMeRequest(input)) {
    // Guarding + return_to capture now live in triggerSsoReauth so the UMP
    // client shares exactly the same single-flight re-auth behaviour.
    triggerSsoReauth();
  }

  return response;
}
