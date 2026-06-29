/**
 * @riai/canvas-shell/sidebar — headless sidebar core.
 *
 * Provides the data layer for the shell sidebar without shipping any UI.
 * Consumers can:
 *   1. Import the shell's default <Sidebar /> component (already wired) — zero config.
 *   2. Import these hooks + implement SidebarDataAdapter to build a fully custom sidebar.
 *
 * Types (ChatEntry, ProjectEntry, SidebarDataAdapter, etc.) are exported from
 * '@riai/canvas-contracts' — import them from there.
 */
export { SidebarDataProvider, SidebarDataContext, useSidebarContext } from './SidebarDataContext';
export type { SidebarDataContextValue, SidebarLoadingState, SidebarErrorState, SidebarRefreshFns } from './SidebarDataContext';
export { useSidebarData } from './useSidebarData';
export { useSidebarActions } from './useSidebarActions';
export {
  selectRecentChats,
  selectServiceNowChats,
  selectCollabChats,
  selectFavoritedProjectIds,
  selectFavoritedChatIds,
  isProjectOwner,
  isProjectEditable,
} from './selectors';

export { useFederatedSidebar } from './useFederatedSidebar';
export type { FederatedSidebarItem } from './useFederatedSidebar';
