import { useCallback, useState } from "react";
import {
  getJourneyById,
  type JourneyStepStatusFromApi,
} from "../api/session-api";

const COMPLETED_STATUSES = new Set(["completed", "resolved", "success", "done"]);

/**
 * Poll journey step statuses from GET /v1/journeys/{journeyId}.
 */
export function useJourneyStatusSync(journeyId: string | undefined) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkAndUpdateStatus = useCallback(
    async (currentStepStatuses: JourneyStepStatusFromApi[] | undefined) => {
      if (!journeyId) {
        return { newlyCompletedCount: 0 };
      }

      setIsLoading(true);
      setError(null);

      try {
        const journey = await getJourneyById(journeyId, { force: true });
        const freshStatuses: JourneyStepStatusFromApi[] = Array.isArray(
          journey.journey_step_statuses,
        )
          ? journey.journey_step_statuses
          : [];

        const prevStatusByUuid = new Map(
          (currentStepStatuses ?? []).map((step) => [
            step.step_uuid,
            String(step.status ?? "").trim().toLowerCase(),
          ]),
        );

        const newlyCompleted = freshStatuses.filter((step) => {
          const nowStatus = String(step.status ?? "").trim().toLowerCase();
          const prevStatus = prevStatusByUuid.get(step.step_uuid) ?? "";
          return (
            COMPLETED_STATUSES.has(nowStatus) &&
            !COMPLETED_STATUSES.has(prevStatus)
          );
        });

        return {
          newlyCompletedCount: newlyCompleted.length,
          freshStatuses,
        };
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
    [journeyId],
  );

  return { checkAndUpdateStatus, isLoading, error };
}
