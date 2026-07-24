import type { ModelItemFromApi } from "@/api/session-api";

export interface ModelOption {
  value: string;
  label: string;
  description: string;
  recommended?: boolean;
}

/** SDK (Bedrock) models — used when protocol is "sdk" / legacy. */
export const SDK_MODEL_OPTIONS: ModelOption[] = [
  {
    value: "nova-pro",
    label: "Nova Pro 1.0",
    description: "Input: Text, Image, Video | Output: Text | Max input: 300K tokens",
    recommended: true,
  },
  {
    value: "nova-premier",
    label: "Nova Premier 1.0",
    description: "Input: Text, Image, Video | Output: Text | Max input: 1M tokens",
  },
  {
    value: "nova-lite",
    label: "Nova Lite 1.0",
    description: "Input: Text, Image, Video | Output: Text | Max input: 300K tokens",
  },
  {
    value: "nova-micro",
    label: "Nova Micro 1.0",
    description: "Input: Text | Output: Text | Max input: 128K tokens",
  },
  {
    value: "claude-3-sonnet",
    label: "Claude 3 Sonnet v1",
    description: "Input: Text, Image | Output: Text | Max input: 200k tokens",
  },
  {
    value: "claude-3-haiku",
    label: "Claude 3 Haiku v1",
    description: "Input: Text, Image | Output: Text | Max input: 200k tokens",
  },
  {
    value: "claude-3-7-sonnet",
    label: "Claude 3.7 Sonnet v1",
    description: "Input: Text, Image | Output: Text | Max input: 200k tokens",
  },
  {
    value: "claude-3-5-haiku",
    label: "Claude 3.5 Haiku v1",
    description: "Input: Text | Output: Text | Max input: 200k tokens",
  },
];

/** Empty fallback when IH API returns nothing. */
export const HTTP_FALLBACK_MODELS: ModelOption[] = [];

/** Default model when no selection exists or the previous value was removed. */
export const HTTP_DEFAULT_MODEL = "bedrock-claude-haiku-4-5";

/**
 * Convert IH API models for the Simple builder Model dropdown.
 * Shows every model from the API (except `auto`) using the API label or raw id.
 */
export function convertIhModelsToAllOptions(
  ihModels: ModelItemFromApi[],
): ModelOption[] {
  return ihModels
    .map((model) => {
      if (typeof model === "string") {
        return {
          value: model,
          label: model,
          description: "",
          recommended: false,
        };
      }
      const modelId = model.id || model.value || "";
      const label = (model.label && model.label.trim()) || modelId;
      return {
        value: modelId,
        label,
        description: "",
        recommended: false,
      };
    })
    .filter((model) => model.value && model.value !== "auto");
}

export function pickFallbackModel(
  options: ModelOption[],
  currentValue?: string,
): ModelOption | undefined {
  if (!options.length) return undefined;
  const current = options.find((m) => m.value === currentValue);
  if (current) return current;
  return options.find((m) => m.value === HTTP_DEFAULT_MODEL) ?? options[0];
}
