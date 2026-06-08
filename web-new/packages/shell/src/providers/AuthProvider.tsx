import React, { useEffect, useState, type ReactNode } from 'react';
import type { AuthAdapter, AuthContextValue, AuthUser } from '@canvas/contracts';
import { AuthContext } from '../contexts/AuthContext';

interface AuthProviderProps {
  adapter: AuthAdapter | null;
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ adapter, children }) => {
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

      // Both BffCookieAdapter and OfflineDevelopmentAdapter expose getUser()
      // beyond the base AuthAdapter contract — attempt it safely.
      const user: AuthUser | null =
        isAuthenticated && 'getUser' in adapter && typeof (adapter as { getUser?: () => AuthUser }).getUser === 'function'
          ? (adapter as { getUser: () => AuthUser }).getUser()
          : isAuthenticated
          ? { email: 'unknown@riai.local', groups: [] }
          : null;

      if (mounted) {
        setValue({
          user,
          isAuthenticated,
          state: 'loaded',
          logout: () => adapter.logout(),
        });
      }
    };

    void init();
    return () => {
      mounted = false;
    };
  }, [adapter]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
