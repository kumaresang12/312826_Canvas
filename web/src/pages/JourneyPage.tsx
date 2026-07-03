import { EllipseLoader, Typography } from "@reinvention-ai/canvas-core";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { useCreateChatSession } from "../api/session-api";
import AppShell from "../components/AppShell";
import { ROUTE_PATHS } from "../router/paths";
import { useCanvasSessionStore, getChatIdsFromPersistedTabs } from "../stores/canvasSessionStore";

/**
 * Strategy Page (Playground)
 *
 * Renders the AppShell layout.
 * On /playground, creates a chat session and sets it as active.
 * On /playground/:chatSessionId, validates and uses that chat session as active.
 * Maintains an in-memory list of active/created playground chat sessions.
 * Initial message from Home is sent once via location state.
 */
const JourneyPage: React.FC = () => {
  const { chatSessionId: chatSessionIdParam } = useParams<{
    chatSessionId: string;
  }>();
  const location = useLocation();
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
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

  const [currentChatID, setCurrentChatID] = useState<string | null>(null);
  const persistedTabs = useCanvasSessionStore((s) => s.persistedTabs);
  const playgroundChatSessions = getChatIdsFromPersistedTabs(persistedTabs);
  const addPersistedTab = useCanvasSessionStore((s) => s.addPersistedTab);
  const removePersistedTab = useCanvasSessionStore((s) => s.removePersistedTab);
  const clearPersistedTabs = useCanvasSessionStore((s) => s.clearPersistedTabs);
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const locationStateRef = useRef(location.state);
  const createChatSessionRef = useRef(createChatSession);
  const navigateRef = useRef(navigate);
  const dashboardModeRef = useRef(isDashboardIntent);
  const agentCreationModeRef = useRef(isAgentCreationIntent);
  const initInFlightRef = useRef(false);
  const initKeyRef = useRef<string | null>(null);
  const createdSessionIdRef = useRef<string | null>(null);
  const currentChatIDRef = useRef<string | null>(null);

  useEffect(() => {
    currentChatIDRef.current = currentChatID;
  }, [currentChatID]);

  useEffect(() => {
    locationStateRef.current = location.state;
    // Fresh navigation from home starts a new session — clear stale tab state.
    // Only clear when no session is active yet (currentChatID is null) and no URL param,
    // meaning we truly just arrived fresh from home before any session was created.
    const chatInitiator = (location.state as { chatInitiator?: string } | null)?.chatInitiator;
    if (chatInitiator === "home" && !chatSessionIdParam && !currentChatID) {
      clearPersistedTabs();
      sessionStorage.removeItem("canvas-active-chat-tab");
    }
  }, [location.state, clearPersistedTabs, chatSessionIdParam, currentChatID]);

  useEffect(() => {
    if (isDashboardIntent) {
      dashboardModeRef.current = true;
    }
  }, [isDashboardIntent]);

  useEffect(() => {
    if (isAgentCreationIntent) {
      agentCreationModeRef.current = true;
    }
  }, [isAgentCreationIntent]);

  useEffect(() => {
    if (currentChatID) {
      dashboardModeRef.current = false;
    }
  }, [currentChatID]);

  useEffect(() => {
    createChatSessionRef.current = createChatSession;
  }, [createChatSession]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  // On mount: clear stale tab IDs unless this is a genuine page refresh.
  // Refresh = URL has a chatSessionId param that already exists in the persisted list,
  // OR canvas-active-chat-tab is set (meaning Canvas persisted the active tab before refresh).
  // Fresh navigation (home, logo, sidebar) = no match → clear so old tabs don't bleed in.
  const prevChatSessionParamRef = useRef(chatSessionIdParam);
  useEffect(() => {
    // Read directly from sessionStorage — Zustand getState() may not have rehydrated yet.
    let storedTabs: string[] = [];
    try {
      const raw = sessionStorage.getItem("canvas-session");
      if (raw) {
        const parsed = JSON.parse(raw) as { state?: { persistedTabs?: string[] } };
        storedTabs = parsed?.state?.persistedTabs ?? [];
      }
    } catch { /* ignore */ }
    const stored = getChatIdsFromPersistedTabs(storedTabs);
    const activeChatTabKey = sessionStorage.getItem("canvas-active-chat-tab");
    // Trust canvas-active-chat-tab as long as persistedTabs is non-empty — it means
    // Canvas persisted tabs before this refresh, so this is a genuine page reload.
    // A ui: tab key is valid whenever any tabs exist (storedTabs.length > 0).
    // A chat id key is valid when that chat id is in persistedTabs.
    const isUiTab = activeChatTabKey?.startsWith("ui:") ?? false;
    const hasValidActiveChatTabKey =
      activeChatTabKey != null &&
      (isUiTab ? storedTabs.length > 0 : stored.includes(activeChatTabKey));
    if (!hasValidActiveChatTabKey) {
      // Stale or missing — remove so initializePlayground won't read it.
      sessionStorage.removeItem("canvas-active-chat-tab");
    }
    // Project-detail / worklist task navigation — discard stale tabs so only the requested chat opens.
    const initialState = locationStateRef.current as {
      sessionId?: string;
      chatInitiator?: string;
      isViewTask?: boolean;
    } | null;
    const searchParams = new URLSearchParams(location.search);
    const isViewTaskQuery = searchParams.get("viewTask") === "1";
    if (
      isViewTaskQuery ||
      (initialState?.sessionId &&
        (initialState?.chatInitiator === "project-detail" ||
          initialState?.isViewTask === true))
    ) {
      clearPersistedTabs();
      sessionStorage.removeItem("canvas-active-chat-tab");
      return;
    }

    const isRefresh =
      hasValidActiveChatTabKey ||
      (chatSessionIdParam != null && stored.includes(chatSessionIdParam));
    if (!isRefresh) clearPersistedTabs();
  }, [clearPersistedTabs, location.search]);

  // When the URL param changes while JourneyPage stays mounted (e.g. sidebar opens a
  // different recent chat), clear if this is a brand-new session not yet tracked.
  useEffect(() => {
    const prev = prevChatSessionParamRef.current;
    prevChatSessionParamRef.current = chatSessionIdParam;
    if (!chatSessionIdParam || chatSessionIdParam === prev) return;
    const stored = getChatIdsFromPersistedTabs(
      useCanvasSessionStore.getState().persistedTabs,
    );
    if (!stored.includes(chatSessionIdParam)) clearPersistedTabs();
  }, [chatSessionIdParam, clearPersistedTabs]);

  const trackPlaygroundChatSession = useCallback((sessionId: string) => {
    if (!sessionId) return;
    addPersistedTab(`chat:${sessionId}`);
  }, [addPersistedTab]);

  const handleChatTabClosed = useCallback((chatId: string) => {
    removePersistedTab(`chat:${chatId}`);

    // Non-active tab closed — current view stays untouched.
    if (currentChatIDRef.current !== chatId) return;

    // Active tab closed — navigate to the nearest remaining tab, or home if none left.
    const remaining = getChatIdsFromPersistedTabs(
      useCanvasSessionStore.getState().persistedTabs,
    );
    const fallbackId = remaining.find((id) => id !== chatId);
    if (fallbackId) {
      setCurrentChatID(fallbackId);
      navigateRef.current(`${ROUTE_PATHS.PLAYGROUND}/${fallbackId}`, {
        replace: true,
        state: { sessionId: fallbackId, chatInitiator: "journey-page" },
      });
    } else {
      setCurrentChatID(null);
      navigateRef.current(ROUTE_PATHS.HOME, { replace: true });
    }
  }, [removePersistedTab]);

  // Initialize active chat session for playground route.
  // - /playground: create chat session
  // - /playground/:chatSessionId: validate existing session
  // Also normalize location state to always include sessionId once available.
  useEffect(() => {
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
    } | null;
    const stateSessionId = state?.sessionId;
    // For AMS remediate intent we only use amsChatSessionId as the session when there
    // is NO existing currentChatID (i.e. we are on the home screen with no open chat).
    // When a normal chat is already active we deliberately ignore amsChatSessionId so we
    // do not overwrite the in-use session and cause every tab to show the AMS session.
    const isAmsRemediateIntent =
      state?.openAmsRemediateChat === true &&
      typeof state?.amsChatSessionId === "string" &&
      state.amsChatSessionId.trim().length > 0;
    const amsSessionIdForBootstrap =
      isAmsRemediateIntent && !currentChatID
        ? state!.amsChatSessionId!.trim()
        : null;
    // On refresh with bare /playground URL, prefer the chat tab the user was last on.
    // Only read canvas-active-chat-tab when no session is active yet (currentChatID is null)
    // AND there is no explicit session ID in the URL (chatSessionIdParam is absent).
    // When chatSessionIdParam IS present (e.g. navigating from PromptLibrary to a specific
    // template), the URL takes absolute priority — the saved tab must never override it,
    // otherwise the stale old-template ID would overwrite the new template's URL.
    const savedActiveChatTab = sessionStorage.getItem("canvas-active-chat-tab");
    const savedChatSessionId =
      !currentChatID && !chatSessionIdParam && savedActiveChatTab && !savedActiveChatTab.startsWith("ui:")
        ? savedActiveChatTab
        : null;
    const requestedSessionId =
      savedChatSessionId || chatSessionIdParam || stateSessionId || amsSessionIdForBootstrap || null;
    const initKey = requestedSessionId || "__create__";

    if (dashboardModeRef.current && !requestedSessionId && !currentChatID) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    // Agent creation tabs don't need a backing chat session — skip creation entirely.
    if (agentCreationModeRef.current && !requestedSessionId && !currentChatID) {
      setIsPageLoading(false);
      setError(null);
      return;
    }

    // Fast path: URL already targets an existing session (worklist, notifications, favorites,
    // or templates from prompt library). Avoid replace-navigate to bare /playground,
    // which remounts this page and can stall loading.
    // Note: When opening templates from prompt library, initialMessage is present but the
    // session already exists and was created by PromptLibrary, so we can use the fast path.
    if (
      chatSessionIdParam &&
      requestedSessionId === chatSessionIdParam &&
      chatSessionIdParam !== currentChatID &&
      !(state?.initialFiles?.length) &&
      !isAmsRemediateIntent
    ) {
      setCurrentChatID(chatSessionIdParam);
      trackPlaygroundChatSession(chatSessionIdParam);
      setIsPageLoading(false);
      setError(null);
      return;
    }

    if (requestedSessionId && requestedSessionId === currentChatID) {
      setIsPageLoading(false);
      return;
    }

    // Keep the existing active playground session when route state is transiently
    // cleared (for example after AMS remediate intent is consumed in Canvas).
    // Without this guard, the page can create a brand-new session and trigger
    // an unexpected extra chat tab.
    if (!requestedSessionId && currentChatID) {
      setIsPageLoading(false);
      return;
    }

    if (initInFlightRef.current && initKeyRef.current === initKey) {
      return;
    }

    //   const initializePlayground = async () => {
    // setIsPageLoading(true);
    // setError(null);
    // hasInitializedRef.current = true;

    // const currentInitialMessage =
    //   initialMessageRef.current ||
    //   ((locationStateRef.current as { initialMessage?: string } | null)?.initialMessage ??
    //     undefined);

    // const stateSessionId = (locationStateRef.current as { sessionId?: string } | null)?.sessionId;
    // const stateInitialMessage = (locationStateRef.current as { initialMessage?: string } | null)
    //   ?.initialMessage;
    // const stateCombinedUserMessage = (
    //   locationStateRef.current as { combinedUserMessage?: boolean } | null
    // )?.combinedUserMessage;
    // const stateJourneyIds = (locationStateRef.current as { journey_ids?: string[] } | null)
    //   ?.journey_ids;
    // const stateProjectId = (locationStateRef.current as { project_id?: string | null } | null)
    //   ?.project_id;
    // const filesToPass = initialFilesRef.current?.length ? initialFilesRef.current : undefined;
    // const preservedState = {
    //   sessionId: chatSessionIdParam,
    //   initialMessage: currentInitialMessage,
    //   initialFiles: filesToPass,
    //   combinedUserMessage: stateCombinedUserMessage,
    //   journey_ids: stateJourneyIds,
    //   project_id: stateProjectId,
    // };
    // if (
    //   stateSessionId === chatSessionIdParam ||
    //   (stateInitialMessage !== undefined && stateInitialMessage !== null) ||
    //   (filesToPass && filesToPass.length > 0)
    // ) {
    //   setChatSessionId(chatSessionIdParam);
    //   // Only pass initialMessage/initialFiles when we actually came from home with them (so useSession bootstraps).
    //   // When opening from sidebar (no stateInitialMessage, no files), omit them so useSession calls history API.
    //   const hasNewChatPayload =
    //     stateInitialMessage !== undefined &&
    //     stateInitialMessage !== null &&
    //     stateInitialMessage !== '';
    //   navigateRef.current(`/playground/${chatSessionIdParam}`, {
    //     replace: true,
    //     state: {
    //       sessionId: chatSessionIdParam,
    //       projectId: (locationStateRef.current as { projectId?: string } | null)?.projectId ?? stateProjectId ?? undefined,
    //       project_id: stateProjectId,
    //       journey_ids: stateJourneyIds,
    //       ...(hasNewChatPayload || (filesToPass && filesToPass.length > 0)
    //         ? {
    //             initialMessage: currentInitialMessage,
    //             initialFiles: filesToPass,
    //             combinedUserMessage: stateCombinedUserMessage,
    //           }
    //         : {}),
    //     },
    //   });
    //   setIsPageLoading(false);
    //   return;
    // }

    const initializePlayground = async () => {
      initInFlightRef.current = true;
      initKeyRef.current = initKey;
      setIsPageLoading(true);
      setError(null);

      try {
        let resolvedSessionId =
          requestedSessionId || currentChatID || createdSessionIdRef.current;

        if (!resolvedSessionId) {
          // Pass project_id when creating the session (e.g. when user selected a project from the home chat panel)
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
          projectConfigMode?: 'save' | 'view';
          projectCreationTriggeredBy?: "sidebar_create_project" | "projects_page_create_project" | "home_create_project";
          isViewTask?: boolean;
          isReadOnly?: boolean;
          openAmsRemediateChat?: boolean;
          amsChatSessionId?: string;
          openDashboard?: boolean;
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

        navigateRef.current(`${ROUTE_PATHS.PLAYGROUND}/${resolvedSessionId}`, {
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
            task_id: (locationStateRef.current as { task_id?: string } | null)?.task_id,
            step_id: (locationStateRef.current as { step_id?: string } | null)?.step_id,
            step_name: (locationStateRef.current as { step_name?: string } | null)?.step_name,
            isViewTask: latestState?.isViewTask,
            isReadOnly: latestState?.isReadOnly,
            openAmsRemediateChat: latestState?.openAmsRemediateChat,
            amsChatSessionId: latestState?.amsChatSessionId,
            openDashboard: latestState?.openDashboard,
            templateId: (
              locationStateRef.current as { templateId?: string } | null
            )?.templateId,
            welcomeMessage: (
              locationStateRef.current as { welcomeMessage?: string } | null
            )?.welcomeMessage,
            templateContext: (
              locationStateRef.current as { templateContext?: unknown } | null
            )?.templateContext,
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
    chatSessionIdParam,
    currentChatID,
    location.state,
    isDashboardIntent,
    isAgentCreationIntent,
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

  // Show fullscreen loader only before the first session is resolved.
  // During chat-to-chat switches keep AppShell mounted so canvas tabs are preserved.
  if (!currentChatID && !dashboardModeRef.current && !agentCreationModeRef.current && !error) {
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

  // Show non-blocking error UI if API calls failed
  // Error is shown as overlay, but UI remains accessible for retry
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

      <AppShell
        currentChatID={currentChatID ?? undefined}
        activeChatIDs={playgroundChatSessions}
        onCurrentChatCreated={handleCurrentChatCreated}
        onChatTabClosed={handleChatTabClosed}
      />
    </div>
  );
};

export default JourneyPage;
