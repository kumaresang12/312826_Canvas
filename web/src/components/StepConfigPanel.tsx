import { IconButton, Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useCallback, useState } from 'react';
import { MdChevronRight } from 'react-icons/md';
import { TbGitCompare } from 'react-icons/tb';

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
  journeyId?: string | null;
  onClose?: () => void;
  onCancel?: () => void;
  onSave?: (formData: StepOverviewFormData) => void;
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({
  stepId: _stepId,
  phaseId: _phaseId,
  journeyId: _journeyId,
  onClose: _onClose,
  onCancel,
  onSave,
}) => {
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
        return <StepOverview formData={overviewFormData} onFormChange={handleOverviewFormChange} />;
      case 'agent':
        return <StepAgent />;
      case 'users':
        return <StepUsers />;
      case 'history':
        return <StepExecutionHistory />;
      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-lg border border-[#DFE7E8] bg-[#F5F8F8]/70 font-sans">
      <div className="px-6 pt-3 pb-0 border-b border-zinc-200/30">
        <div className="flex items-start gap-3 mb-3">
          <IconButton
            icon={TbGitCompare}
            aria-label="Step branch"
            size="sm"
            variant="minimal"
            shape="rounded"
            className="bg-white/50 text-zinc-500 mt-2"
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
        <div className="-mx-6 h-px bg-zinc-200" />

        <StepTabs activeTab={activeTab} onTabChange={setActiveTab} />
      </div>

      <div className="flex-1 overflow-y-auto p-3">{renderContent()}</div>

      <div className="px-6 py-4 border-t border-zinc-200/30 flex justify-center items-center gap-4">
        <button
          type="button"
          onClick={onCancel}
          className="w-44 h-10 px-4 py-3 rounded-lg outline outline-1 outline-offset-[-1px] outline-indigo-950 inline-flex justify-center items-center gap-2 hover:bg-indigo-50 transition-colors"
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
          className={`w-44 h-10 px-4 py-3 rounded-lg inline-flex justify-center items-center gap-2 transition-colors ${
            isSaveDisabled
              ? 'cursor-not-allowed bg-zinc-300 text-zinc-500'
              : 'bg-[#46AFB8] hover:bg-[#3d9da5] text-white'
          }`}
        >
          <Typography
            variant="body-sm"
            as="span"
            className={isSaveDisabled ? 'text-zinc-500' : 'text-white'}
          >
            Save
          </Typography>
          <MdChevronRight
            className={`w-4 h-4 flex-shrink-0 ${isSaveDisabled ? 'text-zinc-500' : 'text-white'}`}
          />
        </button>
      </div>
    </div>
  );
};

export default StepConfigPanel;
