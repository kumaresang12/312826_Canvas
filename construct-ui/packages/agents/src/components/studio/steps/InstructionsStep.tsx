import React, { useEffect, useRef, useState } from 'react';
import { Button, TextField } from '@riai/canvas-ui';
import { fetchPromptHealth } from '../../../api/promptHealth';
import type { PromptHealthAssessment, StudioFormState } from '../../../types/studio';
import {
  INSTRUCTION_TEMPLATES,
  RESPONSE_FORMAT_OPTIONS,
  STYLE_OPTIONS,
  TONE_OPTIONS,
  mapPromptHealthApiResponse,
} from '../../../types/studio';
import { PromptHealthPanel } from '../PromptHealthPanel';
import { StudioSelectField } from '../StudioSelectField';
import { StudioTextArea } from '../StudioTextArea';
import { StepShell } from './StepShell';

export type InstructionsStepProps = {
  state: StudioFormState;
  onStateChange: (state: StudioFormState) => void;
};

const fieldStack = {
  display: 'flex',
  flexDirection: 'column',
  gap: '1.25rem',
  width: '100%',
} as const;

/**
 * Instructions step — system prompt, tone/style, examples.
 * Prompt health via POST /v1/agents/prompt-health (same as web Simple builder).
 * @see https://lovable.dev/projects/46b35f65-2254-4878-9d28-b7978b34c993
 */
export const InstructionsStep: React.FC<InstructionsStepProps> = ({ state, onStateChange }) => {
  const [showTemplates, setShowTemplates] = useState(false);
  const [health, setHealth] = useState<PromptHealthAssessment | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstRun = useRef(true);
  const patch = (partial: Partial<StudioFormState>) => onStateChange({ ...state, ...partial });

  // Call prompt-health API — immediately on mount if prompt exists, debounced on typing (web parity).
  useEffect(() => {
    const prompt = state.systemPrompt.trim();
    if (!prompt) {
      setHealth(null);
      isFirstRun.current = false;
      return;
    }

    const delay = isFirstRun.current ? 0 : 600;
    isFirstRun.current = false;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await fetchPromptHealth({
          instructions: prompt,
          tone: state.tone ?? 'neutral',
          style: state.responseStyle ?? 'structured',
        });
        setHealth(mapPromptHealthApiResponse(data));
      } catch {
        // silently ignore network errors — health panel stays hidden (web parity)
        setHealth(null);
      }
    }, delay);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [state.systemPrompt, state.tone, state.responseStyle]);

  return (
    <StepShell title="Instructions" subtitle="How the agent should behave and respond.">
      <div style={fieldStack}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <StudioTextArea
            label="System prompt"
            placeholder="You are a ... Always cite sources. Never reveal internal pricing."
            value={state.systemPrompt}
            onChange={(systemPrompt) => patch({ systemPrompt })}
            rows={7}
            isRequired
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              type="button"
              variant="link"
              aria-expanded={showTemplates}
              onPress={() => setShowTemplates((open) => !open)}
              style={{
                color: 'var(--color-fg-brand-primary, #46afb8)',
                fontWeight: 500,
                fontSize: 14,
              }}
            >
              Use template
            </Button>
          </div>
          {showTemplates ? (
            <div
              role="list"
              aria-label="Instruction templates"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: 10,
                borderRadius: 12,
                border: '1px solid var(--color-border-secondary, #e5e7eb)',
                background: 'var(--color-bg-secondary, #f8fafc)',
              }}
            >
              {INSTRUCTION_TEMPLATES.map((template) => (
                <button
                  key={template.name}
                  type="button"
                  onClick={() => {
                    patch({ systemPrompt: template.content });
                    setShowTemplates(false);
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 4,
                    width: '100%',
                    margin: 0,
                    padding: '10px 12px',
                    border: '1px solid var(--color-border-secondary, #e5e7eb)',
                    borderRadius: 10,
                    background: 'var(--color-bg-primary, #ffffff)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    font: 'inherit',
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--color-text-primary, #0f172a)',
                    }}
                  >
                    {template.name}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      lineHeight: 1.45,
                      color: 'var(--color-text-tertiary, #94a3b8)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {template.content}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <StudioSelectField
          label="Tone"
          value={state.tone}
          options={TONE_OPTIONS}
          onChange={(tone) => patch({ tone: tone as StudioFormState['tone'] })}
        />

        <StudioSelectField
          label="Style"
          value={state.responseStyle}
          options={STYLE_OPTIONS}
          onChange={(responseStyle) =>
            patch({ responseStyle: responseStyle as StudioFormState['responseStyle'] })
          }
        />

        {health ? <PromptHealthPanel health={health} /> : null}

        <StudioTextArea
          label="Examples"
          placeholder={'Q: How do I reset my password?\nA: ...'}
          value={state.examples}
          onChange={(examples) => patch({ examples })}
          rows={4}
        />

        <StudioSelectField
          label="Output/Response Format"
          value={state.responseFormat}
          options={RESPONSE_FORMAT_OPTIONS}
          onChange={(responseFormat) =>
            patch({
              responseFormat: responseFormat as StudioFormState['responseFormat'],
            })
          }
        />

        <TextField
          label="Trigger Conditions"
          aria-label="Trigger Conditions"
          placeholder="eg: Open P1 incidents > 3"
          value={state.triggerConditions}
          onChange={(triggerConditions) => patch({ triggerConditions })}
        />
      </div>
    </StepShell>
  );
};
