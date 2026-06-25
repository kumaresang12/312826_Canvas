import { useContext } from 'react';
import type { AuthContextValue } from './auth';
import type { LoadedPlugin } from './plugin';
import { AuthContext } from './AuthContext';
import { PluginRegistryContext } from './PluginRegistryContext';
import { FlagsContext } from './FlagsContext';

/**
 * Hook to read the current auth state from within any component — shell or guest plugin.
 *
 * Import this hook from '@riai/canvas-contracts' — never from the shell package directly.
 *   import { useAuth } from '@riai/canvas-contracts';
 *
 * Why this lives here (not in @riai/canvas-shell):
 *   @riai/canvas-shell imports guest plugins at startup. If plugins imported @riai/canvas-shell
 *   they would create a circular dependency — especially problematic in Phase 2
 *   Module Federation where the shell and plugins are separate build artifacts.
 *   Placing useAuth here breaks that cycle: both shell and plugins depend on
 *   @riai/canvas-contracts, and neither depends on the other.
 *
 * Auth model reminder:
 *   In production (BFF cookie adapter), user.groups comes from the Keycloak session
 *   cookie validated server-side. getToken() always returns null — the BFF injects
 *   the downstream Authorization header server-side. Never read a token from this hook.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be called inside <AuthProvider>');
  return ctx;
}

/**
 * Hook to read the live list of registered plugins from within any component.
 *
 * Returns a reactive snapshot of the plugin registry — updates automatically
 * whenever a plugin is registered or unregistered.
 *
 * Import from '@riai/canvas-contracts' — never from @riai/canvas-shell directly.
 *
 * Typical use: dev tooling, architecture dashboards, plugin-discovery UIs.
 * Not needed for normal plugin pages (the shell handles routing automatically).
 */
export function usePlugins(): LoadedPlugin[] {
  return useContext(PluginRegistryContext);
}

/**
 * All feature flags (merged from VITE_CANVAS_FLAGS env + CanvasProvider's `flags` prop).
 */
export function useFlags(): Record<string, boolean> {
  return useContext(FlagsContext);
}

/**
 * Read a single feature flag. Returns `defaultValue` (false) if the flag is undefined.
 *
 *   if (useFeatureFlag('new-dashboard')) { ... }
 *
 * Set flags via VITE_CANVAS_FLAGS='{"new-dashboard":true}' or the CanvasProvider
 * `flags` prop. Use this to gate features inside a plugin/page; use a route's
 * requiredGroups to gate access by Keycloak group.
 */
export function useFeatureFlag(name: string, defaultValue = false): boolean {
  const flags = useContext(FlagsContext);
  return name in flags ? flags[name] : defaultValue;
}
