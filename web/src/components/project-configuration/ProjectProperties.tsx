import { Dropdown, type DropdownOption } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { ProjectAgentSelectionPolicyOption, ProjectModelOption } from '../../api/session-api';

export interface ProjectPropertiesData {
  models: string;
  agentSelectionPolicy: string;
}

interface ProjectPropertiesProps {
  data?: ProjectPropertiesData;
  onChange?: (data: Partial<ProjectPropertiesData>) => void;
  modelOptions?: ProjectModelOption[];
  agentSelectionPolicyOptions?: ProjectAgentSelectionPolicyOption[];
}

const ProjectProperties: FC<ProjectPropertiesProps> = ({
  data = { models: '', agentSelectionPolicy: '' },
  onChange,
  modelOptions = [],
  agentSelectionPolicyOptions = [],
}) => {
  const { t: tProject } = useTranslation('project');
  const models = data.models;
  const agentSelectionPolicy = data.agentSelectionPolicy;

  const modelDropdownOptions: DropdownOption[] = useMemo(
    () =>
      modelOptions
        .filter((m) => m.is_active)
        .map((m) => ({
          id: String(m.id),
          label: m.value,
          value: m.value,
        })),
    [modelOptions]
  );

  const policyDropdownOptions: DropdownOption[] = useMemo(
    () =>
      agentSelectionPolicyOptions.map((p) => ({
        id: String(p.id),
        label: p.value,
        value: p.value,
      })),
    [agentSelectionPolicyOptions]
  );

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Row 1: Models & Agent selection policy */}
      <div className="flex gap-6">
        {/* Models */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            {tProject('detail?.labels?.models')}
          </label>
          <div className="w-96">
            <Dropdown
              options={modelDropdownOptions}
              value={models}
              onChange={(value) => onChange?.({ models: value })}
              placeholder={tProject('detail?.placeholders?.selectModel')}
              className="w-full [&_[role=combobox]]:!h-10 [&_[role=combobox]]:!min-h-10"
            />
          </div>
        </div>

        {/* Agent selection policy */}
        <div className="flex flex-col">
          <label className="text-xs text-text-secondary font-normal font-sans leading-6">
            {tProject('detail?.labels?.agentSelectionPolicy')}
          </label>
          <div className="w-96">
            <Dropdown
              options={policyDropdownOptions}
              value={agentSelectionPolicy}
              onChange={(value) => onChange?.({ agentSelectionPolicy: value })}
              placeholder={tProject('detail?.placeholders?.selectPolicy')}
              className="w-full [&_[role=combobox]]:!h-10 [&_[role=combobox]]:!min-h-10"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProjectProperties;
