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
} from './journeyFlowTypes';
import { getStepDisplayDescription, getStepDisplayTitle } from './journeyFlowTypes';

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
  /** Phase display name on step (from backend streaming_helpers). Used when deriving phases from steps. */
  phaseTitle?: string | null;
  /** Phase details on step (phaseName from backend). */
  phase?: { phaseNum?: number; phaseName?: string } | null;
  stepType?: 'independent' | 'prerequisite';
  'Pre-Requisite'?: string | null;
  mapStepId?: string | null;
  agent?: JourneyStepAgentFromApi;
  layout?: { rowIndex?: number };
  status?: string;
  count?: number | null;
  users?: Array<{ id: string; name: string }>;
  documents?: Array<{ id: string; name: string }>;
  definitionStatus?: string;
  definition_status?: string;
  [key: string]: unknown;
}

/** Phase item as returned by the journey/draft API (when flow_json is list shape). */
export interface JourneyPhaseFromApi {
  id: string;
  /** Phase display name from /drafts API (camelCase). Shown in journey-flow-phase-node__title. */
  phaseName?: string;
  /** Phase display name from /drafts API (snake_case). */
  phase_name?: string;
  /** Phase title from /drafts API (camelCase). */
  phaseTitle?: string;
  /** Phase title from /drafts API (snake_case). */
  phase_title?: string;
  title?: string;
  name?: string;
  order?: number;
  phaseIndex?: number;
  description?: string;
  color?: string;
  [key: string]: unknown;
}

/** Journey details API response: list of steps + optional workflow/phases */
export interface JourneyDetailsApiResponse {
  steps: JourneyStepFromApi[];
  workflow?: { id?: string; title?: string };
  phases?: JourneyPhaseFromApi[];
  journey_description?: string;
}

