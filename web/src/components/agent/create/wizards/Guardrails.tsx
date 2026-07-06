import React, { useEffect, useRef, useState } from "react";
import { LuChevronDown, LuX } from "react-icons/lu";
import type { GuardrailsState } from "../wizard-types";
import { POLICY_OPTIONS } from "../wizard-types";

export const GuardrailsStep: React.FC<{
  value: GuardrailsState;
  onChange: (v: GuardrailsState) => void;
}> = ({ value, onChange }) => {
  const set = (patch: Partial<GuardrailsState>) => onChange({ ...value, ...patch });

  const [policyOpen, setPolicyOpen] = useState(false);
  const policyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (policyRef.current && !policyRef.current.contains(e.target as Node)) {
        setPolicyOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const togglePolicy = (v: string) => {
    const current = Array.isArray(value.policies) ? value.policies : [];
    const next = current.includes(v)
      ? current.filter((p) => p !== v)
      : [...current, v];
    set({ policies: next });
  };

  // Guard against stale string data stored before the type change
  const selectedPolicies = Array.isArray(value.policies) ? value.policies : [];

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Guardrails</h2>
        <p className="simple-step__subtitle">Policies, approvals and escalation.</p>
      </header>

      {/* Guardrails textarea */}
      <div className="simple-step__field">
        <label className="simple-step__label">Guardrails</label>
        <textarea
          className="simple-step__textarea simple-step__textarea--tall"
          placeholder="Describe the guardrails this agent must follow."
          rows={5}
          value={value.guardrailsText}
          onChange={(e) => set({ guardrailsText: e.target.value })}
        />
      </div>

      {/* Policies — multiselect */}
      <div className="simple-step__field">
        <label className="simple-step__label">
          Policies <span className="simple-step__required">*</span>
        </label>
        <div className="simple-step__multiselect" ref={policyRef}>
          <button
            type="button"
            className="simple-step__multiselect-trigger"
            onClick={() => setPolicyOpen((o) => !o)}
          >
            <span className="simple-step__multiselect-values">
              {selectedPolicies.length === 0 ? (
                <span className="simple-step__multiselect-placeholder">Select policies…</span>
              ) : (
                <span className="simple-step__multiselect-count">
                  {selectedPolicies.length} selected
                </span>
              )}
            </span>
            <LuChevronDown size={14} className="simple-step__select-icon" style={{ flexShrink: 0 }} />
          </button>
          {policyOpen && (
            <div className="simple-step__multiselect-dropdown">
              {POLICY_OPTIONS.map((o) => (
                <label key={o.value} className="simple-step__multiselect-option">
                  <input
                    type="checkbox"
                    checked={selectedPolicies.includes(o.value)}
                    onChange={() => togglePolicy(o.value)}
                  />
                  {o.label}
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Selected pills shown below the trigger */}
        {selectedPolicies.length > 0 && (
          <div className="simple-step__multiselect-pills">
            {selectedPolicies.map((p) => {
              const opt = POLICY_OPTIONS.find((o) => o.value === p);
              return (
                <span key={p} className="simple-step__multiselect-pill">
                  {opt?.label ?? p}
                  <button
                    type="button"
                    className="simple-step__multiselect-pill-remove"
                    onClick={() => togglePolicy(p)}
                  >
                    <LuX size={10} />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Escalation contact */}
      <div className="simple-step__field">
        <label className="simple-step__label">
          Escalation contact <span className="simple-step__required">*</span>
        </label>
        <input
          type="text"
          className="simple-step__input"
          placeholder="e.g. Slack #ea-approvals · ea-review@company.com"
          value={value.escalationContact}
          onChange={(e) => set({ escalationContact: e.target.value })}
        />
      </div>

      <hr className="simple-step__divider" />

      {/* HITL section */}
      <p className="simple-step__section-heading">APPROVAL RULES (HUMAN-IN-THE-LOOP)</p>

      <div className="simple-step__field">
        <label className="simple-step__label">Condition</label>
        <input
          type="text"
          className="simple-step__input"
          placeholder="When... e.g. confidence < 0.7"
          value={value.condition}
          onChange={(e) => set({ condition: e.target.value })}
        />
      </div>

      <div className="simple-step__field">
        <label className="simple-step__label">Reviewer</label>
        <input
          type="text"
          className="simple-step__input"
          placeholder="e.g. Slack #ea-approvals"
          value={value.reviewer}
          onChange={(e) => set({ reviewer: e.target.value })}
        />
      </div>

      <div className="simple-step__field">
        <label className="simple-step__label">Action</label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full"
            value={value.action}
            onChange={(e) => set({ action: e.target.value })}
          >
            <option value="pause">Pause for approval</option>
            <option value="notify">Notify reviewer</option>
            <option value="escalate">Escalate immediately</option>
            <option value="block">Block action</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>

      <button type="button" className="simple-guardrails__add-rule">
        Add rule
      </button>
    </div>
  );
};
