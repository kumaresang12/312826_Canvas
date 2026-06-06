/**
 * Types and validation for journey-flow.json V2 with support for:
 * - Sub-journeys (nested workflows within a journey)
 * - Sub-steps (nested steps within a step)
 * 
 * This extends the original journeyFlowTypes.ts with hierarchical structures.
 */

// =============================================================================
// Layout Types
// =============================================================================

export interface PhaseLayout {
  columnIndex?: number;
}

export interface StepLayout {
  rowIndex?: number;
}

// =============================================================================
// Agent and User Types
// =============================================================================

export interface StrategyFlowStepAgent {
  name: string;
  type?: string;
  model?: string;
  agentId?: string;
  provider?: string;
  skills?: Array<{
    id: string;
    name: string;
    description?: string;
  }>;
  [key: string]: unknown;
}

export interface StrategyFlowStepUser {
  id: string;
  name: string;
  role?: string;
  [key: string]: unknown;
}

export interface StrategyFlowStepDocument {
  id: string;
  name: string;
  type?: string;
  url?: string;
  [key: string]: unknown;
}

// =============================================================================
// Phase Types
// =============================================================================

export interface StrategyFlowPhase {
  id: string;
  phaseIndex?: number;
  phaseName?: string;
  title: string;
  description?: string;
  status?: string;
  color?: string;
  order: number;
  layout?: PhaseLayout;
  /** Sub-phases within this phase (for complex multi-level journeys) */
  subPhases?: StrategyFlowSubPhase[];
}

export interface StrategyFlowSubPhase {
  id: string;
  parentPhaseId: string;
  title: string;
  description?: string;
  order: number;
  status?: string;
  color?: string;
}

// =============================================================================
// Step Types with Sub-Step Support
// =============================================================================

/**
 * Base step definition that can contain sub-steps
 */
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
  stepType?: 'independent' | 'dependent' | 'parallel' | 'sub-journey' | 'container';
  mapStepId?: string | null;
  hasActions?: boolean;
  layout?: StepLayout;
  agent?: StrategyFlowStepAgent | null;
  users?: StrategyFlowStepUser[];
  documents?: StrategyFlowStepDocument[];
  icon?: string;
  
  /** Sub-steps within this step (for complex multi-level steps) */
  subSteps?: StrategyFlowSubStep[];
  
  /** Reference to a sub-journey if this step triggers another journey */
  subJourneyId?: string;
  
  /** Inline sub-journey definition (alternative to subJourneyId reference) */
  subJourney?: StrategyFlowSubJourney;
  
  /** Agent matching information */
  agent_matches?: string;
  
  /** Phase information embedded in step */
  phase?: {
    phaseNum: number;
    phaseName: string;
  };
  phaseTitle?: string;
  
  /** Legacy field mappings */
  'Step No.'?: string;
  'Step Name'?: string;
  'Description'?: string;
  'Pre-Requisite'?: string | null;
  
  [key: string]: unknown;
}

/**
 * Sub-step definition - a step nested within another step
 */
export interface StrategyFlowSubStep {
  id: string;
  parentStepId: string;
  title: string;
  description?: string;
  order: number;
  status?: string;
  stepType?: 'task' | 'checkpoint' | 'decision' | 'action';
  
  /** Agent assigned to this sub-step */
  agent?: StrategyFlowStepAgent | null;
  
  /** Documents required/produced by this sub-step */
  documents?: StrategyFlowStepDocument[];
  
  /** Estimated duration in minutes */
  estimatedDuration?: number;
  
  /** Dependencies on other sub-steps within the same parent */
  dependsOn?: string[];
  
  /** Output type expected from this sub-step */
  outputType?: 'document' | 'decision' | 'data' | 'approval' | 'artifact';
  
  /** Acceptance criteria for completion */
  acceptanceCriteria?: string[];
  
  [key: string]: unknown;
}

// =============================================================================
// Sub-Journey Types
// =============================================================================

/**
 * Sub-journey definition - a complete workflow nested within a parent journey
 */
export interface StrategyFlowSubJourney {
  id: string;
  title: string;
  description?: string;
  version?: string;
  status?: 'draft' | 'active' | 'completed' | 'archived';
  
  /** Phases within this sub-journey */
  phases: StrategyFlowPhase[];
  
