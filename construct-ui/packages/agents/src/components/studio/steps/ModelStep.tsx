import React, { useEffect, useState } from 'react';
import { Input } from '@riai/canvas-ui';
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
import { StepShell } from './StepShell';
import {
  LabelWithInfo,
  SimilaritySlider,
  modelFieldStack,
  parseModelNumber,
} from './model/ModelStepControls';

export type ModelStepProps = {
  state: StudioFormState;
  onStateChange: (state: StudioFormState) => void;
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
      <div style={modelFieldStack}>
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
          size="sm"
          value={state.intelligenceModel}
          options={modelOptions}
          onChange={(intelligenceModel) => patch({ intelligenceModel })}
          placeholder={modelPlaceholder}
          isRequired
        />

        <StudioSelectField
          label="Fallback model"
          size="sm"
          value={state.fallbackModel}
          options={modelOptions}
          onChange={(fallbackModel) => patch({ fallbackModel })}
          placeholder={isLoadingModels ? 'Loading models…' : 'Select a fallback…'}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <LabelWithInfo text="Context window" />
          <Input
            aria-label="Context window"
            size="sm"
            value={String(state.contextWindow)}
            onChange={(value) =>
              patch({ contextWindow: parseModelNumber(value, state.contextWindow) })
            }
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <LabelWithInfo text="Temperature" />
          <Input
            aria-label="Temperature"
            size="sm"
            value={String(state.temperature)}
            onChange={(value) =>
              patch({ temperature: parseModelNumber(value, state.temperature) })
            }
            hint="0-0.3 = Precise • 0.4-0.7 = Balanced • 0.8+ = Creative"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <LabelWithInfo text="Max tokens" />
          <Input
            aria-label="Max tokens"
            size="sm"
            value={String(state.maxTokens)}
            onChange={(value) => patch({ maxTokens: parseModelNumber(value, state.maxTokens) })}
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
          size="sm"
          value={state.retryPolicy}
          options={RETRY_POLICY_OPTIONS}
          onChange={(retryPolicy) =>
            patch({ retryPolicy: retryPolicy as StudioFormState['retryPolicy'] })
          }
        />

        {state.retryPolicy === 'custom' ? (
          <Input
            label="Max attempts"
            aria-label="Max attempts"
            size="sm"
            value={String(state.maxRetryAttempts)}
            onChange={(value) =>
              patch({
                maxRetryAttempts: Math.max(1, parseModelNumber(value, state.maxRetryAttempts)),
              })
            }
          />
        ) : null}
      </div>
    </StepShell>
  );
};
