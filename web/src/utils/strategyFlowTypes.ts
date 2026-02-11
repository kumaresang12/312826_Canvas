/**
 * Types and validation for strategy-flow.json.
 * Types are designed so CRUD (insert at location, remove, reorder) keeps the document valid.
 * Validation ensures unique IDs, valid phaseId/parentStepId references, and valid edges.
 */

export interface PhaseLayout {
  columnIndex?: number;
}

export interface StepLayout {
  rowIndex?: number;
}

export interface StrategyFlowPhase {
  id: string;
  phaseIndex?: number;
  title: string;
  description?: string;
  status?: string;
  color?: string;
  order: number;
  layout?: PhaseLayout;
}

export interface StrategyFlowStepAgent {
  name: string;
  model?: string;
  [key: string]: unknown;
}

export interface StrategyFlowStepUser {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface StrategyFlowStepDocument {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface StrategyFlowStep {
  id: string;
  phaseId: string;
  parentStepId: string | null;
  title: string;
  description?: string;
  count?: number | null;
  order: number;
  stepIndex?: number;
  status?: string;
  stepType?: string;
  mapStepId?: string;
  hasActions?: boolean;
  layout?: StepLayout;
  agent?: StrategyFlowStepAgent;
  users?: StrategyFlowStepUser[];
  documents?: StrategyFlowStepDocument[];
  /** Step number label (e.g. "Step: 7") */
  'Step No.'?: string;
  /** Step display name (same as title) */
  'Step Name'?: string;
  /** Full description text */
  'Description'?: string;
  /** Pre-requisite step label (e.g. "Step: 6") */
  'Pre-Requisite'?: string | null;
  [key: string]: unknown;
}

export interface StrategyFlowEdge {
  id: string;
  source: string;
  target: string;
}

export interface StrategyFlowExecution {
  activePhaseId?: string;
  status?: string;
  progress?: Record<string, unknown>;
  stepStates?: Record<string, { status?: string; output?: string; error?: string }>;
}

export interface StrategyFlowDocument {
  $schema?: string;
  version?: string;
  workflow?: { id: string; title: string };
  phases: StrategyFlowPhase[];
  steps: StrategyFlowStep[];
  edges: StrategyFlowEdge[];
  execution?: StrategyFlowExecution;
}

/** Payload for inserting a new step (minimal required; rest optional). */
export interface InsertStepPayload {
  id?: string;
  title: string;
  description?: string;
  phaseId: string;
  parentStepId: string | null;
  order?: number;
  layout?: StepLayout;
  status?: string;
  stepType?: string;
  count?: number | null;
  hasActions?: boolean;
  [key: string]: unknown;
}

/** Result of validation: valid document or list of errors. */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  path: string;
  message: string;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export function validateStrategyFlow(doc: unknown): ValidationResult {
  const errors: ValidationError[] = [];

  if (doc == null || typeof doc !== 'object') {
    return { valid: false, errors: [{ path: '', message: 'Document must be an object' }] };
  }

  const d = doc as Record<string, unknown>;
  const phases = d.phases as unknown;
  const steps = d.steps as unknown;
  const edges = d.edges as unknown;

  if (!Array.isArray(phases)) {
    errors.push({ path: 'phases', message: 'phases must be an array' });
  }
  if (!Array.isArray(steps)) {
    errors.push({ path: 'steps', message: 'steps must be an array' });
  }
  if (!Array.isArray(edges)) {
    errors.push({ path: 'edges', message: 'edges must be an array' });
  }

  if (errors.length > 0) return { valid: false, errors };

  const phaseIds = new Set<string>();
  const stepIds = new Set<string>();

  (phases as StrategyFlowPhase[]).forEach((p, i) => {
    if (!p || typeof p !== 'object') {
      errors.push({ path: `phases[${i}]`, message: 'Phase must be an object' });
      return;
    }
    if (!p.id || typeof p.id !== 'string') {
      errors.push({ path: `phases[${i}].id`, message: 'Phase id is required and must be a string' });
    } else if (phaseIds.has(p.id)) {
      errors.push({ path: `phases[${i}].id`, message: `Duplicate phase id: ${p.id}` });
    } else {
      phaseIds.add(p.id);
    }
    if (typeof p.order !== 'number') {
      errors.push({ path: `phases[${i}].order`, message: 'Phase order must be a number' });
    }
  });

  (steps as StrategyFlowStep[]).forEach((s, i) => {
    if (!s || typeof s !== 'object') {
      errors.push({ path: `steps[${i}]`, message: 'Step must be an object' });
      return;
    }
    if (!s.id || typeof s.id !== 'string') {
      errors.push({ path: `steps[${i}].id`, message: 'Step id is required and must be a string' });
    } else if (stepIds.has(s.id)) {
      errors.push({ path: `steps[${i}].id`, message: `Duplicate step id: ${s.id}` });
    } else {
      stepIds.add(s.id);
    }
    if (typeof s.order !== 'number') {
      errors.push({ path: `steps[${i}].order`, message: 'Step order must be a number' });
    }
  });
  (steps as StrategyFlowStep[]).forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    if (!s.phaseId || typeof s.phaseId !== 'string') {
      errors.push({ path: `steps[${i}].phaseId`, message: 'Step phaseId is required' });
    } else if (!phaseIds.has(s.phaseId)) {
      errors.push({ path: `steps[${i}].phaseId`, message: `Phase not found: ${s.phaseId}` });
    }
    if (s.parentStepId != null && typeof s.parentStepId !== 'string') {
      errors.push({ path: `steps[${i}].parentStepId`, message: 'parentStepId must be null or string' });
    } else if (s.parentStepId != null && s.parentStepId !== '' && !stepIds.has(s.parentStepId)) {
      errors.push({ path: `steps[${i}].parentStepId`, message: `Parent step not found: ${s.parentStepId}` });
    }
  });

