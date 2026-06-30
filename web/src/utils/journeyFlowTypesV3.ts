/**
 * Journey Flow Types V3 - Hierarchical Structure
 * 
 * Schema hierarchy:
 * - Phase (main phases)
 *   - SubPhase (sub-phases within main phases)
 *     - Step (steps within sub-phases)
 *       - SubStep (sub-steps within steps)
 * 
 * This provides a clear 4-level hierarchy for complex workflows.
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
// Sub-Step Types (Level 4 - Deepest level)
// =============================================================================

export type SubStepType = 'task' | 'checkpoint' | 'decision' | 'action';
export type OutputType = 'document' | 'decision' | 'data' | 'approval' | 'artifact';

/**
 * Sub-step definition - the most granular level of work
 * Nested within a Step
 */
export interface StrategyFlowSubStep {
  /** Unique identifier for the sub-step */
  id: string;
  
  /** Reference to the parent step */
  parentStepId: string;
  
  /** Title of the sub-step */
  title: string;
  
  /** Detailed description */
  description?: string;
  
  /** Order within the parent step */
  order: number;
  
  /** Current execution status */
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  
  /** Type of sub-step */
  stepType?: SubStepType;
  
  /** Agent assigned to this sub-step */
  agent?: StrategyFlowStepAgent | null;
  
  /** Documents required/produced by this sub-step */
  documents?: StrategyFlowStepDocument[];
  
  /** Estimated duration in minutes */
  estimatedDuration?: number;
  
  /** Dependencies on other sub-steps within the same parent */
  dependsOn?: string[];
  
  /** Output type expected from this sub-step */
  outputType?: OutputType;
  
  /** Acceptance criteria for completion */
  acceptanceCriteria?: string[];
  
  [key: string]: unknown;
}

// =============================================================================
// Step Types (Level 3)
// =============================================================================

export type StepType = 'independent' | 'dependent' | 'parallel' | 'sub-journey' | 'container' | 'task' | 'checkpoint' | 'decision' | 'action';

/**
 * Step definition - contains sub-steps
 * Nested within a SubPhase
 */
export interface StrategyFlowStep {
  /** Unique identifier for the step */
  id: string;
  
  /** Reference to the parent sub-phase (V3 hierarchy) */
  subPhaseId?: string;
  
  /** Legacy: Reference to the parent phase (for backward compatibility) */
  phaseId?: string;
  
  /** Reference to parent step if this is a nested step */
  parentStepId?: string | null;
  
  /** Title of the step */
  title: string;
  
  /** Detailed description */
  description?: string;
  
  /** Count (for parallel/batch steps) */
  count?: number | null;
  
  /** Order within the parent sub-phase */
  order: number;
  
  /** Step index for display */
  stepIndex?: number;
  
  /** Step UUID for unique identification */
  stepUuid?: string;
  
  /** Current execution status */
  status?: string;
  
  /** Type of step */
  stepType?: StepType;
  
  /** Map step ID for linked steps */
  mapStepId?: string | null;
  
  /** Whether step has associated actions */
  hasActions?: boolean;
  
  /** Layout information for rendering */
  layout?: StepLayout;
  
  /** Agent assigned to this step */
  agent?: StrategyFlowStepAgent | null;
  
  /** Users associated with this step */
  users?: StrategyFlowStepUser[];
  
  /** Documents for this step */
  documents?: StrategyFlowStepDocument[];
  
  /** Icon path for the step */
  icon?: string;
  
  /** Sub-steps within this step */
  subSteps?: StrategyFlowSubStep[];
  
  /** Reference to a sub-journey if this step triggers another journey */
  subJourneyId?: string;
  
  /** Agent matching information (stringified JSON) */
  agent_matches?: string;
  
