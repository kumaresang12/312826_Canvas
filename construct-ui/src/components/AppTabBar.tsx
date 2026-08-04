import React, { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTabManager } from '@riai/canvas-shell';
import { TabBar } from '@riai/canvas-ui';
import { useChatSyncStore, type ChatSyncStore } from '../shared/stores/chatSyncStore';
import {
  isMarkedAmsChatId,
  openDraftChat,
  openRegularChat,
  openServiceNowChat,
} from '../sidebar/openChatNavigation';
import './app-tab-bar.css';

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
  const { pathname } = useLocation();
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

  /** Draft tab — no createChat; session is created on first message (web parity). */
  const handleNewTab = useCallback(() => {
    openDraftChat(navigate);
  }, [navigate]);

  /**
   * Shell useTabManager.activateTab only navigates to the path — it does NOT pass
   * location.state.sessionId. JourneyPage still boots from state (not URL params),
   * so bare activate leaves the previous chat's journey on screen (cross-tab bleed).
   *
   * For playground chat tabs, re-open via openRegularChat / openServiceNowChat so
   * location.state.sessionId is set. Draft `/playground` must call openDraftChat
   * (not bare activateTab) or returning to the draft tab keeps the prior session.
   */
  const handleActivate = useCallback(
    (tabId: string) => {
      const tab = tabs.find((t) => t.id === tabId);
      if (!tab) return;

      const pathOnly = tab.path.split('?')[0]?.split('#')[0] ?? tab.path;
      if (pathOnly === '/playground') {
        openDraftChat(navigate);
        return;
      }

      const chatId = extractChatIdFromPath(tab.path);
      if (!chatId) {
        activateTab(tabId);
        return;
      }

      const openable = {
        chat_id: chatId,
        title: tab.label,
        project_id: null,
        journey_ids: [] as string[],
        type: null,
      };

      if (isMarkedAmsChatId(chatId)) {
        openServiceNowChat(navigate, openable);
      } else {
        openRegularChat(navigate, openable, pathname);
      }
    },
    [tabs, activateTab, navigate, pathname],
  );

  if (tabs.length === 0) return null;

  return (
    <div className="riai-shell-tab-bar">
      <TabBar
        tabs={tabs}
        activeTabId={activeTabId}
        onActivate={handleActivate}
        onClose={closeTab}
        onNew={handleNewTab}
      />
    </div>
  );
};
