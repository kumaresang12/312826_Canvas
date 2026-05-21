import { useCallback, useState } from "react";
import {
  useGetJourneyIHStatus,
  useGetAllVisualizationsByStepId,
  type JourneyStepStatusFromApi,
} from "../api/session-api";

/**
 * Hook to check journey execution status and preload visualizations for newly completed steps.
 * Call checkAndUpdateStatus() to check the journey's current progress and fetch vizs for any
 * steps that have completed since the last check.
 */
export function useJourneyStatusSync(journeyId: string | undefined) {
  const [stepsCompleted, setStepsCompleted] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const getJourneyIHStatus = useGetJourneyIHStatus();
  const getAllVisualizationsByStepId = useGetAllVisualizationsByStepId();

  const checkAndUpdateStatus = useCallback(
    async (currentStepStatuses: JourneyStepStatusFromApi[] | undefined) => {
      if (!journeyId || !currentStepStatuses) {
        return { newlyCompletedCount: 0 };
      }

      setIsLoading(true);
      setError(null);

      try {
        const ihStatus = await getJourneyIHStatus(journeyId);
        const newlyCompletedCount = ihStatus.steps_completed - stepsCompleted;

        if (newlyCompletedCount > 0) {
          // Find all completed steps in order
          const completedSteps = currentStepStatuses.filter((s) => {
            const status = String(s.status ?? "").trim().toLowerCase();
            return (
              status === "completed" ||
              status === "resolved" ||
              status === "success" ||
              status === "done"
            );
          });

          // Preload visualizations for the most recently completed steps
          const stepsToPreload = completedSteps.slice(-newlyCompletedCount);
          for (const step of stepsToPreload) {
            try {
              await getAllVisualizationsByStepId(step.step_uuid);
            } catch (err) {
              console.warn(
                `Failed to preload visualization for step ${step.step_uuid}:`,
                err
              );
              // Continue with other steps even if one fails
            }
          }

          setStepsCompleted(ihStatus.steps_completed);
        }

        return {
          newlyCompletedCount,
          ihStatus,
        };
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : "Failed to check journey status";
        setError(errorMsg);
        console.error("Journey status check failed:", err);
        return { newlyCompletedCount: 0, error: errorMsg };
      } finally {
        setIsLoading(false);
      }
    },
    [journeyId, stepsCompleted, getJourneyIHStatus, getAllVisualizationsByStepId]
  );

  return { checkAndUpdateStatus, stepsCompleted, isLoading, error };
}