  /** Phase information embedded in step (legacy) */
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

// =============================================================================
// SubPhase Types (Level 2)
// =============================================================================

/**
 * Sub-phase definition - contains steps
 * Nested within a Phase
 */
export interface StrategyFlowSubPhase {
  /** Unique identifier for the sub-phase */
  id: string;
  
  /** Reference to the parent phase */
  parentPhaseId: string;
  
  /** Title of the sub-phase */
  title: string;
  
  /** Detailed description */
  description?: string;
  
  /** Order within the parent phase */
  order: number;
  
  /** Current execution status */
  status?: 'pending' | 'active' | 'completed' | 'failed' | 'skipped';
  
  /** Color for visualization */
  color?: string;
  
  /** Steps within this sub-phase */
  steps?: StrategyFlowStep[];
  
  /** Entry conditions for starting this sub-phase */
  entryConditions?: SubPhaseCondition[];
  
  /** Exit conditions for completing this sub-phase */
  exitConditions?: SubPhaseCondition[];
  
  [key: string]: unknown;
}

export interface SubPhaseCondition {
  type: 'step_completed' | 'all_steps_completed' | 'approval' | 'condition' | 'manual';
  stepId?: string;
  condition?: string;
  description?: string;
}

// =============================================================================
// Phase Types (Level 1 - Top level)
// =============================================================================

/**
 * Phase definition - contains sub-phases
 * Top level of the hierarchy
 */
export interface StrategyFlowPhase {
  /** Unique identifier for the phase */
  id: string;
  
  /** Index for ordering */
  phaseIndex?: number;
  
  /** Legacy phase name field */
  phaseName?: string;
  
  /** Title of the phase */
  title: string;
  
  /** Detailed description */
  description?: string;
  
  /** Current execution status */
  status?: 'pending' | 'active' | 'completed' | 'failed' | 'skipped';
  
  /** Color for visualization */
  color?: string;
  
  /** Order for sequencing */
  order: number;
  
  /** Layout information */
  layout?: PhaseLayout;
  
  /** Sub-phases within this phase */
  subPhases?: StrategyFlowSubPhase[];
  
  [key: string]: unknown;
}

// =============================================================================
// Edge Types
// =============================================================================

export type EdgeType = 'default' | 'conditional' | 'parallel' | 'sub-journey-entry' | 'sub-journey-exit' | 'subphase-link';

export interface StrategyFlowEdge {
  id: string;
  source: string;
  target: string;
  type?: EdgeType;
  label?: string;
  condition?: string;
  animated?: boolean;
  /** Level of the edge (phase, subphase, step) */
  level?: 'phase' | 'subphase' | 'step';
}

// =============================================================================
// Execution Types
// =============================================================================

export interface SubStepExecutionState {
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  output?: unknown;
  error?: string;
  startedAt?: string;
  completedAt?: string;
  progress?: number;
}

export interface StepExecutionState {
  status?: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  output?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
  subStepStates?: Record<string, SubStepExecutionState>;
  completedSubSteps?: number;
  totalSubSteps?: number;
}

export interface SubPhaseExecutionState {
  status?: 'pending' | 'active' | 'completed' | 'failed' | 'skipped';
  startedAt?: string;
  completedAt?: string;
  stepStates?: Record<string, StepExecutionState>;
  completedSteps?: number;
  totalSteps?: number;
}

export interface PhaseExecutionState {
  status?: 'pending' | 'active' | 'completed' | 'failed' | 'skipped';
  startedAt?: string;
  completedAt?: string;
  subPhaseStates?: Record<string, SubPhaseExecutionState>;
  completedSubPhases?: number;
  totalSubPhases?: number;
}

export interface StrategyFlowExecution {
  /** Currently active phase */
  activePhaseId?: string;
  
  /** Currently active sub-phase */
  activeSubPhaseId?: string;
  
  /** Currently active step */
  activeStepId?: string;
  
  /** Overall execution status */
  status?: 'idle' | 'running' | 'paused' | 'completed' | 'failed' | 'initializing';
  
