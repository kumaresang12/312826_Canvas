import type { RightPanelContentProps } from '../../contexts/RightPanelContext';
import {
  getStepDisplayDescription,
  type StrategyFlowStep as StrategyFlowPanelStep,
} from '../../utils/journeyFlowTypes';
import type {
  StrategyFlowStep as StrategyFlowStepV3,
  StrategyFlowSubStep as StrategyFlowSubStepV3,
} from '../../utils/journeyFlowTypesV3';

export const openVideoInNewTab = (url: string) => {
  if (!url.trim()) return;
  window.open(url, '_blank', 'noopener,noreferrer');
};

export function createPanelStepFromHierarchicalStep(
  step: StrategyFlowStepV3,
  phaseId?: string | null,
): StrategyFlowPanelStep {
  const resolvedDescription = getStepDisplayDescription(
    step as Record<string, unknown>,
  );

  return {
    ...(step as unknown as StrategyFlowPanelStep),
    id: step.id,
    phaseId: phaseId ?? step.phaseId ?? '',
    parentStepId: step.parentStepId ?? null,
    title: step.title,
    description: resolvedDescription,
    count: step.count ?? null,
    order: step.order,
    stepIndex: step.stepIndex,
    stepUuid: step.stepUuid,
    status: step.status,
    stepType: step.stepType,
    mapStepId: step.mapStepId ?? null,
    hasActions: step.hasActions,
    layout: step.layout,
    agent: step.agent ?? null,
    users: step.users,
    documents: step.documents,
    icon: step.icon,
  };
}

export function createPanelStepFromHierarchicalSubStep(
  subStep: StrategyFlowSubStepV3,
  parentStep: StrategyFlowStepV3,
  fallbackDescription?: string,
): StrategyFlowPanelStep {
  const resolvedSubStepDescription = getStepDisplayDescription(
    subStep as Record<string, unknown>,
  );
  const resolvedParentDescription = getStepDisplayDescription(
    parentStep as Record<string, unknown>,
  );

  return {
    ...(parentStep as unknown as StrategyFlowPanelStep),
    ...(subStep as unknown as StrategyFlowPanelStep),
    id: subStep.id,
    phaseId: parentStep.phaseId ?? '',
    parentStepId: subStep.parentStepId ?? parentStep.id,
    title: subStep.title,
    description:
      resolvedSubStepDescription ||
      resolvedParentDescription ||
      fallbackDescription ||
      '',
    order: subStep.order,
    status: subStep.status,
    stepType: subStep.stepType,
    mapStepId: null,
    agent: subStep.agent ?? parentStep.agent ?? null,
    documents: subStep.documents,
  };
}

export const arePanelPropsEquivalent = (
  a?: RightPanelContentProps,
  b?: RightPanelContentProps,
): boolean => {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;

  const aStep = a.step as Record<string, unknown> | null | undefined;
  const bStep = b.step as Record<string, unknown> | null | undefined;

  return (
    (a.stepId ?? null) === (b.stepId ?? null) &&
    (a.phaseId ?? null) === (b.phaseId ?? null) &&
    (a.selectionToken ?? null) === (b.selectionToken ?? null) &&
    (a.journeyId ?? null) === (b.journeyId ?? null) &&
    (a.step?.id ?? null) === (b.step?.id ?? null) &&
    (aStep?.stepUuid ?? null) === (bStep?.stepUuid ?? null) &&
    (aStep?.parentStepId ?? null) === (bStep?.parentStepId ?? null)
  );
};
