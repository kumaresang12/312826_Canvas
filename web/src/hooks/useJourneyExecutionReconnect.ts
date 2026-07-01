import { useEffect, useRef } from "react";
import {
  reconnectJourneyStream,
  useGetJourneyExecutionTiming,
  useGetAllVisualizationsByStepId,
  type JourneyExecutionTimingResponse,
} from "../api/session-api";
import type { SSEMessage } from "./useSSE";
import { useCanvasStore } from "../stores/useCanvasStore";
import { useDraftStreamStore } from "../stores/useDraftStreamStore";

interface UseJourneyExecutionReconnectOptions {
  /** The journey UUID to fetch timing for and potentially reconnect to. */
  journeyId: string | null | undefined;
  /** Active chat session id — forwarded to the journey_run_started synthetic event. */
  activeChatSessionId: string | undefined;
  /**
   * Guard flag: the effect only runs when this is `true`.
   * Callers should set this once the hierarchical journey document is loaded,
   * mirroring the original `!hierarchicalDocument` guard in Canvas.
   */
  ready: boolean;
  /**
   * Called after timing is fetched (successfully or not) so the parent can
   * update its `journeyTimingById` state.
   */
  onTimingFetched: (
    journeyId: string,
    timing: JourneyExecutionTimingResponse | null,
  ) => void;
}

/** UUID regex — used to skip non-UUID step_ids from timing preload. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Fetches journey execution timing once the journey document is ready, updates
 * the parent's timing state, and — when the journey is still `execution_started`
 * — reconnects to the IH SSE stream so the UI continues receiving events after
 * a page reload or tab switch.
 *
 * SSE events are fed through the same `processSSEMessage` pipeline used by the
 * PUT /draft stream (i.e. `useDraftStreamStore` handlers), giving identical
 * chat-panel rendering: typing animation, chain-of-thought, stream bubbles, etc.
 *
 * Additionally:
 *   - `system_generated` step-completion events → visualization prefetch
 *   - `mcp-ui` with `placement === "canvas"` → useCanvasStore.push()
 */
