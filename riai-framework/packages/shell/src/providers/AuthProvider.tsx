import React, { useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthAdapter, AuthContextValue, AuthUser } from '@riai/canvas-contracts';
import { useOn } from '@riai/canvas-contracts';
import { AuthContext } from '../contexts/AuthContext';
import { AuthConfigContext } from '../contexts/AuthConfigContext';
import { LOGOUT_IN_PROGRESS_KEY } from '../auth/bff';
import { useIdleSessionManager } from '../auth/useIdleSessionManager';

interface AuthProviderProps {
  adapter: AuthAdapter | null;
  children: ReactNode;
}

/** Adapter capability: production adapters (BffCookieAdapter) expose login(). */
type LoginCapableAdapter = AuthAdapter & { login: (returnTo?: string) => void };
const hasLogin = (a: AuthAdapter): a is LoginCapableAdapter =>
  'login' in a && typeof (a as { login?: unknown }).login === 'function';

/**
 * Decide whether to bounce an unauthenticated user straight to SSO login.
 * Redirect only when: not authenticated, the adapter can log in, the host hasn't
 * opted out (autoLogin), and we're not mid-logout (avoids a logout→re-login loop).
 * Exported for testing.
 */
export function shouldRedirectToLogin(opts: {
  isAuthenticated: boolean;
  canLogin: boolean;
  autoLogin: boolean;
  loggingOut: boolean;
}): boolean {
  return !opts.isAuthenticated && opts.canLogin && opts.autoLogin && !opts.loggingOut;
}

/** Adapter capability: both built-in adapters expose getUser(). */
const getAdapterUser = (a: AuthAdapter): AuthUser | null =>
  'getUser' in a && typeof (a as { getUser?: () => AuthUser | null }).getUser === 'function'
    ? (a as { getUser: () => AuthUser | null }).getUser()
    : null;

export const AuthProvider: React.FC<AuthProviderProps> = ({ adapter, children }) => {
  const { autoLogin, onAuthenticated } = useContext(AuthConfigContext);
  const [value, setValue] = useState<AuthContextValue>({
    user: null,
    isAuthenticated: false,
    state: 'loading',
    logout: async () => {},
  });

  useEffect(() => {
    if (!adapter) return;

    let mounted = true;

    const init = async () => {
      await adapter.initialize();
      const isAuthenticated = await adapter.isLoggedIn();
      if (!mounted) return;

      const login = hasLogin(adapter)
        ? (returnTo?: string) => adapter.login(returnTo)
        : undefined;

      // Production gate: bounce unauthenticated users to SSO login — unless we just
      // logged out (avoids a logout → immediate re-login loop) or the host opted out
      // via autoLogin={false} (so it can show its own login landing). The offline dev
      // adapter has no login() and auto-authenticates, so it never hits this path.
      const loggingOut = sessionStorage.getItem(LOGOUT_IN_PROGRESS_KEY) === '1';
      if (loggingOut) sessionStorage.removeItem(LOGOUT_IN_PROGRESS_KEY);
      if (shouldRedirectToLogin({ isAuthenticated, canLogin: !!login, autoLogin, loggingOut })) {
        login?.();
        return; // redirecting away — keep state as 'loading'
      }

      const user: AuthUser | null = isAuthenticated
        ? getAdapterUser(adapter) ?? { email: 'unknown@riai.local', groups: [] }
        : null;

      if (isAuthenticated && user) {
        onAuthenticated?.(user);
      }

      setValue({
        user,
        isAuthenticated,
        state: 'loaded',
        logout: () => adapter.logout(),
        login,
      });
    };

    void init();
    return () => {
      mounted = false;
    };
  }, [adapter, autoLogin, onAuthenticated]);

  // End the session after a period of inactivity (only while authenticated).
  useIdleSessionManager({
    isAuthenticated: value.isAuthenticated,
    onTimeout: () => {
      void value.logout();
    },
  });

  // Plugins signal 401/403 via the typed event bus instead of raw CustomEvent strings.
  useOn('auth:required', () => { void adapter?.logout(); });

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
