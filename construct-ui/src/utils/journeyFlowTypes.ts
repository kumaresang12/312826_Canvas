/**
 * Types and validation for journey-flow.json.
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
  /** Display name for the phase (e.g. from /drafts API). Shown in journey-flow-phase-node__title. */
  phaseName?: string;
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
  stepUuid?: string;
  status?: string;
  stepType?: string;
  mapStepId?: string | null;
  /** Lifecycle for newly authored steps; kept separate from execution `status` so execution badges remain unchanged. */
  definitionStatus?: string;
  hasActions?: boolean;
  layout?: StepLayout;
  agent?: StrategyFlowStepAgent | null;
  users?: StrategyFlowStepUser[];
  documents?: StrategyFlowStepDocument[];
  /** Optional icon filename or path used for the step in the canvas (e.g. "compass.svg" or "/images/compass.svg"). */
  icon?: string;
  /** Step number label (e.g. "Step: 7") */
  'Step No.'?: string;
  /** Step display name (same as title) */
  'Step Name'?: string;
  /** Full description text */
  Description?: string;
  /** Pre-requisite step label (e.g. "Step: 6") */
  'Pre-Requisite'?: string | null;
  [key: string]: unknown;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns true if the value is a non-empty string that matches a UUID (e.g. step id). */
export function isUuid(s: string | undefined | null): boolean {
  return typeof s === 'string' && s.length > 0 && UUID_REGEX.test(s);
}

/**
 * Resolve the display name for a step from any common key (title, Step Name, step_name, name, stepName).
 * Use this when mapping API/backend steps or rendering so the canvas always shows a label.
 */
export function getStepDisplayTitle(step: Record<string, unknown> | StrategyFlowStep): string {
  if (!step || typeof step !== 'object') return 'Step';
  const t = (step.title as string)?.trim();
  if (t) return t;
  const stepName = (step['Step Name'] as string)?.trim();
  if (stepName) return stepName;
  const step_name = (step.step_name as string)?.trim();
  if (step_name) return step_name;
  const name = (step.name as string)?.trim();
  if (name) return name;
  const stepNameCamel = (step.stepName as string)?.trim();
  if (stepNameCamel) return stepNameCamel;
  const id = step.id as string;
  if (id) return id;
  const step_id = step.step_id as string;
  if (step_id) return step_id;
  return 'Step';
}

/**
 * Resolve the step description from any common key (description, Description, stepDescription, step_description, etc.).
 * Use when loading step configuration from journey JSON so the panel shows the description.
 */
