// Shim for web/src/auth/hooks/useAuth — reads the shell-backed AuthContext provided by
// the shim AuthProvider. Same shape web's useAuth returned, so legacy components are
// unchanged. See ./AuthProvider.tsx and construct-ui/vite.config.ts (legacy-auth-shim).
import { useContext } from 'react';

import { AuthContext } from './AuthProvider';

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
