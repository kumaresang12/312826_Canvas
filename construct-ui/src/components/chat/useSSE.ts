import { useCallback, useEffect, useRef, useState } from 'react';

import { redirectToLoginDueToAuthFailure } from '../../auth/redirectToLoginDueToAuthFailure';
import { getConfig } from '../../config/runtime';

/** Normalize a chat model selection; mirrors POST /v1/chat-sessions/{id}/stream. */
function resolveChatModel(model?: string | null): string {
  return typeof model === 'string' && model.trim() ? model.trim() : 'auto';
}

export interface SSEMessage {
  type:
    | 'stream_start'
    | 'content'
    | 'stream_end'
    | 'error'
    | 'system_generated'
    | 'upload_complete'
    | 'mcp-ui'
    | 'hitl-mcp-ui'
    | 'link';
  content?: string;
  error?: string;
  file_name?: string;
  object_path?: string;
  bucket?: string;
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
    options?: { shareProjectContext?: boolean; askMode?: boolean | null; overrideUrl?: string; overrideBody?: Record<string, unknown> }
  ) => void;
  stopStream: () => void;
}

const API_BASE_URL = getConfig('VITE_API_BASE_URL');

const USE_MOCK_STREAM =
  import.meta.env.PROD === true
    ? false
    : import.meta.env.VITE_USE_MOCK_STREAM === 'true';

/**
 * Hook for managing Server-Sent Events (SSE) streaming.
 * Uses fetch with ReadableStream to support POST requests.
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
      options?: { shareProjectContext?: boolean; askMode?: boolean | null; overrideUrl?: string; overrideBody?: Record<string, unknown> }
    ) => {
      stopStream();

      if (!enabled || !chatSessionId) {
        return;
      }

      setIsStreaming(true);
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (USE_MOCK_STREAM) {
        console.warn('Mock streaming is enabled but not implemented');
        setIsStreaming(false);
        onError?.(new Error('Mock streaming not implemented'));
        return;
      }

      try {
        const streamUrl = options?.overrideUrl || `${API_BASE_URL}/v1/chat-sessions/${chatSessionId}/stream`;
        const requestBody = options?.overrideBody
          ? JSON.stringify({
              ...options.overrideBody,
              model: resolveChatModel(
                typeof options.overrideBody.model === 'string'
                  ? options.overrideBody.model
                  : model,
              ),
            })
          : JSON.stringify({
              message: userMessage,
              model: resolveChatModel(model),
              ...(options?.askMode === true && { ask_mode: true }),
              ...(options?.shareProjectContext === true && { share_project_context: true }),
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

          if (response.status === 401 || response.status === 403) {
            const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
            redirectToLoginDueToAuthFailure(returnTo);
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

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const readStream = async () => {
          try {
            while (true) {
              if (controller.signal.aborted) break;

              const { done, value } = await reader.read();

              if (done) {
                setIsStreaming(false);
                onComplete?.();
                break;
              }

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                if (controller.signal.aborted) break;
                if (!line.trim()) continue;

                if (line.trim() === 'data: [DONE]') {
                  setIsStreaming(false);
                  onComplete?.();
                  reader.cancel();
                  return;
                }

                if (!line.startsWith('data: ')) continue;

                try {
                  const jsonStr = line.slice(6);
                  const data: SSEMessage = JSON.parse(jsonStr);

                  if (data.type === 'stream_start') continue;

                  if (data.type === 'system_generated' && data.metadata) {
                    const meta = data.metadata;
                    const evtType = meta.event;

                    window.dispatchEvent(
                      new CustomEvent('llm-system-event', {
                        detail: { ...meta, chatSessionId },
                      })
                    );

                    if (
                      evtType === 'reasoning_content_subject' ||
                      evtType === 'reasoning_content' ||
                      evtType === 'journey_source' ||
                      evtType === 'journey_created'
                    ) {
                      onMessage?.(data);
                    }
                    continue;
                  }

                  if (data.type === 'content' && data.content) { onMessage?.(data); continue; }
                  if (data.type === 'link' && data.content) { onMessage?.(data); continue; }

                  if ((data as { type: string }).type === 'mcp-ui') {
                    try {
                      const mcpRaw = (data as { type: string; content?: string }).content;
                      if (mcpRaw) {
                        const mcpParsed = JSON.parse(mcpRaw) as { uiKind?: string; data?: { markdown?: string } };
                        if (mcpParsed.uiKind === 'mdRenderer' && mcpParsed.data?.markdown) {
                          onMessage?.(data as SSEMessage);
                          continue;
                        }
                      }
                    } catch { /* fall through */ }
                    onMessage?.(data as SSEMessage);
                    continue;
                  }

                  const rawType = (data as { type: string }).type;
                  const endType = rawType === 'strem_end' ? 'stream_end' : rawType;
                  if (endType === 'stream_end') {
                    onMessage?.({ ...(data as SSEMessage), type: 'stream_end' });
                    setIsStreaming(false);
                    onComplete?.();
                    reader.cancel();
                    return;
                  }

                  if (data.type === 'upload_complete') { onMessage?.(data); continue; }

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
            if (controller.signal.aborted) return;
            const streamError = err instanceof Error ? err : new Error('Failed to read stream');
            setError(streamError);
            setIsStreaming(false);
            onError?.(streamError);
          }
        };

        readStream();
      } catch (err) {
        if (controller.signal.aborted) return;
        const streamError = err instanceof Error ? err : new Error('Failed to start SSE stream');
        setError(streamError);
        setIsStreaming(false);
        onError?.(streamError);
      }
    },
    [chatSessionId, enabled, onMessage, onComplete, onError, stopStream]
  );

  useEffect(() => {
    return () => { stopStream(); };
  }, [stopStream]);

  return { isStreaming, error, startStream, stopStream };
}
