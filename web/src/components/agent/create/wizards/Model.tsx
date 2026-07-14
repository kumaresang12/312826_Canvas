import React from "react";
import { LuChevronDown } from "react-icons/lu";
import type { ModelExpertState, RoutingPreference } from "../wizard-types";
import { ROUTING_OPTIONS, MODEL_OPTIONS } from "../wizard-types";

export const ModelStep: React.FC<{
  routing: RoutingPreference;
  onRoutingChange: (v: RoutingPreference) => void;
  mode?: string;
  modelExpert: ModelExpertState;
  onModelExpertChange: (v: ModelExpertState) => void;
}> = ({ routing, onRoutingChange, mode, modelExpert, onModelExpertChange }) => {
  const set = (patch: Partial<ModelExpertState>) => onModelExpertChange({ ...modelExpert, ...patch });

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Model</h2>
        <p className="simple-step__subtitle">Pick the brain and how it reasons.</p>
      </header>

      <div className="simple-step__field">
        <label className="simple-step__label">
          Routing preference <span className="simple-step__required">*</span>
        </label>
        <div className="simple-model__routing-group">
          {ROUTING_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`simple-model__routing-btn${routing === opt.value ? " simple-model__routing-btn--active" : ""}`}
              onClick={() => onRoutingChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {mode === "expert" && (
        <>
          {/* Primary model */}
          <div className="simple-step__field">
            <label className="simple-step__label">
              Primary model <span className="simple-step__required">*</span>
            </label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={modelExpert.primaryModel}
                onChange={(e) => set({ primaryModel: e.target.value })}
              >
                {MODEL_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>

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
                {MODEL_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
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
