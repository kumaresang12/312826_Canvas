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
   *
   * Implementation note (Phase C2 pending): the Layout component currently takes
   * contentChrome as a global prop, not per-route. This field is read once at app
   * startup from the root plugin's route manifest. Per-route switching is tracked in
   * spec/shell-chrome-migration.md Phase C2.
   */
  contentChrome?: 'tabular' | 'page';
  /** Label shown in the sidebar nav. Omit to hide from nav. */
  navLabel?: string;
  /** Emoji or icon identifier for the sidebar */
  navIcon?: string;
  /**
   * Tab chrome config for this route.
   *
   * For dynamic tab labels (e.g. chat title from an API call or navigation param),
   * omit tabConfig.label and pass the label at navigate-time via location state:
   *   navigate('/playground/abc123', { state: { tabLabel: 'My Chat' } })
   * useTabManager reads location.state.tabLabel when creating a new tab entry.
   * Without it the fallback is pathToLabel(path) which title-cases URL segments —
   * garbled output for UUIDs.
   */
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
