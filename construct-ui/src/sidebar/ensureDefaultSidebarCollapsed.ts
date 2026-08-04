/** localStorage key used by AppSidebar → @riai/canvas-ui Sidebar. */
export const RIAI_SIDEBAR_COLLAPSED_KEY = 'riai-sidebar-collapsed';

/**
 * When the user has never toggled the sidebar, default to collapsed.
 * Sidebar only collapses when the key is exactly `'true'`; a missing key
 * would otherwise leave it expanded.
 *
 * Does not overwrite an existing preference (`'true'` or `'false'`).
 */
export function ensureDefaultSidebarCollapsed(
  storageKey: string = RIAI_SIDEBAR_COLLAPSED_KEY,
): void {
  try {
    if (localStorage.getItem(storageKey) === null) {
      localStorage.setItem(storageKey, 'true');
    }
  } catch {
    // storage unavailable — Sidebar falls back to expanded
  }
}
