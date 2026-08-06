import React from 'react';
import { Button, Input } from '@riai/canvas-ui';
import type { StudioFormState } from '../../../../types/studio';
import { BUSINESS_GOAL_MAX_LENGTH } from '../../../../types/studio';
import { StudioSelectField } from '../../StudioSelectField';
import { StudioTextArea } from '../../StudioTextArea';
import { CloseIcon, PlusIcon } from '../../StudioIcons';
import { fieldLabelStyle } from '../../studioFieldStyles';
import type { IdentityPatch } from './helpers';

export type IdentityGoalsSectionProps = {
  state: StudioFormState;
  patch: IdentityPatch;
  selectedPatternHelperText: string;
  patternOptions: { value: string; label: string }[];
  canAddMetric: boolean;
  updateMetric: (index: number, value: string) => void;
  addMetric: () => void;
  removeMetric: (index: number) => void;
};

export const IdentityGoalsSection: React.FC<IdentityGoalsSectionProps> = ({
  state,
  patch,
  selectedPatternHelperText,
  patternOptions,
  canAddMetric,
  updateMetric,
  addMetric,
  removeMetric,
}) => (
  <>
    <div
      aria-hidden
      style={{
        height: 1,
        width: '100%',
        background: 'var(--color-border-secondary, #e5e7eb)',
      }}
    />

    <StudioTextArea
      label="Business goal"
      placeholder="e.g. Cut customer-support response time by 40% on tier-1 tickets"
      value={state.businessGoal}
      onChange={(businessGoal) =>
        patch({ businessGoal: businessGoal.slice(0, BUSINESS_GOAL_MAX_LENGTH) })
      }
      rows={2}
      maxLength={BUSINESS_GOAL_MAX_LENGTH}
      showCount
    />

    <Input
      label="Target audience"
      placeholder="e.g. Tier-1 support agents handling billing tickets"
      size="sm"
      value={state.targetAudience}
      onChange={(targetAudience) => patch({ targetAudience })}
    />

    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <span style={fieldLabelStyle}>Success metrics</span>
      {state.successMetrics.map((metric, index) => (
        <div
          key={`studio-metric-${index}`}
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            gap: 8,
            alignItems: 'end',
          }}
        >
          <Input
            aria-label={index === 0 ? 'Success metric' : `Success metric ${index + 1}`}
            placeholder="e.g. Time-to-resolution -40%"
            size="sm"
            value={metric}
            onChange={(value) => updateMetric(index, value)}
          />
          {state.successMetrics.length > 1 ? (
            <Button
              type="button"
              color="tertiary"
              size="sm"
              aria-label={`Remove metric ${index + 1}`}
              onPress={() => removeMetric(index)}
            >
              <CloseIcon />
            </Button>
          ) : null}
        </div>
      ))}
      <div>
        <Button
          type="button"
          color="link-color"
          size="sm"
          iconLeading={PlusIcon}
          onPress={addMetric}
          isDisabled={!canAddMetric}
        >
          Add metric
        </Button>
      </div>
    </div>

    <StudioSelectField
      label="Agent pattern"
      size="sm"
      value={state.agentPattern}
      options={patternOptions}
      onChange={(agentPattern) =>
        patch({ agentPattern: agentPattern as StudioFormState['agentPattern'] })
      }
      hint={selectedPatternHelperText}
    />
  </>
);
