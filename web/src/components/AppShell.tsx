import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { RightPanelProvider } from '../contexts/RightPanelContext';
import { StrategyFlowChannelProvider, useStrategyFlowChannel } from '../contexts/StrategyFlowChannelContext';
import { StrategyFlowStoreProvider } from '../contexts/StrategyFlowStoreContext';
import type { ChatMessage } from '../hooks/useSession';
import { useChatTabs } from '../hooks/useChatTabs';
import { useSession } from '../hooks/useSession';

import { stepsArrayToStrategyFlowDocument } from '../utils/strategyFlowFromSteps';

import Canvas from './Canvas';
import Header from './Header';
import RightPanel from './RightPanel';
import Sidebar from './Sidebar';

/**
 * Emits strategy flow from chat messages to the canvas channel.
 * When a message has structuredData.strategyFlow or structuredData.steps, load it into the channel.
 */
function useEmitStrategyFlowFromChat(messages: ChatMessage[]) {
  const { loadStrategyFlowFromChat } = useStrategyFlowChannel();
  const lastEmittedMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    const list = messages ?? [];
    for (let i = list.length - 1; i >= 0; i--) {
      const msg = list[i];
      if (msg.role !== 'assistant' || !msg.structuredData) continue;
      const { strategyFlow, steps } = msg.structuredData;
      if (strategyFlow) {
        if (lastEmittedMessageIdRef.current === msg.id) break;
        lastEmittedMessageIdRef.current = msg.id;
        loadStrategyFlowFromChat(strategyFlow);
        break;
      }
      if (steps && steps.length > 0) {
        if (lastEmittedMessageIdRef.current === msg.id) break;
        lastEmittedMessageIdRef.current = msg.id;
        const doc = stepsArrayToStrategyFlowDocument(steps);
        loadStrategyFlowFromChat(doc);
        break;
      }
    }
  }, [messages, loadStrategyFlowFromChat]);
}

/**
 * Application Shell Layout Component
 *
 * Implements the main layout structure with:
 * - Header (56px fixed height)
 * - Left Sidebar (existing navigation)
 * - Middle Canvas Area (1fr)
 * - Right Chat Panel (360px fixed width)
 *
 * Integrates session management and multi-tab chat support.
 * Establishes emit/listener connection: chat → strategy flow channel → canvas.
 */