/** Type guard: response is the list-from-API shape (not the full StrategyFlowDocument) */
export function isJourneyDetailsListResponse(data: unknown): data is JourneyDetailsApiResponse {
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
/** Map API phase shape to StrategyFlowPhase. phaseName is shown in journey-flow-phase-node__title; title is fallback. */
function apiPhaseToStrategyFlowPhase(p: JourneyPhaseFromApi, index: number): StrategyFlowPhase {
  const order = p.order ?? index + 1;
  const phaseIndex = p.phaseIndex ?? order;
  const title = (p.phaseTitle ?? p.phase_title ?? p.title ?? p.name ?? 'Phase').trim() || 'Phase';
  const phaseName = (p.phaseName ?? p.phase_name ?? title).trim() || title;
  return {
    id: p.id,
    phaseName,
    title,
    description: p.description,
    order,
    phaseIndex,
    layout: { columnIndex: order - 1 },
    ...(p.color && { color: p.color }),
  };
}

/**
 * Build phases from API when present; otherwise derive from unique step phaseIds
 * (preserving order of first occurrence) so steps are never orphaned.
 */
function buildPhasesFromApi(data: JourneyDetailsApiResponse): StrategyFlowPhase[] {
  const { steps: apiSteps, phases: apiPhases } = data;

  if (Array.isArray(apiPhases) && apiPhases.length > 0) {
    return apiPhases
      .map((p, i) => apiPhaseToStrategyFlowPhase(p, i))
      .sort((a, b) => a.order - b.order);
  }

  // Derive phases from unique step phaseIds (order = first occurrence in steps).
  // Phase display name comes from first step in each phase: phaseTitle or phase.phaseName (backend stores these).
  const seen = new Set<string>();
  const orderByFirstSeen: string[] = [];
  const phaseIdToName = new Map<string, string>();
  for (const s of apiSteps) {
    const pid = s.phaseId ?? '';
    if (!pid) continue;
    if (!seen.has(pid)) {
      seen.add(pid);
      orderByFirstSeen.push(pid);
    }
    if (!phaseIdToName.has(pid)) {
      const name =
        (s.phaseTitle && String(s.phaseTitle).trim()) ||
        (s.phase?.phaseName && String(s.phase.phaseName).trim()) ||
        '';
      if (name) phaseIdToName.set(pid, name);
    }
  }
  return orderByFirstSeen.map((id, index) => {
    const phaseIndex = index + 1;
    const fallbackTitle = 'Phase';
    const displayName = phaseIdToName.get(id)?.trim() || fallbackTitle;
    return {
      id,
      phaseName: displayName,
      title: displayName,
      order: phaseIndex,
      phaseIndex,
      layout: { columnIndex: index },
    };
  });
}

export function journeyDetailsApiResponseToStrategyFlowDocument(
  data: JourneyDetailsApiResponse
): StrategyFlowDocument {
  const { steps: apiSteps, workflow } = data;

  const stepIds = new Set(apiSteps.map((s) => s.step_id));

  const phases = buildPhasesFromApi(data);
  const defaultPhaseId = phases.length > 0 ? phases[0].id : '';

  const steps: StrategyFlowStep[] = apiSteps.map((s, index) => {
    const sourceStepRecord = s as Record<string, unknown>;
    const phaseId =
      s.phaseId && phases.some((p) => p.id === s.phaseId) ? s.phaseId : defaultPhaseId;
    const stepTitle = getStepDisplayTitle(s as Record<string, unknown>);
    const stepDesc = getStepDisplayDescription(s as Record<string, unknown>);
    const stepUuid = (s as { id?: string }).id;
    const definitionStatus =
      typeof s.definitionStatus === 'string'
        ? s.definitionStatus.trim().toLowerCase()
        : typeof s.definition_status === 'string'
          ? s.definition_status.trim().toLowerCase()
        : s.mapStepId == null
          ? 'draft'
          : undefined;
    if (process.env.NODE_ENV !== 'production') {
      console.log('[journeyDetailsApiResponseToStrategyFlowDocument] step normalize', {
        step_id: s.step_id,
        mapStepId: s.mapStepId,
        definitionStatus: s.definitionStatus,
        definition_status: s.definition_status,
        resolvedDefinitionStatus: definitionStatus,
      });
    }
    return {
      id: s.step_id,
      ...(stepUuid && { stepUuid }),
      phaseId,
      parentStepId: s.parentStepId ?? null,
      order: s.order,
      stepIndex: index + 1,
      title: stepTitle,
      description: stepDesc,
      'Step No.': `Step: ${s.order}`,
      'Step Name': stepTitle,
      Description: stepDesc,
      'Pre-Requisite': s['Pre-Requisite'] ?? null,
      mapStepId: s.mapStepId ?? undefined,
      ...(definitionStatus ? { definitionStatus } : {}),
      stepType: s.stepType ?? 'independent',
      status: s.status,
      count: s.count ?? null,
      layout: s.layout ?? { rowIndex: index },
      agent: s.agent
        ? { name: s.agent.name ?? '', model: s.agent.model ?? '' }
        : { name: '', model: '' },
      users: Array.isArray(s.users) ? s.users : [],
      documents: Array.isArray(s.documents) ? s.documents : [],
      ...(sourceStepRecord.agent_matches !== undefined
        ? { agent_matches: sourceStepRecord.agent_matches }
        : sourceStepRecord.agentMatches !== undefined
          ? { agent_matches: sourceStepRecord.agentMatches }
          : {}),
      ...(sourceStepRecord.primaryAgent !== undefined
        ? { primaryAgent: sourceStepRecord.primaryAgent }
        : sourceStepRecord.primary_agent !== undefined
          ? { primaryAgent: sourceStepRecord.primary_agent }
          : {}),
      ...(sourceStepRecord.primaryAgentId !== undefined
        ? { primaryAgentId: sourceStepRecord.primaryAgentId }
        : sourceStepRecord.primary_agent_id !== undefined
          ? { primaryAgentId: sourceStepRecord.primary_agent_id }
          : {}),
      ...(sourceStepRecord.primaryAgentName !== undefined
        ? { primaryAgentName: sourceStepRecord.primaryAgentName }
        : sourceStepRecord.primary_agent_name !== undefined
          ? { primaryAgentName: sourceStepRecord.primary_agent_name }
          : {}),
      ...(sourceStepRecord.agentId !== undefined
        ? { agentId: sourceStepRecord.agentId }
        : sourceStepRecord.agent_id !== undefined
          ? { agentId: sourceStepRecord.agent_id }
          : {}),
      ...(sourceStepRecord.stepAgentId !== undefined
        ? { stepAgentId: sourceStepRecord.stepAgentId }
        : {}),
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

  // Execution shape as in journey-flow.json (optional; minimal when from API)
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
    journey_description: data.journey_description,
  };
}