  (edges as StrategyFlowEdge[]).forEach((e, i) => {
    if (!e || typeof e !== 'object') {
      errors.push({ path: `edges[${i}]`, message: 'Edge must be an object' });
      return;
    }
    if (!e.id || typeof e.id !== 'string') {
      errors.push({ path: `edges[${i}].id`, message: 'Edge id is required' });
    }
    if (!e.source || typeof e.source !== 'string') {
      errors.push({ path: `edges[${i}].source`, message: 'Edge source is required' });
    } else if (!stepIds.has(e.source)) {
      errors.push({ path: `edges[${i}].source`, message: `Step not found: ${e.source}` });
    }
    if (!e.target || typeof e.target !== 'string') {
      errors.push({ path: `edges[${i}].target`, message: 'Edge target is required' });
    } else if (!stepIds.has(e.target)) {
      errors.push({ path: `edges[${i}].target`, message: `Step not found: ${e.target}` });
    }
  });

  const execution = d.execution as Record<string, unknown> | undefined;
  if (execution && typeof execution === 'object' && execution.stepStates && typeof execution.stepStates === 'object') {
    const stepStates = execution.stepStates as Record<string, unknown>;
    Object.keys(stepStates).forEach((key) => {
      if (!stepIds.has(key)) {
        errors.push({ path: 'execution.stepStates', message: `stepStates key references missing step: ${key}` });
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/** Validate and narrow type. Throws if invalid. */
export function assertValidStrategyFlow(doc: unknown): asserts doc is StrategyFlowDocument {
  const result = validateStrategyFlow(doc);
  if (!result.valid) {
    const msg = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
    throw new Error(`Invalid strategy-flow: ${msg}`);
  }
}

/** Returns a validated document or null if invalid (does not throw). */
export function parseAndValidateStrategyFlow(doc: unknown): StrategyFlowDocument | null {
  const result = validateStrategyFlow(doc);
  return result.valid ? (doc as StrategyFlowDocument) : null;
}

/** Returns an empty strategy flow document (one phase, no steps). Use as initial canvas state. */
export function getEmptyStrategyFlowDocument(): StrategyFlowDocument {
  return {
    $schema: 'workflow-definition',
    version: '1',
    workflow: { id: 'workflow-empty', title: 'Strategy' },
    phases: [{ id: 'phase-1', phaseIndex: 1, title: 'Phase 1', order: 1 }],
    steps: [],
    edges: [],
  };
}
