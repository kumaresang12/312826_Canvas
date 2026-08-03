import React, { useEffect, useId, useState } from 'react';
import { TextField } from '@riai/canvas-ui';
import { fetchIhModels } from '../../../api/ihModels';
import {
  convertIhModelsToAllOptions,
  HTTP_FALLBACK_MODELS,
  pickFallbackModel,
  pickSecondaryModel,
  type IhModelOption,
} from '../../../api/ihModelOptions';
import type { StudioFormState } from '../../../types/studio';
import { RETRY_POLICY_OPTIONS } from '../../../types/studio';
import { StudioSelectField } from '../StudioSelectField';
import { InfoIcon } from '../StudioIcons';
import { StepShell } from './StepShell';

export type ModelStepProps = {
  state: StudioFormState;
  onStateChange: (state: StudioFormState) => void;
};

const fieldStack = {
  display: 'flex',
  flexDirection: 'column',
  gap: '1.25rem',
  width: '100%',
} as const;

const parseNumber = (raw: string, fallback: number) => {
  const next = Number(raw);
  return Number.isFinite(next) ? next : fallback;
};

const LabelWithInfo: React.FC<{ text: string; htmlFor?: string }> = ({ text, htmlFor }) => (
  <label
    htmlFor={htmlFor}
    className="ui-text-field__label"
    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
  >
    {text}
    <span
      title={text}
      style={{ display: 'inline-flex', color: 'var(--color-fg-quaternary, #9ca3af)' }}
    >
      <InfoIcon />
    </span>
  </label>
);

/** Brand-filled range — canvas-ui has no Slider export yet. */
const SimilaritySlider: React.FC<{
  value: number;
  onChange: (value: number) => void;
}> = ({ value, onChange }) => {
  const sliderId = useId();
  const percent = Math.min(100, Math.max(0, value * 100));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <LabelWithInfo text="Similarity Threshold" htmlFor={sliderId} />
      <p
        style={{
          margin: 0,
          fontSize: 12,
          lineHeight: 1.45,
          color: 'var(--color-text-secondary, #64748b)',
        }}
      >
        Set the minimum similarity score for retrieved content. Low-scoring matches are ignored.
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={value}
          aria-label="Similarity Threshold"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={value}
          onChange={(e) => onChange(parseNumber(e.target.value, value))}
          style={{
            flex: 1,
            minWidth: 0,
            height: 6,
            margin: 0,
            appearance: 'none',
            WebkitAppearance: 'none',
            borderRadius: 999,
            accentColor: 'var(--color-fg-brand-primary, #46afb8)',
            background: `linear-gradient(to right, var(--color-fg-brand-primary, #46afb8) 0%, var(--color-fg-brand-primary, #46afb8) ${percent}%, var(--color-bg-quaternary, #e5e7eb) ${percent}%, var(--color-bg-quaternary, #e5e7eb) 100%)`,
            cursor: 'pointer',
          }}
        />
        <span
          data-testid="studio-similarity-value"
          style={{
            flexShrink: 0,
            minWidth: '2.5rem',
            textAlign: 'right',
            fontSize: 13,
            fontWeight: 500,
            fontVariantNumeric: 'tabular-nums',
            color: 'var(--color-text-primary, #0f172a)',
          }}
        >
          {value.toFixed(2)}
        </span>
      </div>
    </div>
  );
};

/**
 * Model step (General) — primary / fallback / sampling + retrieval controls.
 * Models come from GET /v1/ih-models (same as web Simple builder).
 */
