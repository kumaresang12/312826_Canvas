import { useCallback, useEffect, useRef, useState } from 'react';

import { getConfig } from '../config/runtime';
import { STORAGE_KEYS } from '../auth/authUtils';
import { ROUTE_PATHS } from '../router/paths';
import { getRouteUrl } from '../utils/assets';

export interface SSEMessage {
  type:
    | 'stream_start'
    | 'content'
    | 'stream_end'
    | 'error'
    | 'system_generated'
    | 'upload_complete'
    | 'mcp-ui'
    | 'hitl-mcp-ui';
  content?: string;
  error?: string;
  file_name?: string;
  object_path?: string; // From upload_complete event (backend sends snake_case)
  bucket?: string; // From upload_complete event (artifact storage bucket)
  time_taken_ms?: number;
  metadata?: {
    event?: string;
    /** e.g. agent_activity + eventStatus updates the chat thinking loader label */
    eventStatus?: string;
    journey_id?: string;
    journeyId?: string;
    message?: string;
    step_uuid?: string;
    stepUuid?: string;
    [key: string]: unknown;
  };
}

export interface UseSSEOptions {
  /** Optional; stream API uses only chatSessionId. Kept for backward compatibility. */
  projectId?: string;
  chatSessionId: string;
  onMessage?: (message: SSEMessage) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
  enabled?: boolean;
}

export interface UseSSEReturn {
  isStreaming: boolean;
  error: Error | null;
  startStream: (
    userMessage: string,
    model?: string,
    options?: { shareProjectContext?: boolean; askMode?: boolean | null; overrideUrl?: string; overrideBody?: Record<string, unknown>; sentimentalAnalysis?: boolean; modeSwitchMessageId?: string }
  ) => void;
  stopStream: () => void;
}

const API_BASE_URL = getConfig('VITE_API_BASE_URL');
const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';