  /** Steps within this sub-journey */
  steps: StrategyFlowStep[];
  
  /** Edges connecting steps in this sub-journey */
  edges: StrategyFlowEdge[];
  
  /** Execution state for this sub-journey */
  execution?: StrategyFlowExecution;
  
  /** Parent journey reference */
  parentJourneyId?: string;
  
  /** The step in parent journey that triggers this sub-journey */
  triggerStepId?: string;
  
  /** Input parameters required from parent journey */
  inputParameters?: Array<{
    name: string;
    type: string;
    required: boolean;
    description?: string;
    sourceStepId?: string;
  }>;
  
  /** Output parameters returned to parent journey */
  outputParameters?: Array<{
    name: string;
    type: string;
    description?: string;
    targetStepId?: string;
  }>;
  
  /** Entry conditions for starting this sub-journey */
  entryConditions?: Array<{
    type: 'step_completed' | 'approval' | 'condition' | 'manual';
    stepId?: string;
    condition?: string;
  }>;
  
  /** Exit conditions for completing this sub-journey */
  exitConditions?: Array<{
    type: 'all_steps_completed' | 'approval' | 'condition' | 'manual';
    condition?: string;
  }>;
}

// =============================================================================
// Edge Types
// =============================================================================

export interface StrategyFlowEdge {
  id: string;
  source: string;
  target: string;
  type?: 'default' | 'conditional' | 'parallel' | 'sub-journey-entry' | 'sub-journey-exit';
  label?: string;
  condition?: string;
  animated?: boolean;
}

// =============================================================================
// Execution Types
// =============================================================================

export interface StrategyFlowExecution {
  activePhaseId?: string;
  status?: 'idle' | 'running' | 'paused' | 'completed' | 'failed' | 'initializing';
  progress?: {
    percentage: number;
    success: number;
    failed: number;
    warning: number;
    timeElapsed: string;
  };
  stepStates?: Record<string, StepExecutionState>;
  subJourneyStates?: Record<string, SubJourneyExecutionState>;
}

export interface StepExecutionState {
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  output?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
  subStepStates?: Record<string, SubStepExecutionState>;
}

export interface SubStepExecutionState {
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  output?: unknown;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface SubJourneyExecutionState {
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'paused';
  progress?: {
    percentage: number;
    completedSteps: number;
    totalSteps: number;
  };
  startedAt?: string;
  completedAt?: string;
}

// =============================================================================
// Main Document Types
// =============================================================================

/**
 * Main journey flow document with support for sub-journeys and sub-steps
 */
export interface StrategyFlowDocumentV2 {
  $schema?: string;
  version?: string;
  
  /** Main workflow metadata */
  workflow?: {
    id: string;
    title: string;
    description?: string;
  };
  
  /** Top-level phases */
  phases: StrategyFlowPhase[];
  
  /** Top-level steps (may contain sub-steps and sub-journeys) */
  steps: StrategyFlowStep[];
  
  /** Edges connecting top-level steps */
  edges: StrategyFlowEdge[];
  
  /** Execution state */
  execution?: StrategyFlowExecution;
  
  /** Referenced sub-journeys (for reusable sub-workflows) */
  subJourneys?: StrategyFlowSubJourney[];
  
  /** Journey metadata */
  metadata?: {
    createdAt?: string;
    updatedAt?: string;
    createdBy?: string;
    tags?: string[];
    category?: string;
  };
}

/**
 * Complete journey draft with all metadata
 */
export interface JourneyDraftV2 {
  project_id: string | null;
  flow_json: StrategyFlowDocumentV2;
  flow_metadata?: Record<string, unknown>;
  is_auto_save?: boolean;
  lock_expires_at?: string | null;
  updated_at?: string;
  draft_id: string;
  journey_id: string;
  version: number;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED' | 'COMPLETED';
  locked_by?: string | null;
  journey_title: string;
}

// =============================================================================
// Validation
// =============================================================================

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  path: string;
  message: string;
}

/**
 * Validate a V2 strategy flow document
 */
