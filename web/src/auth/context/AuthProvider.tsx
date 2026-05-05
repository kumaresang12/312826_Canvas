import React, { createContext, useCallback, useEffect, useState } from 'react';

import { ROUTE_PATHS } from '../../router/routes';
import { STORAGE_KEYS } from '../authUtils';
import { buildLoginUrl, buildLogoutUrl, getCurrentSessionUser } from '../services/BffAuthAPI';
import type { AuthState, User } from '../types';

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

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>({
    status: 'loading',
    user: null,
    error: null,
  });

  /**
   * Initialize auth on app load
   * - Reads a cookie-backed session from the BFF.
   * - The browser never sees access or refresh tokens.
   */
  useEffect(() => {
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
        return;
      }

      setAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
      sessionStorage.removeItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS);
    } catch (error) {
      console.error('[Auth] Initialization failed:', error);
      sessionStorage.removeItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS);
      setAuthState({
        status: 'unauthenticated',
        user: null,
        error: 'Session initialization failed',
      });
    }
  };

  /**
   * Explicit login
   */
  const login = useCallback(() => {
    const currentPath = window.location.pathname;
    const savedPath = localStorage.getItem(STORAGE_KEYS.AUTH_REDIRECT);
    const returnTo =
      savedPath && savedPath !== ROUTE_PATHS.LOGIN
        ? savedPath
        : currentPath !== ROUTE_PATHS.LOGIN
          ? currentPath
          : ROUTE_PATHS.HOME;

    window.location.href = buildLoginUrl(returnTo);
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
    } catch (error) {
      console.error('[Auth] Refresh failed:', error);
      setAuthState({
        status: 'unauthenticated',
        user: null,
        error: 'Session expired',
      });
    }
  }, []);

  /**
   * Logout
   */
  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.AUTH_REDIRECT);
    sessionStorage.setItem(STORAGE_KEYS.LOGOUT_IN_PROGRESS, '1');
    // Navigate immediately to backend logout endpoint to clear server session/cookie.
    window.location.assign(buildLogoutUrl(ROUTE_PATHS.LOGIN));
  }, []);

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
      {children}
    </AuthContext.Provider>
  );
};
