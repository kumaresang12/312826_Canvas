import React, { useEffect, useMemo, useRef, useState } from "react";
import { LuChevronDown } from "react-icons/lu";
import type { AgentCreationState } from "./types";
import starsIcon from "../../icons/stars.svg";
import plusIcon from "../../icons/plus.svg";
import infoCircleIcon from "../../icons/info-circle.svg";
import trashIcon from "../../icons/trash.svg";

interface AgentIntelligenceProps {
  state: AgentCreationState;
  onStateChange: (next: AgentCreationState) => void;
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

const MODEL_OPTIONS: ModelOption[] = [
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

const MODEL_EXAMPLES = [
  "Summarize the key points from this document with insights.",
  "Analyze the content and identify important patterns.",
  "Provide a structured breakdown with key takeaways.",
];

const MODEL_SELECTION_PLACEHOLDER = "Select the model the agent will use";

const DEFAULT_PROMPT_EXAMPLES: PromptExampleState[] = [
  { id: "example-1", text: "", enabled: false },
  { id: "example-2", text: "", enabled: false },
  { id: "example-3", text: "", enabled: false },
];

const AgentIntelligence: React.FC<AgentIntelligenceProps> = ({
  state,
  onStateChange,
}) => {
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const promptExamples =
    state.intelligencePromptExamples ?? DEFAULT_PROMPT_EXAMPLES;

  const selectedModel = useMemo(
    () =>
      MODEL_OPTIONS.find((model) => model.value === state.intelligenceModel) ??
      null,
    [state.intelligenceModel],
  );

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
          text: MODEL_EXAMPLES[index] ?? "",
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
          Choose your model
        </h2>
        <p className="m-0 text-[13px] text-text-secondary">
          Select the AI model that powers this agent, and provide example
          prompts to guide users.
        </p>
      </header>

      <div className="flex flex-col gap-[6px]">
        <p className="m-0 inline-flex items-center gap-[6px] text-[12px] font-normal text-text-secondary">
          Model Selection
        </p>
        <div className="relative w-full" ref={dropdownRef}>
          <button
            type="button"
            className={`flex w-full justify-between gap-3 rounded-lg border border-border-default bg-bg-white text-left text-[14px] text-text-primary hover:border-accent-teal ${
              selectedModel
                ? "min-h-14 items-start px-3 py-[10px]"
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
                      Recommended
                    </span>
                  )}
                </span>
                <span className="truncate text-[12px] font-normal leading-[1.33] text-text-secondary max-sm:overflow-visible max-sm:whitespace-normal max-sm:text-clip">
                  {selectedModel.description}
                </span>
              </span>
            ) : (
              <span className="justify-start text-[14px] font-normal leading-6 text-text-tertiary">
                {MODEL_SELECTION_PLACEHOLDER}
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
              {MODEL_OPTIONS.map((option) => {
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
                            Recommended
                          </span>
                        )}
                      </div>
                      <span className="max-w-full text-[12px] font-normal leading-[1.33] text-text-secondary">
                        {option.description}
                      </span>
                    </div>
                  </button>
                );
              })}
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
                AI Recommendation: Based on your instructions, {selectedModel.label} is
                recommended for its superior reasoning capabilities and accuracy in
                complex tasks.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-[10px]">
        <p className="m-0 inline-flex items-center gap-[6px] text-[12px] font-normal text-text-secondary">
          <span className="text-[12px] font-normal text-text-secondary">Prompt Examples</span>
          <div className="group relative">
            <img src={infoCircleIcon} alt="" className="h-[14px] w-[14px]" />
            <div className="pointer-events-none absolute left-full top-full ml-2 mt-2 hidden min-h-16 w-[min(24rem,calc(100vw-2rem))] rounded border border-border-default bg-bg-white px-3 py-2 shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] group-hover:block sm:w-72 md:w-80">
              <div className="text-xs font-normal text-text-secondary leading-4">
                Test your agent with example prompts.
                <br />
                Improve it by adding conversation
                <br />
                starters for common tasks.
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
          Add Example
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
              placeholder={`Example ${index + 1}: "What are the latest tech trends?"`}
              onChange={(event) =>
                handleExampleTextChange(example.id, event.target.value)
              }
            />

            <button
              type="button"
              className="inline-flex h-[47px] w-[45px] items-center justify-center rounded-[6px] border border-border-default bg-bg-white text-text-secondary hover:border-danger/50 hover:text-danger max-sm:justify-self-end"
              onClick={() => handleDeleteExample(example.id)}
              aria-label={`Delete prompt example ${index + 1}`}
            >
              <img src={trashIcon} alt="" className="h-[14px] w-[14px]" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};

export default AgentIntelligence;
