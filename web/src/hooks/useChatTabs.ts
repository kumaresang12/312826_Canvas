import { useCallback, useEffect, useMemo, useState } from 'react';

import type { SessionData } from './useSession';

export interface ChatTab {
  id: string;
  sessionId: string;
  label: string;
  session: SessionData | null;
  isActive: boolean;
}

interface UseChatTabsReturn {
  tabs: ChatTab[];
  activeTabId: string | null;
  addTab: (sessionId: string, label?: string) => void;
  removeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  getTabBySessionId: (sessionId: string) => ChatTab | undefined;
  activeTab: ChatTab | null;
  updateTabSession: (tabId: string, session: SessionData | null) => void;
}

/**
 * Hook for managing multiple chat session tabs
 * Handles tab creation, removal, and switching
 */
export const useChatTabs = (): UseChatTabsReturn => {
  const [tabs, setTabs] = useState<ChatTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  // Add a new tab (deduplicates if sessionId already exists)
  const addTab = useCallback((sessionId: string, label?: string) => {
    setTabs((prevTabs) => {
      // Check if tab already exists
      const existingTab = prevTabs.find((tab) => tab.sessionId === sessionId);
      if (existingTab) {
        // Switch to existing tab instead of creating duplicate
        setActiveTabId(existingTab.id);
        return prevTabs;
      }

      const newTab: ChatTab = {
        id: `tab-${Date.now()}-${Math.random()}`,
        sessionId,
        label: label || `Session ${prevTabs.length + 1}`,
        session: null,
        isActive: false,
      };

      setActiveTabId(newTab.id);
      return [...prevTabs, newTab];
    });
  }, []);

  // Remove a tab and clean up state (prevents memory leaks)
  const removeTab = useCallback(
    (tabId: string) => {
      setTabs((prevTabs) => {
        const tabToRemove = prevTabs.find((tab) => tab.id === tabId);
        if (!tabToRemove) {
          return prevTabs; // Tab doesn't exist, no change needed
        }

        const filtered = prevTabs.filter((tab) => tab.id !== tabId);

        // Handle active tab switching synchronously but after tabs update
        // This prevents flickering by ensuring state updates are coordinated
        if (activeTabId === tabId) {
          if (filtered.length > 0) {
            // Switch to tab at same index, or last tab if removed was last
            const removedIndex = prevTabs.findIndex((tab) => tab.id === tabId);
            const newActiveIndex = Math.min(removedIndex, filtered.length - 1);
            // Use React's automatic batching - this will be batched with setTabs
            setActiveTabId(filtered[newActiveIndex].id);
          } else {
            setActiveTabId(null);
          }
        }

        return filtered;
      });
    },
    [activeTabId]
  );

  // Set active tab
  const setActiveTab = useCallback((tabId: string) => {
    setActiveTabId(tabId);
    setTabs((prevTabs) =>
      prevTabs.map((tab) => ({
        ...tab,
        isActive: tab.id === tabId,
      }))
    );
  }, []);

  // Get tab by session ID
  const getTabBySessionId = useCallback(
    (sessionId: string) => {
      return tabs.find((tab) => tab.sessionId === sessionId);
    },
    [tabs]
  );

  // Update tab session data
  const updateTabSession = useCallback((tabId: string, session: SessionData | null) => {
    setTabs((prevTabs) => prevTabs.map((tab) => (tab.id === tabId ? { ...tab, session } : tab)));
  }, []);

  // Update active tab when activeTabId changes
  useEffect(() => {
    if (activeTabId) {
      setTabs((prevTabs) =>
        prevTabs.map((tab) => ({
          ...tab,
          isActive: tab.id === activeTabId,
        }))
      );
    }
  }, [activeTabId]);

  // Active tab - computed after tabs are updated
  const activeTab = useMemo(() => {
    return tabs.find((tab) => tab.id === activeTabId) || null;
  }, [tabs, activeTabId]);

  return {
    tabs,
    activeTabId,
    addTab,
    removeTab,
    setActiveTab,
    getTabBySessionId,
    activeTab,
    updateTabSession,
  };
};