  /** Overall progress */
  progress?: {
    percentage: number;
    success: number;
    failed: number;
    warning: number;
    timeElapsed: string;
  };
  
  /** Phase-level execution states */
  phaseStates?: Record<string, PhaseExecutionState>;
  
  /** Sub-phase level execution states (flattened for quick access) */
  subPhaseStates?: Record<string, SubPhaseExecutionState>;
  
  /** Step-level execution states (flattened for quick access) */
  stepStates?: Record<string, StepExecutionState>;
}

// =============================================================================
// Workflow Types
// =============================================================================

export interface StrategyFlowWorkflow {
  id: string;
  title: string;
  description?: string;
  version?: string;
}

// =============================================================================
// Flow Metadata Types
// =============================================================================

export interface StrategyFlowMetadata {
  schemaVersion?: string;
  hierarchyLevels?: string[];
  supportedStepTypes?: string[];
  supportedSubStepTypes?: string[];
  supportedOutputTypes?: string[];
  [key: string]: unknown;
}

// =============================================================================
// Main Document Type V3
// =============================================================================

/**
 * V3 Journey Flow Document with hierarchical structure:
 * Phase → SubPhase → Step → SubStep
 */
export interface StrategyFlowDocumentV3 {
  /** Schema identifier */
  $schema?: 'workflow-definition-v3' | 'workflow-definition-v2.5';
  
  /** Schema version */
  version?: '3' | '2.5';
  
  /** Workflow metadata */
  workflow: StrategyFlowWorkflow;
  
  /** Main phases (top level of hierarchy) */
  phases: StrategyFlowPhase[];
  
  /** Edges connecting elements at various levels */
  edges: StrategyFlowEdge[];
  
  /** Execution state */
  execution?: StrategyFlowExecution;

