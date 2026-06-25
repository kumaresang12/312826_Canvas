/**
 * Re-exports AuthContext from @riai/canvas-contracts.
 *
 * AuthContext lives in shell-contracts so that guest plugins can consume it
 * (via useAuth) without importing from @riai/canvas-shell, which would create a
 * circular dependency in Phase 2 Module Federation.
 *
 * The shell's AuthProvider still provides the value — it just uses the
 * shared context object defined in shell-contracts.
 */
export { AuthContext } from '@riai/canvas-contracts';