export function getStepDisplayDescription(
  step: Record<string, unknown> | StrategyFlowStep
): string {
  if (!step || typeof step !== 'object') return '';
  const desc = (step.description as string)?.trim();
  if (desc) return desc;
  const stepDescription = (step.stepDescription as string)?.trim();
  if (stepDescription) return stepDescription;
  const descriptionCapital = (step['Description'] as string)?.trim();
  if (descriptionCapital) return descriptionCapital;
  const step_description = (step.step_description as string)?.trim();
  if (step_description) return step_description;
  return '';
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
  journey_description?: string;
  journey_title?: string;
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
  definitionStatus?: string;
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
      errors.push({
        path: `phases[${i}].id`,
        message: 'Phase id is required and must be a string',
      });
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
    if (phaseIds.size > 0) {
      if (!s.phaseId || typeof s.phaseId !== 'string') {
        errors.push({ path: `steps[${i}].phaseId`, message: 'Step phaseId is required' });
      } else if (!phaseIds.has(s.phaseId)) {
        errors.push({ path: `steps[${i}].phaseId`, message: `Phase not found: ${s.phaseId}` });
      }
    }
    if (s.parentStepId != null && typeof s.parentStepId !== 'string') {
      errors.push({
        path: `steps[${i}].parentStepId`,
        message: 'parentStepId must be null or string',
      });
    } else if (s.parentStepId != null && s.parentStepId !== '' && !stepIds.has(s.parentStepId)) {
      errors.push({
        path: `steps[${i}].parentStepId`,
        message: `Parent step not found: ${s.parentStepId}`,
      });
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
  if (
    execution &&
    typeof execution === 'object' &&
    execution.stepStates &&
    typeof execution.stepStates === 'object'
  ) {
    const stepStates = execution.stepStates as Record<string, unknown>;
    Object.keys(stepStates).forEach((key) => {
      if (!stepIds.has(key)) {
        errors.push({
          path: 'execution.stepStates',
          message: `stepStates key references missing step: ${key}`,
        });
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
    throw new Error(`Invalid journey-flow: ${msg}`);
  }
}

/** Returns a validated document or null if invalid (does not throw). */
export function parseAndValidateStrategyFlow(doc: unknown): StrategyFlowDocument | null {
  const result = validateStrategyFlow(doc);
  return result.valid ? (doc as StrategyFlowDocument) : null;
}

/** Deep-clone a journey draft so API/store/view layers do not share mutable references. */
export function cloneStrategyFlowDocument(doc: StrategyFlowDocument): StrategyFlowDocument {
  return JSON.parse(JSON.stringify(doc)) as StrategyFlowDocument;
}

/** Returns an empty strategy flow document (no phases, no steps). Use as initial canvas state. */
export function getEmptyStrategyFlowDocument(): StrategyFlowDocument {
  return {
    $schema: 'workflow-definition',
    version: '1',
    workflow: { id: 'workflow-empty', title: 'Strategy' },
    phases: [],
    steps: [],
    edges: [],
  };
}

/**
 * Returns an initializing journey document (shows Start node only, awaiting steps).
 * Use when a form with ConversationTitle is detected to show journey has started.
 */
export function getInitializingJourneyDocument(title?: string): StrategyFlowDocument {
  return {
    $schema: 'workflow-definition',
    version: '1',
    workflow: { id: 'workflow-initializing', title: title || 'Journey Initializing...' },
    phases: [],
    steps: [],
    edges: [],
    execution: { status: 'initializing' },
  };
}

/**
 * Check if a journey document is in initializing state (shows Start node only).
 */
export function isJourneyInitializing(doc: StrategyFlowDocument | null): boolean {
  if (!doc) return false;
  const isInitializing =
    doc.execution?.status === 'initializing' || doc.workflow?.id === 'workflow-initializing';
  return isInitializing;
}

// ---------------------------------------------------------------------------
// Normalize (steps-only or partial doc → full document with empty phases, edges from mapStepId)
// ---------------------------------------------------------------------------

/**
 * Normalize raw JSON into a full StrategyFlowDocument.
 * - phases: preserved when present (non-empty array); otherwise [].
 * - edges: if missing, derived from steps' mapStepId (source = mapStepId, target = step id).
 * - workflow / $schema / version: defaults if missing.
 * Use before validation when loading journey-flow.json or API response that may have only steps.
 */
export function normalizeStrategyFlowDocument(raw: unknown): StrategyFlowDocument {
  if (raw == null || typeof raw !== 'object') {
    return getEmptyStrategyFlowDocument();
  }
  const d = raw as Record<string, unknown>;
  const steps = Array.isArray(d.steps) ? (d.steps as StrategyFlowStep[]) : [];

  const stepIds = new Set(steps.map((s) => s?.id).filter(Boolean) as string[]);
  let edges: StrategyFlowEdge[] = Array.isArray(d.edges) ? (d.edges as StrategyFlowEdge[]) : [];
  if (edges.length === 0 && steps.length > 0) {
    edges = steps
      .filter((s) => s?.mapStepId && stepIds.has(s.mapStepId))
      .flatMap((s) => {
        const src = s.mapStepId;
        if (src == null) return [];
        return [{ id: `e-${src}-${s.id}`, source: src, target: s.id }];
      });
  }

  // Preserve phases when present (e.g. mock draft or saved flow with phases/colors)
  const rawPhases = Array.isArray(d.phases) ? (d.phases as StrategyFlowPhase[]) : [];
  const phases: StrategyFlowPhase[] =
    rawPhases.length === 0
      ? []
      : rawPhases.map((p, i) => ({
          id: p?.id ?? `phase-${i + 1}`,
          title: typeof p?.title === 'string' ? p.title : 'Phase',
          order: typeof p?.order === 'number' ? p.order : i + 1,
          ...(p?.phaseIndex != null && { phaseIndex: p.phaseIndex }),
          ...(typeof (p as StrategyFlowPhase)?.phaseName === 'string' && {
            phaseName: (p as StrategyFlowPhase).phaseName,
          }),
          ...(p?.description != null && { description: p.description }),
          ...(p?.color != null && { color: p.color }),
          ...(p?.layout != null && { layout: p.layout }),
          ...(p?.status != null && { status: p.status }),
          ...(Array.isArray((p as unknown as Record<string, unknown>)?.subPhases) && { subPhases: (p as unknown as Record<string, unknown>).subPhases }),
        }));

  // Ensure every step has title and description for display (fallback from Step Name, Description, etc.)
  const stepsWithTitle: StrategyFlowStep[] = steps.map((s) => {
    const title = getStepDisplayTitle(s as Record<string, unknown>);
    const description = getStepDisplayDescription(s as Record<string, unknown>);
    return { ...s, title, description };
  });

  return {
    $schema: (d.$schema as string) ?? 'workflow-definition',
    version: (d.version as string) ?? '1',
    workflow: (d.workflow as StrategyFlowDocument['workflow']) ?? {
      id: 'workflow-1',
      title: 'Strategy',
    },
    phases,
    steps: stepsWithTitle,
    edges,
    execution: d.execution as StrategyFlowExecution | undefined,
    journey_description: typeof d.journey_description === 'string' ? d.journey_description : undefined,
    journey_title: typeof d.journey_title === 'string' ? d.journey_title : undefined,
  };
}
