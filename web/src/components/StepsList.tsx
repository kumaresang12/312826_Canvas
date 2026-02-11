import { Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback } from 'react';

import { useRightPanel } from '../contexts/RightPanelContext';
import strategyFlowJson from '../data/strategy-flow.json';
import type { StrategyFlowDocument, StrategyFlowStep } from '../utils/strategyFlowTypes';
import { assertValidStrategyFlow, normalizeStrategyFlowDocument } from '../utils/strategyFlowTypes';

function getInitialDoc(): StrategyFlowDocument {
  const raw = strategyFlowJson as unknown;
  const doc = normalizeStrategyFlowDocument(raw);
  assertValidStrategyFlow(doc);
  return doc;
}

interface StepsListProps {
  selectedStepId?: string | null;
  onStepSelect?: (step: StrategyFlowStep) => void;
}

/**
 * StepsList Component
 *
 * Displays a list of all steps in a sidebar format.
 * Shows step titles and allows selection.
 */
const StepsList: FC<StepsListProps> = ({ selectedStepId, onStepSelect }) => {
  const { openStepConfig } = useRightPanel();
  const doc = getInitialDoc();

  // Get all top-level steps (steps without parentStepId)
  const topLevelSteps = doc.steps
    .filter((step) => step.parentStepId === null)
    .sort((a, b) => a.order - b.order);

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
    <div className="flex flex-col h-full w-full bg-[var(--color-bg-accordion)]">
      <div className="p-2 pb-5 border-b border-[var(--color-border-default)] bg-[var(--color-bg-accordion)] shrink-0">
        <Typography
          variant="h4"
          as="h2"
          className="text-sm font-semibold text-[var(--color-text-primary)] m-0 text-left"
        >
          Steps
        </Typography>
      </div>
      <div
        className="flex-1 overflow-y-auto py-2 min-h-0 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-[var(--color-bg-accordion)] [&::-webkit-scrollbar-thumb]:bg-[var(--color-text-secondary)] [&::-webkit-scrollbar-thumb]:rounded"
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: 'var(--color-text-secondary, #858686) var(--color-bg-accordion, #f3f4f4)',
        }}
      >
        {topLevelSteps.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={() => handleStepClick(step)}
            className={`w-full py-3 px-5 border-0 bg-transparent text-left cursor-pointer transition-colors duration-[var(--transition-base)] border-l-4 border-l-transparent ${
              selectedStepId === step.id
                ? 'bg-[var(--color-bg-muted)] border-l-[var(--color-primary)] font-medium'
                : 'hover:bg-[var(--color-bg-hover-light)]'
            }`}
          >
            <Typography
              variant="body-sm"
              as="span"
              className="text-sm text-[var(--color-text-primary)] leading-6 block break-words"
            >
              {step.title}
            </Typography>
          </button>
        ))}
      </div>
    </div>
  );
};

export default StepsList;
