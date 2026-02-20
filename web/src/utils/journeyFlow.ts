/**
 * Strategy flow: types, validation, and CRUD.
 * Use this module to validate journey-flow.json and perform insert, remove, reorder, move.
 */

export type {
  InsertStepPayload,
  PhaseLayout,
  StepLayout,
  StrategyFlowDocument,
  StrategyFlowEdge,
  StrategyFlowExecution,
  StrategyFlowPhase,
  StrategyFlowStep,
  ValidationError,
  ValidationResult,
} from './journeyFlowTypes';

export {
  assertValidStrategyFlow,
  getEmptyStrategyFlowDocument,
  getInitializingJourneyDocument,
  isJourneyInitializing,
  parseAndValidateStrategyFlow,
  validateStrategyFlow,
} from './journeyFlowTypes';

export {
  duplicateStep,
  generateStepId,
  insertStepAt,
  moveStepTo,
  removeStep,
  reorderSteps,
} from './journeyFlowCrud';
export type { DuplicateStepOptions, RemoveStepOptions } from './journeyFlowCrud';
