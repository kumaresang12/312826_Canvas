import type { ComponentType } from 'react';
import type { TabConfig } from './tab';

/**
 * A single route contributed by a guest plugin.
 */
export interface RouteDefinition {
  /** React Router path — relative to routeManifest.basePath */
  path: string;
  component: ComponentType;
  /** Keycloak groups required to access this route. Empty = public. */
  requiredGroups?: string[];
  /** When true, the shell Layout (sidebar + header) is not rendered for this route */
  bypassLayout?: boolean;
  /**
   * Content-area layout variant applied inside the shell chrome (ignored when
   * bypassLayout is true). Defaults to 'standard'.
   *   - 'standard'   full-width with page padding
   *   - 'centered'   centred max-width column (home, forms, landing)
   *   - 'full-bleed' edge-to-edge, no padding (canvases, maps, embeds)
   * Mirrors @riai/canvas-ui PageLayoutVariant.
   */
  layout?: 'standard' | 'centered' | 'full-bleed';
  /**
   * Chrome template for the content area. Defaults to 'tabular'.
   *   - 'tabular'  shell owns the card frame + tab bar as one unit (content pages)
   *   - 'page'     no shell card frame, no tab bar; PageLayout provides its own card
   *                (landing pages, home, dashboards)
   *
   * Note: catch-all routes (path: '*') can only declare one value for all paths
   * they handle. Use a dedicated route for pages that need 'page' chrome so the
   * shell can distinguish them.
   */
  contentChrome?: 'tabular' | 'page';
  /** Label shown in the sidebar nav. Omit to hide from nav. */
  navLabel?: string;
  /** Emoji or icon identifier for the sidebar */
  navIcon?: string;
  /** Optional tab chrome config. */
  tabConfig?: TabConfig;
}

/**
 * A plugin's self-declared routing surface.
 * Shell imports this and assembles it into createBrowserRouter — guests never touch routes.tsx.
 */
export interface RouteManifest {
  guestId: string;
  basePath: string;
  routes: RouteDefinition[];
}
