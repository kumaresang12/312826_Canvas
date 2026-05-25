import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';

import { ROUTE_PATHS } from '../../router/routes';
import { STORAGE_KEYS } from '../authUtils';
import { buildLogoutUrl, getCurrentSessionUser, redirectToSsoLogin } from '../services/BffAuthAPI';
import { useNotificationStore } from '../../stores/notificationStore';
import type { AuthState, User } from '../types';
import AuthSkeletonScreen from '../components/AuthSkeletonScreen';

export interface AuthContextValue extends AuthState {
  login: () => void;
  logout: () => void;
  refreshSession: () => Promise<void>;
  isAuthenticated: boolean;
  userInfo: User | null;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface AuthProviderProps {
  children: React.ReactNode;
}

// Dev bypass: set VITE_AUTH_BYPASS=true in .env.local to skip Keycloak (local testing only)
const DEV_AUTH_BYPASS =
  import.meta.env.DEV && import.meta.env.VITE_AUTH_BYPASS === 'true';

const DEV_USER = {
  id: 'dev-user',
  email: 'dev@local.test',
  name: 'Dev User',
  preferred_username: 'dev-user',
  roles: ['user', 'admin', 'briefing:create'],
  groups: ['312826-RIAI-ump-N-marketeer'],
};

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>(
    DEV_AUTH_BYPASS
      ? { status: 'authenticated', user: DEV_USER, error: null }
      : { status: 'loading', user: null, error: null },
  );
  const didInitializeRef = useRef(false);

  // Sync user to notification store for X-User-ID header
  const setNotificationStoreUser = useNotificationStore((s) => s.setCurrentUser);

  /**
   * Initialize auth on app load
   * - Reads a cookie-backed session from the BFF.
   * - The browser never sees access or refresh tokens.
   */
  useEffect(() => {
    if (DEV_AUTH_BYPASS) return; // skip BFF call in dev bypass mode
    // React StrictMode invokes effects twice in development.
    // Guard to avoid duplicate /v1/auth/me calls and long initial loading.
    if (didInitializeRef.current) return;
    didInitializeRef.current = true;
    void initializeAuth();
  }, []);

  const initializeAuth = async () => {
    try {
      const user = await getCurrentSessionUser();
      if (!user) {
        sessionStorage.removeItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS);
        setAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        setNotificationStoreUser(null);
        return;
      }

      setAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
      setNotificationStoreUser(user);
      sessionStorage.removeItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS);
    } catch (error) {
      console.error('[Auth] Initialization failed:', error);
      sessionStorage.removeItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS);
      setAuthState({
        status: 'unauthenticated',
        user: null,
        error: 'Session initialization failed',
      });
      setNotificationStoreUser(null);
    }
  };

  /**
   * Explicit login
   */
  const login = useCallback(() => {
    if (DEV_AUTH_BYPASS) return; // no-op in dev bypass mode
    // Strip the Vite base path from window.location.pathname so the returnTo value
    // is router-relative (e.g. "/" not "/riai/canvas-web/"). Without this, the
    // backend appends it to frontend_origin (which already includes the base path)
    // and produces a doubled path like "/riai/canvas-web/riai/canvas-web/".
    const baseUrl = import.meta.env.BASE_URL || '/';
    const basename = baseUrl === '/' ? '' : baseUrl.replace(/\/$/, '');
    const fullPath = window.location.pathname;
    const currentPath =
      basename && fullPath.startsWith(basename) ? fullPath.slice(basename.length) || '/' : fullPath;
    const savedPath = localStorage.getItem(STORAGE_KEYS.AUTH_REDIRECT);
    const returnTo =
      savedPath && savedPath !== ROUTE_PATHS.LOGIN
        ? savedPath
        : currentPath !== ROUTE_PATHS.LOGIN
          ? currentPath
          : ROUTE_PATHS.HOME;

    redirectToSsoLogin(returnTo);
  }, []);

  /**
   * Re-read the authenticated user from the backend session.
   */
  const refreshSession = useCallback(async () => {
    try {
      const user = await getCurrentSessionUser();
      if (!user) {
        throw new Error('Session expired');
      }

      setAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
      setNotificationStoreUser(user);
    } catch (error) {
      console.error('[Auth] Refresh failed:', error);
      setAuthState({
        status: 'unauthenticated',
        user: null,
        error: 'Session expired',
      });
      setNotificationStoreUser(null);
    }
  }, [setNotificationStoreUser]);

  /**
   * Logout
   */
  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT);
    sessionStorage.setItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS, '1');
    setNotificationStoreUser(null);
    // Navigate immediately to backend logout endpoint to clear server session/cookie.
    window.location.assign(buildLogoutUrl(ROUTE_PATHS.LOGIN));
  }, [setNotificationStoreUser]);

  const isAuthenticated = authState.status === 'authenticated';

  return (
    <AuthContext.Provider
      value={{
        ...authState,
        login,
        logout,
        refreshSession,
        isAuthenticated,
        userInfo: authState.user,
      }}
    >
      {authState.status === 'loading' ? <AuthSkeletonScreen /> : children}
    </AuthContext.Provider>
  );
};