function normalizeRouterPath(path: string): string {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const basename = baseUrl === '/' ? '' : baseUrl.replace(/\/$/, '');
  const normalizedPath = basename && path.startsWith(basename) ? path.slice(basename.length) || '/' : path;
  return normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`;
}

// Gate mock streaming with environment variable
// Defaults to false (real streaming) unless explicitly set to 'true'
// Can be set via VITE_USE_MOCK_STREAM=true in .env files
// Always uses real API in production (import.meta.env.PROD)
const USE_MOCK_STREAM =
  import.meta.env.PROD === true
    ? false // Always use real API in production
    : import.meta.env.VITE_USE_MOCK_STREAM === 'true'; // Only use mock if explicitly enabled in dev

/**
 * Hook for managing Server-Sent Events (SSE) streaming
 * Handles streaming assistant responses with proper cleanup
 * Uses fetch with ReadableStream to support POST requests
 * Can be configured to use mock streaming via VITE_USE_MOCK_STREAM env var
 */
export function useSSE(options: UseSSEOptions): UseSSEReturn {
  const { chatSessionId, onMessage, onComplete, onError, enabled = true } = options;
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
    async (
      userMessage: string,
      model?: string,
      options?: { shareProjectContext?: boolean; askMode?: boolean | null; overrideUrl?: string; overrideBody?: Record<string, unknown>; sentimentalAnalysis?: boolean; modeSwitchMessageId?: string }
    ) => {
      // Close any existing stream
      stopStream();

      if (!enabled || !chatSessionId) {
        return;
      }

      setIsStreaming(true);
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      // Use mock stream if enabled, otherwise use real API
      if (USE_MOCK_STREAM) {
        // Mock streaming implementation would go here
        // For now, this is a placeholder - mock code can be added when needed
        console.warn('Mock streaming is enabled but not implemented');
        setIsStreaming(false);
        onError?.(new Error('Mock streaming not implemented'));
        return;
      }

      // Real API: use fetch with ReadableStream
      try {
        // Use fetch with ReadableStream for POST requests
        const streamUrl = options?.overrideUrl || `${API_BASE_URL}/v1/chat-sessions/${chatSessionId}/stream`;
        const requestBody = options?.overrideBody
          ? JSON.stringify(options.overrideBody)
          : JSON.stringify({
              message: userMessage,
              model: model || 'bedrock-claude-sonnet-4-5',
              ...(options?.askMode === true && { ask_mode: true }),
              ...(options?.shareProjectContext === true && { share_project_context: true }),
              ...(options?.sentimentalAnalysis === true && { sentimental_analysis: true }),
              ...(options?.modeSwitchMessageId && { mode_switch_message_id: options.modeSwitchMessageId }),
            });
        const response = await fetch(streamUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          credentials: 'include',
          body: requestBody,
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorText = await response.text();
          const streamError = new Error(`HTTP error ${response.status}: ${errorText}`);
          console.error('[API] POST /v1/chat-sessions/:id/stream -> failed', {
            chatId: chatSessionId,
            status: response.status,
            message: errorText,
          });
          
          // Check for auth errors and route user to app login page.
          // Do not hit backend /login here; user should click SSO manually.
          if (response.status === 401 || response.status === 403) {
            const alreadyRedirecting = sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY) === '1';
            if (!alreadyRedirecting) {
              sessionStorage.setItem(SSO_REDIRECT_GUARD_KEY, '1');
              sessionStorage.setItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST, '1');
              const returnTo = normalizeRouterPath(
                `${window.location.pathname}${window.location.search}${window.location.hash}`
              );
              localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, returnTo || ROUTE_PATHS.HOME);
              console.warn('[API] Authentication error on stream. Navigating to app login page.', {
                chatId: chatSessionId,
                status: response.status,
                returnTo,
              });
              window.location.assign(getRouteUrl(ROUTE_PATHS.LOGIN));
            }
            return;
          }
          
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

                  // Handle system_generated events - emit global event and skip chat rendering
                  if (data.type === 'system_generated' && data.metadata) {
                    const meta = data.metadata;

                    // Emit global event for canvas (observer) to handle; chat panel only emits, does not handle
                    window.dispatchEvent(
                      new CustomEvent('llm-system-event', {
                        detail: {
                          ...meta,
                          chatSessionId,
                        },
                      })
                    );

                    // Forward reasoning thread events, journey_source, and journey_created to onMessage
                    // so useSession can persist them into the current streaming message
                    const evtType = meta.event;
                    if (
                      evtType === 'reasoning_content_subject' ||
                      evtType === 'reasoning_content' ||
                      evtType === 'journey_source' ||
                      evtType === 'journey_created'
                    ) {
                      onMessage?.(data);
                    }

                    // Do NOT pass other system events to onMessage - they should not appear in chat
                    continue;
                  }

                  // Handle content chunks
                  if (data.type === 'content' && data.content) {
                    onMessage?.(data);
                    continue;
                  }

                  // Handle link references
                  if (data.type === 'link' && data.content) {
                    onMessage?.(data);
                    continue;
                  }

                  // Handle mcp-ui (dynamic form from API)
                  if ((data as { type: string }).type === 'mcp-ui') {
                    // Forward mdRenderer payloads to onMessage; useSession owns the
                    // canvas update so ask-mode markdown is emitted only once.
                    try {
                      const mcpRaw = (data as { type: string; content?: string }).content;
                      if (mcpRaw) {
                        const mcpParsed = JSON.parse(mcpRaw) as {
                          uiKind?: string;
                          title?: string;
                          data?: { markdown?: string };
                        };
                        if (mcpParsed.uiKind === 'mdRenderer' && mcpParsed.data?.markdown) {
                          onMessage?.(data as SSEMessage);
                          continue;
                        }
                      }
                    } catch {
                      // fall through to default mcp-ui handling below
                    }
                    onMessage?.(data as SSEMessage);
                    continue;
                  }

                  // Handle stream_end (normalize backend typo "strem_end" at runtime)
                  const rawType = (data as { type: string }).type;
                  const endType = rawType === 'strem_end' ? 'stream_end' : rawType;
                  if (endType === 'stream_end') {
                    onMessage?.({ ...(data as SSEMessage), type: 'stream_end' });
                    setIsStreaming(false);
                    onComplete?.();
                    reader.cancel();
                    return;
                  }

                  // Handle upload_complete (forward to handler; chat panel marks file uploaded)
                  if (data.type === 'upload_complete') {
                    onMessage?.(data);
                    continue;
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
    [chatSessionId, enabled, onMessage, onComplete, onError, stopStream]
  );

  // Cleanup on unmount only
  // Don't cleanup when chatSessionId changes - let the stream complete naturally
  // The startStream function already handles closing existing streams before starting new ones
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]); // stopStream is stable (useCallback with no deps), so this only runs on unmount

  return {
    isStreaming,
    error,
    startStream,
    stopStream,
  };
}
