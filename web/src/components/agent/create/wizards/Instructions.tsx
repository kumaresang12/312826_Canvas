import React from "react";
import { LuChevronDown } from "react-icons/lu";
import type { InstructionsState } from "../wizard-types";

export const InstructionsStep: React.FC<{
  value: InstructionsState;
  onChange: (v: InstructionsState) => void;
}> = ({ value, onChange }) => {
  const set = (patch: Partial<InstructionsState>) => onChange({ ...value, ...patch });
  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Instructions</h2>
        <p className="simple-step__subtitle">How the agent should behave and respond.</p>
      </header>

      {/* System prompt */}
      <div className="simple-step__field">
        <div className="simple-step__field-row">
          <label className="simple-step__label">
            System prompt <span className="simple-step__required">*</span>
          </label>
          <button type="button" className="simple-step__link-btn">Use template</button>
        </div>
        <textarea
          className="simple-step__textarea simple-step__textarea--tall"
          placeholder={"You are a ... Always cite sources. Never reveal internal pricing."}
          rows={7}
          value={value.systemPrompt}
          onChange={(e) => set({ systemPrompt: e.target.value })}
        />
      </div>

      {/* Tone */}
      <div className="simple-step__field">
        <label className="simple-step__label">Tone</label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full"
            value={value.tone}
            onChange={(e) => set({ tone: e.target.value })}
          >
            <option value="neutral">Neutral</option>
            <option value="formal">Formal</option>
            <option value="casual">Casual</option>
            <option value="empathetic">Empathetic</option>
            <option value="technical">Technical</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>

      {/* Style */}
      <div className="simple-step__field">
        <label className="simple-step__label">Style</label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full"
            value={value.style}
            onChange={(e) => set({ style: e.target.value })}
          >
            <option value="structured">Structured (headings + bullets)</option>
            <option value="prose">Prose (flowing paragraphs)</option>
            <option value="concise">Concise (short answers)</option>
            <option value="step-by-step">Step-by-step</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>

      {/* Examples */}
      <div className="simple-step__field">
        <label className="simple-step__label">Examples</label>
        <textarea
          className="simple-step__textarea"
          placeholder={"Q: How do I reset my password?\nA: ..."}
          rows={4}
          value={value.examples}
          onChange={(e) => set({ examples: e.target.value })}
        />
      </div>

      {/* In-prompt guardrails */}
      <div className="simple-step__field">
        <label className="simple-step__label">In-prompt guardrails</label>
        <textarea
          className="simple-step__textarea"
          placeholder={"Never quote unverified prices.\nAlways link the source doc.\nIf unsure, escalate to a human."}
          rows={4}
          value={value.guardrails}
          onChange={(e) => set({ guardrails: e.target.value })}
        />
      </div>
    </div>
  );
};
