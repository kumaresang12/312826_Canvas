import { useEffect, useRef } from "react";
import {
  reconnectJourneyStream,
  useGetJourneyExecutionTiming,
  type JourneyExecutionTimingResponse,
} from "../api/session-api";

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

/**
 * Fetches journey execution timing once the journey document is ready, updates
 * the parent's timing state, and — when the journey is still
 * `execution_started` with at least one incomplete step — transparently
 * reconnects to the IH SSE stream so that the UI continues receiving events
 * after a page reload or tab switch.
 *
 * SSE events are forwarded through the same `window` custom-event channels
 * that the run-button path uses:
 *   - `system_generated` → `llm-system-event`
 *   - `content`          → `journey-execute-content`
 */
export function useJourneyExecutionReconnect({
  journeyId,
  activeChatSessionId,
  ready,
  onTimingFetched,
}: UseJourneyExecutionReconnectOptions): void {
  const getJourneyExecutionTiming = useGetJourneyExecutionTiming();
  const fetchedIdsRef = useRef<Set<string>>(new Set());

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

        onTimingFetched(journeyId, timing);

        const isInProgress = timing.status === "execution_started";
        const hasIncompleteStep = (timing.step_execution ?? []).some(
          (s) => s.status !== "completed",
        );

        if (!isInProgress || !hasIncompleteStep) return;

        const source: "canvas" | "chat_panel" =
          timing.execution_source === "chatpanel" ? "chat_panel" : "canvas";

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
                }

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
              } catch {
                continue;
              }
            }
          }
        } catch (err) {
          if (!cancelled) {
            console.warn("[useJourneyExecutionReconnect] Stream error:", err);
          }
        }
      } catch {
        if (cancelled) return;
        onTimingFetched(journeyId, null);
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
    onTimingFetched,
    ready,
  ]);
}
