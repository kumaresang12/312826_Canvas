/**
 * chat/journey — pure view-model selectors. Grouping is presentation-shaped
 * but pure, so it lives in core and every renderer reuses it (each still
 * chooses its own LAYOUT — columns vs timeline).
 */
import type { StrategyFlowDocument, FlowPhase, FlowStep } from '../contracts';

export interface PhaseGroup {
  phase: FlowPhase;
  steps: FlowStep[];
}

export function groupByPhase(doc: StrategyFlowDocument): PhaseGroup[] {
  return [...doc.phases]
    .sort((a, b) => a.order - b.order)
    .map((phase) => ({
      phase,
      steps: doc.steps.filter((s) => s.phaseId === phase.id).sort((a, b) => a.order - b.order),
    }));
}
