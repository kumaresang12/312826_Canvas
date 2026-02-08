import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import {
  useCreateChatSession,
  useGetChatSession,
  type GetChatSessionResponse,
} from '../api/session-api';
import AppShell from '../components/AppShell';

/**
 * Strategy Page (Playground)
 *
 * Main application page that renders the AppShell layout.
 * Handles chat session initialization with proper loading states.
 *
 * Flow:
 * 1. Show fullscreen loader immediately on mount
 * 2. Fetch chat session (GET /v1/projects/{project_id}/chat-session)
 * 3. Check if chat_id exists
 *    - If exists: hide loader, initialize chat, send initial message
 *    - If null/empty: call PUT /v1/projects/{project_id}/chat-session, receive chat_id, then initialize
 * 4. First chatbot message must be the user's input from Home page (only once, not on refresh)
 */
const StrategyPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const getChatSession = useGetChatSession();
  const createChatSession = useCreateChatSession();

  // State management
  const [chatSessionId, setChatSessionId] = useState<string | null>(null);
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [initialMessage, setInitialMessage] = useState<string | null>(null);

  // Ref to track if initial message has been consumed (prevents re-trigger on refresh)
  const initialMessageConsumedRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const currentProjectIdRef = useRef<string | null>(null);

  // Refs to store latest values to avoid stale closures in useEffect
  const locationStateRef = useRef(location.state);
  const initialMessageRef = useRef(initialMessage);
  const getChatSessionRef = useRef(getChatSession);
  const createChatSessionRef = useRef(createChatSession);
  const navigateRef = useRef(navigate);

  // Update refs when values change
  useEffect(() => {
    locationStateRef.current = location.state;
  }, [location.state]);

  useEffect(() => {
    initialMessageRef.current = initialMessage;
  }, [initialMessage]);

  useEffect(() => {
    getChatSessionRef.current = getChatSession;
  }, [getChatSession]);

  useEffect(() => {
    createChatSessionRef.current = createChatSession;
  }, [createChatSession]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  // Extract initial message from navigation state (only on first mount, not on refresh)
  useEffect(() => {
    const stateMessage = (locationStateRef.current as { initialMessage?: string } | null)
      ?.initialMessage;
    if (stateMessage && !initialMessageConsumedRef.current) {
      setInitialMessage(stateMessage);
      initialMessageConsumedRef.current = true;
    }
  }, [location.state]);

  // Initialize playground on mount
  useEffect(() => {
    if (!projectId) {
      return;
    }

    // Reset initialization flag when projectId changes (handles navigation to different project)
    if (currentProjectIdRef.current !== projectId) {
      hasInitializedRef.current = false;
      currentProjectIdRef.current = projectId;
    }

    // Guard: prevent duplicate initialization for the same project
    if (hasInitializedRef.current) {
      return;
    }

    const initializePlayground = async () => {
      setIsPageLoading(true);
      setError(null);
      hasInitializedRef.current = true;

      // STEP 1: Fetch chat session
      let chatSessionResponse: GetChatSessionResponse | null = null;

      try {
        // Use ref to get latest function
        chatSessionResponse = await getChatSessionRef.current(projectId);

        // Check if chat session was found and has data with chat_id
        if (chatSessionResponse?.found && chatSessionResponse?.data?.chat_id) {
          // Chat session exists - initialize chat and send initial message
          setChatSessionId(chatSessionResponse.data.chat_id);

          // Get initial message from refs (always reads latest values)
          const currentInitialMessage =
            initialMessageRef.current ||
            ((locationStateRef.current as { initialMessage?: string } | null)?.initialMessage ??
              undefined);

          // Store session ID and initial message in navigation state (not URL)
          // Use ref to get latest navigate function
          navigateRef.current(`/playground/${projectId}`, {
            replace: true,
            state: {
              sessionId: chatSessionResponse.data.chat_id,
              initialMessage: currentInitialMessage,
            },
          });

          // Hide loader after chat is initialized
          setIsPageLoading(false);
          return;
        }

        // If found is false or data is null, chat session doesn't exist
        // This is expected - proceed to STEP 2 to create chat session
        if (!chatSessionResponse?.found || !chatSessionResponse?.data) {
          // Chat session doesn't exist - proceed to create it
          // (No error, this is expected behavior)
        }
      } catch (err) {
        // Real error - hide loader and show error
        console.error('Failed to load chat session:', err);
        setError(
          err instanceof Error ? err : new Error('Unable to load chat session. Please try again.')
        );
        setIsPageLoading(false);
        hasInitializedRef.current = false; // Allow retry on error
        return;
      }

      // STEP 2: Create chat session (loader remains ON)
      try {
        // Call PUT to create chat session with empty payload
        // Use ref to get latest function
        const sessionResponse = await createChatSessionRef.current(projectId);

        // STEP 3: Initialize chat with chat_id
        setChatSessionId(sessionResponse.chat_id);

        // Get initial message from refs (always reads latest values)
        const currentInitialMessage =
          initialMessageRef.current ||
          ((locationStateRef.current as { initialMessage?: string } | null)?.initialMessage ??
            undefined);

        // Store session ID and initial message in navigation state (not URL)
        // Use ref to get latest navigate function
        navigateRef.current(`/playground/${projectId}`, {
          replace: true,
          state: {
            sessionId: sessionResponse.chat_id,
            initialMessage: currentInitialMessage,
          },
        });

        // Hide loader after chat is initialized
        setIsPageLoading(false);
      } catch (sessionError) {
        console.error('Failed to create chat session:', sessionError);
        setError(
          sessionError instanceof Error
            ? sessionError
            : new Error('Unable to create chat session. Try again.')
        );
        setIsPageLoading(false);
        hasInitializedRef.current = false; // Allow retry on error
      }
    };

    initializePlayground();
  }, [projectId]); // Only depend on projectId - other values accessed via refs

  // Show fullscreen loader until chat session is ready
  if (isPageLoading || !chatSessionId) {
    return (
      <div
        className="fixed top-0 left-0 w-screen h-screen z-[9999] flex flex-col items-center justify-center"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.4)',
          backdropFilter: 'blur(4px)',
        }}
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
        <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-[10000] bg-red-50 border border-red-200 rounded-lg p-4 shadow-lg max-w-md">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-red-800 mb-1">Error</h3>
              <p className="text-sm text-red-600 mb-3">{error.message}</p>
              <button
                onClick={() => {
                  setError(null);
                  hasInitializedRef.current = false;
                  window.location.reload();
                }}
                className="text-sm px-3 py-1.5 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
              >
                Retry
              </button>
            </div>
            <button
              onClick={() => setError(null)}
              className="ml-4 text-red-600 hover:text-red-800"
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

export default StrategyPage;
