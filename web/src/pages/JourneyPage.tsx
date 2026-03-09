import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { useCreateChatSession, useGetChatSessionById } from '../api/session-api';
import AppShell from '../components/AppShell';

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
  const { chatSessionId: chatSessionIdParam } = useParams<{ chatSessionId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const getChatSessionById = useGetChatSessionById();

  const [currentChatID, setCurrentChatID] = useState<string | null>(null);
  const [playgroundChatSessions, setPlaygroundChatSessions] = useState<string[]>([]);
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const locationStateRef = useRef(location.state);
  const createChatSessionRef = useRef(createChatSession);
  const getChatSessionByIdRef = useRef(getChatSessionById);
  const navigateRef = useRef(navigate);
  const initInFlightRef = useRef(false);
  const initKeyRef = useRef<string | null>(null);
  const createdSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    locationStateRef.current = location.state;
  }, [location.state]);

  useEffect(() => {
    createChatSessionRef.current = createChatSession;
  }, [createChatSession]);

  useEffect(() => {
    getChatSessionByIdRef.current = getChatSessionById;
  }, [getChatSessionById]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  const trackPlaygroundChatSession = useCallback((sessionId: string) => {
    if (!sessionId) return;
    setPlaygroundChatSessions((prev) => (prev.includes(sessionId) ? prev : [...prev, sessionId]));
  }, []);

  useEffect(() => {
    console.info('[JourneyPage] active chat id:', currentChatID);
  }, [currentChatID]);

  useEffect(() => {
    console.info('[JourneyPage] chat IDs available:', playgroundChatSessions);
  }, [playgroundChatSessions]);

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
      chatInitiator?: 'home' | 'new-tab' | 'journey-page';
    } | null;
    const stateSessionId = state?.sessionId;
    const requestedSessionId = chatSessionIdParam || stateSessionId || null;
    const initKey = requestedSessionId || '__create__';

    if (requestedSessionId && requestedSessionId === currentChatID) {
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
        let resolvedSessionId = requestedSessionId || createdSessionIdRef.current;

        if (requestedSessionId) {
          await getChatSessionByIdRef.current(requestedSessionId);
        } else if (!resolvedSessionId) {
          const created = await createChatSessionRef.current();
          resolvedSessionId = created.chat_id;
          createdSessionIdRef.current = resolvedSessionId;
        }

        if (!resolvedSessionId) {
          throw new Error('Unable to resolve active chat session id');
        }

        setCurrentChatID(resolvedSessionId);
        trackPlaygroundChatSession(resolvedSessionId);

        const latestState = locationStateRef.current as {
          conversationTitle?: string;
          initialMessage?: string;
          initialFiles?: File[];
          combinedUserMessage?: boolean;
          chatInitiator?: 'home' | 'new-tab' | 'journey-page';
        } | null;

        const chatInitiator = latestState?.chatInitiator
          ? latestState.chatInitiator
          : latestState?.initialMessage || (latestState?.initialFiles?.length ?? 0) > 0
            ? 'home'
            : 'journey-page';

        navigateRef.current('/playground', {
          replace: true,
          state: {
            sessionId: resolvedSessionId,
            conversationTitle: latestState?.conversationTitle,
            initialMessage: latestState?.initialMessage,
            initialFiles: latestState?.initialFiles,
            combinedUserMessage: latestState?.combinedUserMessage,
            chatInitiator,
            projectId: (locationStateRef.current as { projectId?: string } | null)?.projectId,
            project_id: (locationStateRef.current as { project_id?: string } | null)?.project_id,
            journey_ids: (locationStateRef.current as { journey_ids?: string[] } | null)
              ?.journey_ids,
          },
        });

        setIsPageLoading(false);
      } catch (err) {
        if (!requestedSessionId) {
          createdSessionIdRef.current = null;
        }
        console.error('Failed to initialize playground chat session:', err);
        setError(
          err instanceof Error
            ? err
            : new Error('Unable to initialize chat session. Please try again.')
        );
        setIsPageLoading(false);
      } finally {
        initInFlightRef.current = false;
      }
    };

    initializePlayground();
  }, [chatSessionIdParam, currentChatID, location.state, trackPlaygroundChatSession]);

  const handleCurrentChatCreated = useCallback(
    (chatId: string, initiator: 'new-tab' | 'home' | 'journey-page' = 'new-tab') => {
      if (!chatId) return;
      setCurrentChatID(chatId);
      trackPlaygroundChatSession(chatId);

      navigateRef.current('/playground', {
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
    [trackPlaygroundChatSession]
  );

  // Show fullscreen loader only before the first session is resolved.
  // During chat-to-chat switches keep AppShell mounted so canvas tabs are preserved.
  if (!currentChatID) {
    return (
      <div
        className="fixed top-0 left-0 w-screen h-screen z-[9999] flex flex-col items-center justify-center bg-bg-default"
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

  // Show non-blocking error UI if API calls failed
  // Error is shown as overlay, but UI remains accessible for retry
  return (
    <>
      {error && !isPageLoading && (
        <div className="fixed top-spacing-16 left-1/2 transform -translate-x-1/2 z-[10000] bg-red-50 border border-red-200 rounded-lg p-spacing-16 shadow-lg max-w-md">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-red-800 mb-spacing-4">Error</h3>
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
        currentChatID={currentChatID}
        activeChatIDs={playgroundChatSessions}
        onCurrentChatCreated={handleCurrentChatCreated}
      />
    </>
  );
};

export default JourneyPage;
