import { useCallback, useEffect, useRef, useState } from 'react';

import { getAccessToken } from '../auth/authUtils';

export interface SSEMessage {
  type: 'stream_start' | 'content' | 'stream_end' | 'error';
  content?: string;
  error?: string;
}

export interface UseSSEOptions {
  projectId: string;
  chatSessionId: string;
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

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

/**
 * Hook for managing Server-Sent Events (SSE) streaming
 * Handles streaming assistant responses with proper cleanup
 * Uses fetch with ReadableStream to support POST requests
 */
export function useSSE(options: UseSSEOptions): UseSSEReturn {
  const { projectId, chatSessionId, onMessage, onComplete, onError, enabled = true } = options;
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const stopStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const startStream = useCallback(
    async (userMessage: string) => {
      // Close any existing stream
      stopStream();

      if (!enabled || !projectId || !chatSessionId) {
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

      // Real API: use fetch with ReadableStream
      try {
        // Use fetch with ReadableStream for POST requests
        const streamUrl = `${API_BASE_URL}/v1/projects/${projectId}/chat-sessions/${chatSessionId}/stream`;
        const response = await fetch(streamUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: userMessage,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorText = await response.text();
          const streamError = new Error(`HTTP error ${response.status}: ${errorText}`);
          setError(streamError);
          setIsStreaming(false);
          onError?.(streamError);
          return;
        }

        if (!response.body) {
          const streamError = new Error('Response body is null');
          setError(streamError);
          setIsStreaming(false);
          onError?.(streamError);
          return;
        }

        // Read the stream
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const readStream = async () => {
          try {
            while (true) {
              if (controller.signal.aborted) {
                break;
              }

              const { done, value } = await reader.read();

              if (done) {
                setIsStreaming(false);
                onComplete?.();
                break;
              }

              // Decode chunk and add to buffer
              buffer += decoder.decode(value, { stream: true });

              // Process complete lines (SSE format: "data: {...}\n\n")
              const lines = buffer.split('\n');
              buffer = lines.pop() || ''; // Keep incomplete line in buffer

              for (const line of lines) {
                if (controller.signal.aborted) {
                  break;
                }

                // Skip empty lines
                if (!line.trim()) {
                  continue;
                }

                // Handle [DONE] marker
                if (line.trim() === 'data: [DONE]') {
                  setIsStreaming(false);
                  onComplete?.();
                  reader.cancel();
                  return;
                }

                // Skip non-data lines
                if (!line.startsWith('data: ')) {
                  continue;
                }

                try {
                  // Extract JSON from "data: {...}"
                  const jsonStr = line.slice(6); // Remove "data: " prefix
                  const data: SSEMessage = JSON.parse(jsonStr);

                  // Handle stream_start (can be ignored or used for initialization)
                  if (data.type === 'stream_start') {
                    // Stream has started, continue reading
                    continue;
                  }

                  // Handle content chunks
                  if (data.type === 'content' && data.content) {
                    onMessage?.(data);
                    continue;
                  }

                  // Handle stream_end
                  if (data.type === 'stream_end') {
                    setIsStreaming(false);
                    onComplete?.();
                    reader.cancel();
                    return;
                  }

                  // Handle errors
                  if (data.type === 'error') {
                    const streamError = new Error(data.error || 'Stream error occurred');
                    setError(streamError);
                    setIsStreaming(false);
                    onError?.(streamError);
                    reader.cancel();
                    return;
                  }
                } catch (err) {
                  console.error('Failed to parse SSE message:', err, line);
                }
              }
            }
          } catch (err) {
            if (controller.signal.aborted) {
              return;
            }
            const streamError = err instanceof Error ? err : new Error('Failed to read stream');
            setError(streamError);
            setIsStreaming(false);
            onError?.(streamError);
          }
        };

        // Start reading the stream
        readStream();
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        const streamError = err instanceof Error ? err : new Error('Failed to start SSE stream');
        setError(streamError);
        setIsStreaming(false);
        onError?.(streamError);
      }
    },
    [projectId, chatSessionId, enabled, onMessage, onComplete, onError, stopStream]
  );

  // Cleanup on unmount or when projectId/chatSessionId changes
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream, projectId, chatSessionId]);

  return {
    isStreaming,
    error,
    startStream,
    stopStream,
  };
}
