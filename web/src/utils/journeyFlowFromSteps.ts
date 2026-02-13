/**
 * Build a minimal StrategyFlowDocument from a chat steps array (e.g. from API).
 * Used when the chat panel receives steps and we want to load them into the canvas.
 */

import type {
  StrategyFlowDocument,
  StrategyFlowEdge,
  StrategyFlowPhase,
  StrategyFlowStep,
} from './journeyFlowTypes';

export interface StepItemLike {
  'Step No.': string;
  'Step Name': string;
  Description: string;
  'Pre-Requisite': string | null;
}

const DEFAULT_PHASE_ID = 'phase-1';

/**
 * Convert step index to step id (step-1, step-2, ...).
 */
function stepIndexToId(index: number): string {
  return `step-${index + 1}`;
}

/**
 * Parse "Step: N" or "Step: N.a" to a step index for edge mapping.
 * Only the major number (N) is used; optional minor (e.g. .a) is accepted but ignored for flat step list indexing.
 * Returns null if not parseable.
 */
function parseStepNoToIndex(stepNo: string): number | null {
  const match = stepNo.trim().match(/^Step:\s*(\d+)(?:\.(\d+))?$/i);
  if (!match) return null;
  const major = parseInt(match[1], 10);
  return major > 0 ? major - 1 : null; // 1-based to 0-based
}

/**
 * Build a minimal StrategyFlowDocument from an array of step items (e.g. from chat).
 */
export function stepsArrayToStrategyFlowDocument(
  steps: StepItemLike[],
  options?: { workflowTitle?: string }
): StrategyFlowDocument {
  const phase: StrategyFlowPhase = {
    id: DEFAULT_PHASE_ID,
    phaseIndex: 1,
    title: 'Phase 1',
    order: 1,
  };

  const flowSteps: StrategyFlowStep[] = steps.map((item, index) => {
    const id = stepIndexToId(index);
    const prevIndex = item['Pre-Requisite'] ? parseStepNoToIndex(item['Pre-Requisite']) : null;
    const validPrev =
      prevIndex != null && prevIndex >= 0 && prevIndex < steps.length && prevIndex !== index;
    return {
      id,
      phaseId: DEFAULT_PHASE_ID,
      parentStepId: null,
      order: index + 1,
      stepIndex: index + 1,
      title: (item['Step Name'] ?? '').trim() || `Step ${index + 1}`,
      description: item['Description'] ?? '',
      'Step No.': item['Step No.'],
      'Step Name': item['Step Name'],
      'Description': item['Description'],
      'Pre-Requisite': item['Pre-Requisite'],
      ...(validPrev ? { mapStepId: stepIndexToId(prevIndex) } : {}),
      layout: { rowIndex: index },
      agent: { name: '', model: '' },
      users: [],
      documents: [],
    };
  });

  const edges: StrategyFlowEdge[] = [];
  steps.forEach((item, index) => {
    const targetId = stepIndexToId(index);
    const prevIndex = item['Pre-Requisite'] ? parseStepNoToIndex(item['Pre-Requisite']) : null;
    if (prevIndex != null && prevIndex >= 0 && prevIndex < steps.length && prevIndex !== index) {
      const sourceId = stepIndexToId(prevIndex);
      edges.push({
        id: `e-${sourceId}-${targetId}`,
        source: sourceId,
        target: targetId,
      });
    }
  });

  return {
    $schema: 'workflow-definition',
    version: '1',
    workflow: {
      id: 'workflow-from-chat',
      title: options?.workflowTitle ?? 'Strategy from Chat',
    },
    phases: [phase],
    steps: flowSteps,
    edges,
  };
}
