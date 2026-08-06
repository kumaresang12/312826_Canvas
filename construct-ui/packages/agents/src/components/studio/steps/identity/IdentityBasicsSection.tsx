import React from 'react';
import { Input } from '@riai/canvas-ui';
import type { StudioFormState } from '../../../../types/studio';
import {
  AGENT_NAME_DUPLICATE_MESSAGE,
  AGENT_NAME_MAX_LENGTH,
  CATEGORY_OPTIONS,
  DESCRIPTION_MAX_LENGTH,
} from '../../../../types/studio';
import { StudioSelectField } from '../../StudioSelectField';
import { StudioTextArea } from '../../StudioTextArea';
import { StudioIconPicker } from '../../StudioIconPicker';
import type { IdentityPatch } from './helpers';
import { identityErrorTextStyle } from './styles';

export type IdentityBasicsSectionProps = {
  state: StudioFormState;
  patch: IdentityPatch;
  nameDuplicate: boolean;
};

export const IdentityBasicsSection: React.FC<IdentityBasicsSectionProps> = ({
  state,
  patch,
  nameDuplicate,
}) => (
  <>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Input
        id="studio-agent-name"
        label="Agent name"
        aria-label="Agent name"
        placeholder="e.g. Tier-1 Support Copilot"
        size="sm"
        value={state.agentName}
        onChange={(value) => patch({ agentName: value.slice(0, AGENT_NAME_MAX_LENGTH) })}
        isRequired
        hint={`${state.agentName.length}/${AGENT_NAME_MAX_LENGTH}`}
      />
      {nameDuplicate ? (
        <p role="alert" style={identityErrorTextStyle}>
          {AGENT_NAME_DUPLICATE_MESSAGE}
        </p>
      ) : null}
    </div>

    <StudioSelectField
      label="Categories"
      aria-label="Categories"
      placeholder="Select a category..."
      size="sm"
      value={state.category}
      options={CATEGORY_OPTIONS}
      isRequired
      onChange={(category) =>
        patch({
          category,
          customCategory: category === 'other' ? state.customCategory : '',
        })
      }
    />
    {state.category === 'other' ? (
      <Input
        label="Custom category"
        aria-label="Custom category"
        placeholder="Enter category name"
        size="sm"
        value={state.customCategory}
        onChange={(customCategory) => patch({ customCategory })}
        isRequired
      />
    ) : null}

    <StudioTextArea
      label="Description"
      placeholder="What this agent does, in one or two sentences."
      value={state.agentDescription}
      onChange={(agentDescription) =>
        patch({ agentDescription: agentDescription.slice(0, DESCRIPTION_MAX_LENGTH) })
      }
      rows={3}
      maxLength={DESCRIPTION_MAX_LENGTH}
      showCount
    />

    <StudioIconPicker
      value={state.agentIcon}
      customIcons={state.customAgentIcons}
      onChange={(agentIcon) => patch({ agentIcon })}
      onUploaded={(customAgentIcons, agentIcon) => patch({ customAgentIcons, agentIcon })}
    />
  </>
);
