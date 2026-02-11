import type { FC } from 'react';
import { useCallback, useEffect, useState } from 'react';

import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

import StepAgent from './StepAgent';
import StepExecutionHistory from './StepExecutionHistory';
import StepOverview, {
  getInitialStepOverviewFormData,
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
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({
  stepId: _stepId,
  phaseId: _phaseId,
  step,
  onClose,
}) => {
  // NOTE: props are currently unused in this initial UI stub. They are
  // intentionally underscore-prefixed to avoid unused-variable lint errors.
  // TODO: when wiring data loading, use `stepId`/`phaseId` to fetch step details
  // and call `onClose` from a close action in the panel header.
  const [activeTab, setActiveTab] = useState<StepTabId>('overview');
  const [overviewFormData, setOverviewFormData] = useState<StepOverviewFormData>(
    getInitialStepOverviewFormData
  );

  // Initialize form data from step when step changes
  useEffect(() => {
    if (step) {
      setOverviewFormData({
        stepName: step.title || '',
        description: step.description || '',
        stepType: step.stepType || '',
        mappedStepId: step.mapStepId || undefined,
        selectedFile: null,
      });
    } else {
      // Reset to initial state when no step is selected
      setOverviewFormData(getInitialStepOverviewFormData());
    }
  }, [step]);

  const handleOverviewFormChange = useCallback((data: StepOverviewFormData) => {
    setOverviewFormData(data);
  }, []);

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return <StepOverview formData={overviewFormData} onFormChange={handleOverviewFormChange} />;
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
    <div className="h-full flex flex-col overflow-hidden rounded-lg bg-bg-muted/70 font-sans">
      <div className="px-6 pb-0 border-b border-border-muted">
        <div className="-mx-6 h-px bg-border-muted" />

        <StepTabs activeTab={activeTab} onTabChange={setActiveTab} onClose={onClose} />
      </div>

      {/* Content */}
      <div
        className="flex-1 overflow-y-auto py-3 px-[40px] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-[var(--color-bg-accordion)] [&::-webkit-scrollbar-thumb]:bg-[var(--color-text-secondary)] [&::-webkit-scrollbar-thumb]:rounded"
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: 'var(--color-text-secondary, #858686) var(--color-bg-accordion, #f3f4f4)',
        }}
      >
        {renderContent()}
      </div>
    </div>
  );
};

export default StepConfigPanel;
