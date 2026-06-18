/**
 * chat/journey — the AUTHORITATIVE pipeline (mirrors
 * journeyDetailsApiResponseToStrategyFlowDocument). Maps the backend's
 * snake_case journey-details response to the canonical document. Pure.
 */
import type { StrategyFlowDocument, FlowPhase, FlowStep } from '../contracts';
import { normalizeFlowDocument } from './normalize';

export interface JourneyDetailsStep {
  step_id: string;
  step_name: string;
  phase_id: string;
  prerequisite_step_id?: string | null;
  definition_status?: 'draft' | 'defined';
}

export interface JourneyDetailsPhase {
  phase_id: string;
  title: string;
  order: number;
}

export interface JourneyDetailsResponse {
  journey_id: string;
  journey_title?: string;
  phases: JourneyDetailsPhase[];
  steps: JourneyDetailsStep[];
}

export function journeyDetailsToFlowDocument(res: JourneyDetailsResponse): StrategyFlowDocument {
  const phases: FlowPhase[] = res.phases.map((p) => ({ id: p.phase_id, title: p.title, order: p.order }));
  const steps: FlowStep[] = res.steps.map((s, i) => ({
    id: s.step_id,
    phaseId: s.phase_id,
    title: s.step_name,
    order: i,
    definitionStatus: s.definition_status ?? 'defined',
    status: 'idle',
    prerequisiteStepId: s.prerequisite_step_id ?? undefined,
  }));
  return normalizeFlowDocument({ journeyId: res.journey_id, title: res.journey_title ?? 'Journey', phases, steps, edges: [] });
}