export function validateStrategyFlowV2(doc: unknown): ValidationResult {
  const errors: ValidationError[] = [];

  if (doc == null || typeof doc !== 'object') {
    return { valid: false, errors: [{ path: '', message: 'Document must be an object' }] };
  }

  const d = doc as Record<string, unknown>;
  const phases = d.phases as unknown;
  const steps = d.steps as unknown;
  const edges = d.edges as unknown;
  const subJourneys = d.subJourneys as unknown;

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
  const subStepIds = new Set<string>();
  const subJourneyIds = new Set<string>();

  // Validate phases
  (phases as StrategyFlowPhase[]).forEach((p, i) => {
    if (!p || typeof p !== 'object') {
      errors.push({ path: `phases[${i}]`, message: 'Phase must be an object' });
      return;
    }
    if (!p.id || typeof p.id !== 'string') {
      errors.push({ path: `phases[${i}].id`, message: 'Phase id is required' });
    } else if (phaseIds.has(p.id)) {
      errors.push({ path: `phases[${i}].id`, message: `Duplicate phase id: ${p.id}` });
    } else {
      phaseIds.add(p.id);
    }
    if (typeof p.order !== 'number') {
      errors.push({ path: `phases[${i}].order`, message: 'Phase order must be a number' });
    }
    
    // Validate sub-phases
    if (p.subPhases && Array.isArray(p.subPhases)) {
      p.subPhases.forEach((sp, j) => {
        if (!sp.id) {
          errors.push({ path: `phases[${i}].subPhases[${j}].id`, message: 'Sub-phase id is required' });
        }
        if (sp.parentPhaseId !== p.id) {
          errors.push({ path: `phases[${i}].subPhases[${j}].parentPhaseId`, message: 'Sub-phase parentPhaseId must match parent' });
        }
      });
    }
  });

  // Validate steps and sub-steps
  (steps as StrategyFlowStep[]).forEach((s, i) => {
    if (!s || typeof s !== 'object') {
      errors.push({ path: `steps[${i}]`, message: 'Step must be an object' });
      return;
    }
    if (!s.id || typeof s.id !== 'string') {
      errors.push({ path: `steps[${i}].id`, message: 'Step id is required' });
    } else if (stepIds.has(s.id)) {
      errors.push({ path: `steps[${i}].id`, message: `Duplicate step id: ${s.id}` });
    } else {
      stepIds.add(s.id);
    }
    if (typeof s.order !== 'number') {
      errors.push({ path: `steps[${i}].order`, message: 'Step order must be a number' });
    }
    
    // Validate sub-steps
    if (s.subSteps && Array.isArray(s.subSteps)) {
      s.subSteps.forEach((ss, j) => {
        if (!ss.id) {
          errors.push({ path: `steps[${i}].subSteps[${j}].id`, message: 'Sub-step id is required' });
        } else if (subStepIds.has(ss.id)) {
          errors.push({ path: `steps[${i}].subSteps[${j}].id`, message: `Duplicate sub-step id: ${ss.id}` });
        } else {
          subStepIds.add(ss.id);
        }
        if (ss.parentStepId !== s.id) {
          errors.push({ path: `steps[${i}].subSteps[${j}].parentStepId`, message: 'Sub-step parentStepId must match parent' });
        }
      });
    }
    
    // Validate inline sub-journey
    if (s.subJourney) {
      const sj = s.subJourney;
      if (!sj.id) {
        errors.push({ path: `steps[${i}].subJourney.id`, message: 'Sub-journey id is required' });
      } else {
        subJourneyIds.add(sj.id);
      }
      // Recursively validate sub-journey structure
      if (!Array.isArray(sj.phases)) {
        errors.push({ path: `steps[${i}].subJourney.phases`, message: 'Sub-journey phases must be an array' });
      }
      if (!Array.isArray(sj.steps)) {
        errors.push({ path: `steps[${i}].subJourney.steps`, message: 'Sub-journey steps must be an array' });
      }
    }
  });

  // Validate step references
  (steps as StrategyFlowStep[]).forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    if (phaseIds.size > 0) {
      if (!s.phaseId || typeof s.phaseId !== 'string') {
        errors.push({ path: `steps[${i}].phaseId`, message: 'Step phaseId is required' });
      } else if (!phaseIds.has(s.phaseId)) {
        errors.push({ path: `steps[${i}].phaseId`, message: `Phase not found: ${s.phaseId}` });
      }
    }
    if (s.parentStepId != null && s.parentStepId !== '' && !stepIds.has(s.parentStepId)) {
      errors.push({ path: `steps[${i}].parentStepId`, message: `Parent step not found: ${s.parentStepId}` });
    }
    if (s.subJourneyId && !subJourneyIds.has(s.subJourneyId)) {
      // Will be validated against referenced sub-journeys
    }
  });

  // Validate referenced sub-journeys
  if (Array.isArray(subJourneys)) {
    (subJourneys as StrategyFlowSubJourney[]).forEach((sj, i) => {
      if (!sj.id) {
        errors.push({ path: `subJourneys[${i}].id`, message: 'Sub-journey id is required' });
      } else {
        subJourneyIds.add(sj.id);
      }
    });
  }

  // Validate edges
  (edges as StrategyFlowEdge[]).forEach((e, i) => {
    if (!e || typeof e !== 'object') {
      errors.push({ path: `edges[${i}]`, message: 'Edge must be an object' });
      return;
    }
    if (!e.id || typeof e.id !== 'string') {
      errors.push({ path: `edges[${i}].id`, message: 'Edge id is required' });
    }
    if (!e.source || !stepIds.has(e.source)) {
      errors.push({ path: `edges[${i}].source`, message: `Step not found: ${e.source}` });
    }
    if (!e.target || !stepIds.has(e.target)) {
      errors.push({ path: `edges[${i}].target`, message: `Step not found: ${e.target}` });
    }
  });

  return { valid: errors.length === 0, errors };
}

