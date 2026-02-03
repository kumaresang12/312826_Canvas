import { useCallback, useEffect, useRef, useState } from 'react';

import { getAccessToken } from '../auth/authUtils';

export interface SSEMessage {
  type: 'chunk' | 'phase' | 'complete' | 'error' | 'heartbeat';
  content?: string;
  phase?: string;
  phaseNumber?: number;
  messageId?: string;
  error?: string;
}

export interface UseSSEOptions {
  sessionId: string;
  onMessage?: (message: SSEMessage) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
  enabled?: boolean;
}

export interface UseSSEReturn {
  isStreaming: boolean;
  error: Error | null;
  startStream: (userMessage: string) => void;
  stopStream: () => void;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

/**
 * Hook for managing Server-Sent Events (SSE) streaming
 * Handles streaming assistant responses with proper cleanup
 */
export function useSSE(options: UseSSEOptions): UseSSEReturn {
  const { sessionId, onMessage, onComplete, onError, enabled = true } = options;
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const stopStream = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const startStream = useCallback(
    (userMessage: string) => {
      // Close any existing stream
      stopStream();

      if (!enabled || !sessionId) {
        return;
      }

      const token = getAccessToken();
      if (!token) {
        const authError = new Error('User not authenticated');
        setError(authError);
        onError?.(authError);
        return;
      }

      setIsStreaming(true);
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        // Create SSE connection
        const sseUrl = `${API_BASE_URL}/v1/chat/sessions/${sessionId}/stream?message=${encodeURIComponent(userMessage)}`;
        const eventSource = new EventSource(sseUrl, {
          withCredentials: false,
        });

        // Note: EventSource doesn't support custom headers, so we'll need to pass token via query param
        // or use a different approach. For now, assuming backend handles auth via cookies or query param
        // In production, you might need to use fetch with ReadableStream instead

        eventSource.onmessage = (event) => {
          if (controller.signal.aborted) {
            eventSource.close();
            return;
          }

          try {
            const data: SSEMessage = JSON.parse(event.data);

            // Ignore heartbeat events (they don't contain content)
            if (data.type === 'heartbeat') {
              return;
            }

            if (data.type === 'complete') {
              setIsStreaming(false);
              onComplete?.();
              eventSource.close();
              return;
            }

            if (data.type === 'error') {
              const streamError = new Error(data.error || 'Stream error occurred');
              setError(streamError);
              setIsStreaming(false);
              onError?.(streamError);
              eventSource.close();
              return;
            }

            onMessage?.(data);
          } catch (err) {
            console.error('Failed to parse SSE message:', err);
          }
        };

        eventSource.onerror = (_event) => {
          if (controller.signal.aborted) {
            return;
          }

          // EventSource doesn't provide detailed error info
          // Check readyState to determine if it's a connection error
          if (eventSource.readyState === EventSource.CLOSED) {
            const streamError = new Error('SSE connection closed');
            setError(streamError);
            setIsStreaming(false);
            onError?.(streamError);
          }
        };

        eventSourceRef.current = eventSource;
      } catch (err) {
        const streamError = err instanceof Error ? err : new Error('Failed to start SSE stream');
        setError(streamError);
        setIsStreaming(false);
        onError?.(streamError);
      }
    },
    [sessionId, enabled, onMessage, onComplete, onError, stopStream]
  );

  // Cleanup on unmount or when sessionId changes
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream, sessionId]);

  return {
    isStreaming,
    error,
    startStream,
    stopStream,
  };
}
