import type { StudioAgentSettingsState } from '../../../types/studio';

export type AgentSettingsPatch = (partial: Partial<StudioAgentSettingsState>) => void;

export type AgentSettingsSectionProps = {
  state: StudioAgentSettingsState;
  patch: AgentSettingsPatch;
};
