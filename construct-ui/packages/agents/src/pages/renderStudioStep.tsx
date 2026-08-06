import React from 'react';
import { IdentityStep } from '../components/studio/steps/IdentityStep';
import { InstructionsStep } from '../components/studio/steps/InstructionsStep';
import { ModelStep } from '../components/studio/steps/ModelStep';
import { ConnectorsStep } from '../components/studio/steps/ConnectorsStep';
import { KnowledgeStep } from '../components/studio/steps/KnowledgeStep';
import { ToolsStep } from '../components/studio/steps/ToolsStep';
import { SkillsStep } from '../components/studio/steps/SkillsStep';
import { GuardrailsStep } from '../components/studio/steps/GuardrailsStep';
import { AgentSettingsStep } from '../components/studio/steps/AgentSettingsStep';
import { ReviewStep } from '../components/studio/steps/ReviewStep';
import type { SimpleStep, StudioFormState } from '../types/studio';

export function renderStudioStep(
  step: SimpleStep,
  form: StudioFormState,
  onStateChange: React.Dispatch<React.SetStateAction<StudioFormState>>,
  onEditStep: (step: SimpleStep) => void,
) {
  switch (step) {
    case 'identity':
      return <IdentityStep state={form} onStateChange={onStateChange} />;
    case 'instructions':
      return <InstructionsStep state={form} onStateChange={onStateChange} />;
    case 'model':
      return <ModelStep state={form} onStateChange={onStateChange} />;
    case 'connectors':
      return <ConnectorsStep />;
    case 'guardrails':
      return <GuardrailsStep state={form} onStateChange={onStateChange} />;
    case 'knowledge':
      return <KnowledgeStep state={form} onStateChange={onStateChange} />;
    case 'tools':
      return <ToolsStep />;
    case 'skills':
      return <SkillsStep />;
    case 'agentSettings':
      return <AgentSettingsStep state={form} onStateChange={onStateChange} />;
    case 'review':
      return <ReviewStep state={form} onStateChange={onStateChange} onEdit={onEditStep} />;
    default: {
      const _exhaustive: never = step;
      return _exhaustive;
    }
  }
}
