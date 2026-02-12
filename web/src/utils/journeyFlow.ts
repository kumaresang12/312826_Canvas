/**
 * Strategy flow: types, validation, and CRUD.
 * Use this module to validate journey-flow.json and perform insert, remove, reorder, move.
 */

export type {
  StrategyFlowDocument,
  StrategyFlowPhase,
  StrategyFlowStep,
  StrategyFlowEdge,
  StrategyFlowExecution,
  PhaseLayout,
  StepLayout,
  InsertStepPayload,
  ValidationResult,
  ValidationError,
} from './journeyFlowTypes';

export {
  validateStrategyFlow,
  assertValidStrategyFlow,
  parseAndValidateStrategyFlow,
} from './journeyFlowTypes';

export {
  insertStepAt,
  removeStep,
  reorderSteps,
  moveStepTo,
  duplicateStep,
  generateStepId,
} from './journeyFlowCrud';
export type { RemoveStepOptions, DuplicateStepOptions } from './journeyFlowCrud';
