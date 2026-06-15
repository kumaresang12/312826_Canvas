import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import type { JourneyExecutionTimingResponse } from '../../api/session-api';
import { useFlowKindStore } from '../../stores/useFlowKindStore';
import { useCanvasStore } from '../../stores/useCanvasStore';
import { useTabContentStore } from '../../stores';
import { useTabUiStore } from '../../stores/useTabUiStore';
import type { CanvasProps } from './types';
import type { AskModeItem, CanvasToastState } from './types';
import { useCanvasDocTabs } from './hooks/useCanvasDocTabs';
import { useCanvasJourneyState } from './hooks/useCanvasJourneyState';
import { useCanvasPanelState } from './hooks/useCanvasPanelState';
import { useCanvasStreamSync } from './hooks/useCanvasStreamSync';

export function useCanvasController(props: CanvasProps) {
  const {
    error = null,
    onRetry,
    sessionTitle,
    sessionJourneyId,
    sessionProjectId,
    activeChatSessionId,
    onRequestNewChatTabStart,
    journeyStatus,
    onActiveTabChange,
  } = props;

  const defaultTitle = sessionTitle || 'New tab';
  const isCanvasWorkspaceFlow = useFlowKindStore((s) => s.isCanvasWorkspace);
  const hasCanvasViews = useCanvasStore((s) => s.views.length > 0);
  const isCanvasWorkspace = isCanvasWorkspaceFlow || hasCanvasViews;

  const location = useLocation();
  const locationState = location.state as {
    sessionId?: string;
    isReadOnly?: boolean;
    chatType?: string;
  } | null;
  const isReadOnly = locationState?.isReadOnly === true;
  const isCollabChatFromNavigation =
    locationState?.chatType === 'collab-chat' &&
    (!locationState?.sessionId || locationState.sessionId === activeChatSessionId);
  const isCollabChat = useTabContentStore(
    (state) =>
      isCollabChatFromNavigation ||
      (activeChatSessionId
        ? (state.contentByChatId[activeChatSessionId]?.chatType ?? null) ===
          'collab-chat'
        : false),
  );

  const [journeyTimingById, setJourneyTimingById] = useState<
    Record<string, JourneyExecutionTimingResponse | null>
  >({});
  const [journeyRunStarted, setJourneyRunStarted] = useState(false);
  const [askModeItemsByChatSession, setAskModeItemsByChatSession] = useState<
    Record<string, AskModeItem[]>
  >({});
  const askModeItems = useMemo<AskModeItem[]>(() => {
    if (!activeChatSessionId) return [];
    return askModeItemsByChatSession[activeChatSessionId] ?? [];
  }, [askModeItemsByChatSession, activeChatSessionId]);

  const [askModeCopied, setAskModeCopied] = useState(false);
  const [askModeCopyToast, setAskModeCopyToast] = useState<{
    title: string;
    message: string;
    variant: 'success' | 'error' | 'info';
  } | null>(null);
  const [journeySaveToast, setJourneySaveToast] = useState<CanvasToastState | null>(
    null,
  );
  const askModeCopyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const askModePanelBodyRef = useRef<HTMLDivElement>(null);

  const getSelectedAgent = useTabUiStore((state) => state.getSelectedAgent);
  const activeSelectedAgent = useMemo(() => {
    if (!activeChatSessionId) return null;
    return getSelectedAgent(activeChatSessionId);
  }, [activeChatSessionId, getSelectedAgent]);
  const isAskModeSession =
    activeSelectedAgent === 'Ask' ||
    (activeSelectedAgent == null && askModeItems.length > 0);

  const docTabsApi = useCanvasDocTabs({
    defaultTitle,
    activeChatSessionId,
    onSelectChatTab: props.onSelectChatTab,
    onCloseChatTab: props.onCloseChatTab,
    onRequestNewChatTab: props.onRequestNewChatTab,
    onActiveTabChange,
    setAskModeItemsByChatSession,
  });

  const journeyApi = useCanvasJourneyState({
    activeChatSessionId,
    sessionJourneyId,
    sessionProjectId,
    journeyStatus,
    docTabs: docTabsApi.docTabs,
    activeDocTabId: docTabsApi.activeDocTabId,
    pendingChatBindingTabRef: docTabsApi.pendingChatBindingTabRef,
    journeyTimingById,
    setJourneyTimingById,
    journeyRunStarted,
    setJourneyRunStarted,
    isCanvasWorkspace,
    isAskModeSession,
    setJourneySaveToast,
  });

  const panelsApi = useCanvasPanelState({
    activeChatSessionId,
    sessionProjectId,
    sessionJourneyId,
    docTabs: docTabsApi.docTabs,
    activeDocTabId: docTabsApi.activeDocTabId,
    pendingChatBindingTabRef: docTabsApi.pendingChatBindingTabRef,
    resolvedJourneyId: journeyApi.resolvedJourneyId,
    hierarchicalDocument: journeyApi.hierarchicalDocument,
  });

  useCanvasStreamSync({
    activeChatSessionId,
    sessionJourneyId,
    sessionProjectId,
    resolvedJourneyId: journeyApi.resolvedJourneyId,
    hasActiveDocTabSessionSnapshot: journeyApi.hasActiveDocTabSessionSnapshot,
    activeDocTabSessionSnapshot: journeyApi.activeDocTabSessionSnapshot,
    setDocTabs: docTabsApi.setDocTabs,
    setAskModeItemsByChatSession,
    setJourneyRunStarted,
    setShowProjectConfigurationForActiveChat:
      panelsApi.setShowProjectConfigurationForActiveChat,
    openProjectConfigurationForActiveChat:
      panelsApi.openProjectConfigurationForActiveChat,
    showProjectConfiguration: panelsApi.showProjectConfiguration,
    reloadHierarchicalJourney: journeyApi.reloadHierarchicalJourney,
  });

  useEffect(() => {
    return () => {
      if (askModeCopyTimeoutRef.current) {
        clearTimeout(askModeCopyTimeoutRef.current);
      }
    };
  }, []);

  return {
    error,
    onRetry,
    onRequestNewChatTabStart,
    sessionTitle,
    isFullscreen: false,
    ...docTabsApi,
    ...journeyApi,
    ...panelsApi,
    activeChatSessionId,
    sessionProjectId,
    journeyRunStarted,
    askModeItems,
    askModeCopied,
    isAskModeSession,
    isCanvasWorkspace,
    isReadOnly,
    isCollabChat,
    askModePanelBodyRef,
    setAskModeCopyToast,
    setAskModeCopied,
    askModeCopyTimeoutRef,
    askModeCopyToast,
    journeySaveToast,
    setJourneySaveToast,
  };
}

export type CanvasViewModel = ReturnType<typeof useCanvasController>;