  /** Journey description from draft API */
  journey_description?: string;
}

/**
 * Complete journey flow wrapper for V3
 */
export interface JourneyFlowV3 {
  project_id?: string | null;
  flow_json: StrategyFlowDocumentV3;
  flow_metadata?: StrategyFlowMetadata;
  is_auto_save?: boolean;
  lock_expires_at?: string | null;
  updated_at?: string;
  draft_id?: string;
  journey_id?: string;
  version?: number;
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  locked_by?: string | null;
  journey_title?: string;
}

// =============================================================================
// Utility Types
// =============================================================================

export type HierarchyLevel = 'phase' | 'subphase' | 'step' | 'substep';

export interface HierarchyNode {
  level: HierarchyLevel;
  id: string;
  parentId?: string;
  title: string;
  children?: HierarchyNode[];
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Get all steps from a V3 document (flattened from hierarchy)
 */
export function getAllStepsV3(doc: StrategyFlowDocumentV3): StrategyFlowStep[] {
  const steps: StrategyFlowStep[] = [];
  
  for (const phase of doc.phases) {
    if (phase.subPhases) {
      for (const subPhase of phase.subPhases) {
        if (subPhase.steps) {
          steps.push(...subPhase.steps);
        }
      }
    }
  }
  
  return steps;
}

/**
 * Get all sub-steps from a V3 document (flattened)
 */
export function getAllSubStepsV3(doc: StrategyFlowDocumentV3): StrategyFlowSubStep[] {
  const subSteps: StrategyFlowSubStep[] = [];
  
  for (const step of getAllStepsV3(doc)) {
    if (step.subSteps) {
      subSteps.push(...step.subSteps);
    }
  }
  
  return subSteps;
}

/**
 * Get all sub-phases from a V3 document (flattened)
 */
export function getAllSubPhasesV3(doc: StrategyFlowDocumentV3): StrategyFlowSubPhase[] {
  const subPhases: StrategyFlowSubPhase[] = [];
  
  for (const phase of doc.phases) {
    if (phase.subPhases) {
      subPhases.push(...phase.subPhases);
    }
  }
  
  return subPhases;
}

/**
 * Find a step by ID in the V3 hierarchy
 */
export function findStepByIdV3(doc: StrategyFlowDocumentV3, stepId: string): StrategyFlowStep | undefined {
  return getAllStepsV3(doc).find(step => step.id === stepId);
}

/**
 * Find a sub-phase by ID in the V3 hierarchy
 */
export function findSubPhaseByIdV3(doc: StrategyFlowDocumentV3, subPhaseId: string): StrategyFlowSubPhase | undefined {
  return getAllSubPhasesV3(doc).find(sp => sp.id === subPhaseId);
}

/**
 * Find a phase by ID
 */
export function findPhaseByIdV3(doc: StrategyFlowDocumentV3, phaseId: string): StrategyFlowPhase | undefined {
  return doc.phases.find(p => p.id === phaseId);
}

/**
 * Get the parent hierarchy for a step
 */
export function getStepHierarchyV3(doc: StrategyFlowDocumentV3, stepId: string): {
  phase?: StrategyFlowPhase;
  subPhase?: StrategyFlowSubPhase;
  step?: StrategyFlowStep;
} | undefined {
  for (const phase of doc.phases) {
    if (phase.subPhases) {
      for (const subPhase of phase.subPhases) {
        if (subPhase.steps) {
          const step = subPhase.steps.find(s => s.id === stepId);
          if (step) {
            return { phase, subPhase, step };
          }
        }
      }
    }
  }
  return undefined;
}

/**
 * Build a hierarchy tree from the document
 */
export function buildHierarchyTreeV3(doc: StrategyFlowDocumentV3): HierarchyNode[] {
  return doc.phases.map(phase => ({
    level: 'phase' as HierarchyLevel,
    id: phase.id,
    title: phase.title,
    children: phase.subPhases?.map(subPhase => ({
      level: 'subphase' as HierarchyLevel,
      id: subPhase.id,
      parentId: phase.id,
      title: subPhase.title,
      children: subPhase.steps?.map(step => ({
        level: 'step' as HierarchyLevel,
        id: step.id,
        parentId: subPhase.id,
        title: step.title,
        children: step.subSteps?.map(subStep => ({
          level: 'substep' as HierarchyLevel,
          id: subStep.id,
          parentId: step.id,
          title: subStep.title
        }))
      }))
    }))
  }));
}

/**
 * Calculate total progress for the entire workflow
 */
export function calculateTotalProgressV3(doc: StrategyFlowDocumentV3): {
  totalSubSteps: number;
  completedSubSteps: number;
  percentage: number;
} {
  const allSubSteps = getAllSubStepsV3(doc);
  const totalSubSteps = allSubSteps.length;
  const completedSubSteps = allSubSteps.filter(ss => ss.status === 'completed').length;
  const percentage = totalSubSteps > 0 ? Math.round((completedSubSteps / totalSubSteps) * 100) : 0;
  
  return { totalSubSteps, completedSubSteps, percentage };
}

// =============================================================================
// Validation Types
// =============================================================================

export interface ValidationError {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

/**
 * Validate a V3 document structure
 */
export function validateV3Document(doc: StrategyFlowDocumentV3): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];
  
  // Validate phases
  if (!doc.phases || doc.phases.length === 0) {
    errors.push({
      path: 'phases',
      message: 'Document must have at least one phase',
      severity: 'error'
    });
  }
  