const AppShellInner: React.FC = () => {
  const location = useLocation();
  const {
    session,
    status,
    error,
    isLoading,
    retry,
    initializeSession,
    resumeSession,
    sendMessage,
    isStreaming,
  } = useSession();
  const { tabs, activeTab, addTab, removeTab, setActiveTab, updateTabSession } = useChatTabs();
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);

  // Messages for active tab (used for emit: strategy flow from chat → canvas)
  const activeTabMessagesForEmit =
    activeTab?.session?.messages ||
    (activeTab?.sessionId === session?.sessionId ? session?.messages : null) ||
    [];
  useEmitStrategyFlowFromChat(activeTabMessagesForEmit);

  // Initialize default session on mount if no tabs exist
  // BUT only if we don't have a sessionId from location state (to prevent creating duplicate sessions)
  useEffect(() => {
    if (tabs.length === 0 && status === 'idle' && !isLoading && !session) {
      // Don't initialize if we're coming from HomePage with a sessionId
      // The useSession hook will handle resuming the session
      const locationState = (location.state as { sessionId?: string } | null)?.sessionId;
      if (!locationState) {
        initializeSession();
      }
    }
  }, [tabs.length, status, isLoading, session, initializeSession, location.state]);

  // Add tab when session is ready (with deduplication to prevent multiple tabs/windows)
  useEffect(() => {
    if (session?.sessionId && status === 'ready') {
      const existingTab = tabs.find((tab) => tab.sessionId === session.sessionId);
      if (!existingTab) {
        // Prevent duplicate session creation across tabs/windows
        // addTab already handles deduplication internally
        addTab(session.sessionId, 'Identify...');
        // Exit fullscreen when a new tab is created
        if (isCanvasFullscreen) {
          setIsCanvasFullscreen(false);
        }
      } else {
        // Only update if session data actually changed to prevent infinite loops
        const sessionChanged =
          existingTab.session?.sessionId !== session.sessionId ||
          existingTab.session?.messages?.length !== session.messages?.length ||
          JSON.stringify(existingTab.session?.messages) !== JSON.stringify(session.messages);

        if (sessionChanged) {
          // Update existing tab with latest session data (ensures Canvas ↔ Chat sync)
          // Both Canvas and Chat read from the same session object
          updateTabSession(existingTab.id, session);
        }

        // Switch to this tab if not already active
        if (activeTab?.id !== existingTab.id) {
          setActiveTab(existingTab.id);
        }
      }
    }
  }, [
    session?.sessionId,
    status,
    // Don't include tabs in deps to prevent infinite loop - we check it inside
    addTab,
    activeTab?.id,
    updateTabSession,
    setActiveTab,
    isCanvasFullscreen,
  ]);

  // When active tab changes, load/resume that tab's session if it doesn't have data
  useEffect(() => {
    if (activeTab && activeTab.sessionId) {
      // If active tab already has session data, we're good
      if (
        activeTab.session &&
        activeTab.session.messages &&
        activeTab.session.messages.length > 0
      ) {
        return;
      }
      // Also check if the current session matches and has messages - don't reset if it does
      if (
        session?.sessionId === activeTab.sessionId &&
        session?.messages &&
        session.messages.length > 0
      ) {
        return;
      }
      // Otherwise, resume the session for this tab
      // This will load the session data and update the tab
      resumeSession(activeTab.sessionId).catch(() => {
        // If resume fails, the error will be handled by useSession
      });
    }
  }, [activeTab, activeTab?.sessionId, activeTab?.session, resumeSession, session]);

  // Update active tab when session changes (ensures Canvas ↔ Chat desync prevention)
  // Both components hydrate from the same session payload
  // Only update if messages actually changed to prevent infinite loops
  useEffect(() => {
    if (activeTab && session && status === 'ready' && activeTab.sessionId === session.sessionId) {
      // Check if session data actually changed
      const sessionChanged =
        activeTab.session?.messages?.length !== session.messages?.length ||
        JSON.stringify(activeTab.session?.messages) !== JSON.stringify(session.messages);

      if (sessionChanged) {
        // Only update if session matches active tab to prevent desync
        // This ensures Canvas and Chat always show the same session data
        updateTabSession(activeTab.id, session);
      }
    }
  }, [activeTab, session, status, updateTabSession]);

  // Auto-enable fullscreen when all tabs are closed (but not on initial mount)
  // This effect handles the case where tabs are removed via other means
  useEffect(() => {
    if (tabs.length === 0 && !isCanvasFullscreen && status !== 'idle') {
      // Use a small timeout to batch with other state updates and prevent flickering
      const timeoutId = setTimeout(() => {
        setIsCanvasFullscreen(true);
      }, 0);
      return () => clearTimeout(timeoutId);
    }
    return undefined;
  }, [tabs.length, isCanvasFullscreen, status]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      const isLastTab = tabs.length === 1;

      // Remove the tab - this will update tabs state
      removeTab(tabId);

      // If closing the last tab, enable fullscreen mode for canvas
      // Batch this update with the tab removal to prevent flickering
      if (isLastTab) {
        // Use setTimeout to ensure this runs after removeTab's state update
        setTimeout(() => {
          setIsCanvasFullscreen(true);
        }, 0);
      }
    },
    [tabs.length, removeTab]
  );

  const handleNewTab = async () => {
    // Create a new session for the new tab
    // This will trigger session initialization
    // The new session will automatically create a new tab when ready
    await initializeSession();
  };

  const handleFullscreenToggle = (isFullscreen: boolean) => {
    setIsCanvasFullscreen(isFullscreen);
    // If exiting fullscreen and no tabs exist, create a new tab
    if (!isFullscreen && tabs.length === 0) {
      handleNewTab();
    }
  };

  // Get messages for active tab - prioritize tab's session data
  const activeTabMessages =
    activeTab?.session?.messages ||
    (activeTab?.sessionId === session?.sessionId ? session?.messages : []) ||
    [];

  // Get session title for active tab
  const getActiveTabTitle = () => {
    if (activeTab?.session?.journeyId) {
      return `Reinvent Strategy - ${activeTab.session.journeyId}`;
    }
    if (session?.journeyId) {
      return `Reinvent Strategy - ${session.journeyId}`;
    }
    return 'Reinvent Strategy - Citibank Account';
  };

  const activeTabTitle = getActiveTabTitle();

  return (
    <RightPanelProvider>
      <div className={`app-shell ${isCanvasFullscreen ? 'app-shell--canvas-fullscreen' : ''}`}>
        <Header />
        {!isCanvasFullscreen && <Sidebar />}
        <Canvas
          isLoading={isLoading}
          error={error}
          onRetry={retry}
          sessionTitle={activeTabTitle}
          onFullscreenToggle={handleFullscreenToggle}
          canvasState={activeTab?.session?.canvasState || session?.canvasState}
        />
        {!isCanvasFullscreen && (
          <RightPanel
            chatProps={{
              tabs,
              activeTab,
              messages: activeTabMessages,
              isLoading,
              isStreaming,
              onCloseTab: handleCloseTab,
              onSetActiveTab: setActiveTab,
              onSendMessage: sendMessage,
            }}
          />
        )}
      </div>
    </RightPanelProvider>
  );
};

/**
 * App shell with strategy flow store (single source of truth) and channel (chat → store).
 */
const AppShell: React.FC = () => (
  <StrategyFlowStoreProvider>
    <StrategyFlowChannelProvider>
      <AppShellInner />
    </StrategyFlowChannelProvider>
  </StrategyFlowStoreProvider>
);

export default AppShell;
