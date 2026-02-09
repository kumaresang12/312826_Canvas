import { IconButton, Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useState } from 'react';
import { MdChevronRight } from 'react-icons/md';
import { TbGitCompare } from 'react-icons/tb';

import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

import StepAgent from './StepAgent';
import StepExecutionHistory from './StepExecutionHistory';
import StepOverview, {
  getInitialStepOverviewFormData,
  isStepOverviewFormValid,
  type StepOverviewFormData,
} from './StepOverview';
import StepTabs, { type StepTabId } from './StepTabs';
import StepUsers from './StepUsers';

interface StepConfigPanelProps {
  stepId?: string | null;
  phaseId?: string | null;
  /** Full step data from strategy flow (when opened by clicking a step node). */
  journeyId?: string | null;
  step?: StrategyFlowStep | null;
  /** Optional close handler for the panel. */
  onClose?: () => void;
  onCancel?: () => void;
  onSave?: (formData: StepOverviewFormData) => void;
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({ stepId, phaseId, step, onCancel, onSave }) => {
  // NOTE: props are currently unused in this initial UI stub. They are
  // intentionally underscore-prefixed to avoid unused-variable lint errors.
  // TODO: when wiring data loading, use `stepId`/`phaseId` to fetch step details
  // and call `onClose` from a close action in the panel header.
  const [activeTab, setActiveTab] = useState<StepTabId>('overview');
  const [overviewFormData, setOverviewFormData] = useState<StepOverviewFormData>(
    getInitialStepOverviewFormData
  );

  const isSaveDisabled = !isStepOverviewFormValid(overviewFormData);

  const handleOverviewFormChange = useCallback((data: StepOverviewFormData) => {
    setOverviewFormData(data);
  }, []);

  const handleSave = useCallback(() => {
    if (!isSaveDisabled && onSave) {
      onSave(overviewFormData);
    }
  }, [isSaveDisabled, onSave, overviewFormData]);

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <StepOverview
            step={step}
            stepId={stepId}
            phaseId={phaseId}
            formData={overviewFormData}
            onFormChange={handleOverviewFormChange}
          />
        );
      case 'agent':
        return <StepAgent step={step} />;
      case 'users':
        return <StepUsers />;
      case 'history':
        return <StepExecutionHistory />;
      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-lg border border-border-default bg-bg-muted/70 font-sans">
      <div className="px-6 pt-3 pb-0 border-b border-border-muted">
        <div className="flex items-start gap-3 mb-3">
          <IconButton
            icon={TbGitCompare}
            aria-label="Step branch"
            size="sm"
            variant="minimal"
            shape="rounded"
            className="bg-bg-elevated/50 text-text-secondary mt-2"
          />
          <div>
            <Typography variant="h4" as="h2">
              Step Configuration
            </Typography>
            <Typography variant="helper" as="p">
              Define the next action
            </Typography>
          </div>
        </div>

        <div className="-mx-6 h-px bg-border-muted" />

        <StepTabs activeTab={activeTab} onTabChange={setActiveTab} />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3">{renderContent()}</div>

      {/* Footer */}
      <div className="px-6 py-4 border-t border-border-muted flex justify-center items-center gap-4">
        <button
          type="button"
          onClick={onCancel}
          className="w-44 h-10 px-4 py-3 rounded-lg outline outline-1 outline-offset-[-1px] outline-border-default inline-flex justify-center items-center gap-2 hover:bg-bg-hover-light transition-colors text-text-primary"
        >
          <Typography variant="body-sm" as="span">
            Cancel
          </Typography>
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaveDisabled}
          aria-disabled={isSaveDisabled}
          style={!isSaveDisabled ? { backgroundColor: 'var(--color-primary)' } : undefined}
          className={`w-44 h-10 px-4 py-3 rounded-lg inline-flex justify-center items-center gap-2 transition-colors ${
            isSaveDisabled
              ? 'cursor-not-allowed bg-[var(--color-primary)] opacity-30'
              : 'hover:!bg-[var(--color-primary-hover)]'
          }`}
        >
          <Typography variant="body-sm" as="span" className="text-white">
            Save
          </Typography>
          <MdChevronRight className="w-4 h-4 flex-shrink-0 text-white" />
        </button>
      </div>
    </div>
  );
};

export default StepConfigPanel;
