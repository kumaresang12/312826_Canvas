import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';

import { useCanvasSessionStore, useConversationTitleByChatStore, useConversationTitleStore } from '../../../stores';
import { useCanvasTabStore } from '../../../stores/useCanvasTabStore';
import { useTabMetadataStore } from '../../../stores/useTabMetadataStore';
import { registerMicroFrontendTabListeners } from '../../../micro-frontends/registry';
import { getInitialDocTabs, INITIAL_ACTIVE_DOC_TAB_ID } from '../initialDocTabs';
import type { AskModeItem, DocTab } from '../types';

export interface UseCanvasDocTabsOptions {
  defaultTitle: string;
  activeChatSessionId?: string;
  onSelectChatTab?: (chatSessionId: string) => void;
  onCloseChatTab?: (chatSessionId: string) => void;
  onRequestNewChatTab?: () => void;
  onActiveTabChange?: (isJourneyTab: boolean, isAgentCreation: boolean) => void;
  setAskModeItemsByChatSession: React.Dispatch<
    React.SetStateAction<Record<string, AskModeItem[]>>
  >;
}

export function useCanvasDocTabs({
  defaultTitle,
  activeChatSessionId,
  onSelectChatTab,
  onCloseChatTab,
  onRequestNewChatTab,
  onActiveTabChange,
  setAskModeItemsByChatSession,
}: UseCanvasDocTabsOptions) {
  const [docTabs, setDocTabs] = useState<DocTab[]>(() =>
    getInitialDocTabs({ defaultTitle, activeChatSessionId }),
  );
  const [activeDocTabId, setActiveDocTabId] = useState<string>(
    INITIAL_ACTIVE_DOC_TAB_ID,
  );
  const [isAmsAskAiTabActive, setIsAmsAskAiTabActive] = useState(false);
  const handleAmsDashboardActiveTabChange = useCallback(
    (tab: 'dashboard' | 'ask-ai') => {
      setIsAmsAskAiTabActive(tab === 'ask-ai');
    },
    [],
  );

  const lastSyncedTitleRef = useRef(defaultTitle);
  const pendingChatBindingTabRef = useRef<string | null>(null);
  const handledAgentCreationLocationKeyRef = useRef<string | null>(null);
  const handledSidebarIntentLocationKeyRef = useRef<string | null>(null);
  const closingActiveChatSessionIdRef = useRef<string | null>(null);
  const lastActiveChatSessionIdRef = useRef<string | undefined>(activeChatSessionId);
  const docTabsRef = useRef(docTabs);
  const handledAmsRemediateLocationKeyRef = useRef<string | null>(null);
  const handledAmsDashboardLocationKeyRef = useRef<string | null>(null);
  const handledDashboardLocationKeyRef = useRef<string | null>(null);
  const pendingDashboardConsumeNavigateRef = useRef<(() => void) | null>(null);
  const pendingAmsConsumeNavigateRef = useRef<(() => void) | null>(null);

  const removeTabMetadata = useTabMetadataStore((state) => state.removeTabMetadata);
  const activateCanvasMcpTab = useCanvasTabStore((s) => s.activateTab);
  const closeCanvasMcpTab = useCanvasTabStore((s) => s.closeTab);
  const deactivateAllCanvasMcpTabs = useCanvasTabStore((s) => s.deactivateAllTabs);
  const getConversationTitle = useConversationTitleStore((s) => s.getConversationTitle);
  const setConversationTitle = useConversationTitleStore((s) => s.setConversationTitle);

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as {
    sessionId?: string;
    conversationTitle?: string;
    openAgentCreation?: boolean;
    openAmsRemediateChat?: boolean;
    amsChatSessionId?: string;
    openAmsDashboard?: boolean;
    openDashboard?: boolean;
  } | null;
  const isAmsRemediateIntent = locationState?.openAmsRemediateChat === true;
  const requestedSidebarChatId = locationState?.sessionId;

  // Keep the first/default tab title in sync with session title when it's the only tab (only when title actually changes)
  useEffect(() => {
    if (lastSyncedTitleRef.current === defaultTitle) return;
    lastSyncedTitleRef.current = defaultTitle;
    setDocTabs((prev) => {
      if (
        prev.length === 1 &&
        prev[0].id === "default" &&
        !prev[0].isAmsDashboard &&
        !prev[0].isDashboard &&
        !prev[0].isUserDashboard &&
        !prev[0].microFrontendId &&
        !prev[0].isMarketplace &&
        !prev[0].isProjects &&
        !prev[0].isWorklist &&
        !prev[0].isFavorites &&
        !prev[0].isAgentCreation &&
        !prev[0].isAgents
      ) {
        return [
          {
            ...prev[0],
            title: defaultTitle,
            chatSessionId: prev[0].chatSessionId ?? activeChatSessionId,
          },
        ];
      }
      return prev;
    });
  }, [defaultTitle, activeChatSessionId]);

  // Keep docTabsRef in sync with docTabs state for use in event listeners
  useEffect(() => {
    docTabsRef.current = docTabs;
  }, [docTabs]);

  // On mount: once activeChatSessionId is resolved, restore any additional tabs
  // (chat sessions + UI tabs) that were persisted before the last refresh. Runs once.
  const tabsRestoredRef = useRef(false);
  useEffect(() => {
    if (tabsRestoredRef.current) return;
    if (!activeChatSessionId) return;
    tabsRestoredRef.current = true;

    const UI_TAB_MAP: Record<string, Omit<DocTab, "id">> = {
      marketplace: { title: "Marketplace", isMarketplace: true },
      collections:  { title: "Collections",  isCollections: true },
      projects:     { title: "Projects",      isProjects: true },
      worklist:     { title: "Worklist",      isWorklist: true },
      favorites:    { title: "Favorites",     isFavorites: true },
    };

    const stored = useCanvasSessionStore.getState().persistedTabs;

    setDocTabs((prev) => {
      const existingChatIds = new Set(prev.map((t) => t.chatSessionId).filter(Boolean));
      const existingKinds = new Set<string>([
        prev.some((t) => t.isMarketplace) ? "marketplace" : "",
        prev.some((t) => t.isCollections)  ? "collections"  : "",
        prev.some((t) => t.isProjects)     ? "projects"     : "",
        prev.some((t) => t.isWorklist)     ? "worklist"     : "",
        prev.some((t) => t.isFavorites)    ? "favorites"    : "",
      ].filter(Boolean));

      const restoredTabs: DocTab[] = [];
      for (const entry of stored) {
        if (entry.startsWith("chat:")) {
          const id = entry.slice(5);
          if (id && id !== activeChatSessionId && !existingChatIds.has(id)) {
            restoredTabs.push({ id, title: "New chat", chatSessionId: id });
            existingChatIds.add(id);
          }
        } else if (entry.startsWith("ui:")) {
          const kind = entry.slice(3);
          if (kind && !existingKinds.has(kind) && UI_TAB_MAP[kind]) {
            restoredTabs.push({ id: `restored-${kind}`, ...UI_TAB_MAP[kind] });
            existingKinds.add(kind);
          }
        }
      }

      if (restoredTabs.length === 0) return prev;
      return [...prev, ...restoredTabs];
    });
  }, [activeChatSessionId]);

  // Fire the deferred AMS intent-consume navigate AFTER docTabs commits.
  // See pendingAmsConsumeNavigateRef for the full explanation.
  useEffect(() => {
    if (!pendingDashboardConsumeNavigateRef.current) return;
    const fn = pendingDashboardConsumeNavigateRef.current;
    pendingDashboardConsumeNavigateRef.current = null;
    fn();
  }, [docTabs]);

  useEffect(() => {
    if (!pendingAmsConsumeNavigateRef.current) return;
    const fn = pendingAmsConsumeNavigateRef.current;
    pendingAmsConsumeNavigateRef.current = null;
    fn();
  }, [docTabs]);

  const openAmsDashboardTab = useCallback(
    (detail: {
      tabId: string;
      chatSessionId?: string;
      chatTitle?: string;
      forceNew?: boolean;
      forceAskAi?: boolean;
      disableDashboardTab?: boolean;
      replaceDefaultIfOnlyTab?: boolean;
    }) => {
      const tabId = detail.tabId;
      const chatSessionId = detail.chatSessionId;
      const normalizedChatTitle = detail.chatTitle?.trim();
      const forceNew = detail.forceNew === true;
      const forceAskAi = detail.forceAskAi === true;
      const replaceDefaultIfOnlyTab = detail.replaceDefaultIfOnlyTab === true;
      const tabTitle = normalizedChatTitle
        ? `AMS - ${normalizedChatTitle}`
        : "AMS Dashboard";
      const activateAmsTab = (tabIdToActivate: string, sessionId?: string) => {
        setActiveDocTabId(tabIdToActivate);
        if (sessionId) {
          onSelectChatTab?.(sessionId);
        }
      };

      const existingAmsTabForChat =
        chatSessionId != null
          ? docTabsRef.current.find(
              (tab) =>
                tab.isAmsDashboard && tab.chatSessionId === chatSessionId,
            )
          : undefined;
      if (existingAmsTabForChat) {
        activateAmsTab(existingAmsTabForChat.id, chatSessionId);
        return;
      }

      const defaultTabCandidate = docTabsRef.current.find(
        (tab) => tab.id === "default",
      );
      const canReplaceDefaultTab =
        replaceDefaultIfOnlyTab &&
        forceNew &&
        docTabsRef.current.length === 1 &&
        defaultTabCandidate != null &&
        defaultTabCandidate.chatSessionId == null &&
        defaultTabCandidate.isAmsDashboard !== true &&
        defaultTabCandidate.isDashboard !== true &&
        defaultTabCandidate.isMarketplace !== true &&
        defaultTabCandidate.isProjects !== true &&
        defaultTabCandidate.isWorklist !== true &&
        defaultTabCandidate.isFavorites !== true &&
        defaultTabCandidate.isAgentCreation !== true &&
        defaultTabCandidate.isAgents !== true;

      if (canReplaceDefaultTab) {
        const shouldDisableDashboardTab = detail.disableDashboardTab ?? false;
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? {
                  ...tab,
                  title: tabTitle,
                  isAmsDashboard: true,
                  chatSessionId,
                  amsInitialChatSessionId: chatSessionId,
                  amsForceAskAi: forceAskAi,
                  amsDisableDashboardTab: shouldDisableDashboardTab,
                }
              : tab,
          ),
        );
        activateAmsTab("default", chatSessionId);
        return;
      }

      const existingAmsDashboardTab = docTabsRef.current.find(
        (tab) => tab.isAmsDashboard,
      );
      if (existingAmsDashboardTab && !forceNew) {
        activateAmsTab(
          existingAmsDashboardTab.id,
          existingAmsDashboardTab.chatSessionId,
        );
        return;
      }

      const hasExistingAmsDashboardTab = Boolean(existingAmsDashboardTab);
      const shouldDisableDashboardTab =
        detail.disableDashboardTab ?? (forceNew && hasExistingAmsDashboardTab);

      setDocTabs((prev) => {
        if (prev.some((tab) => tab.id === tabId)) {
          return prev;
        }
        return [
          ...prev,
          {
            id: tabId,
            title: tabTitle,
            isAmsDashboard: true,
            chatSessionId,
            amsInitialChatSessionId: chatSessionId,
            amsForceAskAi: forceAskAi,
            amsDisableDashboardTab: shouldDisableDashboardTab,
          },
        ];
      });
      activateAmsTab(tabId, chatSessionId);
    },
    [onSelectChatTab],
  );

  const handleAmsIncidentChatSessionChange = useCallback(
    (chatSessionId: string) => {
      const normalizedChatSessionId = chatSessionId.trim();
      if (!normalizedChatSessionId) return;

      const activeTab = docTabsRef.current.find(
        (tab) => tab.id === activeDocTabId,
      );
      if (!activeTab?.isAmsDashboard) return;

      const resolvedChatTitle = getConversationTitle(
        normalizedChatSessionId,
      )?.trim();
      const nextTitle = resolvedChatTitle
        ? `AMS - ${resolvedChatTitle}`
        : activeTab.title?.startsWith("AMS -")
          ? activeTab.title
          : "AMS Dashboard";

      setDocTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeDocTabId
            ? {
                ...tab,
                title: nextTitle,
                chatSessionId: normalizedChatSessionId,
                amsInitialChatSessionId: normalizedChatSessionId,
              }
            : tab,
        ),
      );

      onSelectChatTab?.(normalizedChatSessionId);
    },
    [activeDocTabId, onSelectChatTab],
  );

  // Open agent creation tab if openAgentCreation flag is set in location state
  useEffect(() => {
    const openAgentCreation = locationState?.openAgentCreation === true;
    if (!openAgentCreation) return;
    if (handledAgentCreationLocationKeyRef.current === location.key) {
      return;
    }
    handledAgentCreationLocationKeyRef.current = location.key;

    // Mark the default tab as agent-creation (or activate existing agent-creation tab).
    const existingAgentCreationTab = docTabs.find((tab) => tab.isAgentCreation);
    if (existingAgentCreationTab) {
      setActiveDocTabId(existingAgentCreationTab.id);
    } else {
      // Fallback: mark the default tab in-place so no second tab is created.
      setDocTabs((prev) =>
        prev.map((tab) =>
          tab.id === "default"
            ? { ...tab, title: "Agent creation", isAgentCreation: true }
            : tab,
        ),
      );
      setActiveDocTabId("default");
    }

    // Consume one-time navigation intent to prevent reopening on re-renders.
    const nextState = { ...(location.state as Record<string, unknown> | null) };
    if (nextState) {
      delete nextState.openAgentCreation;
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: nextState,
      });
    }
  }, [docTabs, location, locationState?.openAgentCreation, navigate]);

  useEffect(() => {
    const shouldOpenDashboard =
      locationState?.openDashboard === true ||
      (
        window as Window & {
          __openDashboardIntent?: boolean;
        }
      ).__openDashboardIntent === true;

    if (!shouldOpenDashboard) {
      return;
    }

    const handledKey = `${location.key}:openDashboard`;
    if (handledDashboardLocationKeyRef.current === handledKey) {
      return;
    }
    handledDashboardLocationKeyRef.current = handledKey;

    const existingDashboardTab = docTabsRef.current.find(
      (tab) => tab.isDashboard,
    );
    if (existingDashboardTab) {
      setActiveDocTabId(existingDashboardTab.id);
    } else {
      const shouldReplaceDefaultTab =
        docTabsRef.current.length === 1 &&
        docTabsRef.current[0].id === "default" &&
        !docTabsRef.current[0].chatSessionId &&
        !docTabsRef.current[0].isMarketplace &&
        !docTabsRef.current[0].isWorklist &&
        !docTabsRef.current[0].isCollections &&
        !docTabsRef.current[0].isProjects &&
        !docTabsRef.current[0].isFavorites &&
        !docTabsRef.current[0].isAmsDashboard &&
        !docTabsRef.current[0].isAgentCreation &&
        !docTabsRef.current[0].isAgents;

      if (shouldReplaceDefaultTab) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? {
                  ...tab,
                  title: "Dashboard",
                  isDashboard: true,
                }
              : tab,
          ),
        );
        setActiveDocTabId("default");
      } else {
        const tabId = `dashboard-${Date.now()}`;
        setDocTabs((prev) => [
          ...prev,
          { id: tabId, title: "Dashboard", isDashboard: true },
        ]);
        setActiveDocTabId(tabId);
      }
    }

    const nextState = { ...(location.state as Record<string, unknown> | null) };
    if (nextState) {
      delete nextState.openDashboard;
    }
    (
      window as Window & {
        __openDashboardIntent?: boolean;
      }
    ).__openDashboardIntent = false;
    const capturedPathname = location.pathname;
    const capturedSearch = location.search;
    pendingDashboardConsumeNavigateRef.current = () => {
      navigate(`${capturedPathname}${capturedSearch}`, {
        replace: true,
        state: nextState,
      });
    };
  }, [location, locationState?.openDashboard, navigate]);

  useEffect(() => {
    const shouldOpenAmsDashboard =
      locationState?.openAmsDashboard === true ||
      searchParams.get("openAmsDashboard") === "1";

    if (!shouldOpenAmsDashboard) {
      return;
    }

    const handledKey = `${location.key}:openAmsDashboard`;
    if (handledAmsDashboardLocationKeyRef.current === handledKey) {
      return;
    }
    handledAmsDashboardLocationKeyRef.current = handledKey;

    openAmsDashboardTab({
      tabId: `ams-dashboard-${Date.now()}`,
    });

    const nextState = { ...(location.state as Record<string, unknown> | null) };
    if (nextState) {
      delete nextState.openAmsDashboard;
    }

    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.delete("openAmsDashboard");
    const nextSearch = nextSearchParams.toString();

    navigate(
      `${location.pathname}${nextSearch.length > 0 ? `?${nextSearch}` : ""}`,
      {
        replace: true,
        state: nextState,
      },
    );
  }, [
    location,
    locationState?.openAmsDashboard,
    navigate,
    openAmsDashboardTab,
    searchParams,
  ]);

  useEffect(() => {
    const isQueryAmsRemediateIntent =
      searchParams.get("openAmsRemediateChat") === "1";
    const queryAmsChatSessionId =
      searchParams.get("amsChatSessionId")?.trim() ?? "";
    const routeConversationTitle =
      typeof locationState?.conversationTitle === "string"
        ? locationState.conversationTitle.trim()
        : "";
    const resolvedAmsChatSessionId =
      typeof locationState?.amsChatSessionId === "string"
        ? locationState.amsChatSessionId.trim()
        : queryAmsChatSessionId;

    const shouldOpenAmsRemediate =
      (locationState?.openAmsRemediateChat === true ||
        isQueryAmsRemediateIntent) &&
      resolvedAmsChatSessionId.length > 0;
    if (!shouldOpenAmsRemediate) return;
    const handledKey = location.key;
    if (handledAmsRemediateLocationKeyRef.current === handledKey) {
      return;
    }
    handledAmsRemediateLocationKeyRef.current = handledKey;

    if (routeConversationTitle.length > 0) {
      setConversationTitle(routeConversationTitle, resolvedAmsChatSessionId);
    }

    openAmsDashboardTab({
      tabId: `ams-dashboard-${resolvedAmsChatSessionId}`,
      chatSessionId: resolvedAmsChatSessionId,
      chatTitle: getConversationTitle(resolvedAmsChatSessionId)?.trim(),
      forceNew: true,
      forceAskAi: true,
      replaceDefaultIfOnlyTab: true,
    });

    // Defer the intent-consuming navigate until AFTER the setDocTabs update from
    // openAmsDashboardTab commits (handled in a separate docTabs useEffect below).
    // If we call navigate() here in the same tick, React Router re-renders with
    // the cleared location before docTabs reflects the AMS tab, causing the
    // activeChatSessionId sync effect to see stale tabs and create a spurious
    // normal journey tab for the same session id.
    const capturedPathname = location.pathname;
    const capturedNextState = {
      ...(location.state as Record<string, unknown> | null),
    };
    delete capturedNextState.openAmsRemediateChat;
    delete capturedNextState.amsChatSessionId;
    const capturedNextSearchParams = new URLSearchParams(searchParams);
    capturedNextSearchParams.delete("openAmsRemediateChat");
    capturedNextSearchParams.delete("amsChatSessionId");
    const capturedNextSearch = capturedNextSearchParams.toString();
    pendingAmsConsumeNavigateRef.current = () => {
      navigate(
        `${capturedPathname}${capturedNextSearch ? `?${capturedNextSearch}` : ""}`,
        { replace: true, state: capturedNextState },
      );
    };
  }, [
    location,
    locationState?.amsChatSessionId,
    locationState?.conversationTitle,
    locationState?.openAmsRemediateChat,
    navigate,
    openAmsDashboardTab,
    searchParams,
    setConversationTitle,
  ]);

  useEffect(() => {
    if (!activeChatSessionId) {
      lastActiveChatSessionIdRef.current = undefined;
      return;
    }

    if (isAmsRemediateIntent) {
      return;
    }

    const didActiveChatChange =
      lastActiveChatSessionIdRef.current !== activeChatSessionId;
    lastActiveChatSessionIdRef.current = activeChatSessionId;
    const currentActiveTab = docTabs.find((tab) => tab.id === activeDocTabId);
    const isSpecialTabActive =
      currentActiveTab !== undefined &&
      currentActiveTab.chatSessionId === undefined;

    if (currentActiveTab?.isAmsDashboard) {
      return;
    }

    // Never auto-switch away from a special tab (agent creation, marketplace, etc.)
    // that was intentionally opened via navigation state.
    if (isSpecialTabActive && currentActiveTab?.isAgentCreation) {
      // Still bind the new chatSessionId to the default/background tab so the
      // session isn't lost, but keep the agent-creation tab active.
      if (activeChatSessionId) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default" && tab.chatSessionId !== activeChatSessionId
              ? { ...tab, chatSessionId: activeChatSessionId }
              : tab,
          ),
        );
      }
      return;
    }

    // While a new tab is pending, keep it selected and do not bind it to the
    // currently active chat if that chat is still owned by another tab.
    const pendingTabId = pendingChatBindingTabRef.current;
    if (pendingTabId) {
      if (!docTabs.some((tab) => tab.id === pendingTabId)) {
        pendingChatBindingTabRef.current = null;
      } else {
        const ownerOfActiveChat = docTabs.find(
          (tab) => tab.chatSessionId === activeChatSessionId,
        );

        // Old tab chat is still active: keep pending tab selected with local title.
        if (ownerOfActiveChat && ownerOfActiveChat.id !== pendingTabId) {
          if (activeDocTabId !== pendingTabId) {
            setActiveDocTabId(pendingTabId);
          }
          return;
        }

        // New chat id is ready: bind it to pending tab exactly once.
        setDocTabs((prev) => {
          let changed = false;
          const next = prev.map((tab) => {
            if (
              tab.id === pendingTabId &&
              tab.chatSessionId !== activeChatSessionId
            ) {
              changed = true;
              return { ...tab, chatSessionId: activeChatSessionId };
            }
            return tab;
          });
          return changed ? next : prev;
        });
        if (activeDocTabId !== pendingTabId) {
          setActiveDocTabId(pendingTabId);
        }
        pendingChatBindingTabRef.current = null;
      }
      return;
    }

    // Sidebar-driven switch can set the target tab before activeChatSessionId updates.
    // Avoid forcing selection back to the previous active chat in that brief transition.
    if (
      requestedSidebarChatId &&
      requestedSidebarChatId !== activeChatSessionId
    ) {
      return;
    }

    // Clear close-transition guard once parent active chat has switched away.
    if (
      closingActiveChatSessionIdRef.current != null &&
      closingActiveChatSessionIdRef.current !== activeChatSessionId
    ) {
      closingActiveChatSessionIdRef.current = null;
    }

    const existingTab =
      docTabs.find(
        (tab) =>
          tab.id === activeDocTabId &&
          tab.chatSessionId === activeChatSessionId,
      ) ?? docTabs.find((tab) => tab.chatSessionId === activeChatSessionId);
    if (existingTab) {
      // Preserve explicit tab selection when multiple tabs belong to the same chat session
      // (for example, a journey tab and one or more MCP canvas tabs).
      if (!didActiveChatChange && existingTab.id === activeDocTabId) {
        return;
      }
      if (!didActiveChatChange && isSpecialTabActive) {
        return;
      }
      if (activeDocTabId !== existingTab.id) {
        setActiveDocTabId(existingTab.id);
      }
      return;
    }

    // During active-tab close, parent active chat updates one tick later.
    // Skip auto-recreate for the just-closed chat in that transition window.
    if (closingActiveChatSessionIdRef.current === activeChatSessionId) {
      return;
    }

    // Sidebar/recent-session navigation changed the active chat to one that is not yet
    // represented in canvas tabs. Create a new tab so each session remains isolated.
    const newTabId = `chat-${activeChatSessionId}`;
    const titleFromStore = getConversationTitle(activeChatSessionId)?.trim();
    const titleFromRouteState =
      locationState?.sessionId === activeChatSessionId
        ? locationState?.conversationTitle?.trim()
        : undefined;
    const newTabTitle =
      titleFromStore && titleFromStore.length > 0
        ? titleFromStore
        : titleFromRouteState && titleFromRouteState.length > 0
          ? titleFromRouteState
          : "New tab";

    setDocTabs((prev) => {
      if (prev.some((tab) => tab.chatSessionId === activeChatSessionId)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: newTabId,
          title: newTabTitle,
          chatSessionId: activeChatSessionId,
        },
      ];
    });

    if (activeDocTabId !== newTabId) {
      setActiveDocTabId(newTabId);
    }
  }, [
    activeChatSessionId,
    activeDocTabId,
    docTabs,
    getConversationTitle,
    isAmsRemediateIntent,
    locationState,
    requestedSidebarChatId,
  ]);

  // Sidebar recent-session clicks should resolve to a tab action exactly once per navigation.
  // This prevents close-tab flicker caused by repeatedly replaying the same location.state intent.
  useEffect(() => {
    if (isAmsRemediateIntent) {
      return;
    }

    if (handledSidebarIntentLocationKeyRef.current === location.key) {
      return;
    }

    const requestedChatId = locationState?.sessionId;
    if (!requestedChatId) return;

    // When opening agent creation, don't auto-switch to the chat tab.
    if (locationState?.openAgentCreation) return;

    handledSidebarIntentLocationKeyRef.current = location.key;

    const existingTab = docTabs.find(
      (tab) => tab.chatSessionId === requestedChatId,
    );
    if (existingTab) {
      if (activeDocTabId !== existingTab.id) {
        setActiveDocTabId(existingTab.id);
      }
      return;
    }

    const titleFromStore = getConversationTitle(requestedChatId)?.trim();
    const titleFromRouteState = locationState?.conversationTitle?.trim();
    const newTabTitle =
      titleFromStore && titleFromStore.length > 0
        ? titleFromStore
        : titleFromRouteState && titleFromRouteState.length > 0
          ? titleFromRouteState
          : "New tab";
    const newTabId = `chat-${requestedChatId}`;

    setDocTabs((prev) => {
      if (prev.some((tab) => tab.chatSessionId === requestedChatId)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: newTabId,
          title: newTabTitle,
          chatSessionId: requestedChatId,
        },
      ];
    });

    if (activeDocTabId !== newTabId) {
      setActiveDocTabId(newTabId);
    }
  }, [
    location.key,
    isAmsRemediateIntent,
    locationState?.sessionId,
    locationState?.conversationTitle,
    docTabs,
    activeDocTabId,
    getConversationTitle,
  ]);

  // Keep store + tab title in sync whenever conversation title is detected from stream/events.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{ title?: string; chatSessionId?: string }>
      ).detail;
      const detectedTitle = detail?.title?.trim();
      if (!detectedTitle) return;

      const targetChatSessionId = detail?.chatSessionId ?? activeChatSessionId;
      setConversationTitle(detectedTitle, targetChatSessionId);

      if (!targetChatSessionId) return;
      setDocTabs((prev) =>
        prev.map((tab) =>
          tab.chatSessionId === targetChatSessionId
            ? { ...tab, title: detectedTitle }
            : tab,
        ),
      );
    };

    window.addEventListener("conversation-title-detected", handler);
    return () =>
      window.removeEventListener("conversation-title-detected", handler);
  }, [activeChatSessionId, setConversationTitle]);

  const handleCloseMarketplaceTab = useCallback(() => {
    const marketplaceTab = docTabs.find((tab) => tab.isMarketplace);
    if (marketplaceTab) {
      const filtered = docTabs.filter((tab) => tab.id !== marketplaceTab.id);
      setDocTabs(
        filtered.length === 0
          ? [{ id: "default", title: defaultTitle }]
          : filtered,
      );
      setActiveDocTabId(filtered.length > 0 ? filtered[0].id : "default");
    }
  }, [docTabs, defaultTitle]);

  const handleNewDocTab = () => {
    const id = `tab-${Date.now()}`;
    pendingChatBindingTabRef.current = id;
    setDocTabs((prev) => [...prev, { id, title: "New tab" }]);
    setActiveDocTabId(id);
    onRequestNewChatTab?.();
  };

  const handleCloseDocTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    const closingTab = docTabs.find((tab) => tab.id === tabId);

    // Clear agent creation session flag when its tab is closed
    if (closingTab?.isAgentCreation) {
      sessionStorage.removeItem("agentCreationActive");
    }
    // Remove UI tab kind from persistence when it's closed
    if (closingTab?.isMarketplace) useCanvasSessionStore.getState().removePersistedTab("ui:marketplace");
    else if (closingTab?.isCollections) useCanvasSessionStore.getState().removePersistedTab("ui:collections");
    else if (closingTab?.isProjects) useCanvasSessionStore.getState().removePersistedTab("ui:projects");
    else if (closingTab?.isWorklist) useCanvasSessionStore.getState().removePersistedTab("ui:worklist");
    else if (closingTab?.isFavorites) useCanvasSessionStore.getState().removePersistedTab("ui:favorites");

    const hasSiblingTabForChat =
      closingTab?.chatSessionId != null
        ? docTabs.some(
            (tab) =>
              tab.id !== tabId &&
              tab.chatSessionId === closingTab.chatSessionId,
          )
        : false;
    const mcpTabId =
      closingTab?.isMcpCanvas === true && closingTab.id.startsWith("mcp-doc-")
        ? closingTab.id.replace(/^mcp-doc-/, "")
        : null;

    if (closingTab?.chatSessionId && mcpTabId) {
      closeCanvasMcpTab(closingTab.chatSessionId, mcpTabId);
    }

    const isClosingActiveTab = activeDocTabId === tabId;
    if (isClosingActiveTab && closingTab?.chatSessionId) {
      closingActiveChatSessionIdRef.current = closingTab.chatSessionId;
    }
    if (closingTab?.chatSessionId && !hasSiblingTabForChat) {
      removeTabMetadata(closingTab.chatSessionId);
      onCloseChatTab?.(closingTab.chatSessionId);
      const closedChatSessionId = closingTab.chatSessionId;
      setAskModeItemsByChatSession((prev) => {
        if (!(closedChatSessionId in prev)) return prev;
        const next = { ...prev };
        delete next[closedChatSessionId];
        return next;
      });
    }

    setDocTabs((prev) => {
      const filtered = prev.filter((tab) => tab.id !== tabId);

      // If closing the last tab, navigate to home
      if (filtered.length === 0) {
        navigate("/");
        return prev; // Return unchanged to avoid state update after navigation
      }

      if (activeDocTabId === tabId) {
        const nextTab = filtered[0];
        setActiveDocTabId(nextTab.id);
        if (nextTab.chatSessionId) {
          onSelectChatTab?.(nextTab.chatSessionId);
        }
      }

      return filtered;
    });
  };

  const handleSelectDocTab = (tabId: string) => {
    setActiveDocTabId(tabId);
    const selectedTab = docTabs.find((tab) => tab.id === tabId);

    const mcpTabId =
      selectedTab?.isMcpCanvas === true && selectedTab.id.startsWith("mcp-doc-")
        ? selectedTab.id.replace(/^mcp-doc-/, "")
        : null;

    if (selectedTab?.chatSessionId && mcpTabId) {
      activateCanvasMcpTab(selectedTab.chatSessionId, mcpTabId);
    } else if (selectedTab?.chatSessionId && !mcpTabId) {
      deactivateAllCanvasMcpTabs(selectedTab.chatSessionId);
    }

    if (selectedTab?.chatSessionId) {
      onSelectChatTab?.(selectedTab.chatSessionId);
    }
  };

  useEffect(() => {
    const handleOpenMarketplace = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if marketplace tab already exists
      const existingMarketplaceTab = docTabsRef.current.find(
        (tab) => tab.isMarketplace,
      );
      if (existingMarketplaceTab) {
        setActiveDocTabId(existingMarketplaceTab.id);
        return;
      }
      // Create new marketplace tab
      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "Marketplace", isMarketplace: true },
      ]);
      setActiveDocTabId(tabId);
      useCanvasSessionStore.getState().addPersistedTab("ui:marketplace");
    };
    const handleOpenCollections = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if collections tab already exists
      const existingCollectionsTab = docTabsRef.current.find(
        (tab) => tab.isCollections,
      );
      if (existingCollectionsTab) {
        setActiveDocTabId(existingCollectionsTab.id);
        return;
      }
      // Create new collections tab
      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "Collections", isCollections: true },
      ]);
      setActiveDocTabId(tabId);
      useCanvasSessionStore.getState().addPersistedTab("ui:collections");
    };
    const handleOpenProjects = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if projects tab already exists
      const existingProjectsTab = docTabsRef.current.find(
        (tab) => tab.isProjects,
      );
      if (existingProjectsTab) {
        setActiveDocTabId(existingProjectsTab.id);
        return;
      }
      // Create new projects tab
      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "Projects", isProjects: true },
      ]);
      setActiveDocTabId(tabId);
      useCanvasSessionStore.getState().addPersistedTab("ui:projects");
    };
    const handleWorklist = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if worklist tab already exists
      const existingWorklistTab = docTabsRef.current.find(
        (tab) => tab.isWorklist,
      );
      if (existingWorklistTab) {
        setActiveDocTabId(existingWorklistTab.id);
        return;
      }
      // Create new worklist tab
      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "Worklist", isWorklist: true },
      ]);
      setActiveDocTabId(tabId);
      useCanvasSessionStore.getState().addPersistedTab("ui:worklist");
    };

    const handleOpenFavorites = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if favorites tab already exists
      const existingFavoritesTab = docTabsRef.current.find(
        (tab) => tab.isFavorites,
      );
      if (existingFavoritesTab) {
        setActiveDocTabId(existingFavoritesTab.id);
        return;
      }
      // Create new favorites tab
      useCanvasSessionStore.getState().addPersistedTab("ui:favorites");
      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "Favorites", isFavorites: true },
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenDashboard = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if dashboard tab already exists
      const existingDashboardTab = docTabsRef.current.find(
        (tab) => tab.isDashboard,
      );
      if (existingDashboardTab) {
        setActiveDocTabId(existingDashboardTab.id);
        return;
      }

      const shouldReplaceDefaultTab =
        docTabsRef.current.length === 1 &&
        docTabsRef.current[0].id === "default" &&
        !docTabsRef.current[0].chatSessionId &&
        !docTabsRef.current[0].isMarketplace &&
        !docTabsRef.current[0].isWorklist &&
        !docTabsRef.current[0].isCollections &&
        !docTabsRef.current[0].isProjects &&
        !docTabsRef.current[0].isFavorites &&
        !docTabsRef.current[0].isAmsDashboard &&
        !docTabsRef.current[0].isAgentCreation &&
        !docTabsRef.current[0].isAgents;

      if (shouldReplaceDefaultTab) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? {
                  ...tab,
                  title: "Dashboard",
                  isDashboard: true,
                }
              : tab,
          ),
        );
        setActiveDocTabId("default");
        return;
      }

      // Create new dashboard tab
      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "Dashboard", isDashboard: true },
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenLegacyDashboard = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      const existingUserDashboardTab = docTabsRef.current.find(
        (tab) => tab.isUserDashboard,
      );
      if (existingUserDashboardTab) {
        setActiveDocTabId(existingUserDashboardTab.id);
        return;
      }

      const shouldReplaceDefaultTab =
        docTabsRef.current.length === 1 &&
        docTabsRef.current[0].id === "default" &&
        !docTabsRef.current[0].chatSessionId &&
        !docTabsRef.current[0].isMarketplace &&
        !docTabsRef.current[0].isWorklist &&
        !docTabsRef.current[0].isCollections &&
        !docTabsRef.current[0].isProjects &&
        !docTabsRef.current[0].isFavorites &&
        !docTabsRef.current[0].isDashboard &&
        !docTabsRef.current[0].isAmsDashboard &&
        !docTabsRef.current[0].isAgentCreation &&
        !docTabsRef.current[0].isAgents;

      if (shouldReplaceDefaultTab) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? {
                  ...tab,
                  title: "User Dashboard",
                  isUserDashboard: true,
                }
              : tab,
          ),
        );
        setActiveDocTabId("default");
        return;
      }

      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "User Dashboard", isUserDashboard: true },
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenAmsDashboard = (e: Event) => {
      const customEvent = e as CustomEvent<{
        tabId: string;
        chatSessionId?: string;
        forceNew?: boolean;
        forceAskAi?: boolean;
        disableDashboardTab?: boolean;
      }>;
      openAmsDashboardTab(customEvent.detail);
    };

    const handleOpenChatTab = (e: Event) => {
      const customEvent = e as CustomEvent<{
        tabId?: string;
        chatSessionId?: string;
        chatTitle?: string;
      }>;

      const chatSessionId = customEvent.detail?.chatSessionId?.trim();
      if (!chatSessionId) return;

      const existingTab = docTabsRef.current.find(
        (tab) => tab.chatSessionId === chatSessionId,
      );
      if (existingTab) {
        setActiveDocTabId(existingTab.id);
        onSelectChatTab?.(chatSessionId);
        return;
      }

      const titleFromStore = getConversationTitle(chatSessionId)?.trim();
      const titleFromEvent = customEvent.detail?.chatTitle?.trim();
      const nextTitle =
        titleFromStore && titleFromStore.length > 0
          ? titleFromStore
          : titleFromEvent && titleFromEvent.length > 0
            ? titleFromEvent
            : "New tab";
      const tabId = customEvent.detail?.tabId ?? `chat-${chatSessionId}`;

      if (titleFromEvent && titleFromEvent.length > 0) {
        useConversationTitleByChatStore.getState().setTitleForChat(chatSessionId, titleFromEvent);
      }

      setDocTabs((prev) => {
        if (prev.some((tab) => tab.chatSessionId === chatSessionId)) {
          return prev;
        }
        return [
          ...prev,
          {
            id: tabId,
            title: nextTitle,
            chatSessionId,
          },
        ];
      });
      setActiveDocTabId(tabId);
      onSelectChatTab?.(chatSessionId);
    };

    const handleOpenCanvasMcpTab = (e: Event) => {
      const customEvent = e as CustomEvent<{
        tabId?: string;
        title?: string;
        chatSessionId?: string;
      }>;

      const mcpTabId = customEvent.detail?.tabId;
      if (!mcpTabId) return;

      const canvasDocTabId = `mcp-doc-${mcpTabId}`;
      const nextTitle = customEvent.detail?.title?.trim() || "MCP Canvas";

      const existing = docTabsRef.current.find(
        (tab) => tab.id === canvasDocTabId,
      );
      if (existing) {
        if (existing.title !== nextTitle) {
          setDocTabs((prev) =>
            prev.map((tab) =>
              tab.id === canvasDocTabId ? { ...tab, title: nextTitle } : tab,
            ),
          );
        }
        setActiveDocTabId(canvasDocTabId);
        return;
      }

      setDocTabs((prev) => [
        ...prev,
        {
          id: canvasDocTabId,
          title: nextTitle,
          chatSessionId: customEvent.detail?.chatSessionId,
          isMcpCanvas: true,
        },
      ]);
      setActiveDocTabId(canvasDocTabId);
    };

    const handleOpenAgents = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;
      const existingTab = docTabsRef.current.find((tab) => tab.isAgents);
      if (existingTab) {
        setActiveDocTabId(existingTab.id);
        return;
      }
      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "Agents", isAgents: true },
      ]);
      setActiveDocTabId(tabId);
    };

    window.addEventListener("open-marketplace", handleOpenMarketplace);
    window.addEventListener("open-collections", handleOpenCollections);
    window.addEventListener("open-projects", handleOpenProjects);
    window.addEventListener("open-worklist", handleWorklist);
    window.addEventListener("open-favorites", handleOpenFavorites);
    window.addEventListener("open-dashboard", handleOpenDashboard);
    window.addEventListener("open-legacy-dashboard", handleOpenLegacyDashboard);
    const unregisterMicroFrontendTabs = registerMicroFrontendTabListeners({
      docTabsRef,
      setDocTabs,
      setActiveDocTabId,
    });

    window.addEventListener("open-ams-dashboard", handleOpenAmsDashboard);
    window.addEventListener("open-chat-tab", handleOpenChatTab);
    window.addEventListener("open-canvas-mcp-tab", handleOpenCanvasMcpTab);
    window.addEventListener("open-agents", handleOpenAgents);
    return () => {
      window.removeEventListener("open-marketplace", handleOpenMarketplace);
      window.removeEventListener("open-collections", handleOpenCollections);
      window.removeEventListener("open-projects", handleOpenProjects);
      window.removeEventListener("open-worklist", handleWorklist);
      window.removeEventListener("open-favorites", handleOpenFavorites);
      window.removeEventListener("open-dashboard", handleOpenDashboard);
      window.removeEventListener(
        "open-legacy-dashboard",
        handleOpenLegacyDashboard,
      );
      unregisterMicroFrontendTabs();
      window.removeEventListener("open-ams-dashboard", handleOpenAmsDashboard);
      window.removeEventListener("open-chat-tab", handleOpenChatTab);
      window.removeEventListener("open-canvas-mcp-tab", handleOpenCanvasMcpTab);
      window.removeEventListener("open-agents", handleOpenAgents);
    };
  }, [getConversationTitle, onSelectChatTab, openAmsDashboardTab]);

  const activeTab = docTabs.find((tab) => tab.id === activeDocTabId);

  useEffect(() => {
    const isAmsAskAiContext =
      activeTab?.isAmsDashboard === true && isAmsAskAiTabActive;
    const isJourneyTab =
      (!!activeTab?.chatSessionId &&
        activeTab?.isAmsDashboard !== true &&
        activeTab?.isAgentCreation !== true) ||
      isAmsAskAiContext;
    const isAgentCreation = activeTab?.isAgentCreation === true;
    onActiveTabChange?.(isJourneyTab, isAgentCreation);
  }, [activeDocTabId, docTabs, isAmsAskAiTabActive, onActiveTabChange, activeTab]);

  useEffect(() => {
    if (activeTab?.isAmsDashboard !== true) {
      setIsAmsAskAiTabActive(false);
    }
  }, [activeTab?.id, activeTab?.isAmsDashboard]);

  const isMarketplaceActive = activeTab?.isMarketplace === true;
  const isCollectionsActive = activeTab?.isCollections === true;
  const isProjectsActive = activeTab?.isProjects === true;
  const isWorklistActive = activeTab?.isWorklist === true;
  const isFavoritesActive = activeTab?.isFavorites === true;
  const isDashboardActive = activeTab?.isDashboard === true;
  const isUserDashboardActive = activeTab?.isUserDashboard === true;
  const activeMicroFrontendId = activeTab?.microFrontendId;
  const isAmsDashboardActive = activeTab?.isAmsDashboard === true;
  const isAgentCreationActive = activeTab?.isAgentCreation === true;
  const isAgentsActive = activeTab?.isAgents === true;

  return {
    docTabs,
    setDocTabs,
    activeDocTabId,
    activeTab,
    docTabsRef,
    pendingChatBindingTabRef,
    getConversationTitle,
    handleSelectDocTab,
    handleCloseDocTab,
    handleNewDocTab,
    handleCloseMarketplaceTab,
    handleAmsDashboardActiveTabChange,
    handleAmsIncidentChatSessionChange,
    openAmsDashboardTab,
    isMarketplaceActive,
    isCollectionsActive,
    isProjectsActive,
    isWorklistActive,
    isFavoritesActive,
    isDashboardActive,
    isUserDashboardActive,
    activeMicroFrontendId,
    isAmsDashboardActive,
    isAgentCreationActive,
    isAgentsActive,
  };
}
