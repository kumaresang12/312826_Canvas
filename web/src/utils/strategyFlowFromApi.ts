/**
 * API contract: backend returns an array of steps in this shape.
 * UI transforms this list into the full strategy-flow document (StrategyFlowDocument).
 */

import type {
  StrategyFlowDocument,
  StrategyFlowEdge,
  StrategyFlowExecution,
  StrategyFlowPhase,
  StrategyFlowStep,
} from './strategyFlowTypes';

/** Agent as returned by the API */
export interface JourneyStepAgentFromApi {
  name?: string;
  model?: string;
}

/** Single step item as returned by the journey/details API (shared JSON). */
export interface JourneyStepFromApi {
  step_id: string;
  phaseId: string | null;
  parentStepId: string | null;
  title: string;
  Description?: string;
  order: number;
  stepType?: 'independent' | 'prerequisite';
  'Pre-Requisite'?: string | null;
  mapStepId?: string | null;
  agent?: JourneyStepAgentFromApi;
  layout?: { rowIndex?: number };
  status?: string;
  count?: number | null;
  users?: Array<{ id: string; name: string }>;
  documents?: Array<{ id: string; name: string }>;
  [key: string]: unknown;
}

/** Journey details API response: list of steps + optional workflow/phases */
export interface JourneyDetailsApiResponse {
  steps: JourneyStepFromApi[];
  workflow?: { id?: string; title?: string };
  phases?: Array<{ id: string; title?: string; order?: number; phaseIndex?: number }>;
}

/** Type guard: response is the list-from-API shape (not the full StrategyFlowDocument) */
export function isJourneyDetailsListResponse(
  data: unknown
): data is JourneyDetailsApiResponse {
  if (data == null || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.steps)) return false;
  if (d.steps.length === 0) return true;
  const first = d.steps[0] as Record<string, unknown>;
  return typeof first?.step_id === 'string';
}

/**
 * Build StrategyFlowDocument from API list response.
 * Converts step_id → id, derives edges from mapStepId, and fills UI fields (Step No., Step Name, etc.).
 */
export function journeyDetailsApiResponseToStrategyFlowDocument(
  data: JourneyDetailsApiResponse
): StrategyFlowDocument {
  const { steps: apiSteps, workflow, phases: apiPhases } = data;

  const stepIds = new Set(apiSteps.map((s) => s.step_id));
  const phaseIds = new Set<string>();
  apiSteps.forEach((s) => {
    if (s.phaseId) phaseIds.add(s.phaseId);
  });

  const phases: StrategyFlowPhase[] =
    apiPhases && apiPhases.length > 0
      ? apiPhases.map((p, i) => ({
          id: p.id,
          phaseIndex: p.phaseIndex ?? i + 1,
          title: p.title ?? `Phase ${i + 1}`,
          order: p.order ?? i + 1,
        }))
      : Array.from(phaseIds).map((id, i) => ({
          id,
          phaseIndex: i + 1,
          title: `Phase ${i + 1}`,
          order: i + 1,
        }));

  if (phases.length === 0) {
    phases.push({ id: 'phase-1', phaseIndex: 1, title: 'Phase 1', order: 1 });
  }

  const steps: StrategyFlowStep[] = apiSteps.map((s, index) => {
    const phaseId = s.phaseId ?? phases[0]?.id ?? 'phase-1';
    return {
      id: s.step_id,
      phaseId,
      parentStepId: s.parentStepId ?? null,
      order: s.order,
      stepIndex: index + 1,
      title: s.title ?? '',
      description: s.Description ?? '',
      'Step No.': `Step: ${s.order}`,
      'Step Name': s.title ?? '',
      'Description': s.Description ?? '',
      'Pre-Requisite': s['Pre-Requisite'] ?? null,
      mapStepId: s.mapStepId ?? undefined,
      stepType: s.stepType ?? 'independent',
      status: s.status,
      count: s.count ?? null,
      layout: s.layout ?? { rowIndex: index },
      agent: s.agent
        ? { name: s.agent.name ?? '', model: s.agent.model ?? '' }
        : { name: '', model: '' },
      users: Array.isArray(s.users) ? s.users : [],
      documents: Array.isArray(s.documents) ? s.documents : [],
    };
  });

  // Build edges from mapStepId: source = mapStepId, target = step_id
  const edges: StrategyFlowEdge[] = [];
  apiSteps.forEach((s) => {
    if (s.mapStepId && stepIds.has(s.mapStepId)) {
      edges.push({
        id: `e-${s.mapStepId}-${s.step_id}`,
        source: s.mapStepId,
        target: s.step_id,
      });
    }
  });

  // Execution shape as in strategy-flow.json (optional; minimal when from API)
  const execution: StrategyFlowExecution = {
    stepStates: Object.fromEntries(
      apiSteps
        .filter((s) => s.status != null)
        .map((s) => [s.step_id, { status: s.status ?? undefined }])
    ),
  };

  return {
    $schema: 'workflow-definition',
    version: '1',
    workflow: {
      id: workflow?.id ?? 'workflow-from-api',
      title: workflow?.title ?? 'Strategy',
    },
    phases,
    steps,
    edges,
    execution,
  };
}
