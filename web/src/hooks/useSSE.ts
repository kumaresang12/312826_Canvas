import { useCallback, useEffect, useRef, useState } from 'react';

import { getAccessToken } from '../auth/authUtils';
import { getConfig } from '../config/runtime';

export interface SSEMessage {
  type:
    | 'stream_start'
    | 'content'
    | 'stream_end'
    | 'error'
    | 'system_generated'
    | 'upload_complete'
    | 'mcp-ui';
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
    options?: { shareProjectContext?: boolean; askMode?: boolean | null }
  ) => void;
  stopStream: () => void;
}

const API_BASE_URL = getConfig('VITE_API_BASE_URL');

// Always use mock stream in dev — returns hardcoded focus-area response for every message.
// Set VITE_USE_MOCK_STREAM=false in your .env to opt out and hit the real API.
// const USE_MOCK_STREAM =
//   import.meta.env.PROD === true
//     ? false
//     : import.meta.env.VITE_USE_MOCK_STREAM !== 'false';
const USE_MOCK_STREAM = false;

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
      options?: { shareProjectContext?: boolean; askMode?: boolean | null }
    ) => {
      // Close any existing stream
      stopStream();

      if (!enabled || !chatSessionId) {
        return;
      }

      // Skip auth check in mock mode — no real API call is made.
      const token = getAccessToken();
      if (!USE_MOCK_STREAM && !token) {
        const authError = new Error('User not authenticated');
        setError(authError);
        onError?.(authError);
        return;
      }

      setIsStreaming(true);
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      // ── MOCK STREAM ──────────────────────────────────────────────────────────
      // Always active in dev (VITE_USE_MOCK_STREAM != 'false').
      // Replays the hardcoded focus-area SSE response without hitting the real API.
      if (USE_MOCK_STREAM) {
        const MOCK_MCP_UI_CONTENT = JSON.stringify({
          responseType: 'ui',
          uiKind: 'focus-area',
          title: 'Focus Area',
          data: {
            focusAreaId: 'e19a9e02-961b-439e-9ac7-f1bba80f34ca',
            focusAreaList: [
              {
                id: 'e19a9e02-961b-439e-9ac7-f1bba80f34ca',
                name: 'O2C – Order to Cash',
                displayName: 'O2C – Order to Cash',
                displayOrder: 1,
                isActive: true,
                isAdded: false,
                isDeleted: false,
                isEdited: false,
                description: 'Covers the complete cycle from customer order to payment collection...',
                valueLeverMetrics: null,
                valueDriverMetrics: null,
                capabilityList: [
                  {
                    id: '58f88900-19ab-4f35-8870-e35dcd31346b',
                    name: 'On-demand Reporting & Analytics',
                    displayOrder: 1,
                    isDeleted: false,
                    asIs: null, toBe: null, unit: null, metricType: null,
                    benchMark: null, equation: null,
                    status: 'NotStarted',
                    remarks: null, valuePotential: null,
                    isRelationshipCompleted: true,
                    isMachineDiagnosticCompleted: false,
                    isGoldenAvailable: false,
                    isProcessMapAvailable: true,
                    isParkedStatus: false,
                    vdvlMetricuniqueid: null,
                    variants: [
                      {
                        asIsDigitalTwinVarientUId: '5222619e-f13b-4278-9a40-dd07ee23aae4',
                        varientName: 'Default',
                        usagePercent: 0,
                        displayOrder: null,
                        fileName: null,
                        isPrimary: true,
                        isBaseVariant: true,
                        isReinventEnabled: false,
                        reinventionStatus: 'NotStarted',
                      },
                      {
                        asIsDigitalTwinVarientUId: 'bf6a4848-db77-47f5-94d9-b98baf786c8e',
                        varientName: 'Variant 1',
                        usagePercent: 100,
                        displayOrder: 3,
                        fileName: '03B_On demand Reporting Analytics.bpmn',
                        isPrimary: true,
                        isBaseVariant: false,
                        isReinventEnabled: true,
                        reinventionStatus: 'NotStarted',
                      },
                    ],
                  },
                ],
              },
            ],
            faults: [],
            cachekey: '5983997b-b9b7-4800-9f4c-d69c271631bd_2026-03-25 06:52:13.980',
          },
        });

        const MOCK_EVENTS: SSEMessage[] = [
          {
            type: 'system_generated',
            metadata: {
              event: 'agent_activity',
              message: 'Executing',
              eventStatus: 'Executing',
              eventName: 'agent_activity',
              workflow_id: 'j-2dc9a8ec2992',
              timestamp: '2026-04-17T13:00:01.073813',
              status: 'started',
              total_steps: 7,
            },
          },
          {
            type: 'content',
            content: 'Starting execution of 7 steps (max 1 concurrent).\n\nPlease switch to the Preview tab to review the output of each step. \n\n',
          },
          {
            type: 'system_generated',
            metadata: {
              event: 'journey_run_started',
              message: 'Starting execution of 7 steps (max 1 concurrent)',
              eventStatus: 'journey_run_started',
              total_steps: 7,
              workflow_id: 'exec-ihtenant1-j-2dc9a8ec2992',
              timestamp: '2026-04-17T13:00:01.163300+00:00',
            },
          },
          {
            type: 'system_generated' as const,
            metadata: {
              event: 'Step: 1_started',
              content: 'Step: 1 has started',
              step_id: 'Step: 1',
            },
          },
          { type: 'mcp-ui', content: MOCK_MCP_UI_CONTENT },
          {
            type: 'system_generated' as const,
            metadata: {
              event: 'Step: 1_completed',
              content: 'Step: 1 completed',
              step_id: 'Step: 1',
            },
          },
          { type: 'stream_end' },
        ];

        let delay = 200;
        for (const evt of MOCK_EVENTS) {
          const d = delay;
          delay += 150;
          setTimeout(() => {
            if (controller.signal.aborted) return;
            if (evt.type === 'system_generated' && evt.metadata) {
              window.dispatchEvent(
                new CustomEvent('llm-system-event', { detail: { ...evt.metadata, chatSessionId } })
              );
              onMessage?.(evt);
            } else if (evt.type === 'stream_end') {
              onMessage?.(evt);
              setIsStreaming(false);
              onComplete?.();
            } else {
              onMessage?.(evt);
            }
          }, d);
        }
        return;
      }

      // Real API: use fetch with ReadableStream
      try {
        // Use fetch with ReadableStream for POST requests
        const streamUrl = `${API_BASE_URL}/v1/chat-sessions/${chatSessionId}/stream`;
        const response = await fetch(streamUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: userMessage,
            model: model || 'sonnet-4-5',
            ...(options?.askMode === true && { ask_mode: true }),
            ...(options?.shareProjectContext === true && { share_project_context: true }),
          }),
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

                    // Forward reasoning thread events and journey_source to onMessage so useSession
                    // can persist them into the current streaming message (reasoningThread field)
                    const evtType = meta.event;
                    if (
                      evtType === 'reasoning_content_subject' ||
                      evtType === 'reasoning_content' ||
                      evtType === 'journey_source'
                    ) {
                      onMessage?.(data);
                    }

                    // system_generated marks the end of the "thinking" phase: hide the loader and re-enable input.
                    // The stream may not be fully complete—stream_end may follow, and content chunks can still
                    // arrive after this event. We clear streaming state here so the UI does not stay stuck
                    // waiting for a final stream_end that might be delayed or missing.
                    // setIsStreaming(false);
                    // onComplete?.();

                    // Do NOT pass to onMessage - system events should not appear in chat
                    continue;
                  }

                  // Handle content chunks
                  if (data.type === 'content' && data.content) {
                    onMessage?.(data);
                    continue;
                  }

                  // Handle mcp-ui (dynamic form from API)
                  if ((data as { type: string }).type === 'mcp-ui') {
                    onMessage?.(data as SSEMessage);
                    continue;
                  }

                  // Handle raw IH events (type: "event") — e.g. HITL_request.
                  // These are not typed in SSEMessage but we still need to react to them.
                  if ((data as { type: string }).type === 'event') {
                    const raw = data as Record<string, unknown>;
                    // When a tool is awaiting a file upload, broadcast the HITL context
                    // so ChatPanel can enable the upload button even during streaming.
                    if (
                      raw.eventName === 'HITL_request' &&
                      (raw.input_type === 'tool_awaiting_file_upload' || raw.scenario === 'file_upload')
                    ) {
                      window.dispatchEvent(
                        new CustomEvent('hitl-file-upload-request', {
                          detail: {
                            workflow_id: raw.workflow_id,
                            request_id:  raw.request_id,
                            step_id:     raw.step_id,
                            tool_name:   raw.tool_name,
                            scenario:    (raw.scenario as string | undefined) ?? 'file_upload',
                          },
                        }),
                      );
                    }
                    // When a tool_result carries a file to download, dispatch mcp-file-download
                    // so ChatPanel shows a download bubble.
                    if (
                      raw.eventName === 'tool_result' &&
                      raw.tool_name === 'download_craft_proposition_template' &&
                      typeof raw.tool_output === 'string'
                    ) {
                      try {
                        const output = JSON.parse(raw.tool_output as string) as Record<string, unknown>;
                        const wf = output.workflow as Record<string, unknown> | undefined;
                        if (wf) {
                          window.dispatchEvent(
                            new CustomEvent('mcp-file-download', {
                              detail: {
                                fileName:   wf.fileName   as string | undefined,
                                mimeType:   wf.contentType as string | undefined,
                                base64Data: wf.data       as string | undefined,
                              },
                            }),
                          );
                        }
                      } catch {
                        // malformed tool_output — skip silently
                      }
                    }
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
