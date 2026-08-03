import React from 'react';
import type { StudioFormState } from '../../../types/studio';
import { AgentSettingsPanel } from '../AgentSettingsPanel';
import { StepShell } from './StepShell';

export type AgentSettingsStepProps = {
  state: StudioFormState;
  onStateChange: (state: StudioFormState) => void;
};

/**
 * Agent Settings step — marketplace listing, version, runtime, access, memory, telemetry.
 * Matches Lovable Agent Configuration settings surface.
 * @see https://lovable.dev/projects/46b35f65-2254-4878-9d28-b7978b34c993
 */
export const AgentSettingsStep: React.FC<AgentSettingsStepProps> = ({
  state,
  onStateChange,
}) => {
  const settings = {
    ...state.agentSettings,
    listingName: state.agentSettings.listingName || state.agentName,
  };

  return (
    <StepShell
      title="Agent Settings"
      subtitle="Configure operational settings that control how your agent is published, accessed, and executed."
    >
      <AgentSettingsPanel
        state={settings}
        onChange={(agentSettings) => onStateChange({ ...state, agentSettings })}
      />
    </StepShell>
  );
};
