/**
 * Re-exports useAuth from @riai/shell-contracts.
 *
 * useAuth lives in shell-contracts so that both the shell and guest plugins
 * consume it from the same source — no circular dependency, one context instance.
 *
 * Plugins: import { useAuth } from '@canvas/contracts'
 * Shell internals: import { useAuth } from './hooks/useAuth'  (same thing via this re-export)
 */
export { useAuth } from '@canvas/contracts';
