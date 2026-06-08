import type { AuthAdapter, AuthUser } from '@canvas/contracts';

/**
 * Production auth adapter for the RIAI BFF cookie session model.
 *
 * How it works:
 *   Browser → cookie → BFF middleware (validate session, inject Bearer) → upstream API
 *
 * The browser NEVER holds tokens. This adapter:
 *   - Validates the session by calling /v1/auth/me (BFF-protected endpoint)
 *   - Returns null from getToken() — the BFF handles Bearer injection server-side
 *   - All guest API calls use relative URLs; the cookie travels automatically
 *
 * See docs/auth.md for the full BFF token model.
 */
export class BffCookieAdapter implements AuthAdapter {
  private _user: AuthUser | null = null;
  private _isAuthenticated = false;

  async initialize(): Promise<void> {
    try {
      const res = await fetch('/v1/auth/me', { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as {
          email: string;
          name?: string;
          groups?: string[];
        };
        this._user = { email: data.email, name: data.name, groups: data.groups ?? [] };
        this._isAuthenticated = true;
      } else {
        // Not authenticated — redirect to login handled by the BFF
        this._isAuthenticated = false;
      }
    } catch {
      this._isAuthenticated = false;
    }
  }

  async isLoggedIn(): Promise<boolean> {
    return this._isAuthenticated;
  }

  async logout(): Promise<void> {
    try {
      await fetch('/v1/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      this._isAuthenticated = false;
      this._user = null;
    }
  }

  /**
   * Always returns null — the BFF injects the correct Bearer header server-side.
   * Client code must not attempt to build Authorization headers.
   */
  async getToken(): Promise<null> {
    return null;
  }

  /** Called by AuthProvider to populate AuthContextValue.user */
  getUser(): AuthUser | null {
    return this._user;
  }
}
