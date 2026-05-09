import React, { createContext, useCallback, useEffect, useState } from 'react';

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

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>({
    status: 'loading',
    user: null,
    error: null,
  });

  // Sync user to notification store for X-User-ID header
  const setNotificationStoreUser = useNotificationStore((s) => s.setCurrentUser);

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
    const currentPath = window.location.pathname;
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
