/**
 * Global HTTP Interceptor for 401 Unauthorized handling.
 *
 * Wraps the native `fetch` to automatically redirect to the login page
 * when any API request receives a 401 response.
 */

import { clearTokens } from '../auth/authUtils';
import { ROUTE_PATHS } from '../router/routes';

/** Flag to prevent multiple simultaneous redirects */
let isRedirecting = false;

/**
 * Redirect to login page on 401 unauthorized response.
 * Clears all auth tokens and stored session data before redirecting.
 */
export function redirectToLogin(): void {
  if (isRedirecting) return;
  isRedirecting = true;

  console.warn('[httpInterceptor] 401 Unauthorized - redirecting to login');

  // Clear all authentication tokens
  clearTokens();

  // Clear any session-related stores (zustand persisted stores)
  try {
    // Clear canvas session store
    localStorage.removeItem('canvas-session-store');
    // Clear any other session-related storage
    sessionStorage.clear();
  } catch (e) {
    console.error('[httpInterceptor] Error clearing session storage:', e);
  }

  // Redirect to login page
  // Use window.location.href for a full page reload to reset all state
  window.location.href = ROUTE_PATHS.LOGIN;
}

/**
 * Check if a URL should be intercepted for 401 handling.
 * Skip interception for auth-related endpoints to avoid redirect loops.
 */
function shouldIntercept(url: string): boolean {
  const authPaths = [
    '/auth/callback',
    '/auth/logout',
    '/auth/token',
    '/realms/',
    '/protocol/openid-connect',
  ];

  return !authPaths.some((path) => url.includes(path));
}

/**
 * Install the global fetch interceptor for 401 handling.
 * Should be called once at application startup (in main.tsx).
 * Automatically redirects to login when any API returns 401 Unauthorized.
 */
export function installGlobal401Handler(): void {
  const originalFetch = window.fetch;

  window.fetch = async function (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    const response = await originalFetch.call(window, input, init);

    // Extract URL for checking
    const url = typeof input === 'string' 
      ? input 
      : input instanceof URL 
        ? input.href 
        : input.url;

    // Handle 401 responses for API calls
    if (response.status === 401 && shouldIntercept(url)) {
      redirectToLogin();
    }

    return response;
  };

  console.info('[httpInterceptor] Global 401 handler installed');
}

/**
 * Reset the redirect flag (useful for testing or re-authentication scenarios).
 */
export function resetRedirectFlag(): void {
  isRedirecting = false;
}