export function useJourneyExecutionReconnect({
  journeyId,
  activeChatSessionId,
  ready,
  onTimingFetched,
}: UseJourneyExecutionReconnectOptions): void {
  const getJourneyExecutionTiming = useGetJourneyExecutionTiming();
  const getAllVisualizationsByStepId = useGetAllVisualizationsByStepId();
  const fetchedIdsRef = useRef<Set<string>>(new Set());
  // Store onTimingFetched in a ref so it never appears in the dep array —
  // the caller (Canvas.tsx) passes an inline arrow that changes every render,
  // which would cause the effect to re-run and create an infinite fetch loop.
  const onTimingFetchedRef = useRef(onTimingFetched);
  onTimingFetchedRef.current = onTimingFetched;

  // Mirror the draft-stream store so we use the same processSSEMessage /
  // startUploadStream / clearUploadStreaming pipeline as PUT /draft.
  const draftHandlers = useDraftStreamStore((s) => s.handlers);
  const draftHandlersRef = useRef(draftHandlers);
  draftHandlersRef.current = draftHandlers;

  useEffect(() => {
    if (!journeyId || !ready) return;
    if (fetchedIdsRef.current.has(journeyId)) return;

    fetchedIdsRef.current.add(journeyId);

    let cancelled = false;
    const abortController = new AbortController();

    void (async () => {
      // Tracks step UUIDs for which we've already fired a viz prefetch within
      // this reconnect session — prevents duplicate calls between the timing
      // snapshot preload and the stream-event handler.
      const prefetchedVizIds = new Set<string>();

      try {
        const timing = await getJourneyExecutionTiming(journeyId);
        if (cancelled) return;

        onTimingFetchedRef.current(journeyId, timing);

        const isPaused = timing.status === "execution_paused";
        if (timing.status !== "execution_started" && !isPaused) return;

        // Preload visualizations for steps already completed in the timing snapshot.
        for (const s of timing.step_execution ?? []) {
          if (s.status === "completed" && UUID_RE.test(s.step_id) && !prefetchedVizIds.has(s.step_id)) {
            prefetchedVizIds.add(s.step_id);
            getAllVisualizationsByStepId(s.step_id).catch(() => undefined);
          }
        }

        const source: "canvas" | "chat_panel" =
          timing.execution_source === "chatpanel" ? "chat_panel" : "canvas";

        // Unlock the Deliverables tab (same synthetic event as the run-button path).
        window.dispatchEvent(
          new CustomEvent("llm-system-event", {
            detail: {
              event: "journey_run_started",
              chatSessionId: activeChatSessionId ?? undefined,
            },
          }),
        );

        // Hydrate paused state: set isExecutionPaused so the button shows
        // "Resume" (not "Run") and the chat panel spinner shows "Paused...".
        if (isPaused) {
          window.dispatchEvent(
            new CustomEvent("llm-system-event", {
              detail: {
                event: "journey_run_paused",
                eventStatus: "journey_run_paused",
                chatSessionId: activeChatSessionId ?? undefined,
              },
            }),
          );
        }

        const handlers = draftHandlersRef.current;

        try {
          const response = await reconnectJourneyStream(
            journeyId,
            source,
            abortController.signal,
          );

          if (!response.ok || !response.body) return;

          // Open the chat-panel streaming bubble (same as PUT /draft).
          handlers?.startUploadStream();

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let didFail = false;

          try {
            while (true) {
              if (cancelled) {
                reader.cancel().catch(() => undefined);
                break;
              }

              // Catch transport/abort errors so they set didFail rather than
              // propagating to the outer catch (which runs before startUploadStream).
              const chunk = await reader.read().catch(() => {
                if (!cancelled) didFail = true;
                return null;
              });
              if (!chunk || chunk.done) break;
              const { value } = chunk;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";

              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith("data:")) continue;

                const raw = trimmed.slice(5).trim();
                if (!raw || raw === "[DONE]") continue;

                try {
                  const payload = JSON.parse(raw) as Record<string, unknown>;
                  const eventType = String(payload.type ?? "");

                  // Feed every event through the same processSSEMessage pipeline
                  // as PUT /draft — handles stream_start, content (typing animation),
                  // system_generated (llm-system-event + journey_source), stream_end,
                  // mcp-ui (chat panel), hitl-mcp-ui, error, etc.
                  handlers?.processSSEMessage(payload as unknown as SSEMessage);

                  // Also tolerate the legacy backend misspelling (mirrors consumeDraftPutStream).
                  if (eventType === "stream_end" || eventType === "strem_end") {
                    reader.cancel().catch(() => undefined);
                    return;
                  }

                  if (eventType === "error") {
                    didFail = true;
                    reader.cancel().catch(() => undefined);
                    return;
                  }

                  // Prefetch visualization when a step completes (not done by processSSEMessage).
                  if (eventType === "system_generated" && payload.metadata) {
                    const meta = payload.metadata as Record<string, unknown>;
                    const stepUuid =
                      typeof meta.step_UUID === "string" ? meta.step_UUID
                      : typeof meta.stepUuid === "string" ? meta.stepUuid
                      : typeof meta.step_uuid === "string" ? meta.step_uuid
                      : null;
                    if (
                      stepUuid &&
                      UUID_RE.test(stepUuid) &&
                      /completed/.test(String(meta.event ?? "").toLowerCase()) &&
                      !prefetchedVizIds.has(stepUuid)
                    ) {
                      prefetchedVizIds.add(stepUuid);
                      getAllVisualizationsByStepId(stepUuid).catch(() => undefined);
                    }
                  }

                  // Canvas-placement mcp-ui → push to canvas workspace store
                  // (processSSEMessage only handles chat-panel mcp-ui).
                  if (eventType === "mcp-ui" && payload.placement === "canvas") {
                    const mcpContent =
                      typeof payload.content === "string" ? payload.content : null;
                    if (mcpContent) {
                      useCanvasStore.getState().push({
                        id: `canvas-reconnect-${Date.now()}`,
                        content: mcpContent,
                        meta: {
                          step_id: typeof payload.step_id === "string" ? payload.step_id : null,
                          step_name: typeof payload.step_name === "string" ? payload.step_name : null,
                          workflow_id: typeof payload.workflow_id === "string" ? payload.workflow_id : null,
                          kind: typeof payload.kind === "string" ? payload.kind : null,
                        },
                      });
                    }
                  }
                } catch {
                  continue;
                }
              }
            }
          } finally {
            if (didFail) {
              handlers?.failUploadStream();
            } else {
              handlers?.clearUploadStreaming();
            }
          }
        } catch (err) {
          // Only log — don't call failUploadStream() here. Transport errors
          // that occur inside the read loop now set didFail and are handled
          // by the inner finally block. Errors that happen before
          // startUploadStream() (e.g. failed fetch) must not decrement
          // activeStreams for unrelated streams.
          if (!cancelled) {
            console.warn("[useJourneyExecutionReconnect] Stream error:", err);
          }
        }
      } catch {
        if (cancelled) return;
        onTimingFetchedRef.current(journeyId, null);
      }
    })();

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [
    activeChatSessionId,
    getAllVisualizationsByStepId,
    getJourneyExecutionTiming,
    journeyId,
    ready,
  ]);
}
