/**
 * Web Sidebar parity: when the rail expands, re-fetch chats / projects / archive.
 * Collapse must not trigger network calls.
 *
 * @riai/canvas-ui Sidebar does not expose onCollapsedChange; it toggles
 * `canvas-sidebar--collapsed` on the aside and persists to localStorage.
 */

export type SidebarListRefresh = {
  chats: () => Promise<void>;
  projects: () => Promise<void>;
  archived: () => Promise<void>;
};

/** True only for collapsed → expanded (not mount-as-expanded, not collapse). */
export function shouldRefreshSidebarOnCollapseChange(
  wasCollapsed: boolean,
  isCollapsed: boolean,
): boolean {
  return wasCollapsed && !isCollapsed;
}

export function isSidebarDomCollapsed(el: Element): boolean {
  return el.classList.contains('canvas-sidebar--collapsed');
}

/** Fire list refreshes; errors are left to the shell refresh implementations. */
export function refreshSidebarListsOnExpand(refresh: SidebarListRefresh): void {
  void refresh.chats();
  void refresh.projects();
  void refresh.archived();
}
