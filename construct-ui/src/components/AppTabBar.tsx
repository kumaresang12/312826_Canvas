import React, { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTabManager, useSidebarActions } from '@riai/canvas-shell';
import { TabBar } from '@riai/canvas-ui';
import { useChatSyncStore, type ChatSyncStore } from '../shared/stores/chatSyncStore';

/**
 * Extract chatId from a playground tab path.
 * Handles: /playground/{chatId}, /playground/{chatId}?...
 */
function extractChatIdFromPath(path: string): string | null {
  const match = path.match(/^\/playground\/([a-f0-9-]+)/i);
  return match?.[1] ?? null;
}

export const AppTabBar: React.FC = () => {
  const navigate = useNavigate();
  const { createChat } = useSidebarActions();
  const { tabs, activeTabId, activateTab, closeTab, updateTabLabel } = useTabManager({
    storageKey: 'riai-tabs',
    homePath: '/home',
  });

  // Track previous store version to detect changes
  const prevVersionRef = useRef(useChatSyncStore.getState().version);

  // Subscribe to chatSyncStore for rename/delete sync
  useEffect(() => {
    const unsubscribe = useChatSyncStore.subscribe((state: ChatSyncStore, prevState: ChatSyncStore) => {
      // Skip if version hasn't changed (no actual mutation)
      if (state.version === prevVersionRef.current) return;
      prevVersionRef.current = state.version;

      // Handle renames: update tab labels for affected chats
      for (const [chatId, title] of Object.entries(state.titleByChatId)) {
        const prevTitle = prevState.titleByChatId[chatId];
        if (title !== prevTitle) {
          // Find the tab with this chatId in its path
          const tab = tabs.find((t) => extractChatIdFromPath(t.path) === chatId);
          if (tab && tab.label !== title) {
            updateTabLabel(tab.id, title);
          }
        }
      }

      // Handle deletes: close tabs for deleted chats
      for (const chatId of state.deletedChatIds) {
        if (!prevState.deletedChatIds.has(chatId)) {
          const tab = tabs.find((t) => extractChatIdFromPath(t.path) === chatId);
          if (tab) {
            closeTab(tab.id);
          }
        }
      }
    });

    return unsubscribe;
  }, [tabs, updateTabLabel, closeTab]);

  const handleNewTab = useCallback(async () => {
    // Create a new chat via the API (same as sidebar "Start new chat")
    const result = await createChat();
    if (result) {
      navigate(`/playground/${result.chatId}`, { state: { tabLabel: 'New chat' } });
    }
  }, [createChat, navigate]);

  if (tabs.length === 0) return null;

  return (
    <TabBar
      tabs={tabs}
      activeTabId={activeTabId}
      onActivate={activateTab}
      onClose={closeTab}
      onNew={() => void handleNewTab()}
    />
  );
};
