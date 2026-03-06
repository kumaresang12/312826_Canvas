import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { useGetChatSessionById } from '../api/session-api';
import AppShell from '../components/AppShell';

/**
 * Strategy Page (Playground)
 *
 * Renders the AppShell layout. Playground is keyed by chat_session_id only (no project_id in URL or state).
 * On mount: validate session via GET /v1/chat-sessions/:id, then set state and show chat.
 * Initial message from Home is sent once via location state.
 */
const JourneyPage: React.FC = () => {
  const { chatSessionId: chatSessionIdParam } = useParams<{ chatSessionId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const getChatSessionById = useGetChatSessionById();

  const [chatSessionId, setChatSessionId] = useState<string | null>(null);
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [initialMessage, setInitialMessage] = useState<string | null>(null);

  const initialMessageConsumedRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const currentRouteKeyRef = useRef<string | null>(null);

  const locationStateRef = useRef(location.state);
  const initialMessageRef = useRef(initialMessage);
  const getChatSessionByIdRef = useRef(getChatSessionById);
  const navigateRef = useRef(navigate);
  /** Deferred file upload: files carried from Home, consumed only after chat session exists */
  const stateInitialFiles = (location.state as { initialFiles?: File[] } | null)?.initialFiles;
  const initialFilesRef = useRef<File[] | null>(
    stateInitialFiles?.length ? stateInitialFiles : null
  );

  useEffect(() => {
    locationStateRef.current = location.state;
  }, [location.state]);

  useEffect(() => {
    initialMessageRef.current = initialMessage;
  }, [initialMessage]);

  useEffect(() => {
    getChatSessionByIdRef.current = getChatSessionById;
  }, [getChatSessionById]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    const stateMessage = (locationStateRef.current as { initialMessage?: string } | null)
      ?.initialMessage;
    if (stateMessage && !initialMessageConsumedRef.current) {
      setInitialMessage(stateMessage);
      initialMessageConsumedRef.current = true;
    }
  }, [location.state]);

  // Initialize playground by chatSessionId; resolve projectId from state or API
  useEffect(() => {
    if (!chatSessionIdParam) {
      return;
    }

    if (currentRouteKeyRef.current !== chatSessionIdParam) {
      hasInitializedRef.current = false;
      currentRouteKeyRef.current = chatSessionIdParam;
    }

    if (hasInitializedRef.current) {
      return;
    }

    const initializePlayground = async () => {
      setIsPageLoading(true);
      setError(null);
      hasInitializedRef.current = true;

      const currentInitialMessage =
        initialMessageRef.current ||
        ((locationStateRef.current as { initialMessage?: string } | null)?.initialMessage ??
          undefined);

      const stateSessionId = (locationStateRef.current as { sessionId?: string } | null)?.sessionId;
      const stateInitialMessage = (locationStateRef.current as { initialMessage?: string } | null)
        ?.initialMessage;
      const stateCombinedUserMessage = (
        locationStateRef.current as { combinedUserMessage?: boolean } | null
      )?.combinedUserMessage;
      const stateJourneyIds = (locationStateRef.current as { journey_ids?: string[] } | null)
        ?.journey_ids;
      const stateProjectId = (locationStateRef.current as { project_id?: string | null } | null)
        ?.project_id;
      const filesToPass = initialFilesRef.current?.length ? initialFilesRef.current : undefined;
      const preservedState = {
        sessionId: chatSessionIdParam,
        initialMessage: currentInitialMessage,
        initialFiles: filesToPass,
        combinedUserMessage: stateCombinedUserMessage,
        journey_ids: stateJourneyIds,
        project_id: stateProjectId,
      };
      if (
        stateSessionId === chatSessionIdParam ||
        (stateInitialMessage !== undefined && stateInitialMessage !== null) ||
        (filesToPass && filesToPass.length > 0)
      ) {
        setChatSessionId(chatSessionIdParam);
        // Only pass initialMessage/initialFiles when we actually came from home with them (so useSession bootstraps).
        // When opening from sidebar (no stateInitialMessage, no files), omit them so useSession calls history API.
        const hasNewChatPayload =
          stateInitialMessage !== undefined &&
          stateInitialMessage !== null &&
          stateInitialMessage !== '';
        navigateRef.current(`/playground/${chatSessionIdParam}`, {
          replace: true,
          state: {
            sessionId: chatSessionIdParam,
            projectId: (locationStateRef.current as { projectId?: string } | null)?.projectId ?? stateProjectId ?? undefined,
            project_id: stateProjectId,
            journey_ids: stateJourneyIds,
            ...(hasNewChatPayload || (filesToPass && filesToPass.length > 0)
              ? {
                  initialMessage: currentInitialMessage,
                  initialFiles: filesToPass,
                  combinedUserMessage: stateCombinedUserMessage,
                }
              : {}),
          },
        });
        setIsPageLoading(false);
        return;
      }

      try {
        const sessionResponse = await getChatSessionByIdRef.current(chatSessionIdParam);
        setChatSessionId(chatSessionIdParam);
        // Opened by URL/refresh: include journey_ids from API so Canvas can load draft
        navigateRef.current(`/playground/${chatSessionIdParam}`, {
          replace: true,
          state: {
            sessionId: chatSessionIdParam,
            projectId: sessionResponse?.project_id ?? (locationStateRef.current as { projectId?: string } | null)?.projectId,
            project_id: sessionResponse?.project_id ?? (locationStateRef.current as { project_id?: string } | null)?.project_id,
            journey_ids: sessionResponse?.journey_ids ?? (locationStateRef.current as { journey_ids?: string[] } | null)?.journey_ids,
          },
        });
        setIsPageLoading(false);
      } catch (err) {
        console.error('Failed to load chat session by id:', err);
        setError(
          err instanceof Error ? err : new Error('Unable to load chat session. Please try again.')
        );
        setIsPageLoading(false);
        hasInitializedRef.current = false;
      }
    };

    initializePlayground();
  }, [chatSessionIdParam]);

  // Show fullscreen loader until chat session is ready
  if (isPageLoading || !chatSessionId) {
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
                  hasInitializedRef.current = false;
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

      {/* Render AppShell once session is ready */}
      {/* AppShell will read sessionId from URL params and initialMessage from location state */}
      {/* The initial message will be automatically sent to chatbot via useSession hook */}
      <AppShell />
    </>
  );
};

export default JourneyPage;
