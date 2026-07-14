// Shim for web/src/auth/hooks/useAuth — reads the shell-backed AuthContext provided by
// the shim AuthProvider. If the provider is missing during early boot, return a safe
// unauthenticated fallback instead of crashing the entire legacy tree.
import { useContext } from 'react';

import type { AuthContextValue } from './AuthProvider';
import { AuthContext } from './AuthProvider';

const fallbackAuth: AuthContextValue = {
  status: 'loading',
  user: null,
  error: null,
  login: () => {},
  logout: () => {},
  refreshSession: async () => {},
  isAuthenticated: false,
  userInfo: null,
};

export function useAuth() {
  const context = useContext(AuthContext);
  return context ?? fallbackAuth;
}