export const ModelStep: React.FC<ModelStepProps> = ({ state, onStateChange }) => {
  const patch = (partial: Partial<StudioFormState>) => onStateChange({ ...state, ...partial });
  const [models, setModels] = useState<IhModelOption[]>(HTTP_FALLBACK_MODELS);
  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const [modelsFetchError, setModelsFetchError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadIhModels = async () => {
      setIsLoadingModels(true);
      setModelsFetchError(null);
      try {
        const items = await fetchIhModels();
        if (!mounted) return;

        if (items && items.length > 0) {
          const converted = convertIhModelsToAllOptions(items);
          setModels(converted);

          const primary = pickFallbackModel(converted, state.intelligenceModel);
          const secondary = pickSecondaryModel(
            converted,
            state.fallbackModel,
            primary?.value,
          );
          const next: Partial<StudioFormState> = {};
          if (primary && primary.value !== state.intelligenceModel) {
            next.intelligenceModel = primary.value;
          }
          if (secondary && secondary.value !== state.fallbackModel) {
            next.fallbackModel = secondary.value;
          }
          if (Object.keys(next).length > 0) {
            onStateChange({ ...state, ...next });
          }
        } else {
          setModelsFetchError('No models available from Integration Hub');
          setModels(HTTP_FALLBACK_MODELS);
        }
      } catch (error) {
        if (!mounted) return;
        const errorMsg = error instanceof Error ? error.message : String(error);
        setModelsFetchError(`Failed to load IH models (${errorMsg})`);
        setModels(HTTP_FALLBACK_MODELS);
      } finally {
        if (mounted) setIsLoadingModels(false);
      }
    };

    void loadIhModels();

    return () => {
      mounted = false;
    };
    // Fetch once per mount (step remount). Selection sync runs on that load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const modelOptions = models.map(({ value, label }) => ({ value, label }));
  const modelPlaceholder = isLoadingModels
    ? 'Loading models…'
    : modelsFetchError
      ? 'No models available'
      : 'Select a model…';

  return (
    <StepShell title="Model" subtitle="Pick the brain and how it reasons.">
      <div style={fieldStack}>
        {modelsFetchError ? (
          <p
            role="alert"
            data-testid="studio-models-error"
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: 1.45,
              color: 'var(--color-fg-error-primary, #d92d20)',
            }}
          >
            {modelsFetchError}
          </p>
        ) : null}

        <StudioSelectField
          label="Primary model"
          value={state.intelligenceModel}
          options={modelOptions}
          onChange={(intelligenceModel) => patch({ intelligenceModel })}
          placeholder={modelPlaceholder}
          isRequired
        />

        <StudioSelectField
          label="Fallback model"
          value={state.fallbackModel}
          options={modelOptions}
          onChange={(fallbackModel) => patch({ fallbackModel })}
          placeholder={isLoadingModels ? 'Loading models…' : 'Select a fallback…'}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <LabelWithInfo text="Context window" />
          <TextField
            aria-label="Context window"
            value={String(state.contextWindow)}
            onChange={(value) =>
              patch({ contextWindow: parseNumber(value, state.contextWindow) })
            }
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <LabelWithInfo text="Temperature" />
          <TextField
            aria-label="Temperature"
            value={String(state.temperature)}
            onChange={(value) =>
              patch({ temperature: parseNumber(value, state.temperature) })}
            hint="0-0.3 = Precise • 0.4-0.7 = Balanced • 0.8+ = Creative"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <LabelWithInfo text="Max tokens" />
          <TextField
            aria-label="Max tokens"
            value={String(state.maxTokens)}
            onChange={(value) => patch({ maxTokens: parseNumber(value, state.maxTokens) })}
          />
        </div>

        <div
          aria-hidden
          style={{
            height: 1,
            width: '100%',
            background: 'var(--color-border-secondary, #e5e7eb)',
          }}
        />

        <SimilaritySlider
          value={state.similarityThreshold}
          onChange={(similarityThreshold) => patch({ similarityThreshold })}
        />

        <StudioSelectField
          label="Retry policy"
          value={state.retryPolicy}
          options={RETRY_POLICY_OPTIONS}
          onChange={(retryPolicy) =>
            patch({ retryPolicy: retryPolicy as StudioFormState['retryPolicy'] })
          }
        />

        {state.retryPolicy === 'custom' ? (
          <TextField
            label="Max attempts"
            aria-label="Max attempts"
            value={String(state.maxRetryAttempts)}
            onChange={(value) =>
              patch({
                maxRetryAttempts: Math.max(1, parseNumber(value, state.maxRetryAttempts)),
              })
            }
          />
        ) : null}
      </div>
    </StepShell>
  );
};
