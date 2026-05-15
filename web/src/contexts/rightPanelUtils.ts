import type { StrategyFlowStep } from '../utils/journeyFlowTypes';

/**
 * Right Panel Content Types
 * Add new panel types here as needed
 */
export type RightPanelContentType = 'chat' | 'step' | null;

/**
 * Story-aligned panel mode for logging/analytics.
 */
export type PanelMode = 'CHAT' | 'ADD_STEP' | 'EDIT_STEP' | 'HIDDEN';

export interface RightPanelContentProps {
  stepId?: string | null;
  phaseId?: string | null;
  selectionToken?: string | null;
  step?: StrategyFlowStep | null;
  journeyId?: string | null;
  onClose?: () => void;
  initialTab?: string | null;
  /** Task metadata passed through to AssignMembers (e.g. project_id, step_id, phase). */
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
