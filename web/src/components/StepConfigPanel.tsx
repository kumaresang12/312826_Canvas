import { IconButton, Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useState } from 'react';
import { TbGitCompare } from 'react-icons/tb';

import StepAgent from './StepAgent';
import StepExecutionHistory from './StepExecutionHistory';
import StepOverview from './StepOverview';
import StepTabs, { type StepTabId } from './StepTabs';
import StepUsers from './StepUsers';

interface StepConfigPanelProps {
  stepId?: string | null;
  phaseId?: string | null;
  onClose?: () => void;
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({
  stepId: _stepId,
  phaseId: _phaseId,
  onClose: _onClose,
}) => {
  const [activeTab, setActiveTab] = useState<StepTabId>('overview');

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return <StepOverview />;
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
    <div className="h-[832px] flex flex-col overflow-hidden rounded-lg border border-[#DFE7E8] bg-[#F5F8F8]/70 font-sans">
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

        {/* Tabs */}
        <StepTabs activeTab={activeTab} onTabChange={setActiveTab} />
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-6">{renderContent()}</div>
    </div>
  );
};

export default StepConfigPanel;
