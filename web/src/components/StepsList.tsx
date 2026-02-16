import { Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useMemo } from 'react';

import { useRightPanel } from '../contexts/RightPanelContext';
import { useStrategyFlowStore } from '../contexts/JourneyFlowStoreContext';
import arrowNarrowRightIcon from '../icons/arrow-narrow-right.svg';
import dataflowIcon from '../icons/dataflow-01.svg';
import type { StrategyFlowStep } from '../utils/journeyFlowTypes';
import { getStepDisplayTitle } from '../utils/journeyFlowTypes';

interface StepsListProps {
  selectedStepId?: string | null;
  onStepSelect?: (step: StrategyFlowStep) => void;
}

/**
 * StepsList Component
 *
 * Displays a list of all steps from the central store (same journey JSON as the flowchart).
 * Shows step titles and allows selection.
 */
const StepsList: FC<StepsListProps> = ({ selectedStepId, onStepSelect }) => {
  const { openStepConfig, activeStepId } = useRightPanel();
  const { document: storeDocument, getDocumentOrEmpty } = useStrategyFlowStore();

  const effectiveSelectedStepId = selectedStepId ?? activeStepId ?? null;

  // Get all top-level steps from central store only (same journey JSON as flowchart)
  const topLevelSteps = useMemo(() => {
    const doc = getDocumentOrEmpty();
    return doc.steps
      .filter((step) => step.parentStepId === null || step.parentStepId === '')
      .sort((a, b) => a.order - b.order);
  }, [storeDocument, getDocumentOrEmpty]);

  const handleStepClick = useCallback(
    (step: StrategyFlowStep) => {
      if (onStepSelect) {
        onStepSelect(step);
      } else {
        openStepConfig({
          stepId: step.id,
          phaseId: step.phaseId,
          step,
        });
      }
    },
    [onStepSelect, openStepConfig]
  );

  return (
    <div className="flex flex-col h-full w-full bg-white">
      <div className="p-2 pb-3 border-b border-[var(--color-border-default)] bg-white shrink-0">
        <div className="flex items-center gap-2 pt-2">
          <img src={dataflowIcon} alt="" className="svg-icon" width={20} height={20} aria-hidden="true" />
          <Typography variant="body-md" as="h2">
            Steps
          </Typography>
        </div>
      </div>
      <div
        className="flex-1 overflow-y-auto py-2 min-h-0 flex flex-col gap-[1px] [&::-webkit-scrollbar]:hidden"
        style={{
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}
      >
        {topLevelSteps.map((step) => {
          const isSelected = effectiveSelectedStepId === step.id;
          return (
          <button
            key={step.id}
            type="button"
            onClick={() => handleStepClick(step)}
            aria-pressed={isSelected}
            data-selected={isSelected}
            className="w-full px-5 py-3 min-h-[60px] border-0 bg-transparent text-left cursor-pointer transition-colors duration-[var(--transition-base)] border-l-4 border-l-transparent flex items-center gap-3 hover:bg-[var(--color-bg-hover-light)] focus:bg-[var(--color-bg-hover-light)] data-[selected=true]:!bg-[var(--color-bg-hover-light)] data-[selected=true]:!border-l-[var(--color-primary)] data-[selected=true]:font-medium"
          >
            <Typography
              variant="body-sm"
              as="span"
              className="text-sm text-[var(--color-text-primary)] leading-6 flex-1 break-words"
            >
              {getStepDisplayTitle(step)}
            </Typography>
            {isSelected && (
              <img
                src={arrowNarrowRightIcon}
                alt=""
                className="svg-icon shrink-0"
                width={20}
                height={20}
                aria-hidden="true"
              />
            )}
          </button>
          );
        })}
      </div>
    </div>
  );
};

export default StepsList;
