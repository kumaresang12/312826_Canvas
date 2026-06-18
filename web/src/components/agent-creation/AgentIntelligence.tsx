import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuChevronDown } from "react-icons/lu";
import type { AgentCreationState } from "./types";
import { fetchIhModels, type ModelItemFromApi } from "../../api/session-api";
import starsIcon from "../../icons/stars.svg";
import plusIcon from "../../icons/plus.svg";
import infoCircleIcon from "../../icons/info-circle.svg";
import trashIcon from "../../icons/trash.svg";

interface AgentIntelligenceProps {
  state: AgentCreationState;
  onStateChange: (next: AgentCreationState) => void;
  ihModels?: ModelItemFromApi[];
}

interface ModelOption {
  value: string;
  label: string;
  description: string;
  recommended?: boolean;
}

interface PromptExampleState {
  id: string;
  text: string;
  enabled: boolean;
}

type ModelsFetchError =
  | { kind: "none" }
  | { kind: "failed"; message: string };

// SDK (Bedrock) models — used when protocol is "sdk"
const SDK_MODEL_OPTIONS: ModelOption[] = [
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

// HTTP models — fetched from Integration Hub API at runtime
const HTTP_FALLBACK_MODELS: ModelOption[] = [];

// Model name mapping for friendly display labels.
const MODEL_NAME_MAPPING: Record<string, string> = {
  'sonnet-4-6': 'Claude Sonnet 4.6',
  'bedrock-claude-sonnet-3-7': 'Claude Sonnet 3.7',
  'bedrock-claude-haiku-4-5': 'Claude Haiku 4.5',
  'bedrock-claude-sonnet-4-5': 'Claude Sonnet 4.5',
  'claude-sonnet-3.7': 'Claude Sonnet 3.7',
  'gpt-4o': 'GPT-4o',
  'gpt-4o-mini': 'GPT-4o Mini',
  'gemini-2.5-pro': 'Gemini 2.5 Pro',
  'gemini-1.5-ultra': 'Gemini 1.5 Ultra',
  'qwen.qwen3-next-80b-a3b': 'Qwen3-Next-80B-A3B-Instruct',
};

/** Default model used when no selection exists or the previous value was removed. */
const HTTP_DEFAULT_MODEL = 'bedrock-claude-haiku-4-5';

const getFriendlyModelName = (modelId: string): string => {
  return MODEL_NAME_MAPPING[modelId] || modelId;
};

export const MODEL_OPTIONS: ModelOption[] = SDK_MODEL_OPTIONS;

const MODEL_EXAMPLE_KEYS = ["0", "1", "2"] as const;

const MODEL_SELECTION_PLACEHOLDER_KEY = "intelligence?.placeholder";

const DEFAULT_PROMPT_EXAMPLES: PromptExampleState[] = [
  { id: "example-1", text: "", enabled: false },
  { id: "example-2", text: "", enabled: false },
  { id: "example-3", text: "", enabled: false },
];

const AgentIntelligence: React.FC<AgentIntelligenceProps> = ({
  state,
  onStateChange,
  ihModels = [],
}) => {
  const { t } = useTranslation("agentCreation");
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [models, setModels] = useState<ModelOption[]>(SDK_MODEL_OPTIONS);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsFetchError, setModelsFetchError] = useState<ModelsFetchError | null>(
    null,
  );
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const promptExamples =
    state.intelligencePromptExamples ?? DEFAULT_PROMPT_EXAMPLES;

  const selectedModel = useMemo(
    () =>
      models.find((model) => model.value === state.intelligenceModel) ??
      null,
    [state.intelligenceModel, models],
  );

  // Load models based on protocol:
  //   HTTP / A2A → Integration Hub models (LangGraph + LiteLLM)
  //   SDK (legacy) → static Bedrock model list
  useEffect(() => {
    let mounted = true;

    if (state.protocol === "http" || state.protocol === "a2a") {
      // HTTP agents: use cached models from parent (CreateAgentPage)
      if (ihModels && ihModels.length > 0) {
        setIsLoadingModels(false);
        setModelsFetchError(null);

        // Convert IH models (which can be strings or objects) to ModelOption format
        const convertedModels: ModelOption[] = ihModels
          .map((model: typeof ihModels[number]) => {
            if (typeof model === "string") {
              return {
                value: model,
                label: getFriendlyModelName(model),
                description: "",
                recommended: false,
              };
            } else {
              const modelId = model.id || model.value || "";
              const modelLabel = getFriendlyModelName(modelId);
              return {
                value: modelId,
                label: modelLabel,
                description: "",
                recommended: false,
              };
            }
          })
          .filter((model) => model.value && model.value !== 'auto' && model.label !== model.value);

        if (mounted) {
          console.log(`Using ${convertedModels.length} mapped models from IH API`);
          setModels(convertedModels);

          const currentValid = convertedModels.find(m => m.value === state.intelligenceModel);
          if (!currentValid && convertedModels.length > 0) {
            const fallback =
              convertedModels.find(m => m.value === HTTP_DEFAULT_MODEL) ?? convertedModels[0];
            onStateChange({ ...state, intelligenceModel: fallback.value });
          }
        }
      } else {
        // Fallback: fetch if not provided (for backward compatibility)
        const loadIhModels = async () => {
          setIsLoadingModels(true);
          setModelsFetchError(null);
          try {
            const items = await fetchIhModels();
            if (!mounted) return;

            if (items && items.length > 0) {
              const convertedModels: ModelOption[] = items
                .map((model: typeof items[number]) => {
                  if (typeof model === "string") {
                    return {
                      value: model,
                      label: getFriendlyModelName(model),
                      description: "",
                      recommended: false,
                    };
                  } else {
                    const modelId = model.id || model.value || "";
                    const modelLabel = getFriendlyModelName(modelId);
                    return {
                      value: modelId,
                      label: modelLabel,
                      description: "",
                      recommended: false,
                    };
                  }
                })
                .filter((model) => model.value && model.value !== 'auto' && model.label !== model.value);

              console.log(`Loaded ${convertedModels.length} mapped models from IH API`);
              setModels(convertedModels);

              // Auto-select fallback if no valid model is currently chosen.
              const currentValid = convertedModels.find(m => m.value === state.intelligenceModel);
              if (!currentValid && convertedModels.length > 0) {
                const fallback =
                  convertedModels.find(m => m.value === HTTP_DEFAULT_MODEL) ?? convertedModels[0];
                onStateChange({ ...state, intelligenceModel: fallback.value });
              }
          } else {
            console.warn("No models returned from IH API, using fallback");
            setModelsFetchError({ kind: "none" });
            setModels(HTTP_FALLBACK_MODELS);
          }
        } catch (error) {
          if (!mounted) return;
          const errorMsg = error instanceof Error ? error.message : String(error);
          console.error("Failed to load IH models:", errorMsg);
          setModelsFetchError({ kind: "failed", message: errorMsg });
          setModels(HTTP_FALLBACK_MODELS);
        } finally {
          if (mounted) setIsLoadingModels(false);
        }
      };

      loadIhModels();
      }
    } else {
      // Legacy SDK (Bedrock) agents: use static Bedrock model list
      setModels(SDK_MODEL_OPTIONS);
      setIsLoadingModels(false);
      setModelsFetchError(null);
    }

    return () => {
      mounted = false;
    };
  }, [state.protocol, ihModels]);

  const modelsFetchErrorMessage = useMemo(() => {
    if (!modelsFetchError) return null;
    if (modelsFetchError.kind === "none") {
      return t("intelligence?.modelsFetchErrorNone");
    }
    return t("intelligence?.modelsFetchErrorFailed", {
      error: modelsFetchError.message,
    });
  }, [modelsFetchError, t]);

  // Handle click outside to close dropdown
  useEffect(() => {
    if (!isModelMenuOpen) {
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || dropdownRef.current?.contains(target)) {
        return;
      }
      setIsModelMenuOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [isModelMenuOpen]);

  const updateExamples = (nextExamples: PromptExampleState[]) => {
    onStateChange({
      ...state,
      intelligencePromptExamples: nextExamples,
    });
  };

  const handleModelSelect = (model: ModelOption) => {
    const hasAnyExampleText = promptExamples.some(
      (example) => example.text.trim().length > 0,
    );

    const nextExamples = hasAnyExampleText
      ? promptExamples
      : DEFAULT_PROMPT_EXAMPLES.map((example, index) => ({
          ...example,
          text: t(`intelligence?.examples?.${MODEL_EXAMPLE_KEYS[index] ?? "0"}`),
        }));

    onStateChange({
      ...state,
      intelligenceModel: model.value,
      intelligencePromptExamples: nextExamples,
    });

    setIsModelMenuOpen(false);
  };

  const handleAddExample = () => {
    const nextIndex = promptExamples.length + 1;
    updateExamples([
      ...promptExamples,
      {
        id: `example-${nextIndex}`,
        text: "",
        enabled: false,
      },
    ]);
  };

  const handleDeleteExample = (id: string) => {
    updateExamples(promptExamples.filter((example) => example.id !== id));
  };

  const handleExampleTextChange = (id: string, text: string) => {
    updateExamples(
      promptExamples.map((example) =>
        example.id === id ? { ...example, text } : example,
      ),
    );
  };

  return (
    <section className="flex w-full flex-col gap-[14px]">
      <header className="flex flex-col gap-[2px]">
        <h2 className="m-0 text-[18px] font-medium leading-[1.4] text-text-primary">
          {t("intelligence?.title")}
        </h2>
        <p className="m-0 text-[13px] text-text-secondary">
          {t("intelligence?.subtitle")}
        </p>
      </header>

      <div className="flex flex-col gap-[6px]">
        <p className="m-0 inline-flex items-center gap-[6px] text-[12px] font-normal text-text-secondary">
          {t("intelligence?.modelSelection")}{" "}
          <span className="text-red-500">{t("intelligence?.required")}</span>
          {modelsFetchError && (
            <span
              className="text-[10px] text-orange-600"
              title={modelsFetchErrorMessage ?? undefined}
            >
              ⚠️{" "}
              {modelsFetchError.kind === "none"
                ? t("intelligence?.usingFallback")
                : t("intelligence?.errorLoading")}
            </span>
          )}
        </p>
        <div className="relative w-full" ref={dropdownRef}>
          <button
            type="button"
            className={`flex w-full justify-between gap-3 rounded-lg border border-border-default bg-bg-white text-left text-[14px] text-text-primary hover:border-accent-teal ${
              selectedModel
                ? "min-h-14 items-start px-3 pt-[18px] pb-[10px]"
                : "h-14 items-center px-3"
            }`}
            onClick={() => setIsModelMenuOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={isModelMenuOpen}
          >
            {selectedModel ? (
              <span className="flex min-w-0 flex-col gap-px">
                <span className="flex min-w-0 items-center gap-2 max-sm:flex-wrap">
                  <span className="text-[14px] font-medium leading-[1.3] text-text-primary">
                    {selectedModel.label}
                  </span>
                  {selectedModel.recommended && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border-default bg-bg-white px-[7px] py-[2px] text-[10px] text-text-primary">
                      <span className="h-[5px] w-[5px] rounded-full bg-accent-teal" />
                      {t("intelligence?.recommended")}
                    </span>
                  )}
                </span>
                <span className="truncate text-[12px] font-normal leading-[1.33] text-text-secondary max-sm:overflow-visible max-sm:whitespace-normal max-sm:text-clip">
                  {selectedModel.description}
                </span>
              </span>
            ) : (
              <span className="justify-start text-[14px] font-normal leading-6 text-text-tertiary">
                {t(MODEL_SELECTION_PLACEHOLDER_KEY)}
              </span>
            )}
            <LuChevronDown
              size={16}
              className={`shrink-0 transition-transform duration-200 ${
                isModelMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {isModelMenuOpen && (
            <div
              className="absolute left-0 right-0 top-[calc(100%+8px)] z-[4] max-h-[260px] overflow-y-auto rounded-[10px] border border-border-default bg-bg-white p-2 shadow-[0_12px_32px_rgba(16,24,40,0.12)]"
              role="listbox"
            >
              {isLoadingModels ? (
                <div className="flex items-center justify-center px-4 py-8 text-[13px] text-text-secondary">
                  {t("intelligence?.loadingModels")}
                </div>
              ) : models.length === 0 ? (
                <div className="flex items-center justify-center px-4 py-8 text-[13px] text-text-secondary">
                  {t("intelligence?.noModelsAvailable")}
                </div>
              ) : (
                models.map((option) => {
                  const isSelected = option.value === state.intelligenceModel;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`w-full rounded-lg border-0 bg-transparent p-2 text-left hover:bg-bg-hover-light dark:hover:bg-bg-hover ${
                        isSelected ? "bg-bg-hover-light dark:bg-bg-hover" : ""
                      }`}
                      onClick={() => handleModelSelect(option)}
                    >
                      <div className="flex flex-col gap-[2px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-medium text-text-primary">
                            {option.label}
                          </span>
                          {option.recommended && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-border-default bg-bg-white px-[7px] py-[2px] text-[10px] text-text-primary">
                              <span className="h-[5px] w-[5px] rounded-full bg-accent-teal" />
                              {t("intelligence?.recommended")}
                            </span>
                          )}
                        </div>
                        <span className="max-w-full text-[12px] font-normal leading-[1.33] text-text-secondary">
                          {option.description}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {selectedModel && (
        <div className="inline-flex h-12 w-full items-center justify-start gap-5 overflow-hidden rounded-lg bg-teal-400/10 pl-4 pr-2 outline outline-1 outline-offset-[-1px] outline-[rgba(70,175,184,0.25)]">
          <div className="flex items-center justify-start gap-3">
            <div className="flex w-full min-w-0 items-center justify-start gap-1.5">
              <div className="relative h-5 w-5 overflow-hidden" aria-hidden="true">
                <img src={starsIcon} alt="" className="block h-5 w-5" />
              </div>
              <p className="m-0 w-full min-w-0 justify-start text-xs font-normal text-text-primary">
                {t("intelligence?.recommendation", { model: selectedModel.label })}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-[10px]">
        <p className="m-0 inline-flex items-center gap-[6px] text-[12px] font-normal text-text-secondary">
          <span className="text-[12px] font-normal text-text-secondary">
            {t("intelligence?.promptExamples")}
          </span>
          <div className="group relative">
            <img src={infoCircleIcon} alt="" className="h-[18px] w-[18px]" />
            <div className="absolute left-full top-0 ml-2 hidden group-hover:block w-48 bg-white dark:bg-[#1E293B] rounded shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] border border-zinc-500 dark:border-[#334155] z-10">
              <div className="w-46 justify-start text-zinc-500 dark:text-[#94A3B8] text-xs font-normal font-['Graphik'] leading-4 pl-2 pt-2 pb-2 pr-2">
                {t("intelligence?.promptExamplesHelp")}
              </div>
            </div>
          </div>
        </p>
        <button
          type="button"
          className="inline-flex items-center gap-[6px] border-0 bg-transparent px-1 py-[2px] text-[13px] font-medium text-text-primary"
          onClick={handleAddExample}
        >
          <div 
            className="flex h-5 w-5 items-center justify-center rounded-full"
            style={{
              background: "linear-gradient(135deg, #46AFB8 0%, #D9A439 100%)"
            }}
          >
            <img src={plusIcon} alt="" className="h-[14px] w-[14px]" style={{filter: "brightness(0) invert(1)"}} />
          </div>
          {t("intelligence?.addExample")}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {promptExamples.map((example, index) => (
          <div
            key={example.id}
            className="grid grid-cols-1 items-center gap-2 sm:[grid-template-columns:minmax(0,1fr)_auto]"
          >
            <input
              type="text"
              className="box-border h-12 w-full overflow-hidden rounded-lg border-0 bg-bg-white px-4 py-3 text-[14px] font-normal leading-6 text-text-primary outline outline-1 outline-offset-[-1px] outline-border-default placeholder:text-[14px] placeholder:font-normal placeholder:leading-6 placeholder:text-text-tertiary focus:outline-border-focus focus:ring-[3px] focus:ring-[rgba(70,175,184,0.1)]"
              value={example.text}
              placeholder={t("intelligence?.examplePlaceholder", {
                index: index + 1,
              })}
              onChange={(event) =>
                handleExampleTextChange(example.id, event.target.value)
              }
            />

            <button
              type="button"
              className="inline-flex h-[47px] w-[45px] items-center justify-center rounded-[6px] border border-border-default bg-bg-white text-text-secondary hover:border-danger/50 hover:text-danger max-sm:justify-self-end"
              onClick={() => handleDeleteExample(example.id)}
              aria-label={t("intelligence?.deleteExampleAria", {
                index: index + 1,
              })}
            >
              <img src={trashIcon} alt="" className="h-5 w-5" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};

export default AgentIntelligence;
