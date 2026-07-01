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

// BFF route constants — import these in adapters rather than hard-coding paths.
// Route constants belong in the shell (not contracts) because BFF routing is a
// shell concern; the adapter interface in @riai/canvas-contracts is path-agnostic.
export { CHAT_ROUTES, PROJECT_ROUTES, FAVORITES_ROUTES } from './api/routes';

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
export type { LayoutProps, ContentChrome } from './components/Layout/Layout';
// Header chrome atoms — export individually so host apps can re-use or replace
// just one region (e.g. keep HeaderBrand but swap out HeaderActions).
export { Header } from './components/Layout/Header';
export { HeaderBrand } from './components/Layout/HeaderBrand';
export { HeaderActions } from './components/Layout/HeaderActions';

// Router-aware sidebar nav item — use with @riai/canvas-ui Sidebar's nav prop.
// Requires react-router-dom (available wherever @riai/canvas-shell is used).
export { SidebarNavItem } from './components/Layout/SidebarNavItem';
export type { SidebarNavItemProps } from './components/Layout/SidebarNavItem';

// Notification headless core + RIAI batteries — also available as '@riai/canvas-shell/notifications'.
export { NotificationProvider, useNotificationContext } from './notifications/context/NotificationProvider';
export type { NotificationProviderProps } from './notifications/context/NotificationProvider';
export { NotificationConfigProvider, useNotificationConfig } from './notifications/context/NotificationConfigContext';
export type { NotificationConfigProviderProps } from './notifications/context/NotificationConfigContext';
export type { NotificationConfig, TaskNavState } from './notifications/config/NotificationConfig';
export { useNotificationPanel } from './notifications/hooks/useNotificationPanel';
export { useNotifications } from './notifications/hooks/useNotifications';
export type { UseNotificationsResult } from './notifications/hooks/useNotifications';
export { useNotificationActions } from './notifications/hooks/useNotificationActions';
export { useNotificationRealtime } from './notifications/hooks/useNotificationRealtime';
export type { NotificationSocketStatus } from './notifications/hooks/useNotificationRealtime';
export { useRiaiNotificationAdapter } from './notifications/adapters/useRiaiNotificationAdapter';
export { useRiaiNotificationStore } from './notifications/store/notificationStore';
export type { RiaiNotificationStore, RiaiNotificationFiltersState } from './notifications/store/notificationStore';
export type {
  RiaiNotificationType,
  RiaiNotificationPriority,
  RiaiNotificationStatus,
  RiaiNotificationSortOption,
  RelatedObjectKind,
  NotificationTaskContext,
  NotificationExportContext,
  NotificationKeyDetail,
  RiaiNotification,
  RiaiNotificationsListResponse,
  RiaiNotificationsListParams,
  NotificationProjectOption,
} from './notifications/types/riai-notifications';
export { NOTIFICATIONS_PAGE_SIZE } from './notifications/types/riai-notifications';
export { formatNotificationKeyDetailValue } from './notifications/utils/notificationDetailDisplay';
export { handleNotificationInviteResponse } from './notifications/utils/inviteResponse';
export type { NotificationToast } from './notifications/utils/inviteResponse';
export { MOCK_NOTIFICATIONS, MOCK_PROJECT_OPTIONS } from './notifications/mocks/notificationFixtures';
export { RiaiNotificationPanel } from './notifications/components/RiaiNotificationPanel';
export { RiaiNotificationItem } from './notifications/components/RiaiNotificationItem';
export { RiaiNotificationDetail } from './notifications/components/RiaiNotificationDetail';
export { RiaiNotificationFilters } from './notifications/components/RiaiNotificationFilters';
export { RiaiNotificationSortDropdown, sortToLabel as notificationSortToLabel } from './notifications/components/RiaiNotificationSortDropdown';
export { NotificationIcon, iconKeyToComponent } from './notifications/components/notificationIcons';

// Sidebar headless core — also available as '@riai/canvas-shell/sidebar' subpath.
// Use the subpath for consumers that only need the data layer (no full shell import).
export { SidebarDataProvider, SidebarDataContext, useSidebarContext } from './sidebar';
export type { SidebarDataContextValue, SidebarLoadingState, SidebarErrorState, SidebarRefreshFns } from './sidebar';
export { useSidebarData } from './sidebar';
export { useSidebarActions } from './sidebar';
export { useFederatedSidebar } from './sidebar';
export type { FederatedSidebarItem } from './sidebar';
export {
  selectFavoritedProjectIds,
  selectFavoritedChatIds,
  isProjectOwner,
  isProjectEditable,
} from './sidebar';

// Default sidebar section components — consume these directly or build custom sections
// using the headless hooks (useSidebarData, useSidebarActions) above.
// Product-specific sections (e.g. ServiceNow, Collab) are not exported from the framework.
export { ChatItem } from './components/Layout/sidebar/ChatItem';
export { NavSection } from './components/Layout/sidebar/NavSection';
export { RecentChatsSection } from './components/Layout/sidebar/RecentChatsSection';
export { FavoritesSection } from './components/Layout/sidebar/FavoritesSection';
export type { FavoritesSectionProps } from './components/Layout/sidebar/FavoritesSection';
export { ProjectsSection } from './components/Layout/sidebar/ProjectsSection';
export { ArchivedSection } from './components/Layout/sidebar/ArchivedSection';
export { FederatedRemotesSection } from './components/Layout/sidebar/FederatedRemotesSection';

// Landing page — wires branding + auth to @riai/canvas-ui LandingPage.
// Host apps that need a fully custom design should use LandingPage from @riai/canvas-ui directly.
export { CanvasLandingPage } from './components/LandingPage/CanvasLandingPage';
export type { CanvasLandingPageProps } from './components/LandingPage/CanvasLandingPage';

// Re-exported for shell-internal use
export { useAuth } from './hooks/useAuth';
// componentOverrideRegistry lives in @riai/canvas-ui — import it from there directly
export { componentOverrideRegistry } from '@riai/canvas-ui';

// Tab bar chrome (Phase C1) — multi-tab shell support
export { TabBarSection } from './components/Layout/TabBarSection';
export type { TabBarSectionProps } from './components/Layout/TabBarSection';
export { useTabManager, pathToLabel } from './tabs/useTabManager';
export type { Tab, UseTabManagerOptions } from './tabs/useTabManager';
