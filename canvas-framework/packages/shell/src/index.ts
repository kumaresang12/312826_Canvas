/**
 * @canvas/shell — public barrel
 *
 * Exports the public surface area that host applications consume.
 * Internal modules (auth adapters, PluginInitializer, etc.) are NOT exported
 * here and must not be imported by external consumers.
 *
 * Dependency rule:
 *   plugins → @canvas/contracts (types + hooks — useAuth, AuthContext)
 *   plugins → @canvas/ui (components)
 *   plugins ✗ @canvas/shell (circular dep — shell imports plugins)
 *
 * useAuth for plugins: import { useAuth } from '@canvas/contracts'
 * This barrel re-exports useAuth for shell-internal use only.
 */

// Host app API — wire up your Canvas shell in App.tsx
export { AppRoutes } from './router/routes';
export type { AppRoutesProps } from './router/routes';
export { CanvasProvider } from './providers/CanvasProvider';
export type { CanvasInitContext } from './providers/CanvasProvider';

// Shell branding — configure the logo, Support link, and header actions
export { BrandingProvider, useBranding, DEFAULT_BRANDING } from './branding/BrandingContext';
export type {
  ShellBranding,
  ShellLogoConfig,
  ShellSupportConfig,
  BrandingProviderProps,
} from './branding/BrandingContext';

export { DevPanel } from './components/DevPanel/DevPanel';
export { NotFound } from './components/NotFound/NotFound';
export { pluginRegistry } from './services/PluginRegistry';

// Re-exported for shell-internal use
export { useAuth } from './hooks/useAuth';
// componentOverrideRegistry lives in @canvas/ui — import it from there directly
export { componentOverrideRegistry } from '@canvas/ui';
