// Components
export { HelloWorld } from './components/HelloWorld/HelloWorld';
export type { HelloWorldProps } from './components/HelloWorld/HelloWorld';

// Error boundaries — live in @riai/canvas-ui so their error UIs are overrideable
// via componentOverrideRegistry, and so host apps don't need @riai/canvas-shell.
export { ErrorBoundary, DefaultErrorPage } from './components/ErrorBoundary';
export type { ErrorPageProps } from './components/ErrorBoundary';
export { GuestErrorBoundary } from './components/ErrorBoundary';
export type { PluginErrorPageProps } from './components/ErrorBoundary';

// 404 page — dumb, no router dep. Shell wraps it with useLocation.
// Override: componentOverrideRegistry.register('NotFoundPage', My404, 'my-plugin')
export { NotFoundPage } from './components/NotFound';
export type { NotFoundPageProps } from './components/NotFound';

// Landing page — dumb presentational splash/login. No auth, no router.
// Use @riai/canvas-shell CanvasLandingPage for the wired-up version.
export { LandingPage } from './components/LandingPage';
export type { LandingPageProps } from './components/LandingPage';

// Sidebar — dumb presentational sidebar chrome with collapse logic.
// Shell consumers: feed nav items via the nav prop using @riai/canvas-shell SidebarNavItem.
// construct-ui: wrap this and add a children slot for projects/chats.
export { Sidebar, SidebarSection, SidebarListItem } from './components/Sidebar';
export type { SidebarProps, SidebarUser, SidebarSectionProps, SidebarListItemProps } from './components/Sidebar';

// Page layout variants — core but overrideable via componentOverrideRegistry.
// Override one style by name ('StandardPageLayout' | 'CenteredPageLayout' |
// 'FullBleedPageLayout'), or 'PageLayout' to replace the dispatcher entirely.
export {
  PageLayout,
  StandardPageLayout,
  CenteredPageLayout,
  FullBleedPageLayout,
} from './components/Layout/PageLayout';
export type { PageLayoutProps, PageLayoutVariant } from './components/Layout/PageLayout';

// Shell chrome primitives — presentational only (no router/auth), composed by the shell
export { HeaderBar } from './components/shell-frame/HeaderBar';
export type { HeaderBarProps } from './components/shell-frame/HeaderBar';
export { LogoImage } from './components/shell-frame/LogoImage';
export type { LogoImageProps } from './components/shell-frame/LogoImage';
export { ThemeToggleButton } from './components/shell-frame/ThemeToggleButton';
export type { ThemeToggleButtonProps } from './components/shell-frame/ThemeToggleButton';
export { NotificationBell } from './components/shell-frame/NotificationBell';
export type { NotificationBellProps } from './components/shell-frame/NotificationBell';
export { Avatar } from './components/shell-frame/Avatar';
export type { AvatarProps } from './components/shell-frame/Avatar';
export { SupportIcon } from './components/shell-frame/SupportIcon';
export type { SupportIconProps } from './components/shell-frame/SupportIcon';
export { HeroBackground } from './components/shell-frame/HeroBackground';
export type { HeroBackgroundProps } from './components/shell-frame/HeroBackground';

// Notification primitives — dumb presentational components (no data, no store)
export { NotificationItem } from './components/notification/NotificationItem';
export type { NotificationItemProps } from './components/notification/NotificationItem';
export { NotificationEmptyState } from './components/notification/NotificationEmptyState';
export type { NotificationEmptyStateProps } from './components/notification/NotificationEmptyState';
export { NotificationPanel } from './components/notification/NotificationPanel';
export type { NotificationPanelProps, NotificationPanelMode } from './components/notification/NotificationPanel';

// Icon library — inline SVG icons (currentColor) ported from RIAI web
export * from './icons';

// Asset helpers (public-folder URLs with BASE_URL handling)
export { img, getAssetUrl, getRouteUrl } from './assets';

// Theme — tenant-aware ThemeProvider (ported from the real RIAI shell)
export { ThemeProvider, useTheme } from './theme';
export {
  defaultTheme,
  reinventionTheme,
  accentureTheme,
  themes,
  getThemeByTenant,
  mergeThemeWithApiTokens,
} from './theme';
export type { UiThemeContextValue } from './theme';
export type {
  ApiThemeTokens,
  ColorPalette,
  TenantId,
  ThemeConfig,
  ThemeContextValue,
  ThemeMode,
  TypographyConfig,
} from './theme';

// Toasts — shell-wide notification stack (wired by CanvasProvider)
export { ToastProvider, useToast } from './toast/ToastProvider';
export type { ToastApi, ToastType, Toast } from './toast/ToastProvider';

// Component override registry — the single source of truth.
// Shell's PluginRegistry writes to it; UI components read from it.
// Both import from @riai/canvas-ui to share the same singleton.
export { componentOverrideRegistry } from './overrides/services/ComponentOverrideRegistry';

// TabBar — horizontal tab strip for multi-tab shell chrome (Phase C1)
export { TabBar } from './components/TabBar';
export type { TabBarTab, TabBarProps } from './components/TabBar';
