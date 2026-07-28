import { EllipseLoader, Typography } from "@reinvention-ai/canvas-core";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { useCreateChatSession } from "../api/session-api";
import AppShell from "../components/AppShell";
import { useWorkspaceAllowedActions } from "../hooks/useWorkspaceAllowedActions";
import TemplatePreviewPage from "./TemplatePreviewPage";
import { ROUTE_PATHS } from "../router/paths";
import { ACTION_NAMES } from "../workspace/actionScopeMapping";
import {
  useCanvasSessionStore,
  getChatIdsFromPersistedTabs,
  CANVAS_ACTIVE_CHAT_TAB_KEY,
  isBrowserPageReload,
  shouldRestoreTabPersistence,
  clearCanvasTabPersistence,
  readPersistedTabsFromStorage,
  getBootstrapChatIdFromPersistence,
  isDashboardOnlyReload,
  stripPlaygroundShellIntents,
} from "../stores/canvasSessionStore";

const CANVAS_EMPTY_DRAFT_RELOAD_REDIRECT_KEY =
  "canvas-empty-draft-reload-redirect";

/**
 * Strategy Page (Playground)
 *
 * Renders the AppShell layout on `/playground` only (session id lives in
 * location.state + sessionStorage, never in the URL path).
 * Maintains an in-memory list of active/created playground chat sessions.
 * Initial message from Home is sent once via location state.
 */
const JourneyPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const workspaceAllowedActions = useWorkspaceAllowedActions();
  const canCreateChatSession = workspaceAllowedActions.has(
    ACTION_NAMES.CAN_CREATE_CHAT_SESSION,
  );
  const createChatSession = useCreateChatSession();
  const sharedTemplatePreviewId = (
    location.state as { sharedTemplatePreview?: { templateId?: string } } | null
  )?.sharedTemplatePreview?.templateId;
  const [playgroundBootstrap] = useState(() => ({
    chatId: getBootstrapChatIdFromPersistence(),
    dashboardOnly: isDashboardOnlyReload(),
  }));
  const [shouldGoHomeAfterDraftOnlyRefresh] = useState(() => {
    try {
      return (
        isBrowserPageReload() &&
        sessionStorage.getItem(CANVAS_EMPTY_DRAFT_RELOAD_REDIRECT_KEY) === "1"
      );
    } catch {
      return false;
    }
  });
  const isDashboardIntent =
    (
      location.state as {
        openDashboard?: boolean;
      } | null
    )?.openDashboard === true ||
    (
      window as Window & {
        __openDashboardIntent?: boolean;
      }
    ).__openDashboardIntent === true;

  const isAgentCreationIntent =
    (location.state as { openAgentCreation?: boolean } | null)
      ?.openAgentCreation === true;

  const [currentChatID, setCurrentChatID] = useState<string | null>(
    () => playgroundBootstrap.chatId,
  );
  const persistedTabs = useCanvasSessionStore((s) => s.persistedTabs);
  const playgroundChatSessions = useMemo(() => {
    const fromStorage = getChatIdsFromPersistedTabs(readPersistedTabsFromStorage());
    const fromStore = getChatIdsFromPersistedTabs(persistedTabs);
    return Array.from(new Set([...fromStorage, ...fromStore]));
  }, [persistedTabs]);
  const addPersistedTab = useCanvasSessionStore((s) => s.addPersistedTab);
  const removePersistedTab = useCanvasSessionStore((s) => s.removePersistedTab);
  const [isPageLoading, setIsPageLoading] = useState(
    () => !playgroundBootstrap.chatId && !playgroundBootstrap.dashboardOnly,
  );
  const [error, setError] = useState<Error | null>(null);
  /** Once playground shell has mounted, keep it up when only UI tabs (e.g. Dashboard) remain. */
  const playgroundShellMountedRef = useRef(
    isDashboardIntent ||
      isAgentCreationIntent ||
      playgroundBootstrap.dashboardOnly ||
      playgroundBootstrap.chatId != null,
  );

  const locationStateRef = useRef(location.state);
  const createChatSessionRef = useRef(createChatSession);
  const canCreateChatSessionRef = useRef(canCreateChatSession);
  const navigateRef = useRef(navigate);
  const dashboardModeRef = useRef(
    isDashboardIntent || playgroundBootstrap.dashboardOnly,
  );
  const agentCreationModeRef = useRef(isAgentCreationIntent);
  const initInFlightRef = useRef(false);
  const initKeyRef = useRef<string | null>(null);
  const createdSessionIdRef = useRef<string | null>(null);
  const currentChatIDRef = useRef<string | null>(null);
  /** Tab-bar selection in flight — blocks stale location.state.sessionId from reverting the session. */
  const pendingTabBarSessionRef = useRef<string | null>(null);
  /**
   * The most recently closed active chat ID. Guards the initialization effect
   * against re-hydrating the closed session via a stale location.state.sessionId
   * when currentChatID transitions through null after tab close.
   */
  const justClosedChatIdRef = useRef<string | null>(null);

  useEffect(() => {
    currentChatIDRef.current = currentChatID;
    if (currentChatID) {
      playgroundShellMountedRef.current = true;
      // Lift the guard once a new session is active.
      justClosedChatIdRef.current = null;
    }
  }, [currentChatID]);

  useEffect(() => {
    locationStateRef.current = location.state;
    const chatInitiator = (location.state as { chatInitiator?: string } | null)
      ?.chatInitiator;
    if (chatInitiator === "home" && !currentChatID) {
      clearCanvasTabPersistence();
    }
  }, [location.state, currentChatID]);

  useEffect(() => {
    if (isDashboardIntent) {
      dashboardModeRef.current = true;
      playgroundShellMountedRef.current = true;
    }
  }, [isDashboardIntent]);

  useEffect(() => {
    if (isAgentCreationIntent) {
      agentCreationModeRef.current = true;
      playgroundShellMountedRef.current = true;
    }
  }, [isAgentCreationIntent]);

  useEffect(() => {
    const routeDashboardIntent =
      (location.state as { openDashboard?: boolean } | null)?.openDashboard ===
        true ||
      (
        window as Window & {
          __openDashboardIntent?: boolean;
        }
      ).__openDashboardIntent === true;
    if (currentChatID && !routeDashboardIntent) {
      dashboardModeRef.current = false;
    }
  }, [currentChatID, location.state]);

  useEffect(() => {
    createChatSessionRef.current = createChatSession;
  }, [createChatSession]);

  useEffect(() => {
    canCreateChatSessionRef.current = canCreateChatSession;
  }, [canCreateChatSession]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    if (!shouldGoHomeAfterDraftOnlyRefresh) return;
    try {
      sessionStorage.removeItem(CANVAS_EMPTY_DRAFT_RELOAD_REDIRECT_KEY);
    } catch {
      // ignore storage errors
    }
    clearCanvasTabPersistence();
    navigate(ROUTE_PATHS.HOME, { replace: true });
  }, [navigate, shouldGoHomeAfterDraftOnlyRefresh]);

  // On mount: keep tab persistence only on genuine browser reload (F5).
  useEffect(() => {
    if (shouldGoHomeAfterDraftOnlyRefresh) return;
    const storedTabs = readPersistedTabsFromStorage();
    const storedChatIds = getChatIdsFromPersistedTabs(storedTabs);
    const activeChatTabKey = sessionStorage.getItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
    const isUiTab = activeChatTabKey?.startsWith("ui:") ?? false;
    const hasValidActiveChatTabKey =
      activeChatTabKey != null &&
      (isUiTab
        ? storedTabs.length > 0
        : activeChatTabKey.startsWith("ams:")
          ? storedTabs.includes(activeChatTabKey)
          : storedChatIds.includes(activeChatTabKey));
    if (!hasValidActiveChatTabKey) {
      sessionStorage.removeItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
    }

    const initialState = locationStateRef.current as {
      sessionId?: string;
      chatInitiator?: string;
      isViewTask?: boolean;
    } | null;
    if (
      initialState?.sessionId &&
      (initialState?.chatInitiator === "project-detail" ||
        initialState?.isViewTask === true)
    ) {
      clearCanvasTabPersistence();
      return;
    }

    if (!shouldRestoreTabPersistence()) {
      clearCanvasTabPersistence();
    }
  }, [shouldGoHomeAfterDraftOnlyRefresh]);

  const trackPlaygroundChatSession = useCallback(
    (sessionId: string) => {
      if (!sessionId) return;
      addPersistedTab(`chat:${sessionId}`);
    },
    [addPersistedTab],
  );

  const handleChatTabClosed = useCallback(
    (chatId: string) => {
      removePersistedTab(`chat:${chatId}`);

      if (currentChatIDRef.current !== chatId) return;

      // Canvas already picked the next tab (Dashboard / Worklist / first chat).
      // Never auto-select another chat from persistence — that steals focus from UI tabs.
      // Clear the active tab key from sessionStorage so savedChatSessionId doesn't
      // resurrect a stale session (e.g. Python tab appearing after Java tab is closed).
      sessionStorage.removeItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
      pendingTabBarSessionRef.current = null;
      if (currentChatIDRef.current === chatId) {
        // Record the closed ID so the initialization effect does not re-hydrate
        // this session from a stale location.state.sessionId.
        justClosedChatIdRef.current = chatId;
        setCurrentChatID(null);
      }
    },
    [removePersistedTab],
  );

  const handleActiveChatSelected = useCallback((chatId: string) => {
    if (!chatId) return;
    pendingTabBarSessionRef.current = chatId;
    setCurrentChatID(chatId);
    const prevState = stripPlaygroundShellIntents(
      (locationStateRef.current ?? {}) as Record<string, unknown>,
    );
    navigateRef.current(ROUTE_PATHS.PLAYGROUND, {
      replace: true,
      state: {
        ...prevState,
        sessionId: chatId,
        chatInitiator: "journey-page",
      },
    });
  }, []);

  useEffect(() => {
    if (sharedTemplatePreviewId) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (shouldGoHomeAfterDraftOnlyRefresh) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    const state = locationStateRef.current as {
      sessionId?: string;
      conversationTitle?: string;
      initialMessage?: string;
      initialFiles?: File[];
      combinedUserMessage?: boolean;
      chatInitiator?: "home" | "new-tab" | "journey-page";
      openProjectConfiguration?: boolean;
      projectConfigMode?: "save" | "view";
      isReadOnly?: boolean;
      openAmsRemediateChat?: boolean;
      amsChatSessionId?: string;
      openDashboard?: boolean;
      openDraftChatTab?: boolean;
    } | null;
    const stateSessionId = state?.sessionId;
    const isAmsRemediateIntent =
      state?.openAmsRemediateChat === true &&
      typeof state?.amsChatSessionId === "string" &&
      state.amsChatSessionId.trim().length > 0;
    const amsSessionIdForBootstrap =
      isAmsRemediateIntent && !currentChatID
        ? state!.amsChatSessionId!.trim()
        : null;

    const isDashboardOpenIntent =
      state?.openDashboard === true ||
      (
        window as Window & {
          __openDashboardIntent?: boolean;
        }
      ).__openDashboardIntent === true;

    const savedActiveChatTab = sessionStorage.getItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
    const savedUiTabKind =
      savedActiveChatTab?.startsWith("ui:") ? savedActiveChatTab.slice(3) : null;
    const reloadWithDashboardOnly =
      shouldRestoreTabPersistence() &&
      savedUiTabKind === "dashboard" &&
      readPersistedTabsFromStorage().some((e) => e === "ui:dashboard");
    const savedChatSessionId =
      !currentChatID && savedActiveChatTab && !savedActiveChatTab.startsWith("ui:")
        ? savedActiveChatTab.startsWith("ams:")
          ? savedActiveChatTab.slice(4)
          : savedActiveChatTab
        : null;
    const storedChatIds = getChatIdsFromPersistedTabs(readPersistedTabsFromStorage());
    const bootstrapChatFromReload =
      shouldRestoreTabPersistence() && !savedChatSessionId && !reloadWithDashboardOnly && storedChatIds.length > 0
        ? storedChatIds[0]
        : null;
    const requestedSessionId =
      savedChatSessionId ||
      stateSessionId ||
      bootstrapChatFromReload ||
      amsSessionIdForBootstrap ||
      null;
    const initKey = requestedSessionId || (reloadWithDashboardOnly ? "__dashboard__" : "__create__");

    // Guard: the only resolved session is the one that was just closed.
    // location.state.sessionId is not cleared when a tab closes (the close path
    // never navigates), so when currentChatID transitions to null the stale
    // sessionId would otherwise cause an immediate re-hydration of the closed
    // session into whatever tab is now active.
    if (requestedSessionId && requestedSessionId === justClosedChatIdRef.current) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (isDashboardOpenIntent) {
      dashboardModeRef.current = true;
      playgroundShellMountedRef.current = true;
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (state?.openDraftChatTab === true && !requestedSessionId) {
      playgroundShellMountedRef.current = true;
      setIsPageLoading(false);
      setError(null);
      return;
    }

    const pendingTabBarSession = pendingTabBarSessionRef.current;
    if (pendingTabBarSession && currentChatID === pendingTabBarSession) {
      if (stateSessionId === currentChatID) {
        pendingTabBarSessionRef.current = null;
      } else if (stateSessionId && stateSessionId !== currentChatID) {
        // Route state has not caught up yet — do not snap back to the old sessionId.
        setIsPageLoading(false);
        return;
      }
    }

    if (reloadWithDashboardOnly && !currentChatID) {
      dashboardModeRef.current = true;
      playgroundShellMountedRef.current = true;
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (dashboardModeRef.current && !requestedSessionId && !currentChatID) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    // When a chat tab is closed and a non-chat UI tab (Projects, Worklist, etc.) remains
    // active, chatInitiator is "journey-page" AND sessionId is explicitly undefined.
    // Do not create a new session in this case — Canvas already shows the correct tab.
    if (
      !requestedSessionId &&
      !currentChatID &&
      (state as { chatInitiator?: string } | null)?.chatInitiator === "journey-page" &&
      (state as { sessionId?: string } | null)?.sessionId === undefined &&
      playgroundShellMountedRef.current
    ) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (agentCreationModeRef.current && !requestedSessionId && !currentChatID) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (
      stateSessionId &&
      requestedSessionId === stateSessionId &&
      stateSessionId !== currentChatID &&
      !state?.initialMessage &&
      !(state?.initialFiles?.length) &&
      !isAmsRemediateIntent
    ) {
      setCurrentChatID(stateSessionId);
      trackPlaygroundChatSession(stateSessionId);
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (requestedSessionId && requestedSessionId === currentChatID) {
      setIsPageLoading(false);
      return;
    }

    if (
      requestedSessionId &&
      currentChatID &&
      requestedSessionId !== currentChatID &&
      pendingTabBarSessionRef.current === currentChatID
    ) {
      setIsPageLoading(false);
      return;
    }

    if (!requestedSessionId && currentChatID) {
      setIsPageLoading(false);
      return;
    }

    // Never create a fresh session while a reload snapshot still exists.
    if (!requestedSessionId && shouldRestoreTabPersistence()) {
      const storedIds = getChatIdsFromPersistedTabs(readPersistedTabsFromStorage());
      if (storedIds.length > 0 || reloadWithDashboardOnly) {
        setIsPageLoading(false);
        setError(null);
        return;
      }
    }

    if (initInFlightRef.current && initKeyRef.current === initKey) {
      return;
    }

    const initializePlayground = async () => {
      initInFlightRef.current = true;
      initKeyRef.current = initKey;
      setIsPageLoading(true);
      setError(null);

      try {
        let resolvedSessionId =
          requestedSessionId || currentChatID || createdSessionIdRef.current;

        if (!resolvedSessionId) {
          if (!canCreateChatSessionRef.current) {
            throw new Error("You do not have permission to create chat sessions");
          }
          const stateProjectId = (
            locationStateRef.current as { projectId?: string } | null
          )?.projectId;
          const created = await createChatSessionRef.current(
            stateProjectId ? { project_id: stateProjectId } : undefined,
          );
          resolvedSessionId = created.chat_id;
          createdSessionIdRef.current = resolvedSessionId;
        }

        if (!resolvedSessionId) {
          throw new Error("Unable to resolve active chat session id");
        }

        setCurrentChatID(resolvedSessionId);
        trackPlaygroundChatSession(resolvedSessionId);

        const latestState = locationStateRef.current as {
          conversationTitle?: string;
          initialMessage?: string;
          initialFiles?: File[];
          combinedUserMessage?: boolean;
          chatInitiator?: "home" | "new-tab" | "journey-page";
          askMode?: boolean | null;
          openProjectConfiguration?: boolean;
          openAgentCreation?: boolean;
          projectConfigMode?: "save" | "view";
          projectCreationTriggeredBy?:
            | "sidebar_create_project"
            | "projects_page_create_project"
            | "home_create_project";
          isViewTask?: boolean;
          isReadOnly?: boolean;
          openAmsRemediateChat?: boolean;
          amsChatSessionId?: string;
          openDashboard?: boolean;
          openDraftChatTab?: boolean;
        } | null;

        const chatInitiator = latestState?.chatInitiator
          ? latestState.chatInitiator
          : latestState?.initialMessage ||
              (latestState?.initialFiles?.length ?? 0) > 0
            ? "home"
            : "journey-page";
        const isAmsRemediateBootstrap =
          latestState?.openAmsRemediateChat === true &&
          typeof latestState?.amsChatSessionId === "string" &&
          latestState.amsChatSessionId.trim().length > 0;
        const rawJourneyIds = (
          locationStateRef.current as { journey_ids?: string[] | string } | null
        )?.journey_ids;
        const normalizedJourneyIds = Array.isArray(rawJourneyIds)
          ? rawJourneyIds
          : typeof rawJourneyIds === "string" && rawJourneyIds.trim().length > 0
            ? [rawJourneyIds.trim()]
            : [];

        navigateRef.current(ROUTE_PATHS.PLAYGROUND, {
          replace: true,
          state: {
            ...(isAmsRemediateBootstrap
              ? {}
              : { sessionId: resolvedSessionId }),
            conversationTitle: latestState?.conversationTitle,
            initialMessage: latestState?.initialMessage,
            initialFiles: latestState?.initialFiles,
            combinedUserMessage: latestState?.combinedUserMessage,
            chatInitiator,
            openProjectConfiguration: latestState?.openProjectConfiguration,
            openAgentCreation: latestState?.openAgentCreation,
            projectConfigMode: latestState?.projectConfigMode,
            projectCreationTriggeredBy: latestState?.projectCreationTriggeredBy,
            projectId: (
              locationStateRef.current as { projectId?: string } | null
            )?.projectId,
            project_id: (
              locationStateRef.current as { project_id?: string } | null
            )?.project_id,
            journey_ids: normalizedJourneyIds,
            askMode: latestState?.askMode,
            model: (locationStateRef.current as { model?: string } | null)?.model,
            task_id: (locationStateRef.current as { task_id?: string } | null)
              ?.task_id,
            step_id: (locationStateRef.current as { step_id?: string } | null)
              ?.step_id,
            step_name: (locationStateRef.current as { step_name?: string } | null)
              ?.step_name,
            isViewTask: latestState?.isViewTask,
            isReadOnly: latestState?.isReadOnly,
            openAmsRemediateChat: latestState?.openAmsRemediateChat,
            amsChatSessionId: latestState?.amsChatSessionId,
            openDashboard: latestState?.openDashboard,
            openDraftChatTab: latestState?.openDraftChatTab,
            templateId: (
              locationStateRef.current as { templateId?: string } | null
            )?.templateId,
          },
        });

        setIsPageLoading(false);
      } catch (err) {
        if (!requestedSessionId) {
          createdSessionIdRef.current = null;
        }
        console.error("Failed to initialize playground chat session:", err);
        setError(
          err instanceof Error
            ? err
            : new Error("Unable to initialize chat session. Please try again."),
        );
        setIsPageLoading(false);
      } finally {
        initInFlightRef.current = false;
      }
    };

    initializePlayground();
  }, [
    currentChatID,
    location.state,
    isDashboardIntent,
    isAgentCreationIntent,
    sharedTemplatePreviewId,
    shouldGoHomeAfterDraftOnlyRefresh,
    trackPlaygroundChatSession,
  ]);

  const handleCurrentChatCreated = useCallback(
    (
      chatId: string,
      initiator: "new-tab" | "home" | "journey-page" = "new-tab",
    ) => {
      if (!chatId) return;
      setCurrentChatID(chatId);
      trackPlaygroundChatSession(chatId);

      navigateRef.current(ROUTE_PATHS.PLAYGROUND, {
        replace: true,
        state: {
          sessionId: chatId,
          conversationTitle: undefined,
          initialMessage: undefined,
          initialFiles: undefined,
          combinedUserMessage: undefined,
          chatInitiator: initiator,
        },
      });
    },
    [trackPlaygroundChatSession],
  );

  if (
    !sharedTemplatePreviewId &&
    !currentChatID &&
    !dashboardModeRef.current &&
    !agentCreationModeRef.current &&
    !playgroundShellMountedRef.current &&
    !error
  ) {
    return (
      <div
        className="fixed top-0 left-0 right-0 bottom-0 w-full h-screen-dynamic z-[9999] flex flex-col items-center justify-center bg-bg-default"
        aria-busy="true"
        role="status"
        aria-label="Loading playground..."
      >
        <EllipseLoader />
        <Typography variant="body-lg" className="mt-4">
          Loading playground...
        </Typography>
      </div>
    );
  }

  if (!currentChatID && error) {
    return (
      <div className="fixed top-0 left-0 right-0 bottom-0 w-full h-screen-dynamic z-[9999] flex flex-col items-center justify-center bg-bg-default px-6">
        <div className="max-w-md rounded-lg border border-red-200 bg-red-50 p-spacing-16 shadow-lg">
          <h3 className="text-sm font-semibold text-red-800 mb-spacing-4">
            Error
          </h3>
          <p className="text-sm text-red-600 mb-spacing-12">{error.message}</p>
          <button
            onClick={() => {
              setError(null);
              setCurrentChatID(null);
              window.location.reload();
            }}
            className="text-sm px-spacing-12 py-spacing-6 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full min-h-screen-dynamic w-full flex flex-col overflow-hidden">
      {error && !isPageLoading && (
        <div className="fixed top-spacing-16 left-1/2 transform -translate-x-1/2 z-[10000] bg-red-50 border border-red-200 rounded-lg p-spacing-16 shadow-lg max-w-md">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-red-800 mb-spacing-4">
                Error
              </h3>
              <p className="text-sm text-red-600 mb-spacing-12">
                {error.message}
              </p>
              <button
                onClick={() => {
                  setError(null);
                  setCurrentChatID(null);
                  window.location.reload();
                }}
                className="text-sm px-spacing-12 py-spacing-6 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
              >
                Retry
              </button>
            </div>
            <button
              onClick={() => setError(null)}
              className="ml-spacing-16 text-red-600 hover:text-red-800"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {sharedTemplatePreviewId ? (
        <TemplatePreviewPage templateId={sharedTemplatePreviewId} />
      ) : (
        <AppShell
          currentChatID={currentChatID ?? undefined}
          activeChatIDs={playgroundChatSessions}
          onCurrentChatCreated={handleCurrentChatCreated}
          onChatTabClosed={handleChatTabClosed}
          onActiveChatSelected={handleActiveChatSelected}
        />
      )}
    </div>
  );
};

export default JourneyPage;
