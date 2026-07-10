import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Converts a URL path to a human-readable tab label.
 * Title-cases the last non-empty path segment and replaces hyphens with spaces.
 *
 * Examples:
 *   /home/dashboard   → "Dashboard"
 *   /home             → "Home"
 *   /home/my-projects → "My Projects"
 *   /                 → "Home"
 */
export function pathToLabel(path: string): string {
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return 'Home';
  const last = segments[segments.length - 1];
  return last
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// ── Types ────────────────────────────────────────────────────────────────────

export interface Tab {
  id: string;
  path: string;
  label: string;
  icon?: string;
  closable: boolean;
}

export interface UseTabManagerOptions {
  /** sessionStorage key for tab persistence. Defaults to 'canvas-tabs'. */
  storageKey?: string;
  /** Path to navigate to when the last tab is closed. Defaults to '/'. */
  homePath?: string;
}

interface TabManagerState {
  tabs: Tab[];
  activeTabId: string | null;
}

interface UseTabManagerResult {
  tabs: Tab[];
  activeTabId: string | null;
  activateTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  updateTabLabel: (tabId: string, label: string) => void;
}

// ── Storage helpers ──────────────────────────────────────────────────────────

function readStorage(key: string): TabManagerState | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as TabManagerState;
  } catch {
    return null;
  }
}

function writeStorage(key: string, state: TabManagerState): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore write errors (private browsing, quota exceeded, etc.)
  }
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useTabManager(options: UseTabManagerOptions = {}): UseTabManagerResult {
  const { storageKey = 'canvas-tabs', homePath = '/' } = options;

  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();

  // Flag: navigation was triggered internally by the hook — skip the effect once
  const internalNavRef = useRef(false);

  // Initialise from sessionStorage (or empty)
  const [state, setStateRaw] = useState<TabManagerState>(() => {
    return readStorage(storageKey) ?? { tabs: [], activeTabId: null };
  });

  // Wrap setState so every update also writes to sessionStorage
  const setState = useCallback(
    (updater: TabManagerState | ((prev: TabManagerState) => TabManagerState)) => {
      setStateRaw((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        writeStorage(storageKey, next);
        return next;
      });
    },
    [storageKey],
  );

  // ── React to location changes ────────────────────────────────────────────
  useEffect(() => {
    // Skip if navigation was triggered by this hook
    if (internalNavRef.current) {
      internalNavRef.current = false;
      return;
    }

    const path = location.pathname;

    setState((prev) => {
      // REPLACE navigation (e.g. JourneyPage redirecting /playground → /playground/{chatId})
      // — update the active tab's path/label in-place rather than opening a second tab.
      if (navigationType === 'REPLACE' && prev.activeTabId) {
        const activeTab = prev.tabs.find((t) => t.id === prev.activeTabId);
        if (activeTab && activeTab.path !== path) {
          // Don't downgrade from a specific path to a generic parent path.
          // e.g., if tab has /playground/abc123 and REPLACE navigates to /playground,
          // keep the more specific /playground/abc123 path to preserve tab identity.
          // JourneyPage does this when it loads — it REPLACEs to /playground while
          // storing the chat ID in location.state, but we need the ID in the path
          // for tab matching to work.
          const isDowngrade = activeTab.path.startsWith(path + '/');
          if (isDowngrade) {
            return prev; // Keep existing path, don't update
          }

          const label =
            (location.state as { tabLabel?: string } | null)?.tabLabel ?? pathToLabel(path);
          return {
            ...prev,
            tabs: prev.tabs.map((t) =>
              t.id === prev.activeTabId ? { ...t, path, label } : t,
            ),
          };
        }
        return prev;
      }

      // PUSH / POP: create a new tab or activate an existing one
      const existing = prev.tabs.find((t) => t.path === path);
      if (existing) {
        return { ...prev, activeTabId: existing.id };
      }

      const label =
        (location.state as { tabLabel?: string } | null)?.tabLabel ?? pathToLabel(path);
      const icon = (location.state as { tabIcon?: string } | null)?.tabIcon;

      const newTab: Tab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        path,
        label,
        ...(icon ? { icon } : {}),
        closable: true,
      };

      return {
        tabs: [...prev.tabs, newTab],
        activeTabId: newTab.id,
      };
    });
  }, [location.pathname, location.state, navigationType, setState]);

  // ── activateTab ──────────────────────────────────────────────────────────
  const activateTab = useCallback(
    (tabId: string) => {
      setState((prev) => {
        const tab = prev.tabs.find((t) => t.id === tabId);
        if (!tab) return prev;
        internalNavRef.current = true;
        navigate(tab.path);
        return { ...prev, activeTabId: tabId };
      });
    },
    [navigate, setState],
  );

  // ── closeTab ─────────────────────────────────────────────────────────────
  const closeTab = useCallback(
    (tabId: string) => {
      setState((prev) => {
        const idx = prev.tabs.findIndex((t) => t.id === tabId);
        if (idx === -1) return prev;

        const newTabs = prev.tabs.filter((t) => t.id !== tabId);
        const wasActive = prev.activeTabId === tabId;

        if (!wasActive) {
          return { tabs: newTabs, activeTabId: prev.activeTabId };
        }

        // Closed tab was active → navigate to adjacent tab or homePath
        const nextTab = newTabs[idx] ?? newTabs[idx - 1];
        internalNavRef.current = true;
        navigate(nextTab ? nextTab.path : homePath);

        return {
          tabs: newTabs,
          activeTabId: nextTab ? nextTab.id : null,
        };
      });
    },
    [navigate, homePath, setState],
  );

  // ── updateTabLabel ───────────────────────────────────────────────────────
  const updateTabLabel = useCallback(
    (tabId: string, label: string) => {
      setState((prev) => ({
        ...prev,
        tabs: prev.tabs.map((t) => (t.id === tabId ? { ...t, label } : t)),
      }));
    },
    [setState],
  );

  return {
    tabs: state.tabs,
    activeTabId: state.activeTabId,
    activateTab,
    closeTab,
    updateTabLabel,
  };
}
