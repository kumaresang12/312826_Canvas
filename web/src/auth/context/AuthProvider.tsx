import React, { createContext, useState, useEffect, useCallback } from 'react';

import { ROUTE_PATHS } from '../../router/routes';
import {
  setTokens,
  getRefreshToken,
  getIdToken,
  clearTokens,
  isTokenExpired,
  decodeToken,
  getStoredUserData,
  STORAGE_KEYS,
} from '../authUtils';
import { buildAuthorizationUrl, buildLogoutUrl, refreshAccessToken } from '../services/KeycloakAPI';
import type { AuthState, User } from '../types';
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  storePKCEParams,
} from '../utils/pkce';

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
   * - ONLY restores existing valid session
   * - DOES NOT refresh tokens
   */
  useEffect(() => {
    initializeAuth();
  }, []);

  const initializeAuth = () => {
    try {
      console.info('[Auth] Initializing (passive)...');

      const refreshToken = getRefreshToken();
      const userData = getStoredUserData();

      // No session at all
      if (!refreshToken || !userData) {
        setAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        return;
      }

      // Token expired → user must re-login
      if (isTokenExpired()) {
        console.info('[Auth] Token expired on load – no auto refresh');
        clearTokens();
        setAuthState({
          status: 'unauthenticated',
          user: null,
          error: null,
        });
        return;
      }

      // Restore user
      const user: User = {
        id: userData.sub,
        email: userData.email,
        name: userData.name,
        roles: userData.realm_access?.roles || [],
      };

      setAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
    } catch (error) {
      console.error('[Auth] Initialization failed:', error);
      clearTokens();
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
  const login = useCallback(async () => {
    try {
      const codeVerifier = generateCodeVerifier();
      const codeChallenge = await generateCodeChallenge(codeVerifier);
      const state = generateState();

      storePKCEParams(codeVerifier, state);

      const currentPath = window.location.pathname;
      if (currentPath !== ROUTE_PATHS.LOGIN) {
        localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, currentPath);
      }

      const authUrl = buildAuthorizationUrl(codeChallenge, state);
      window.location.href = authUrl;
    } catch (error) {
      console.error('[Auth] Login failed:', error);
      setAuthState({
        status: 'error',
        user: null,
        error: 'Failed to initiate login',
      });
    }
  }, []);

  /**
   * Refresh session
   * - Called ONLY when session is active
   */
  const refreshSession = useCallback(async () => {
    try {
      const refreshToken = getRefreshToken();
      if (!refreshToken) throw new Error('No refresh token');

      const tokenResponse = await refreshAccessToken(refreshToken);

      const tokenData = {
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token,
        idToken: tokenResponse.id_token,
        expiresIn: tokenResponse.expires_in,
      };

      setTokens(tokenData);

      const claims = decodeToken(tokenData);
      if (!claims) throw new Error('Invalid ID token');

      const user: User = {
        id: claims.sub,
        email: claims.email,
        name: claims.name,
        roles: claims.realm_access?.roles || [],
      };

      setAuthState({
        status: 'authenticated',
        user,
        error: null,
      });
    } catch (error) {
      console.error('[Auth] Refresh failed:', error);
      clearTokens();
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
    const idToken = getIdToken();

    console.info('[Auth] Logout initiated');
    console.info('[Auth] ID Token available:', idToken);

    const logoutUrl = buildLogoutUrl(idToken || undefined);
    console.info('[Auth] Logout URL:', logoutUrl);

    clearTokens();

    setAuthState({
      status: 'unauthenticated',
      user: null,
      error: null,
    });

    window.location.href = logoutUrl;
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
