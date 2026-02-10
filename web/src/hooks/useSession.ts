import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { debounce } from '../utils/debounce';
import { getSessionData, storeActiveSession, storeSessionData } from '../utils/sessionStorage';
import { processStreamedJSON } from '../utils/streamDecoder';
import type { StrategyFlowDocument } from '../utils/strategyFlowTypes';
import { parseAndValidateStrategyFlow } from '../utils/strategyFlowTypes';

import { useSSE, type SSEMessage } from './useSSE';

/**
 * Session state types
 */
export interface SessionData {
  sessionId: string;
  journeyId?: string;
  projectId?: string;
  messages: ChatMessage[];
  canvasState?: unknown;
  metadata?: Record<string, unknown>;
}

export interface StepItem {
  'Step No.': string;
  'Step Name': string;
  Description: string;
  'Pre-Requisite': string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  isStreaming?: boolean; // Indicates if message is currently being streamed
  structuredData?: {
    steps?: StepItem[];
    /** Full strategy flow document (phases, steps, edges) – when set, canvas can load it */
    strategyFlow?: StrategyFlowDocument;
  };
}

export type SessionStatus = 'idle' | 'loading' | 'ready' | 'error';

interface UseSessionReturn {
  session: SessionData | null;
  status: SessionStatus;
  error: Error | null;
  isLoading: boolean;
  initializeSession: (journeyId?: string, projectId?: string) => Promise<void>;
  resumeSession: (sessionId: string) => Promise<void>;
  retry: () => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  isStreaming: boolean;
}

/**
 * Hook for managing chat sessions
 * Handles initialization, resumption, and state management
 */
