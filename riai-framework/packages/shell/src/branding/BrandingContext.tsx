import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { ThemeMode } from '@riai/canvas-ui';
import type { NotificationAdapter } from '@riai/canvas-contracts';

/** Logo image configuration for the header brand. */
export interface ShellLogoConfig {
  /** Logo image URL used in light mode */
  lightSrc: string;
  /** Logo image URL used in dark mode (defaults to lightSrc) */
  darkSrc?: string;
  /** Alt text (defaults to the app name) */
  alt?: string;
  /** CSS height (defaults to the --size-header-logo token) */
  height?: string | number;
}

/** Support link configuration shown in the header actions. */
export interface ShellSupportConfig {
  /** Destination — a router path, or an external URL when `external` is true */
  href: string;
  /** Treat as an external link (renders <a target="_blank"> instead of a router link) */
  external?: boolean;
  /** Link label (defaults to 'Support') */
  label?: string;
}

/**
 * Shell branding/chrome configuration. Supplied by a host app via the
 * `branding` prop on <CanvasProvider> (or <BrandingProvider>), and read by the
 * default header chrome. Every field is optional and falls back to the RIAI
 * defaults, so an app only overrides what it needs — e.g. an "ump" app sets its
 * own logo and Support link while keeping the rest.
 *
 * For total control, ignore this and inject a custom Header via
 * <Layout header={...}/> / <AppRoutes layout={...}/>.
 */
export interface ShellBranding {
  /** Product name — used as the logo alt-text fallback. */
  appName?: string;
  /** Header logo image. Defaults to the bundled REINVENTION.AI logo. */
  logo?: ShellLogoConfig;
  /** Render a fully custom brand element (overrides `logo`). Receives theme mode. */
  renderBrand?: (ctx: { mode: ThemeMode }) => ReactNode;
  /** Support link in the header actions. Shown by default; set to null to hide. */
  support?: ShellSupportConfig | null;
  /** Show the light/dark theme toggle (default true). */
  showThemeToggle?: boolean;
  /** Show the notifications bell (default true). */
  showNotifications?: boolean;
  /**
   * Live notification adapter — when provided, the bell badge shows unreadCount
   * and clicking it calls adapter.toggle(). Without this the bell is inert.
   */
  notifications?: NotificationAdapter;
  /** Extra actions appended after the built-in header actions. */
  extraActions?: ReactNode;
  /**
   * Replace ALL header actions with custom content (overrides the built-ins
   * and the toggles above). Receives theme controls.
   */
  renderActions?: (ctx: { mode: ThemeMode; toggleMode: () => void }) => ReactNode;
}

/** RIAI defaults — used when an app omits a field (or provides no branding). */
export const DEFAULT_BRANDING: ShellBranding = {
  appName: 'REINVENTION.AI',
  support: { href: '/support', label: 'Support' },
  showThemeToggle: true,
  showNotifications: true,
};

const BrandingContext = createContext<ShellBranding>(DEFAULT_BRANDING);

export interface BrandingProviderProps {
  branding?: ShellBranding;
  children: ReactNode;
}

/**
 * Provides shell branding to the default header chrome. Merges the app's
 * branding shallowly over the RIAI defaults.
 */
export const BrandingProvider: React.FC<BrandingProviderProps> = ({ branding, children }) => {
  const value = useMemo<ShellBranding>(
    () => ({ ...DEFAULT_BRANDING, ...(branding ?? {}) }),
    [branding],
  );
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
};

/**
 * Read the current shell branding. Returns the RIAI defaults when no
 * BrandingProvider is present (e.g. the framework's own demo app).
 */
export const useBranding = (): ShellBranding => useContext(BrandingContext);
