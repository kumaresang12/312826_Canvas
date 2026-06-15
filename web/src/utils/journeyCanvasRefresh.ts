import type { StrategyFlowDocument } from './journeyFlowTypes';

/** True when a strategy-flow document has renderable journey content. */
export function strategyFlowDocumentHasCanvasContent(
  doc: StrategyFlowDocument | null | undefined,
): boolean {
  if (!doc) return false;
  return (doc.phases?.length ?? 0) > 0 || (doc.steps?.length ?? 0) > 0;
}

/**
 * Notify journey canvas views to remount/unfreeze after agent chat streams complete.
 * JourneySectionReactFlowView listens for this event to avoid a blank section layout.
 */
export function dispatchJourneyCanvasRefreshIfSessionHasJourney(
  journeyId: string | null | undefined,
): void {
  if (!journeyId) return;
  window.dispatchEvent(new CustomEvent('journey-execute-stream-end'));
}
