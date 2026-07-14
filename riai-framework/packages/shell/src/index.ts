/**
 * @riai/canvas-shell — public barrel
 *
 * Dependency rule:
 *   plugins → @riai/canvas-contracts (types + hooks — useAuth, AuthContext)
 *   plugins → @riai/canvas-ui (components)
 *   plugins ✗ @riai/canvas-shell (circular dep — shell imports plugins)
 *
 * useAuth for plugins: import { useAuth } from '@riai/canvas-contracts'
 * This barrel re-exports useAuth for shell-internal use only.
 */

// BFF route constants — import in adapters rather than hard-coding paths
export * from './api';
// Host app API: CanvasProvider, CanvasInitContext
export * from './providers';
// Routing: AppRoutes
export * from './router';
// Branding: BrandingProvider, useBranding, DEFAULT_BRANDING
export * from './branding';
// Layout chrome + sidebar section components + canvas-ui re-exports
export * from './components';
// Sidebar headless core — also available as '@riai/canvas-shell/sidebar' subpath
export * from './sidebar';
// Notification headless core + RIAI panel — also available as '@riai/canvas-shell/notifications' subpath
// export * from './notifications';
// Tab bar chrome + useTabManager hook
export * from './tabs';
// Shell hooks: useAuth
export * from './hooks';
// Services: pluginRegistry
export * from './services';
