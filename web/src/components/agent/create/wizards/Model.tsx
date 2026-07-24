import React, { useEffect, useMemo, useRef, useState } from "react";
import { LuChevronDown } from "react-icons/lu";
import { fetchIhModels } from "@/api/session-api";
import starsIcon from "@/icons/stars.svg";
import type { AgentProtocol } from "../types";
import type { ModelExpertState } from "../wizard-types";
import {
  SDK_MODEL_OPTIONS,
  HTTP_FALLBACK_MODELS,
  convertIhModelsToAllOptions,
  pickFallbackModel,
  type ModelOption,
} from "../ih-model-options";

const MODEL_SELECTION_PLACEHOLDER = "Select the model the agent will use";

export const ModelStep: React.FC<{
  protocol: AgentProtocol;
  intelligenceModel?: string;
  onIntelligenceModelChange: (modelId: string) => void;
  mode?: string;
  modelExpert: ModelExpertState;
  onModelExpertChange: (v: ModelExpertState) => void;
}> = ({
  protocol,
  intelligenceModel,
  onIntelligenceModelChange,
  mode,
  modelExpert,
  onModelExpertChange,
}) => {
  const set = (patch: Partial<ModelExpertState>) =>
    onModelExpertChange({ ...modelExpert, ...patch });

  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [models, setModels] = useState<ModelOption[]>(SDK_MODEL_OPTIONS);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsFetchError, setModelsFetchError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const selectedModel = useMemo(
    () => models.find((model) => model.value === intelligenceModel) ?? null,
    [intelligenceModel, models],
  );

  // Same loading path as AgentIntelligence: HTTP/A2A → IH API; else SDK list
  useEffect(() => {
    let mounted = true;

    if (protocol === "http" || protocol === "a2a") {
      const loadIhModels = async () => {
        setIsLoadingModels(true);
        setModelsFetchError(null);
        try {
          const items = await fetchIhModels();
          if (!mounted) return;

          if (items && items.length > 0) {
            const convertedModels = convertIhModelsToAllOptions(items);
            setModels(convertedModels);

            const fallback = pickFallbackModel(convertedModels, intelligenceModel);
            if (fallback && fallback.value !== intelligenceModel) {
              onIntelligenceModelChange(fallback.value);
            }
          } else {
            setModelsFetchError("No models available from Integration Hub");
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
    } else {
      setModels(SDK_MODEL_OPTIONS);
      setIsLoadingModels(false);
      setModelsFetchError(null);
    }

    return () => {
      mounted = false;
    };
    // Only re-fetch when protocol changes; selection sync is handled above on load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [protocol]);

  useEffect(() => {
    if (!isModelMenuOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsModelMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isModelMenuOpen]);

  const handleModelSelect = (model: ModelOption) => {
    onIntelligenceModelChange(model.value);
    if (mode === "expert") {
      set({ primaryModel: model.value });
    }
    setIsModelMenuOpen(false);
  };

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Model</h2>
        <p className="simple-step__subtitle">
          Select the AI model that powers this agent, and provide example prompts to guide users.
        </p>
      </header>

      <div className="simple-step__field">
        <label className="simple-step__label">
          Model Selection <span className="simple-step__required">*</span>
          {modelsFetchError && (
            <span
              className="simple-step__hint"
              style={{ marginLeft: 8, color: "#ea580c" }}
              title={modelsFetchError}
            >
              {modelsFetchError.includes("No models")
                ? "Using fallback"
                : "Error loading"}
            </span>
          )}
        </label>

        <div className="simple-model__dropdown" ref={dropdownRef}>
          <button
            type="button"
            className={`simple-model__dropdown-trigger${
              isModelMenuOpen ? " simple-model__dropdown-trigger--open" : ""
            }`}
            onClick={() => setIsModelMenuOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={isModelMenuOpen}
          >
            {selectedModel ? (
              <span className="simple-model__dropdown-selected">
                <span className="simple-model__dropdown-label-row">
                  <span className="simple-model__dropdown-label">
                    {selectedModel.label}
                  </span>
                  {selectedModel.recommended && (
                    <span className="simple-model__recommended">
                      <span className="simple-model__recommended-dot" />
                      Recommended
                    </span>
                  )}
                </span>
                {selectedModel.description ? (
                  <span className="simple-model__dropdown-desc">
                    {selectedModel.description}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="simple-model__dropdown-placeholder">
                {MODEL_SELECTION_PLACEHOLDER}
              </span>
            )}
            <LuChevronDown
              size={16}
              className={`simple-model__dropdown-chevron${
                isModelMenuOpen ? " simple-model__dropdown-chevron--open" : ""
              }`}
            />
          </button>

          {isModelMenuOpen && (
            <div className="simple-model__dropdown-menu" role="listbox">
              {isLoadingModels ? (
                <div className="simple-model__dropdown-empty">Loading models...</div>
              ) : models.length === 0 ? (
                <div className="simple-model__dropdown-empty">No models available</div>
              ) : (
                models.map((option) => {
                  const isSelected = option.value === intelligenceModel;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`simple-model__dropdown-option${
                        isSelected ? " simple-model__dropdown-option--selected" : ""
                      }`}
                      onClick={() => handleModelSelect(option)}
                    >
                      <span className="simple-model__dropdown-label-row">
                        <span className="simple-model__dropdown-label">
                          {option.label}
                        </span>
                        {option.recommended && (
                          <span className="simple-model__recommended">
                            <span className="simple-model__recommended-dot" />
                            Recommended
                          </span>
                        )}
                      </span>
                      {option.description ? (
                        <span className="simple-model__dropdown-desc">
                          {option.description}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {selectedModel && (
        <div className="simple-model__ai-rec" role="status">
          <img src={starsIcon} alt="" className="simple-model__ai-rec-icon" aria-hidden="true" />
          <p className="simple-model__ai-rec-text">
            AI Recommendation: Based on your instructions, {selectedModel.label} is
            recommended for its superior reasoning capabilities and accuracy in
            complex tasks.
          </p>
        </div>
      )}

      {mode === "expert" && (
        <>
          {/* Fallback model */}
          <div className="simple-step__field">
            <label className="simple-step__label">Fallback model</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={modelExpert.fallbackModel}
                onChange={(e) => set({ fallbackModel: e.target.value })}
              >
                <option value="">None</option>
                {models.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          {/* Context window */}
          <div className="simple-step__field">
            <label className="simple-step__label">Context window</label>
            <input
              type="number"
              className="simple-step__input"
              value={modelExpert.contextWindow}
              min={1000}
              step={1000}
              onChange={(e) => set({ contextWindow: Number(e.target.value) || 0 })}
            />
          </div>

          {/* Temperature */}
          <div className="simple-step__field">
            <label className="simple-step__label">Temperature</label>
            <input
              type="number"
              className="simple-step__input"
              value={modelExpert.temperature}
              min={0}
              max={1}
              step={0.1}
              onChange={(e) => set({ temperature: Number(e.target.value) })}
            />
            <p className="simple-step__hint">
              0 = deterministic and repeatable. Higher = more varied and creative.
              Most assistants use 0.2–0.7.
            </p>
          </div>

          {/* Max tokens */}
          <div className="simple-step__field">
            <label className="simple-step__label">Max tokens</label>
            <input
              type="number"
              className="simple-step__input"
              value={modelExpert.maxTokens}
              min={256}
              step={256}
              onChange={(e) => set({ maxTokens: Number(e.target.value) || 0 })}
            />
            <p className="simple-step__hint">
              Maximum length of a single reply (~4 chars per token). Caps cost and prevents runaway answers.
            </p>
          </div>

          {/* Reasoning & Autonomy */}
          <hr className="simple-step__divider" style={{ margin: "20px 0 2px" }} />
          <div className="simple-step__section-header">REASONING &amp; AUTONOMY</div>

          {/* Autonomy level */}
          <div className="simple-step__field">
            <label className="simple-step__label">Autonomy level</label>
            <div className="simple-model__routing-group">
              {[
                { value: "assistive",        label: "Assistive" },
                { value: "guided",           label: "Guided" },
                { value: "autonomous",       label: "Autonomous" },
                { value: "fully-autonomous", label: "Fully autonomous" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`simple-model__routing-btn${modelExpert.autonomyLevel === opt.value ? " simple-model__routing-btn--active" : ""}`}
                  onClick={() => set({ autonomyLevel: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="simple-step__hint">Updates the tier badge in real time.</p>
          </div>

          <hr className="simple-step__divider" style={{ margin: "4px 0 16px" }} />

          {/* Extended thinking */}
          <div className="simple-step__field">
            <div className="simple-step__toggle-row">
              <div>
                <div className="simple-step__label">Extended thinking</div>
                <p className="simple-step__hint" style={{ marginTop: 2 }}>
                  Let the model reason silently before responding for harder problems.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={modelExpert.extendedThinking}
                className={`simple-step__toggle${modelExpert.extendedThinking ? " simple-step__toggle--on" : ""}`}
                onClick={() => set({ extendedThinking: !modelExpert.extendedThinking })}
              />
            </div>
          </div>

          {/* Retry policy */}
          <div className="simple-step__field">
            <label className="simple-step__label">Retry policy</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={modelExpert.retryPolicy}
                onChange={(e) => set({ retryPolicy: e.target.value })}
              >
                <option value="none">None</option>
                <option value="once">Once</option>
                <option value="twice">Twice</option>
                <option value="three-times">Three times</option>
                <option value="exponential">Exponential back-off</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          {/* Planning */}
          <div className="simple-step__field">
            <label className="simple-step__label">Planning</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={modelExpert.planning}
                onChange={(e) => set({ planning: e.target.value })}
              >
                <option value="none">None</option>
                <option value="react">ReAct (reason + act loop)</option>
                <option value="cot">Chain-of-thought</option>
                <option value="tot">Tree-of-thought</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

          {/* Max steps */}
          <div className="simple-step__field">
            <label className="simple-step__label">Max steps</label>
            <input
              type="number"
              className="simple-step__input"
              value={modelExpert.maxSteps}
              min={1}
              max={50}
              step={1}
              onChange={(e) => set({ maxSteps: Number(e.target.value) || 1 })}
            />
          </div>
        </>
      )}
    </div>
  );
};
