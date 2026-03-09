import type { FC } from 'react';

import chevronDownIcon from '../../icons/chevron-down.svg';

export interface ProjectContextData {
  servicesInScope: string;
  client: string;
  industry: string;
}

interface ProjectContextProps {
  data?: ProjectContextData;
  onChange?: (data: Partial<ProjectContextData>) => void;
}

const ProjectContext: FC<ProjectContextProps> = ({
  data = {
    servicesInScope: 'Service 1, Service 2, Service 3, +2',
    client: 'Blue Wave',
    industry: 'Industry1, Industry 2, Industry 3, +5',
  },
  onChange: _onChange,
}) => {
  const servicesInScope = data.servicesInScope;
  const client = data.client;
  const industry = data.industry;

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Row 1: Services in Scope & Client */}
      <div className="flex gap-6">
        {/* Services in Scope */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            Services in Scope
          </label>
          <button
            type="button"
            className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
          >
            <span className="flex-1 truncate text-text-primary">{servicesInScope}</span>
            <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
          </button>
        </div>

        {/* Client */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            Client
          </label>
          <button
            type="button"
            className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
          >
            <span className="flex-1 truncate text-text-primary">{client}</span>
            <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
          </button>
        </div>
      </div>

      {/* Row 2: Industry */}
      <div className="flex flex-col">
        <label className="text-xs text-text-secondary font-normal font-sans leading-6">
          Industry
        </label>
        <button
          type="button"
          className="w-96 h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-between px-3 text-sm text-left hover:border-border-focus transition-colors"
        >
          <span className="flex-1 truncate text-text-primary">{industry}</span>
          <img src={chevronDownIcon} alt="" aria-hidden className="w-4 h-4 shrink-0 ml-2" />
        </button>
      </div>

      {/* Row 3: Add attachments */}
      <div className="flex flex-col">
        <label className="text-xs text-text-secondary font-normal font-sans leading-6">
          Add attachments
        </label>
        <div className="w-[var(--layout-project-context-width)] h-10 bg-bg-white rounded-md border border-border-default flex items-center justify-center">
          <span className="text-sm text-text-secondary">
            Drag and Drop / <span className="cursor-pointer">Browse</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default ProjectContext;
