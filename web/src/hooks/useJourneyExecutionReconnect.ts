import { useEffect, useRef } from "react";
import {
  reconnectJourneyStream,
  useGetJourneyExecutionTiming,
  useGetAllVisualizationsByStepId,
  type JourneyExecutionTimingResponse,
} from "../api/session-api";
import { useFlowKindStore } from "../stores/useFlowKindStore";
import { useCanvasStore } from "../stores/useCanvasStore";

interface UseJourneyExecutionReconnectOptions {
  /** The journey UUID to fetch timing for and potentially reconnect to. */
  journeyId: string | null | undefined;
  /** Active chat session id — forwarded to dispatched `llm-system-event` events. */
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
 * the parent's timing state, and — when the journey is still
 * `execution_started` with at least one incomplete step — transparently
 * reconnects to the IH SSE stream so that the UI continues receiving events
 * after a page reload or tab switch.
 *
 * SSE events are processed through the same window custom-event channels and
 * store mutations that the run-button path (`consumeExecuteStepsSse`) uses:
 *   - `system_generated` → `llm-system-event`  (badge/progress updates via StepProgressEffects)
 *   - `content`          → `journey-execute-content`  (chat panel streaming bubble)
 *   - `hitl-mcp-ui`      → `hitl-mcp-message`  (HITL request injection)
 *   - `mcp-ui` (canvas)  → useCanvasStore.push()
 *   - `journey_source`   → useFlowKindStore.setFlowName()
 *   - stream end         → `journey-execute-stream-end`  (closes chat bubble)
 *
 * Visualization preloading:
 *   - Steps already completed in timing response → viz fetched proactively
 *   - Steps completing during the stream → viz fetched on each step_UUID completion event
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

  useEffect(() => {
    if (!journeyId || !ready) return;
    if (fetchedIdsRef.current.has(journeyId)) return;

    fetchedIdsRef.current.add(journeyId);

    let cancelled = false;
    const abortController = new AbortController();

    void (async () => {

      try {
        const timing = await getJourneyExecutionTiming(journeyId);
        if (cancelled) return;

        onTimingFetchedRef.current(journeyId, timing);

        const isInProgress = timing.status === "execution_started";

        if (!isInProgress) return;

        // Preload visualizations for steps already completed in the timing snapshot.
        const stepExecution = timing.step_execution ?? [];
        const alreadyCompletedUuids = stepExecution
          .filter((s) => s.status === "completed" && UUID_RE.test(s.step_id))
          .map((s) => s.step_id);
        for (const uuid of alreadyCompletedUuids) {
          getAllVisualizationsByStepId(uuid).catch(() => undefined);
        }

        const source: "canvas" | "chat_panel" =
          timing.execution_source === "chatpanel" ? "chat_panel" : "canvas";

        // Unlock the Deliverables tab, mirroring the synthetic dispatch in
        // HierarchicalJourneyFlowView before it calls /v1/journeys/execute/step.
        window.dispatchEvent(
          new CustomEvent("llm-system-event", {
            detail: {
              event: "journey_run_started",
              chatSessionId: activeChatSessionId ?? undefined,
            },
          }),
        );

        try {
          const response = await reconnectJourneyStream(
            journeyId,
            source,
            abortController.signal,
          );

          if (!response.ok || !response.body) return;

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            if (cancelled) {
              reader.cancel().catch(() => undefined);
              break;
            }

            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;

              const data = trimmed.slice(5).trim();
              if (!data || data === "[DONE]") continue;

              try {
                const payload = JSON.parse(data) as Record<string, unknown>;
                const eventType = String(payload.type ?? "");

                if (eventType === "stream_end") {
                  reader.cancel().catch(() => undefined);
                  return;
                }

                // system_generated → badge/progress updates (StepProgressEffects) +
                // viz preload for the completing step.
                if (eventType === "system_generated" && payload.metadata) {
                  const meta = payload.metadata as Record<string, unknown>;
                  window.dispatchEvent(
                    new CustomEvent("llm-system-event", {
                      detail: {
                        ...meta,
                        chatSessionId: activeChatSessionId ?? undefined,
                      },
                    }),
                  );

                  // When a step completes, proactively fetch its visualization
                  // so the Deliverables panel is ready when the user clicks the step.
                  const stepUuid =
                    typeof meta.step_UUID === "string"
                      ? meta.step_UUID
                      : typeof meta.stepUuid === "string"
                        ? meta.stepUuid
                        : typeof meta.step_uuid === "string"
                          ? meta.step_uuid
                          : null;
                  const eventName = String(meta.event ?? "").toLowerCase();
                  if (
                    stepUuid &&
                    UUID_RE.test(stepUuid) &&
                    /completed/.test(eventName)
                  ) {
                    getAllVisualizationsByStepId(stepUuid).catch(() => undefined);
                  }

                  // journey_source → flow kind routing (AMS render-mode).
                  const innerEventName = String(meta.event ?? "").toLowerCase();
                  if (innerEventName === "journey_source") {
                    const flowName =
                      typeof meta.flow_name === "string" ? meta.flow_name : null;
                    if (flowName) {
                      useFlowKindStore.getState().setFlowName(flowName);
                    }
                  }
                }

                // content → chat panel streaming bubble.
                if (eventType === "content") {
                  const content =
                    typeof payload.content === "string" ? payload.content : "";
                  if (content) {
                    window.dispatchEvent(
                      new CustomEvent("journey-execute-content", {
                        detail: { content },
                      }),
                    );
                  }
                }

                // hitl-mcp-ui → inject HITL request into chat panel.
                if (eventType === "hitl-mcp-ui") {
                  const mcpContent =
                    typeof payload.content === "string" ? payload.content : null;
                  if (mcpContent) {
                    window.dispatchEvent(
                      new CustomEvent("hitl-mcp-message", {
                        detail: { content: mcpContent },
                      }),
                    );
                  }
                }

                // mcp-ui with canvas placement → push to canvas workspace store.
                if (
                  eventType === "mcp-ui" &&
                  payload.placement === "canvas"
                ) {
                  const mcpContent =
                    typeof payload.content === "string" ? payload.content : null;
                  if (mcpContent) {
                    useCanvasStore.getState().push({
                      id: `canvas-reconnect-${Date.now()}`,
                      content: mcpContent,
                      meta: {
                        step_id:
                          typeof payload.step_id === "string"
                            ? payload.step_id
                            : null,
                        step_name:
                          typeof payload.step_name === "string"
                            ? payload.step_name
                            : null,
                        workflow_id:
                          typeof payload.workflow_id === "string"
                            ? payload.workflow_id
                            : null,
                        kind:
                          typeof payload.kind === "string"
                            ? payload.kind
                            : null,
                      },
                    });
                  }
                }
              } catch {
                continue;
              }
            }
          }
        } catch (err) {
          if (!cancelled) {
            console.warn("[useJourneyExecutionReconnect] Stream error:", err);
          }
        } finally {
          // Always close the chat panel streaming bubble when the stream ends
          // (success, error, or cancellation), mirroring consumeExecuteStepsSse.
          window.dispatchEvent(new CustomEvent("journey-execute-stream-end"));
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
    getJourneyExecutionTiming,
    journeyId,
    ready,
  ]);
}
