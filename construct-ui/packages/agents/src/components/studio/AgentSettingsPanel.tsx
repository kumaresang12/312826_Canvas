import React, { useState } from 'react';
import type {
  StudioAgentSettingsSection,
  StudioAgentSettingsState,
} from '../../types/studio';
import { InfoIcon } from './StudioIcons';
import { AccordionSection } from './agentSettings/AccordionSection';
import { AccessSection } from './agentSettings/AccessSection';
import { DeploymentBanner } from './agentSettings/DeploymentBanner';
import { ListingSection } from './agentSettings/ListingSection';
import { MemorySection } from './agentSettings/MemorySection';
import { RuntimeSection } from './agentSettings/RuntimeSection';
import { TelemetrySection } from './agentSettings/TelemetrySection';
import { VersionSection } from './agentSettings/VersionSection';

export type AgentSettingsPanelProps = {
  state: StudioAgentSettingsState;
  onChange: (state: StudioAgentSettingsState) => void;
};

/** Lovable Agent Settings body — accordion listing / runtime / access / memory / telemetry. */
export const AgentSettingsPanel: React.FC<AgentSettingsPanelProps> = ({ state, onChange }) => {
  const patch = (partial: Partial<StudioAgentSettingsState>) => onChange({ ...state, ...partial });
  const [tagInput, setTagInput] = useState('');

  const toggleSection = (section: StudioAgentSettingsSection) => {
    patch({ openSection: state.openSection === section ? null : section });
  };

  const addTag = () => {
    const next = tagInput.trim().toLowerCase();
    if (!next || state.tags.includes(next)) return;
    patch({ tags: [...state.tags, next] });
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    patch({ tags: state.tags.filter((t) => t !== tag) });
  };

  return (
    <div
      data-testid="studio-agent-settings"
      style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}
    >
      <DeploymentBanner />

      <AccordionSection
        id="listing"
        title="Marketplace Listing"
        open={state.openSection === 'listing'}
        onToggle={() => toggleSection('listing')}
      >
        <ListingSection
          state={state}
          patch={patch}
          tagInput={tagInput}
          setTagInput={setTagInput}
          addTag={addTag}
          removeTag={removeTag}
        />
      </AccordionSection>

      <AccordionSection
        id="version"
        title="Version & Release"
        open={state.openSection === 'version'}
        onToggle={() => toggleSection('version')}
      >
        <VersionSection state={state} patch={patch} />
      </AccordionSection>

      <AccordionSection
        id="runtime"
        title="Runtime Configuration"
        open={state.openSection === 'runtime'}
        onToggle={() => toggleSection('runtime')}
        summary="Reinvention.AI (managed)"
      >
        <RuntimeSection state={state} patch={patch} />
      </AccordionSection>

      <AccordionSection
        id="access"
        title="Access & Entitlements"
        open={state.openSection === 'access'}
        onToggle={() => toggleSection('access')}
      >
        <AccessSection state={state} patch={patch} />
      </AccordionSection>

      <AccordionSection
        id="memory"
        title="Memory & Context"
        open={state.openSection === 'memory'}
        onToggle={() => toggleSection('memory')}
        titleExtra={
          <span
            title="How the agent handles what it remembers within and across sessions."
            style={{ display: 'inline-flex', color: 'var(--color-fg-quaternary, #9ca3af)' }}
          >
            <InfoIcon />
          </span>
        }
      >
        <MemorySection state={state} patch={patch} />
      </AccordionSection>

      <AccordionSection
        id="telemetry"
        title="Telemetry"
        open={state.openSection === 'telemetry'}
        onToggle={() => toggleSection('telemetry')}
      >
        <TelemetrySection state={state} patch={patch} />
      </AccordionSection>
    </div>
  );
};
