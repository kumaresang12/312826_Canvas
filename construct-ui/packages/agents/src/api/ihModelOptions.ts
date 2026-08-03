import type { ModelItemFromApi } from './ihModels';

export type IhModelOption = {
  value: string;
  label: string;
  description: string;
  recommended?: boolean;
};

/** Empty fallback when IH API returns nothing. */
export const HTTP_FALLBACK_MODELS: IhModelOption[] = [];

/** Default model when no selection exists or the previous value was removed. */
export const HTTP_DEFAULT_MODEL = 'bedrock-claude-haiku-4-5';

/**
 * Convert IH API models for Studio Model dropdowns.
 * Shows every model from the API (except `auto`) using the API label or raw id.
 */
export function convertIhModelsToAllOptions(ihModels: ModelItemFromApi[]): IhModelOption[] {
  return ihModels
    .map((model) => {
      if (typeof model === 'string') {
        return {
          value: model,
          label: model,
          description: '',
          recommended: false,
        };
      }
      const modelId = model.id || model.value || '';
      const label = (model.label && model.label.trim()) || modelId;
      return {
        value: modelId,
        label,
        description: '',
        recommended: false,
      };
    })
    .filter((model) => model.value && model.value !== 'auto');
}

export function pickFallbackModel(
  options: IhModelOption[],
  currentValue?: string,
): IhModelOption | undefined {
  if (!options.length) return undefined;
  const current = options.find((m) => m.value === currentValue);
  if (current) return current;
  return options.find((m) => m.value === HTTP_DEFAULT_MODEL) ?? options[0];
}

/** Prefer a different model than primary for the fallback dropdown. */
export function pickSecondaryModel(
  options: IhModelOption[],
  currentValue: string | undefined,
  primaryValue: string | undefined,
): IhModelOption | undefined {
  if (!options.length) return undefined;
  const current = options.find((m) => m.value === currentValue);
  if (current) return current;
  return options.find((m) => m.value !== primaryValue) ?? options[0];
}