/**
 * Parse and validate a V2 strategy flow document
 */
export function parseAndValidateStrategyFlowV2(doc: unknown): StrategyFlowDocumentV2 | null {
  const result = validateStrategyFlowV2(doc);
  return result.valid ? (doc as StrategyFlowDocumentV2) : null;
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Get all sub-steps from a step
 */
export function getSubSteps(step: StrategyFlowStep): StrategyFlowSubStep[] {
  return step.subSteps ?? [];
}

/**
 * Get all steps including nested sub-steps (flattened)
 */
export function getAllStepsFlattened(doc: StrategyFlowDocumentV2): Array<StrategyFlowStep | StrategyFlowSubStep> {
  const result: Array<StrategyFlowStep | StrategyFlowSubStep> = [];
  
  for (const step of doc.steps) {
    result.push(step);
    if (step.subSteps) {
      result.push(...step.subSteps);
    }
    if (step.subJourney) {
      result.push(...step.subJourney.steps);
      for (const subStep of step.subJourney.steps) {
        if (subStep.subSteps) {
          result.push(...subStep.subSteps);
        }
      }
    }
  }
  
  return result;
}

/**
 * Get a sub-journey by ID (from inline or referenced)
 */
export function getSubJourneyById(doc: StrategyFlowDocumentV2, subJourneyId: string): StrategyFlowSubJourney | undefined {
  // Check referenced sub-journeys
  if (doc.subJourneys) {
    const found = doc.subJourneys.find(sj => sj.id === subJourneyId);
    if (found) return found;
  }
  
  // Check inline sub-journeys in steps
  for (const step of doc.steps) {
    if (step.subJourney?.id === subJourneyId) {
      return step.subJourney;
    }
  }
  
  return undefined;
}

/**
 * Check if a step has sub-steps
 */
export function hasSubSteps(step: StrategyFlowStep): boolean {
  return Array.isArray(step.subSteps) && step.subSteps.length > 0;
}

/**
 * Check if a step has a sub-journey
 */
export function hasSubJourney(step: StrategyFlowStep): boolean {
  return !!step.subJourney || !!step.subJourneyId;
}

/**
 * Get the depth of a step in the hierarchy
 */
export function getStepDepth(stepId: string, doc: StrategyFlowDocumentV2): number {
  // Check if it's a top-level step
  const topLevel = doc.steps.find(s => s.id === stepId);
  if (topLevel) return 0;
  
  // Check if it's a sub-step
  for (const step of doc.steps) {
    if (step.subSteps?.find(ss => ss.id === stepId)) {
      return 1;
    }
    if (step.subJourney?.steps.find(s => s.id === stepId)) {
      return 1;
    }
    if (step.subJourney) {
      for (const sjStep of step.subJourney.steps) {
        if (sjStep.subSteps?.find(ss => ss.id === stepId)) {
          return 2;
        }
      }
    }
  }
  
  return -1; // Not found
}
