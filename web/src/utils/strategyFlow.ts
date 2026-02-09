/**
 * Strategy flow: types, validation, and CRUD.
 * Use this module to validate strategy-flow.json and perform insert, remove, reorder, move.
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
} from './strategyFlowTypes';

export {
  validateStrategyFlow,
  assertValidStrategyFlow,
  parseAndValidateStrategyFlow,
} from './strategyFlowTypes';

export {
  insertStepAt,
  removeStep,
  reorderSteps,
  moveStepTo,
  duplicateStep,
  generateStepId,
} from './strategyFlowCrud';
export type { RemoveStepOptions, DuplicateStepOptions } from './strategyFlowCrud';
