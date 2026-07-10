import { prefetchStepVisualizations, refreshStepVisualizations } from "../visualization";

/** UUID regex — skip non-UUID step_ids from timing preload. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractCompletedStepUuid(
  metadata: Record<string, unknown>,
): string | null {
  const stepUuid =
    typeof metadata.step_UUID === "string"
      ? metadata.step_UUID
      : typeof metadata.stepUuid === "string"
        ? metadata.stepUuid
        : typeof metadata.step_uuid === "string"
          ? metadata.step_uuid
          : null;

  if (!stepUuid || !UUID_RE.test(stepUuid)) {
    return null;
  }

  const event = String(metadata.event ?? "").toLowerCase();
  if (!/completed/.test(event)) {
    return null;
  }

  return stepUuid;
}

/**
 * Prefetch visualizations for completed steps discovered during journey execution.
 * Uses the shared visualization cache — safe to call from reconnect + SSE handlers.
 */
export function prefetchCompletedStepVisualizations(
  stepIds: Iterable<string>,
  journeyId: string,
): void {
  for (const stepId of stepIds) {
    if (UUID_RE.test(stepId)) {
      void prefetchStepVisualizations(stepId, journeyId);
    }
  }
}

export function handleStepCompletionVisualizationPrefetch(
  metadata: Record<string, unknown> | null | undefined,
  prefetchedIds: Set<string>,
  journeyId: string,
): void {
  if (!metadata) return;

  const stepUuid = extractCompletedStepUuid(metadata);
  if (!stepUuid || prefetchedIds.has(stepUuid)) {
    return;
  }

  prefetchedIds.add(stepUuid);
  void refreshStepVisualizations(stepUuid, journeyId);
}

export { UUID_RE as VISUALIZATION_STEP_UUID_RE };
