// Shim: replaces the legacy web app's AuthProvider with one backed by the Canvas
// shell's auth (@riai/canvas-shell's CanvasProvider → BffCookieAdapter in prod /
// OfflineDevelopmentAdapter in dev), exposed via @riai/canvas-contracts' useAuth().
//
// riai-ui's vite.config `legacy-auth-shim` plugin redirects web/src/auth's
// useAuth / AuthProvider / ProtectedRoute modules to these shims — so the LIVE web
// code is untouched (teammates' branches unaffected), but when the legacy app runs
// inside riai-ui its auth IS the framework's auth. This is the first real proof of
// riai-ui consuming a canvas-framework capability. See docs/MIGRATION.md (auth switch).
//
// This shim reproduces web's AuthContextValue shape so legacy components keep working.
import React, { createContext, useEffect } from 'react';
import { useAuth as useShellAuth } from '@riai/canvas-contracts';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface User {
  id: string;
  email: string;
  name: string;
  roles?: string[];
  tenant?: string;
}

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  error: string | null;
  login: () => void;
  logout: () => void;
  refreshSession: () => Promise<void>;
  isAuthenticated: boolean;
  userInfo: User | null;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const shell = useShellAuth();

  const user: User | null = shell.user
    ? {
        id: shell.user.id ?? shell.user.email,
        email: shell.user.email,
        name: shell.user.name ?? shell.user.email,
        // web's ProtectedRoute requires non-empty roles; the shell models authz as
        // `groups`. Map groups → roles so legacy role checks behave.
        roles: shell.user.roles ?? shell.user.groups ?? [],
        tenant: shell.user.tenant,
      }
    : null;

  const status: AuthStatus =
    shell.state === 'loading' ? 'loading' : shell.isAuthenticated ? 'authenticated' : 'unauthenticated';

  const value: AuthContextValue = {
    status,
    user,
    error: null,
    login: () => shell.login?.(),
    logout: () => {
      // RIAI-specific session cleanup (mirrors what web/AuthProvider did before the shim)
      sessionStorage.removeItem('canvas-active-chat-tab');
      try {
        const raw = sessionStorage.getItem('canvas-session');
        if (raw) {
          const parsed = JSON.parse(raw) as { state?: Record<string, unknown> };
          if (parsed?.state) {
            parsed.state.persistedTabs = [];
            sessionStorage.setItem('canvas-session', JSON.stringify(parsed));
          }
        }
      } catch { /* ignore */ }
      void shell.logout();
    },
    // The shell owns the session; nothing to refresh client-side.
    refreshSession: async () => {},
    isAuthenticated: shell.isAuthenticated,
    userInfo: user,
  };

  // Keep the legacy notification store's currentUser in sync with shell auth — web's old
  // AuthProvider did this so notification API calls carry the X-User-ID. Dynamic import
  // avoids a static cycle (notificationStore → session-api → useAuth → this file).
  useEffect(() => {
    let cancelled = false;
    void import('@/stores/notificationStore').then(({ useNotificationStore }) => {
      if (!cancelled) useNotificationStore.getState().setCurrentUser(user);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
