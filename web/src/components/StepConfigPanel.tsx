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
  /**
   * Optional step identifier. TODO: used to load/display step-specific configuration when implemented.
   */
  stepId?: string | null;
  /**
   * Optional phase identifier to scope the step configuration to a workflow phase.
   */
  phaseId?: string | null;
  /**
   * Optional close handler for the panel. TODO: wire to panel dismissal control.
   */
  onClose?: () => void;
}

const StepConfigPanel: FC<StepConfigPanelProps> = ({
  stepId: _stepId,
  phaseId: _phaseId,
  onClose: _onClose,
}) => {
  // NOTE: props are currently unused in this initial UI stub. They are
  // intentionally underscore-prefixed to avoid unused-variable lint errors.
  // TODO: when wiring data loading, use `stepId`/`phaseId` to fetch step details
  // and call `onClose` from a close action in the panel header.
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
