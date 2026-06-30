import type { SidebarDataAdapter } from './adapter';

/**
 * Which sections are shown in the sidebar.
 * Each key maps to a visual accordion/group in the default <Sidebar /> component.
 */
export type SidebarSectionKey =
  | 'nav'              // plugin-registry nav links (visible by default; override via sections.nav)
  | 'recentChats'
  | 'projects'
  | 'favorites'
  | 'archived'
  | 'federatedRemotes'; // remotes with appearInSidebar=true — auto-hides when empty

/**
 * Sidebar configuration passed to CanvasProvider.
 *
 *   <CanvasProvider
 *     sidebar={{
 *       adapter: new RiaiSidebarAdapter(apiClient),
 *       sections: { archived: true },        // opt-in overrides
 *       federatedSectionLabel: 'Extensions', // rename the "Connected Apps" section
 *     }}
 *   >
 */
export interface SidebarConfig {
  /**
   * Adapter that backs the sidebar's data hooks.
   * Required to show any data-driven sections (projects, chats, favorites, archived).
   * Without it, those sections render a skeleton / empty state — they never throw.
   */
  adapter?: SidebarDataAdapter;
  /**
   * Per-section visibility overrides.
   * Sections not listed here use their defaults (see spec/sidebar-shell-migration.md §4.3).
   *
   * Defaults:
   *   nav              true
   *   recentChats      true (hidden when no adapter)
   *   projects         true (hidden when no adapter)
   *   favorites        true (hidden when no adapter)
   *   archived         false
   *   federatedRemotes true (auto-hides when no remotes configured)
   *
   * Product-specific sections (e.g. ServiceNow, Collab) are not part of the framework.
   * Render them as additional children inside your custom sidebar component.
   */
  sections?: Partial<Record<SidebarSectionKey, boolean>>;
  /** Label for the federated remotes section. Default: 'Connected Apps'. */
  federatedSectionLabel?: string;
}