  // Validate each phase
  doc.phases?.forEach((phase, phaseIndex) => {
    if (!phase.id) {
      errors.push({
        path: `phases[${phaseIndex}]`,
        message: 'Phase must have an id',
        severity: 'error'
      });
    }
    
    if (!phase.title) {
      warnings.push({
        path: `phases[${phaseIndex}]`,
        message: 'Phase should have a title',
        severity: 'warning'
      });
    }
    
    // Validate sub-phases
    if (!phase.subPhases || phase.subPhases.length === 0) {
      warnings.push({
        path: `phases[${phaseIndex}].subPhases`,
        message: 'Phase has no sub-phases',
        severity: 'warning'
      });
    }
    
    phase.subPhases?.forEach((subPhase, subPhaseIndex) => {
      if (!subPhase.id) {
        errors.push({
          path: `phases[${phaseIndex}].subPhases[${subPhaseIndex}]`,
          message: 'SubPhase must have an id',
          severity: 'error'
        });
      }
      
      if (subPhase.parentPhaseId !== phase.id) {
        errors.push({
          path: `phases[${phaseIndex}].subPhases[${subPhaseIndex}].parentPhaseId`,
          message: 'SubPhase parentPhaseId must match parent phase id',
          severity: 'error'
        });
      }
      
      // Validate steps
      subPhase.steps?.forEach((step, stepIndex) => {
        if (!step.id) {
          errors.push({
            path: `phases[${phaseIndex}].subPhases[${subPhaseIndex}].steps[${stepIndex}]`,
            message: 'Step must have an id',
            severity: 'error'
          });
        }
        
        // Validate sub-steps
        step.subSteps?.forEach((subStep, subStepIndex) => {
          if (!subStep.id) {
            errors.push({
              path: `phases[${phaseIndex}].subPhases[${subPhaseIndex}].steps[${stepIndex}].subSteps[${subStepIndex}]`,
              message: 'SubStep must have an id',
              severity: 'error'
            });
          }
          
          if (subStep.parentStepId !== step.id) {
            errors.push({
              path: `phases[${phaseIndex}].subPhases[${subPhaseIndex}].steps[${stepIndex}].subSteps[${subStepIndex}].parentStepId`,
              message: 'SubStep parentStepId must match parent step id',
              severity: 'error'
            });
          }
          
          // Validate dependencies exist
          subStep.dependsOn?.forEach(depId => {
            const depExists = step.subSteps?.some(ss => ss.id === depId);
            if (!depExists) {
              errors.push({
                path: `phases[${phaseIndex}].subPhases[${subPhaseIndex}].steps[${stepIndex}].subSteps[${subStepIndex}].dependsOn`,
                message: `Dependency "${depId}" does not exist in parent step`,
                severity: 'error'
              });
            }
          });
        });
      });
    });
  });
  
  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Convert V1/V2 document to V3 structure
 */
export function migrateToV3(doc: {
  phases?: Array<{ id: string; title: string; order: number; [key: string]: unknown }>;
  steps?: Array<{ id: string; phaseId?: string; title: string; order: number; subSteps?: StrategyFlowSubStep[]; [key: string]: unknown }>;
  edges?: StrategyFlowEdge[];
  workflow?: StrategyFlowWorkflow;
  execution?: StrategyFlowExecution;
  journey_description?: string;
}): StrategyFlowDocumentV3 {
  const extractTitleText = (value: unknown, depth = 0): string | null => {
    if (depth > 4 || value == null) return null;

    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        const fromItem = extractTitleText(item, depth + 1);
        if (fromItem) return fromItem;
      }
      return null;
    }

    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      const preferredKeys = ['title', 'name', 'label', 'text', 'value'];

      for (const key of preferredKeys) {
        const fromKey = extractTitleText(record[key], depth + 1);
        if (fromKey) return fromKey;
      }

      for (const key of Object.keys(record)) {
        const fromAny = extractTitleText(record[key], depth + 1);
        if (fromAny) return fromAny;
      }
    }

