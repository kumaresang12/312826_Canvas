import { createContext } from 'react';
import type { AuthContextValue } from './auth';

/**
 * React context for auth state, provided by @riai/canvas-shell's AuthProvider.
 *
 * Exported from shell-contracts so that guest plugins can consume auth state
 * without importing from @riai/canvas-shell (which would create a circular dependency
 * in Phase 2 Module Federation).
 *
 * Plugins use the `useAuth` hook from this package — never this context directly.
 */
export const AuthContext = createContext<AuthContextValue | null>(null);
