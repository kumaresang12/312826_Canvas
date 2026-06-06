import { useCallback, useState } from "react";
import {
  useGetChatSessionById,
  useGetAllVisualizationsByStepId,
  type JourneyStepStatusFromApi,
} from "../api/session-api";

const COMPLETED_STATUSES = new Set(["completed", "resolved", "success", "done"]);

/**
 * Hook to check journey step statuses and preload visualizations for newly completed steps.
 * Uses GET /v1/chat-sessions/{chatSessionId} — the same endpoint already called for hydration —
 * instead of the IH status endpoint.
 *
 * Call checkAndUpdateStatus(currentStepStatuses) to refresh progress and prefetch
 * visualizations for any steps that transitioned to completed since the snapshot.
 */
export function useJourneyStatusSync(chatSessionId: string | undefined) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const getChatSessionById = useGetChatSessionById();
  const getAllVisualizationsByStepId = useGetAllVisualizationsByStepId();

  const checkAndUpdateStatus = useCallback(
    async (currentStepStatuses: JourneyStepStatusFromApi[] | undefined) => {
      if (!chatSessionId) {
        return { newlyCompletedCount: 0 };
      }

      setIsLoading(true);
      setError(null);

      try {
        const session = await getChatSessionById(chatSessionId);
        const freshStatuses: JourneyStepStatusFromApi[] = Array.isArray(
          session.journey_step_statuses,
        )
          ? session.journey_step_statuses
          : [];

        // Build a map of previous statuses to detect transitions → completed.
        const prevStatusByUuid = new Map(
          (currentStepStatuses ?? []).map((s) => [
            s.step_uuid,
            String(s.status ?? "").trim().toLowerCase(),
          ]),
        );

        // Steps that are now completed but weren't in the provided snapshot.
        const newlyCompleted = freshStatuses.filter((s) => {
          const nowStatus = String(s.status ?? "").trim().toLowerCase();
          const prevStatus = prevStatusByUuid.get(s.step_uuid) ?? "";
          return COMPLETED_STATUSES.has(nowStatus) && !COMPLETED_STATUSES.has(prevStatus);
        });

        // Preload visualizations one at a time — not all at once.
        for (const step of newlyCompleted) {
          try {
            await getAllVisualizationsByStepId(step.step_uuid);
          } catch (vizErr) {
            console.warn(
              `[useJourneyStatusSync] Could not preload viz for step ${step.step_uuid}:`,
              vizErr,
            );
          }
        }

        return { newlyCompletedCount: newlyCompleted.length, freshStatuses };
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : "Failed to check journey status";
        setError(errorMsg);
        console.error("[useJourneyStatusSync] Status check failed:", err);
        return { newlyCompletedCount: 0, error: errorMsg };
      } finally {
        setIsLoading(false);
      }
    },
    [chatSessionId, getChatSessionById, getAllVisualizationsByStepId],
  );

  return { checkAndUpdateStatus, isLoading, error };
}
