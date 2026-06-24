import type { AuthAdapter, AuthUser } from '@riai/canvas-contracts';
import { authFetch } from '../../api/auth-fetch';
import {
  buildApiUrl,
  buildLogoutUrl,
  LOGOUT_IN_PROGRESS_KEY,
  navigateTo,
  redirectToSsoLogin,
  sessionRemove,
  sessionSet,
  SSO_REDIRECT_GUARD_KEY,
} from '../bff';

/**
 * Production auth adapter for the RIAI BFF cookie session model.
 *
 *   Browser → cookie → BFF middleware (validate session, inject Bearer) → upstream API
 *
 * The browser NEVER holds tokens. This adapter:
 *   - Validates the session via /v1/auth/me (BFF-protected), with a timeout.
 *   - Parses both the RIAI wrapped shape ({ authenticated, user }) and a flat
 *     user object, mapping roles → groups so route gating (requiredGroups) works
 *     even when the BFF only returns roles.
 *   - getToken() returns null — the BFF injects the Bearer header server-side.
 *   - login()/logout() redirect to the BFF SSO endpoints.
 *
 * initialize() only RESOLVES auth state; the decision to bounce an
 * unauthenticated user to SSO is made by AuthProvider (via login()), so deep
 * links and the loading state are preserved. (We intentionally do NOT port the
 * RIAI force-redirect to /home.)
 *
 * See docs/auth.md for the full BFF token model.
 */

interface AuthMeWireUser {
  id?: string;
  sub?: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  roles?: string[];
  groups?: string[];
  tenant?: string;
}

interface AuthMeResponse {
  authenticated?: boolean;
  user?: AuthMeWireUser | null;
}

const AUTH_ME_TIMEOUT_MS =
  typeof window !== 'undefined' && window.location.hostname === 'localhost' ? 2000 : 8000;

export class BffCookieAdapter implements AuthAdapter {
  private _user: AuthUser | null = null;
  private _isAuthenticated = false;
  /** Coalesce parallel initialize() calls (React StrictMode runs effects twice in dev). */
  private _initInFlight: Promise<void> | null = null;

  async initialize(): Promise<void> {
    if (this._initInFlight) {
      return this._initInFlight;
    }
    this._initInFlight = this.loadSession();
    try {
      await this._initInFlight;
    } finally {
      this._initInFlight = null;
    }
  }

  private async loadSession(): Promise<void> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AUTH_ME_TIMEOUT_MS);

    try {
      const res = await authFetch(buildApiUrl('/v1/auth/me'), {
        method: 'GET',
        signal: controller.signal,
      });

      if (!res.ok) {
        this.clear();
        return;
      }

      const data = (await res.json()) as AuthMeResponse & AuthMeWireUser;
      // Support the wrapped RIAI shape ({ authenticated, user }) and a flat user.
      const wire: AuthMeWireUser | null =
        data.user ?? (data.authenticated === undefined ? (data as AuthMeWireUser) : null);

      if (data.authenticated === false || !wire || !wire.email) {
        this.clear();
        return;
      }

      const id = (wire.id ?? wire.sub ?? '').trim();
      const roles = Array.isArray(wire.roles) ? wire.roles : [];
      // Route gating uses `groups`; fall back to roles when the BFF omits groups.
      const groups = Array.isArray(wire.groups) && wire.groups.length > 0 ? wire.groups : roles;

      this._user = {
        id: id || undefined,
        email: wire.email,
        name: wire.name ?? wire.preferred_username ?? wire.email,
        roles,
        groups,
        tenant: wire.tenant,
      };
      this._isAuthenticated = true;

      sessionRemove(SSO_REDIRECT_GUARD_KEY);
    } catch (err) {
      // AbortError (timeout) or network failure → treat as unauthenticated.
      this.clear();
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        console.warn('[BffCookieAdapter] /v1/auth/me failed:', err);
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async isLoggedIn(): Promise<boolean> {
    return this._isAuthenticated;
  }

  /**
   * Redirect to the BFF SSO login. Called by AuthProvider when an
   * unauthenticated user hits the app (production), preserving where to return.
   */
  login(returnTo?: string): void {
    const target = returnTo ?? (() => {
      if (typeof window === 'undefined') return '/';
      const { pathname, search, hash } = window.location;
      // Strip the app base path so return_to is relative to the app root.
      // The BFF reconstructs the full URL as: frontend_origin + return_to.
      // Without stripping, a base of /riai/canvas-web produces the double path
      // /riai/canvas-web/riai/canvas-web after the SSO redirect.
      const base = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
      const appRelative = base && pathname.startsWith(base)
        ? pathname.slice(base.length) || '/'
        : pathname;
      return `${appRelative}${search}${hash}`;
    })();
    redirectToSsoLogin(target || '/');
  }

  async logout(): Promise<void> {
    sessionSet(LOGOUT_IN_PROGRESS_KEY, '1');
    this.clear();
    // BFF logout is a browser redirect to /logout (handled server-side), not a fetch.
    navigateTo(buildLogoutUrl('/'));
  }

  /** Always null — the BFF injects the Bearer header server-side. */
  async getToken(): Promise<null> {
    return null;
  }

  /** Called by AuthProvider to populate AuthContextValue.user */
  getUser(): AuthUser | null {
    return this._user;
  }

  private clear(): void {
    this._isAuthenticated = false;
    this._user = null;
  }
}
