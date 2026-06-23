/**
 * @riai/canvas-shell — public barrel
 *
 * Exports the public surface area that host applications consume.
 * Internal modules (auth adapters, PluginInitializer, etc.) are NOT exported
 * here and must not be imported by external consumers.
 *
 * Dependency rule:
 *   plugins → @riai/canvas-contracts (types + hooks — useAuth, AuthContext)
 *   plugins → @riai/canvas-ui (components)
 *   plugins ✗ @riai/canvas-shell (circular dep — shell imports plugins)
 *
 * useAuth for plugins: import { useAuth } from '@riai/canvas-contracts'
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
export { registerConfiguredRemotePlugins } from './services/PluginInitializer';

// Error boundaries + 404 — canonical implementations live in @riai/canvas-ui (overrideable
// via componentOverrideRegistry). Re-exported here so host apps can use @riai/canvas-shell
// as their single import without knowing which package owns the implementation.
export { ErrorBoundary, DefaultErrorPage, GuestErrorBoundary, NotFoundPage } from '@riai/canvas-ui';
export type { ErrorPageProps, PluginErrorPageProps, NotFoundPageProps } from '@riai/canvas-ui';

// Layout — export so host apps can compose a custom chrome while reusing the
// shell's header + page routing. Pass sidebar/header to override either slot:
//   const AppLayout = () => <Layout sidebar={AppSidebar} />
//   <AppRoutes layout={AppLayout} />
export { Layout } from './components/Layout/Layout';
export type { LayoutProps } from './components/Layout/Layout';

// Router-aware sidebar nav item — use with @riai/canvas-ui Sidebar's nav prop.
// Requires react-router-dom (available wherever @riai/canvas-shell is used).
export { SidebarNavItem } from './components/Layout/SidebarNavItem';
export type { SidebarNavItemProps } from './components/Layout/SidebarNavItem';

// Landing page — wires branding + auth to @riai/canvas-ui LandingPage.
// Host apps that need a fully custom design should use LandingPage from @riai/canvas-ui directly.
export { CanvasLandingPage } from './components/LandingPage/CanvasLandingPage';
export type { CanvasLandingPageProps } from './components/LandingPage/CanvasLandingPage';

// Re-exported for shell-internal use
export { useAuth } from './hooks/useAuth';
// componentOverrideRegistry lives in @riai/canvas-ui — import it from there directly
export { componentOverrideRegistry } from '@riai/canvas-ui';
