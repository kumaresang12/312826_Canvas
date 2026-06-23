import type { ComponentType } from 'react';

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
  /** Label shown in the sidebar nav. Omit to hide from nav. */
  navLabel?: string;
  /** Emoji or icon identifier for the sidebar */
  navIcon?: string;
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
