import { clearAllStoredSessions } from '../utils/sessionStorage';
import { clearTokens } from './authUtils';
import { getConfig } from '../config/runtime';
import { useCanvasSessionStore } from '../stores/canvasSessionStore';

const LOGIN_REDIRECT_PATH = '/login';
const BFF_PATH_PATTERN = /^\/(v1|api)(\/|$)/;

let unauthorizedRedirectInFlight = false;
let fetchInterceptorInstalled = false;

function clearClientSessionState(): void {
  clearTokens();
  clearAllStoredSessions();

  try {
    useCanvasSessionStore.getState().clearSession();
    useCanvasSessionStore.persist?.clearStorage?.();
  } catch (error) {
    console.warn('[Auth] Failed to clear canvas session store after 401', error);
  }

  try {
    sessionStorage.clear();
  } catch (error) {
    console.warn('[Auth] Failed to clear sessionStorage after 401', error);
  }
}

function toUrl(input: RequestInfo | URL): URL | null {
  try {
    if (typeof input === 'string') {
      return new URL(input, window.location.origin);
    }
    if (input instanceof URL) {
      return input;
    }
    return new URL(input.url, window.location.origin);
  } catch {
    return null;
  }
}

function isBffRequest(input: RequestInfo | URL): boolean {
  const requestUrl = toUrl(input);
  if (!requestUrl) return false;

  const apiBaseUrl = getConfig('VITE_API_BASE_URL').trim();
  if (apiBaseUrl) {
    try {
      const apiBase = new URL(apiBaseUrl, window.location.origin);
      const apiBasePath = apiBase.pathname.replace(/\/$/, '');
      const matchesBase =
        requestUrl.origin === apiBase.origin &&
        (apiBasePath === '' || requestUrl.pathname === apiBasePath || requestUrl.pathname.startsWith(`${apiBasePath}/`));
      if (matchesBase) {
        return true;
      }
    } catch {
      // Fall through to same-origin path-based detection.
    }
  }

  return requestUrl.origin === window.location.origin && BFF_PATH_PATTERN.test(requestUrl.pathname);
}

export function redirectToLoginOnUnauthorized(reason?: string): void {
  if (unauthorizedRedirectInFlight) {
    return;
  }

  unauthorizedRedirectInFlight = true;
  console.warn('[Auth] Session invalidated by 401 response', reason ?? '');

  clearClientSessionState();

  if (window.location.pathname !== LOGIN_REDIRECT_PATH) {
    window.location.replace(LOGIN_REDIRECT_PATH);
  }
}

export function installBff401FetchInterceptor(): void {
  if (fetchInterceptorInstalled || typeof window === 'undefined') {
    return;
  }

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await originalFetch(input, init);

    if (response.status === 401 && isBffRequest(input)) {
      redirectToLoginOnUnauthorized('BFF returned 401');
    }

    return response;
  };

  fetchInterceptorInstalled = true;
}
