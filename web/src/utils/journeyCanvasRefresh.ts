import type { StrategyFlowDocument } from './journeyFlowTypes';

/** True when a strategy-flow document has renderable journey content. */
export function strategyFlowDocumentHasCanvasContent(
  doc: StrategyFlowDocument | null | undefined,
): boolean {
  if (!doc) return false;
  return (doc.phases?.length ?? 0) > 0 || (doc.steps?.length ?? 0) > 0;
}