export const useSession = (): UseSessionReturn => {
  const params = useParams<{ sessionId?: string; journeyId?: string; projectId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionData | null>(null);
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [error, setError] = useState<Error | null>(null);

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previousLocationRef = useRef<string>('');
  const lastErrorStatusRef = useRef<number | null>(null);
  const streamingMessageIdRef = useRef<string | null>(null);
  const initialMessageTriggeredRef = useRef(false);
  const streamingBufferRef = useRef<string>(''); // Accumulate streamed content
  const persistSessionDebouncedRef = useRef<ReturnType<typeof debounce> | null>(null);

  // Extract route params
  const journeyId = params.journeyId || searchParams.get('journeyId') || undefined;
  const projectId = params.projectId || searchParams.get('projectId') || undefined;

  // Get sessionId and initial message from navigation state (preferred) or URL query param (fallback)
  const locationState = location.state as { sessionId?: string; initialMessage?: string } | null;
  const sessionId =
    locationState?.sessionId || params.sessionId || searchParams.get('sessionId') || undefined;
  const initialMessage =
    locationState?.initialMessage || searchParams.get('initialMessage') || undefined;

  // Network status monitoring
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);

    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);

      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Cancel in-flight requests
  const cancelRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  // Initialize new session
  const initializeSession = useCallback(
    async (journeyIdParam?: string, projectIdParam?: string) => {
      cancelRequest();
      setStatus('loading');
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        // Check network status
        if (!isOnline) {
          throw new Error('Network is offline. Please check your internet connection.');
        }

        // TODO: Replace with actual API call
        // const response = await fetch('/api/chat/sessions', {
        //   method: 'POST',
        //   headers: { 'Content-Type': 'application/json' },
        //   body: JSON.stringify({ journeyId: journeyIdParam || journeyId, projectId: projectIdParam || projectId }),
        //   signal: controller.signal,
        // });
        //
        // if (!response.ok) {
        //   // Handle 401/403 - redirect to login
        //   if (response.status === 401 || response.status === 403) {
        //     navigate('/login', { replace: true });
        //     return;
        //   }
        //   // Handle 500 - store status for auto-retry
        //   if (response.status === 500) {
        //     lastErrorStatusRef.current = 500;
        //     throw new Error(`Server error (${response.status}). Retrying...`);
        //   }
        //   throw new Error(`HTTP error ${response.status}`);
        // }
        // const data = await response.json();

        // Simulated API response

        await new Promise((resolve) => setTimeout(resolve, 1000));

        if (controller.signal.aborted) return;

        // Build messages array - include initial message if provided
        const messages: ChatMessage[] = [];

        // If initialMessage is in navigation state or URL, add it as first user message
        if (initialMessage) {
          messages.push({
            id: `user-${Date.now()}`,
            role: 'user',
            content: initialMessage,
            timestamp: new Date(),
          });
        }

        const newSession: SessionData = {
          sessionId: `session-${Date.now()}`,
          journeyId: journeyIdParam || journeyId,
          projectId: projectIdParam || projectId,
          messages,
          canvasState: null,
        };

        setSession(newSession);
        setStatus('ready');

        // Store session for page refresh recovery
        storeActiveSession({
          sessionId: newSession.sessionId,
          journeyId: newSession.journeyId,
          projectId: newSession.projectId,
          timestamp: Date.now(),
        });
        storeSessionData(newSession.sessionId, newSession);
      } catch (err) {
        if (controller.signal.aborted) return;

        // Handle network offline
        if (err instanceof Error && err.message.includes('offline')) {
          const error = new Error('Network is offline. Please check your internet connection.');
          setError(error);
          setStatus('error');
          return;
        }

        const error = err instanceof Error ? err : new Error('Failed to initialize session');
        setError(error);
        setStatus('error');
      } finally {
        if (!controller.signal.aborted) {
          abortControllerRef.current = null;
        }
      }
    },
    [journeyId, projectId, initialMessage, cancelRequest, isOnline, navigate]
  );

  // Resume existing session
  const resumeSession = useCallback(
    async (sessionIdParam: string) => {
      // If session already exists and is ready with messages, don't reset it
      // This prevents infinite loops and preserves user's messages
      if (
        session?.sessionId === sessionIdParam &&
        status === 'ready' &&
        session.messages &&
        session.messages.length > 0
      ) {
        return;
      }

      cancelRequest();
      setStatus('loading');
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        // Check network status
        if (!isOnline) {
          throw new Error('Network is offline. Please check your internet connection.');
        }

        // TODO: Replace with actual API call
        // const response = await fetch(`/api/chat/sessions/${sessionIdParam}`, {
        //   signal: controller.signal,
        // });
        // if (!response.ok) {
        //   // Handle 401/403 - redirect to login
        //   if (response.status === 401 || response.status === 403) {
        //     navigate('/login', { replace: true });
        //     return;
        //   }
        //   if (response.status === 404 || response.status === 410) {
        //     // Session expired or not found - fallback to new session
        //     throw new SessionExpiredError('Session expired or not found');
        //   }
        //   // Handle 500 - store status for auto-retry
        //   if (response.status === 500) {
        //     lastErrorStatusRef.current = 500;
        //     throw new Error(`Server error (${response.status}). Retrying...`);
        //   }
        //   throw new Error(`HTTP error ${response.status}`);
        // }
        // const data = await response.json();

        // Simulated API response

        await new Promise((resolve) => setTimeout(resolve, 1000));

        if (controller.signal.aborted) return;

        // TODO: Validate session belongs to current journey
        // if (data.journeyId && journeyId && data.journeyId !== journeyId) {
        //   const error = new Error('Session does not belong to current journey');
        //   error.name = 'SessionMismatchError';
        //   throw error;
        // }

        // Get current initialMessage from location state to ensure we have the latest value
        // This is important because initialMessage might not be in the closure when resumeSession is called
        const currentInitialMessage =
          initialMessage ||
          ((location.state as { initialMessage?: string } | null)?.initialMessage ?? undefined);

        // Check if session already exists and has messages - if so, preserve them
        // This prevents overwriting the user's initial message when resumeSession is called multiple times
        const existingMessages =
          session?.sessionId === sessionIdParam && session?.messages?.length > 0
            ? session.messages
            : [];

        // Build messages array
        // If session already has messages, preserve them (don't reset)
        // Otherwise, start with empty array
        const messages: ChatMessage[] = existingMessages.length > 0 ? [...existingMessages] : [];

        // Add default assistant message ONLY if:
        // 1. No existing messages (we're starting fresh)
        // 2. No initial message is provided (user hasn't entered a message from HomePage)
        // If initialMessage exists or messages already exist, we should NOT add the default message
        // This prevents the default message from overwriting the user's initial prompt
        if (messages.length === 0 && !currentInitialMessage) {
          messages.push({
            id: '1',
            role: 'assistant',
            content:
              "I see you're currently working with the Citibank account. Would you like help identifying the next best strategic move for this client?",
            timestamp: new Date(),
          });
        }

        const resumedSession: SessionData = {
          sessionId: sessionIdParam,
          journeyId,
          projectId,
          messages,
          canvasState: session?.canvasState || null,
        };

        setSession(resumedSession);
        setStatus('ready');

        // Store session for page refresh recovery
        storeActiveSession({
          sessionId: resumedSession.sessionId,
          journeyId: resumedSession.journeyId,
          projectId: resumedSession.projectId,
          timestamp: Date.now(),
        });
        storeSessionData(resumedSession.sessionId, resumedSession);
      } catch (err) {
        if (controller.signal.aborted) return;

        // Handle network offline
        if (err instanceof Error && err.message.includes('offline')) {
          const error = new Error('Network is offline. Please check your internet connection.');
          setError(error);
          setStatus('error');
          return;
        }

        // Handle session expiry (404/410) - graceful fallback to new session
        if (err instanceof Error) {
          const isExpired =
            err.message.includes('404') ||
            err.message.includes('410') ||
            err.message.includes('expired') ||
            err.name === 'SessionMismatchError';

          if (isExpired) {
            // Session expired or mismatched - create new session instead
            setError(null);
            setStatus('loading');
            await initializeSession();
            return;
          }
        }

        const error = err instanceof Error ? err : new Error('Failed to resume session');
        setError(error);
        setStatus('error');
      } finally {
        if (!controller.signal.aborted) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      journeyId,
      projectId,
      cancelRequest,
      initializeSession,
      isOnline,
      navigate,
      initialMessage,
      location,
      session,
      status,
    ]
  );

  // Debounced persistence function for streaming updates
  // Persists session to localStorage with a delay to avoid blocking UI during streaming
  const persistSessionDebounced = useCallback((sessionData: SessionData) => {
    if (!persistSessionDebouncedRef.current) {
      persistSessionDebouncedRef.current = debounce((data: SessionData) => {
        storeSessionData(data.sessionId, data);
      }, 1000); // Persist every 1 second during streaming (throttled)
    }
    persistSessionDebouncedRef.current(sessionData);
  }, []);

  // SSE completion handler - must be defined before handleSSEMessage
  const handleSSEComplete = useCallback(() => {
    const messageId = streamingMessageIdRef.current;
    if (!session || !messageId) {
      console.warn('handleSSEComplete called but no active streaming message');
      return;
    }

    // Cancel any pending debounced persistence
    if (persistSessionDebouncedRef.current) {
      persistSessionDebouncedRef.current = null;
    }

    const buffer = streamingBufferRef.current;

    // Clear refs immediately to prevent double processing
    streamingMessageIdRef.current = null;
    streamingBufferRef.current = '';

    setSession((prev) => {
      if (!prev) return prev;

      const messageIndex = prev.messages.findIndex((msg) => msg.id === messageId);

      if (messageIndex === -1) {
        console.warn('handleSSEComplete: message not found', messageId);
        return prev;
      }

      const currentMessage = prev.messages[messageIndex];
      const updatedMessages = [...prev.messages];

      // Process final response: decode and parse JSON
      const parseResult = processStreamedJSON(buffer);

      if (parseResult.success && parseResult.data) {
        const data = parseResult.data;
        // Check if it's a full strategy flow document (phases, steps, edges)
        const isStrategyFlowDoc =
          data &&
          typeof data === 'object' &&
          Array.isArray((data as Record<string, unknown>).phases) &&
          Array.isArray((data as Record<string, unknown>).steps) &&
          Array.isArray((data as Record<string, unknown>).edges);
        const validatedFlow =
          isStrategyFlowDoc ? parseAndValidateStrategyFlow(data) : null;
        if (validatedFlow) {
          updatedMessages[messageIndex] = {
            ...currentMessage,
            content: '',
            isStreaming: false,
            structuredData: { strategyFlow: validatedFlow },
          };
        } else if (
          Array.isArray(data) &&
          data.length > 0 &&
          typeof data[0] === 'object' &&
          data[0] !== null &&
          'Step No.' in (data[0] as object)
        ) {
          // It's a steps array - store as structured data
          updatedMessages[messageIndex] = {
            ...currentMessage,
            content: '',
            isStreaming: false,
            structuredData: {
              steps: data as StepItem[],
            },
          };
        } else {
          updatedMessages[messageIndex] = {
            ...currentMessage,
            content: buffer,
            isStreaming: false,
          };
        }
      } else {
        // Parsing failed - show raw buffer (decoded)
        console.warn('Failed to parse JSON, showing raw buffer:', parseResult.error);
        updatedMessages[messageIndex] = {
          ...currentMessage,
          content: buffer || 'No response received',
          isStreaming: false,
        };
      }

      const updated = {
        ...prev,
        messages: updatedMessages,
      };

      // Persist immediately on stream completion (no debounce)
      storeSessionData(updated.sessionId, updated);
      return updated;
    });
  }, [session]);

  // SSE integration for streaming responses
  const handleSSEMessage = useCallback(
    (sseMessage: SSEMessage) => {
      if (!session || !streamingMessageIdRef.current) {
        console.warn('handleSSEMessage called but no active streaming message');
        return;
      }

      // Handle stream_end - process accumulated buffer immediately
      if (sseMessage.type === 'stream_end') {
        handleSSEComplete();
        return;
      }

      // Accumulate content chunks in buffer (don't show raw text during streaming)
      if (sseMessage.type === 'content' && sseMessage.content) {
        streamingBufferRef.current += sseMessage.content;

        // Update message to show it's streaming (but don't show raw content)
        // Only update React state - don't persist to localStorage on every chunk
        setSession((prev) => {
          if (!prev) return prev;

          const messageIndex = prev.messages.findIndex(
            (msg) => msg.id === streamingMessageIdRef.current
          );

          if (messageIndex === -1) return prev;

          const updatedMessages = [...prev.messages];
          updatedMessages[messageIndex] = {
            ...prev.messages[messageIndex],
            isStreaming: true,
            // Keep content empty during streaming to avoid showing raw JSON
            content: '',
          };

          const updated = {
            ...prev,
            messages: updatedMessages,
          };

          // Use debounced persistence during streaming to avoid blocking UI
          // This persists every ~1 second instead of on every chunk
          persistSessionDebounced(updated);

          return updated;
        });
      }
    },
    [session, handleSSEComplete, persistSessionDebounced]
  );

  const handleSSEError = useCallback(
    (error: Error) => {
      console.error('SSE stream error:', error);
      // Mark streaming as complete on error
      handleSSEComplete();
    },
    [handleSSEComplete]
  );

  // Use SSE hook for streaming (always call hook, but disable when not needed)
  const { isStreaming, startStream, stopStream } = useSSE({
    projectId: session?.projectId || projectId || '',
    chatSessionId: session?.sessionId || '',
    onMessage: handleSSEMessage,
    onComplete: handleSSEComplete,
    onError: handleSSEError,
    enabled: !!session?.sessionId && !!(session?.projectId || projectId),
  });

  // Enhanced sendMessage that actually starts the stream
  const sendMessageWithStream = useCallback(
    async (content: string) => {
      if (!session?.sessionId || !content.trim()) {
        return;
      }

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: content.trim(),
        timestamp: new Date(),
      };

      const assistantMessageId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        timestamp: new Date(),
        isStreaming: true,
      };

      // Reset streaming buffer for new message
      streamingBufferRef.current = '';
      streamingMessageIdRef.current = assistantMessageId;

      // Add user message and empty assistant message
      setSession((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          messages: [...prev.messages, userMessage, assistantMessage],
        };
        storeSessionData(updated.sessionId, updated);
        return updated;
      });

      // Start SSE stream (only if session exists)
      if (session?.sessionId) {
        startStream(content.trim());
      }
    },
    [session, startStream]
  );

  // Cleanup streaming on unmount or when sessionId actually changes (not just session object reference)
  const previousSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    const currentSessionId = session?.sessionId || null;
    const previousSessionId = previousSessionIdRef.current;

    // Only cleanup if sessionId actually changed to a different value (not just object reference)
    if (previousSessionId !== null && previousSessionId !== currentSessionId && currentSessionId) {
      // Session ID changed - stop the old stream
      stopStream();
      streamingMessageIdRef.current = null;
    }

    previousSessionIdRef.current = currentSessionId;

    // Cleanup on unmount
    return () => {
      stopStream();
      streamingMessageIdRef.current = null;
      // Cancel any pending debounced persistence
      if (persistSessionDebouncedRef.current) {
        persistSessionDebouncedRef.current = null;
      }
      // Persist current session state before cleanup (if session exists)
      if (session) {
        storeSessionData(session.sessionId, session);
      }
    };
  }, [stopStream, session?.sessionId]); // Only depend on sessionId, not the whole session object

  // Retry last operation (with debounce for 500 errors)
  const retry = useCallback(async () => {
    // Clear any pending debounced retry
    if (lastErrorStatusRef.current === 500) {
      lastErrorStatusRef.current = null;
    }

    if (sessionId) {
      await resumeSession(sessionId);
    } else {
      await initializeSession();
    }
  }, [sessionId, initializeSession, resumeSession]);

  // Auto-retry with debounce for 500 errors
  const debouncedRetry = useMemo(
    () =>
      debounce(() => {
        if (lastErrorStatusRef.current === 500) {
          retry();
        }
      }, 2000),
    [retry]
  );

  // Auto-retry on 500 errors
  useEffect(() => {
    if (error && lastErrorStatusRef.current === 500 && status === 'error') {
      debouncedRetry();
    }
  }, [error, status, debouncedRetry]);

  // Auto-trigger chatbot with initial message (only once, not on refresh)
  useEffect(() => {
    // Only trigger if:
    // - Session is ready
    // - Initial message exists
    // - Hasn't been triggered yet
    // - Message is not already in chat history (prevents re-trigger on refresh)
    if (
      status === 'ready' &&
      session?.sessionId &&
      initialMessage &&
      !initialMessageTriggeredRef.current
    ) {
      // Check if message is already in chat history (page refresh scenario)
      const messageExists = session.messages.some(
        (msg) => msg.role === 'user' && msg.content === initialMessage
      );

      if (!messageExists) {
        // Trigger chatbot with initial message
        initialMessageTriggeredRef.current = true;
        sendMessageWithStream(initialMessage).catch((err) => {
          console.error('Failed to send initial message:', err);
          initialMessageTriggeredRef.current = false; // Allow retry on error
        });
      } else {
        // Message already exists, mark as triggered to prevent re-sending
        initialMessageTriggeredRef.current = true;
      }
    }
  }, [status, session, initialMessage, sendMessageWithStream]);

  // Reset trigger flag when location changes (new navigation from HomePage)
  useEffect(() => {
    const stateMessage = (location.state as { initialMessage?: string } | null)?.initialMessage;
    if (stateMessage) {
      initialMessageTriggeredRef.current = false;
    }
  }, [location.state]);

  // Auto-initialize or resume on mount and route changes
  useEffect(() => {
    // Cancel any in-flight requests when route params change
    const currentLocation = location.pathname + location.search;
    const locationChanged = previousLocationRef.current !== currentLocation;

    if (locationChanged) {
      cancelRequest();
      previousLocationRef.current = currentLocation;
      // Reset trigger flag on location change
      initialMessageTriggeredRef.current = false;
    }

    if (sessionId) {
      // If initialMessage is provided, always resume from API to add the message
      if (initialMessage) {
        resumeSession(sessionId);
      } else {
        // Try localStorage first for faster recovery (page refresh)
        const storedData = getSessionData<SessionData>(sessionId);
        if (storedData) {
          // Restore from localStorage immediately for instant UI
          setSession(storedData);
          setStatus('ready');
          // Still fetch from API in background to ensure data freshness
          resumeSession(sessionId).catch(() => {
            // If API fails, keep using localStorage data
          });
        } else {
          resumeSession(sessionId);
        }
      }
    } else if (journeyId || projectId) {
      initializeSession();
    } else {
      setStatus('idle');
    }

    return () => {
      cancelRequest();
    };
  }, [
    sessionId,
    journeyId,
    projectId,
    initialMessage,
    location,
    initializeSession,
    resumeSession,
    cancelRequest,
  ]);

  return {
    session,
    status,
    error,
    isLoading: status === 'loading',
    initializeSession,
    resumeSession,
    retry,
    sendMessage: sendMessageWithStream,
    isStreaming,
  };
};