    return null;
  };

  const deriveSubPhaseTitleFromSteps = (
    phaseTitle: string,
    phaseSteps: Array<{ subSteps?: StrategyFlowSubStep[]; [key: string]: unknown }>,
  ): string => {
    for (const step of phaseSteps) {
      const subSteps = Array.isArray(step.subSteps) ? step.subSteps : [];
      for (const subStep of subSteps) {
        const subStepRecord = subStep as unknown as Record<string, unknown>;
        const resolved = extractTitleText(subStepRecord.title);
        if (resolved && resolved !== subStep.id) {
          return resolved;
        }
      }
    }
    return phaseTitle;
  };

  const isIdLikeSubPhaseTitle = (value: string | null | undefined): boolean => {
    if (!value) return true;
    const normalized = value.trim().toLowerCase();
    if (!normalized) return true;
    // Strict pattern: "sub phase" followed only by optional numbers/dots
    return /^sub\s+phase\s*[\d.]*$/.test(value.trim());
  };

  const normalizeSubPhaseTitle = (
    rawTitle: unknown,
    fallbackTitle: string,
    disallowValue?: string,
  ): string => {
    const resolved = extractTitleText(rawTitle);
    if (!resolved) return fallbackTitle;
    if (disallowValue && resolved === disallowValue) return fallbackTitle;
    // If resolved title is ID-like, use fallback instead
    if (isIdLikeSubPhaseTitle(resolved)) return fallbackTitle;
    return resolved;
  };

  // Group steps by phase
  const stepsByPhase = new Map<string, typeof doc.steps>();
  doc.steps?.forEach(step => {
    const phaseId = step.phaseId || 'unknown';
    if (!stepsByPhase.has(phaseId)) {
      stepsByPhase.set(phaseId, []);
    }
    stepsByPhase.get(phaseId)!.push(step);
  });
  
  // Convert phases with auto-generated sub-phases (preserve existing subPhases if present)
  const phases: StrategyFlowPhase[] = (doc.phases || []).map(phase => {
    const existing = (phase as unknown as Record<string, unknown>).subPhases;
    if (Array.isArray(existing) && existing.length > 0) {
      const normalizedExisting = (existing as StrategyFlowSubPhase[]).map((subPhase) => {
        const fallbackTitle = deriveSubPhaseTitleFromSteps(
          phase.title,
          (subPhase.steps as Array<{ subSteps?: StrategyFlowSubStep[]; [key: string]: unknown }>) ?? [],
        );
        // Deduplicate steps by id — guards against backend UUID collisions where
        // two entries in the same subPhase share the same id.
        const seenStepIds = new Set<string>();
        const deduplicatedSteps = (subPhase.steps ?? []).filter((step) => {
          const stepId = (step as { id?: string }).id;
          if (!stepId || seenStepIds.has(stepId)) return false;
          seenStepIds.add(stepId);
          return true;
        });
        return {
          ...subPhase,
          steps: deduplicatedSteps,
          title: normalizeSubPhaseTitle(subPhase.title, fallbackTitle, subPhase.id),
        };
      });
      return { ...phase, subPhases: normalizedExisting } as StrategyFlowPhase;
    }

    const phaseSteps = stepsByPhase.get(phase.id) || [];
    const derivedSubPhaseTitle = deriveSubPhaseTitleFromSteps(
      phase.title,
      phaseSteps as Array<{ subSteps?: StrategyFlowSubStep[]; [key: string]: unknown }>,
    );
    
    // Create a default sub-phase to contain all steps
    const defaultSubPhase: StrategyFlowSubPhase = {
      id: `subphase-${phase.id}-default`,
      parentPhaseId: phase.id,
      title: derivedSubPhaseTitle,
      description: `Steps for ${derivedSubPhaseTitle}`,
      order: 1,
      steps: phaseSteps as StrategyFlowStep[]
    };
    
    return {
      ...phase,
      subPhases: [defaultSubPhase]
    } as StrategyFlowPhase;
  });
  
  return {
    $schema: 'workflow-definition-v3',
    version: '3',
    workflow: doc.workflow || { id: 'migrated-workflow', title: 'Migrated Workflow' },
    phases,
    edges: doc.edges || [],
    execution: doc.execution,
    journey_description: doc.journey_description
  };
}
