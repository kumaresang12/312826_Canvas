import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { debounce } from '../utils/debounce';
import { getSessionData, storeActiveSession, storeSessionData } from '../utils/sessionStorage';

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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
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

  // Extract route params
  const sessionId = params.sessionId || searchParams.get('sessionId') || undefined;
  const journeyId = params.journeyId || searchParams.get('journeyId') || undefined;
  const projectId = params.projectId || searchParams.get('projectId') || undefined;

  // Get initial message from navigation state (preferred) or URL query param (fallback)
  const initialMessage =
    (location.state as { initialMessage?: string } | null)?.initialMessage ||
    searchParams.get('initialMessage') ||
    undefined;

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

        // Build messages array - include initial message if provided
        const messages: ChatMessage[] = [];

        // If initialMessage is in URL, add it as first user message
        if (initialMessage) {
          messages.push({
            id: `user-${Date.now()}`,
            role: 'user',
            content: initialMessage,
            timestamp: new Date(),
          });
        }

        // Add default assistant message if no messages exist
        if (messages.length === 0) {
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
          canvasState: null,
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
    [journeyId, projectId, cancelRequest, initializeSession, isOnline, navigate, initialMessage]
  );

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

  // Auto-initialize or resume on mount and route changes
  useEffect(() => {
    // Cancel any in-flight requests when route params change
    const currentLocation = location.pathname + location.search;
    const locationChanged = previousLocationRef.current !== currentLocation;

    if (locationChanged) {
      cancelRequest();
      previousLocationRef.current = currentLocation;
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
  };
};
