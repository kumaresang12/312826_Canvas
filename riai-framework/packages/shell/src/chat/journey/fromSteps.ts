/**
 * chat/journey — the LIGHTWEIGHT pipeline (mirrors stepsArrayToStrategyFlowDocument).
 * Inline steps → single-phase preview flow, no server round-trip. Pure.
 */
import type { RawStep, StrategyFlowDocument, FlowStep } from '../contracts';
import { normalizeFlowDocument } from './normalize';

export function stepsToFlowDocument(steps: RawStep[]): StrategyFlowDocument {
  const phaseId = 'phase-1';
  const idByNo = new Map<number, string>();
  steps.forEach((s) => idByNo.set(s.stepNo, `step-${s.stepNo}`));

  const flowSteps: FlowStep[] = steps.map((s, i) => {
    let prerequisiteStepId: string | undefined;
    if (s.prerequisite) {
      const m = /Step:\s*(\d+)/i.exec(s.prerequisite);
      if (m) prerequisiteStepId = idByNo.get(Number(m[1]));
    }
    return {
      id: idByNo.get(s.stepNo)!,
      phaseId,
      title: s.stepName,
      order: i,
      definitionStatus: 'draft',
      status: 'idle',
      prerequisiteStepId,
    };
  });

  return normalizeFlowDocument({
    title: 'Outline (preview)',
    phases: [{ id: phaseId, title: 'Outline', order: 0 }],
    steps: flowSteps,
    edges: [],
  });
}
