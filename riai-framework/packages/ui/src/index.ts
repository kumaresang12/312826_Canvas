// ─── Primitives — atomic UU controls ─────────────────────────────────────────

export { Checkbox, CheckboxBase } from "./primitives/checkbox/checkbox";
export type { CheckboxBaseProps } from "./primitives/checkbox/checkbox";

export { Dropdown } from "./primitives/dropdown/dropdown";

export { RadioGroup, RadioButton, RadioButtonBase } from "./primitives/radio-group/radio-group";
export type { RadioGroupContextType, RadioButtonBaseProps } from "./primitives/radio-group/radio-group";

export { Toggle, ToggleBase } from "./primitives/toggle/toggle";

export { Tooltip, TooltipTrigger } from "./primitives/tooltip/tooltip";

export { FeaturedIcon } from "./primitives/featured-icon/featured-icon";

export { Button } from "./primitives/button/button";
export type { ButtonProps } from "./primitives/button/button";

export { TextField } from "./primitives/text-field/text-field";
export type { TextFieldProps } from "./primitives/text-field/text-field";

export { Badge } from "./primitives/badge/badge";
export type { BadgeProps } from "./primitives/badge/badge";

export { Alert } from "./primitives/alert/alert";
export type { AlertProps } from "./primitives/alert/alert";

export {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalTrigger,
  ConfirmModal,
} from "./primitives/modal/modal";
export type {
  ModalProps,
  ModalContentProps,
  ConfirmModalProps,
} from "./primitives/modal/modal";

// ─── Components — composed building blocks ────────────────────────────────────

export { Avatar } from "./primitives/avatar/avatar";
export type { AvatarProps } from "./primitives/avatar/avatar";

export { HelloWorld } from "./components/hello-world/HelloWorld";
export type { HelloWorldProps } from "./components/hello-world/HelloWorld";

// ─── Patterns — shell-level compositions ─────────────────────────────────────

// Error boundaries — live in @riai/canvas-ui so their error UIs are overrideable
// via componentOverrideRegistry, and so host apps don't need @riai/canvas-shell.
export { ErrorBoundary, DefaultErrorPage } from "./patterns/error-boundary";
export type { ErrorPageProps } from "./patterns/error-boundary";
export { GuestErrorBoundary } from "./patterns/error-boundary";
export type { PluginErrorPageProps } from "./patterns/error-boundary";

// 404 page — dumb, no router dep. Shell wraps it with useLocation.
// Override: componentOverrideRegistry.register('NotFoundPage', My404, 'my-plugin')
export { NotFoundPage } from "./patterns/not-found";
export type { NotFoundPageProps } from "./patterns/not-found";

// Landing page — dumb presentational splash/login. No auth, no router.
// Use @riai/canvas-shell CanvasLandingPage for the wired-up version.
export { LandingPage } from "./patterns/landing-page";
export type { LandingPageProps } from "./patterns/landing-page";

// Sidebar — dumb presentational sidebar chrome with collapse logic.
// Shell consumers: feed nav items via the nav prop using @riai/canvas-shell SidebarNavItem.
// construct-ui: wrap this and add a children slot for projects/chats.
export { Sidebar, SidebarSection, SidebarListItem } from "./patterns/sidebar";
export type { SidebarProps, SidebarUser, SidebarSectionProps, SidebarListItemProps } from "./patterns/sidebar";

// Page layout variants — core but overrideable via componentOverrideRegistry.
// Override one style by name ('StandardPageLayout' | 'CenteredPageLayout' |
// 'FullBleedPageLayout'), or 'PageLayout' to replace the dispatcher entirely.
export {
  PageLayout,
  StandardPageLayout,
  CenteredPageLayout,
  FullBleedPageLayout,
} from "./patterns/page-layout/PageLayout";
export type {
  PageLayoutProps,
  PageLayoutVariant,
} from "./patterns/page-layout/PageLayout";

// Shell chrome primitives — presentational only (no router/auth), composed by the shell
export { HeaderBar } from "./patterns/header-bar/HeaderBar";
export type { HeaderBarProps } from "./patterns/header-bar/HeaderBar";
export { LogoImage } from "./patterns/header-bar/LogoImage";
export type { LogoImageProps } from "./patterns/header-bar/LogoImage";
export { ThemeToggleButton } from "./patterns/header-bar/ThemeToggleButton";
export type { ThemeToggleButtonProps } from "./patterns/header-bar/ThemeToggleButton";
export { NotificationBell } from "./patterns/header-bar/NotificationBell";
export type { NotificationBellProps } from "./patterns/header-bar/NotificationBell";
export { SupportIcon } from "./patterns/header-bar/SupportIcon";
export type { SupportIconProps } from "./patterns/header-bar/SupportIcon";
export { HeroBackground } from "./patterns/header-bar/HeroBackground";
export type { HeroBackgroundProps } from "./patterns/header-bar/HeroBackground";

// ─── Foundation ───────────────────────────────────────────────────────────────

// Icon library — inline SVG icons (currentColor) ported from RIAI web
export * from "./icons";

// Asset helpers (public-folder URLs with BASE_URL handling)
export { img, getAssetUrl, getRouteUrl } from "./assets";

// Theme — simplified for Untitled UI foundation
export { ThemeProvider, useTheme, themes, getTheme, generateTheme } from "./theme";
export type {
  ThemeConfig,
  ThemeContextValue,
  ThemeId,
  ThemeMode,
  GeneratedTheme,
  GenerateThemeOptions,
} from "./theme";

/** @deprecated Use ThemeId instead */
export type { TenantId } from "./theme";

// Toasts — shell-wide notification stack (wired by CanvasProvider)
export { ToastProvider, useToast } from "./toast/ToastProvider";
export type { ToastApi, ToastType, Toast } from "./toast/ToastProvider";

// Component override registry — the single source of truth.
// Shell's PluginRegistry writes to it; UI components read from it.
// Both import from @riai/canvas-ui to share the same singleton.
export { componentOverrideRegistry } from "./overrides/services/ComponentOverrideRegistry";

// TabBar — horizontal tab strip for multi-tab shell chrome (Phase C1)
export { TabBar } from "./components/TabBar";
export type { TabBarTab, TabBarProps } from "./components/TabBar";
