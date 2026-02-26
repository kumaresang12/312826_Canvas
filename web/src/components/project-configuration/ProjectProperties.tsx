import type { FC } from 'react';

import chevronDownIcon from '../../icons/chevron-down.svg';

export interface ProjectPropertiesData {
  models: string;
  agentSelectionPolicy: string;
}

interface ProjectPropertiesProps {
  data?: ProjectPropertiesData;
  onChange?: (data: Partial<ProjectPropertiesData>) => void;
}

const ProjectProperties: FC<ProjectPropertiesProps> = ({
  data = { models: 'Model 1, Model 2, +3', agentSelectionPolicy: 'Policy 1' },
  onChange: _onChange,
}) => {
  const models = data.models;
  const agentSelectionPolicy = data.agentSelectionPolicy;

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Row 1: Models & Agent selection policy */}
      <div className="flex gap-6">
        {/* Models */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            Models
          </label>
          <button
            type="button"
            className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
          >
            <span className="flex-1 truncate text-text-primary">{models}</span>
            <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
          </button>
        </div>

        {/* Agent selection policy */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            Agent selection policy
          </label>
          <button
            type="button"
            className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
          >
            <span className="flex-1 truncate text-text-primary">{agentSelectionPolicy}</span>
            <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProjectProperties;
