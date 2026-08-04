/**
 * Observe the canvas-ui Sidebar aside and refresh list data only when the user
 * expands it (web Sidebar parity).
 */
import { useEffect, useRef } from 'react';
import type { SidebarListRefresh } from './refreshSidebarOnExpand';
import {
  isSidebarDomCollapsed,
  refreshSidebarListsOnExpand,
  shouldRefreshSidebarOnCollapseChange,
} from './refreshSidebarOnExpand';

const SIDEBAR_ROOT_SELECTOR = '.canvas-sidebar';

export function useRefreshSidebarOnExpand(refresh: SidebarListRefresh): void {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    let observer: MutationObserver | null = null;
    let wasCollapsed: boolean | null = null;
    let cancelled = false;
    let pollId = 0;

    const attach = (el: Element) => {
      wasCollapsed = isSidebarDomCollapsed(el);
      observer = new MutationObserver(() => {
        const isCollapsed = isSidebarDomCollapsed(el);
        if (
          wasCollapsed !== null &&
          shouldRefreshSidebarOnCollapseChange(wasCollapsed, isCollapsed)
        ) {
          refreshSidebarListsOnExpand(refreshRef.current);
        }
        wasCollapsed = isCollapsed;
      });
      observer.observe(el, { attributes: true, attributeFilter: ['class'] });
    };

    const tryAttach = () => {
      if (cancelled) return;
      const el = document.querySelector(SIDEBAR_ROOT_SELECTOR);
      if (el) {
        attach(el);
        return;
      }
      // Sidebar mounts after first paint in some layouts.
      pollId = window.setTimeout(tryAttach, 50);
    };

    tryAttach();

    return () => {
      cancelled = true;
      window.clearTimeout(pollId);
      observer?.disconnect();
    };
  }, []);
}
