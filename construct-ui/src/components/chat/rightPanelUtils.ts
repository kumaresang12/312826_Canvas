/**
 * Right Panel Content Types
 * Add new panel types here as needed
 */
export type RightPanelContentType = 'chat' | 'step' | null;

/**
 * Story-aligned panel mode for logging/analytics.
 */
export type PanelMode = 'CHAT' | 'ADD_STEP' | 'EDIT_STEP' | 'HIDDEN';

// Inlined from web/src/utils/journeyFlowTypes.ts — update when that type evolves.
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
  definitionStatus?: string;
  hasActions?: boolean;
  agent?: StrategyFlowStepAgent | null;
  users?: StrategyFlowStepUser[];
  documents?: StrategyFlowStepDocument[];
  icon?: string;
  'Step No.'?: string;
  'Step Name'?: string;
  Description?: string;
  'Pre-Requisite'?: string | null;
  [key: string]: unknown;
}

export interface RightPanelContentProps {
  stepId?: string | null;
  phaseId?: string | null;
  selectionToken?: string | null;
  step?: StrategyFlowStep | null;
  journeyId?: string | null;
  onClose?: () => void;
  initialTab?: string | null;
  taskMeta?: Record<string, unknown>;
}

const PANEL_PARAM = 'panel';
const STEP_ID_PARAM = 'stepId';
const PHASE_ID_PARAM = 'phaseId';

/**
 * Serializes right panel state to URL search params for share/deep-links.
 */
export function serializePanelStateToQuery(
  _contentType: RightPanelContentType,
  contentProps?: RightPanelContentProps
): string {
  if (!contentProps) return '';
  const params = new URLSearchParams();
  params.set(PANEL_PARAM, 'step');
  if (contentProps.stepId) params.set(STEP_ID_PARAM, contentProps.stepId);
  if (contentProps.phaseId) params.set(PHASE_ID_PARAM, contentProps.phaseId);
  return params.toString();
}
