import type { ComponentType } from 'react';
import type { RouteManifest } from './routes';

/**
 * The shape every plugin module must export as default.
 *
 * Phase 1 (pnpm workspace): routeManifest is used; entryPoint is undefined.
 * Phase 2 (Module Federation): entryPoint URL is used; module is loaded at runtime.
 */
export interface PluginModule {
  id: string;
  /** Compile-time route registration (Phase 1 — pnpm workspace) */
  routeManifest?: RouteManifest;
  /** Runtime URL to built plugin IIFE (Phase 2 — Module Federation) */
  entryPoint?: string;
  /**
   * Override default @riai/canvas-ui components globally across the entire shell.
   * Key = component display name (e.g. 'HelloWorld'), value = replacement component.
   * Used by guests with their own design language — see docs/design-language.md.
   */
  componentOverrides?: Record<string, ComponentType<Record<string, unknown>>>;
  /**
   * Scoped CSS custom property overrides applied to all of this plugin's route pages.
   *
   * The shell wraps each plugin's routes in a <div> with these CSS vars set as
   * inline styles. This creates a CSS scope: plugin page content renders inside
   * the scope (and can use these token values), while shell chrome (sidebar, header)
   * renders outside it and keeps the shell's own token values.
   *
   * This is the mechanism for design-language isolation — see docs/design-language.md:
   * UMP-Brief can define its own colour palette here without touching @riai/canvas-ui
   * or the shell. A plugin using Tailwind, CSS Modules, or plain styles can all benefit
   * equally — the tokens are just CSS custom properties.
   *
   * Keys MUST be CSS custom property names (start with --).
   * Example:
   *   themeTokens: {
   *     '--riai-primary': '#8B5CF6',
   *     '--riai-surface': '#F9F5FF',
   *     '--riai-text-primary': '#1a0533',
   *   }
   */
  themeTokens?: Record<string, string>;
  onLoad?: () => void;
  onUnload?: () => void;
}

export interface PluginConfig {
  id: string;
  name: string;
  version: string;
  /** URL to the built plugin IIFE — only required in Phase 2 */
  entryPoint?: string;
  metadata: {
    author: string;
    description: string;
    icon?: string;
    tags?: string[];
  };
  /**
   * When true, this federated remote appears in the sidebar's "Connected Apps" section.
   * Only meaningful for Phase 2 remote plugins (those with an entryPoint URL).
   */
  appearInSidebar?: boolean;
  /** Display label in the sidebar. Defaults to `name`. */
  sidebarLabel?: string;
  /** Emoji or icon identifier shown next to the label. */
  sidebarIcon?: string;
  /**
   * Direct href for sidebar navigation. If the remote registers a RouteManifest,
   * the shell resolves the path automatically — use this only for remotes that
   * expose no routes (e.g. embedded iframes or external tools).
   */
  sidebarHref?: string;
}

export interface LoadedPlugin {
  config: PluginConfig;
  module?: PluginModule;
  isLoaded: boolean;
  error?: string;
}
