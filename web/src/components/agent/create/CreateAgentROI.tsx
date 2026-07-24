import React, { useState } from "react";
import { LuPlus, LuX, LuChevronDown, LuChevronRight } from "react-icons/lu";
import type { AgentCreationState } from "./types";

interface Props {
  state: AgentCreationState;
  onStateChange: (s: AgentCreationState) => void;
}

const PRICING_MODELS = ["Usage-based", "Subscription", "One-time fee", "Free", "Contact Sales"];

function SectionHeader({ title, subtitle, open, onToggle }: { title: string; subtitle?: string; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="w-full flex items-start justify-between py-3 text-left gap-2">
      <div>
        <span className="text-sm font-semibold text-text-primary block">{title}</span>
        {subtitle && <span className="text-xs text-text-secondary">{subtitle}</span>}
      </div>
      {open ? <LuChevronDown size={16} className="text-text-secondary mt-0.5 shrink-0" /> : <LuChevronRight size={16} className="text-text-secondary mt-0.5 shrink-0" />}
    </button>
  );
}

function FieldLabel({ children, optional }: { children: React.ReactNode; optional?: boolean }) {
  return (
    <label className="block text-xs font-medium text-text-primary mb-1">
      {children}
      {optional && <span className="ml-1 text-text-secondary font-normal">(optional)</span>}
    </label>
  );
}

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-border-default bg-bg-default px-3 py-2 text-sm text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
    />
  );
}

function TextArea({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <textarea
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full rounded-lg border border-border-default bg-bg-default px-3 py-2 text-sm text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
    />
  );
}

const CreateAgentROI: React.FC<Props> = ({ state, onStateChange }) => {
  const [sections, setSections] = useState({ outcomes: true, baseline: true, pricing: true, roi: true, perf: false });
  const toggle = (k: keyof typeof sections) => setSections(s => ({ ...s, [k]: !s[k] }));

  const set = (patch: Partial<AgentCreationState>) => onStateChange({ ...state, ...patch });

  const addPerfStat = () => set({ performanceStats: [...(state.performanceStats ?? []), { label: "", value: "" }] });
  const updatePerfStat = (i: number, patch: Partial<{ label: string; value: string }>) => {
    const stats = [...(state.performanceStats ?? [])];
    stats[i] = { ...stats[i], ...patch };
    set({ performanceStats: stats });
  };
  const removePerfStat = (i: number) => set({ performanceStats: (state.performanceStats ?? []).filter((_, idx) => idx !== i) });

  const divider = <div className="w-full h-px bg-border-default" />;

  return (
    <div className="w-full h-full overflow-y-auto px-1 py-6">
      <div className="w-full px-2 flex flex-col gap-1">
        <h1 className="text-base md:text-lg font-medium text-text-primary">ROI & Value</h1>
        <p className="text-xs md:text-sm text-text-secondary mb-4">Quantify the business value your agent delivers to help stakeholders understand its impact.</p>

        {/* Business Outcomes */}
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title="Business Outcomes" subtitle="Describe the value this agent delivers" open={sections.outcomes} onToggle={() => toggle("outcomes")} />
          {sections.outcomes && (
            <div className="flex flex-col gap-4 pt-2">
              <div>
                <FieldLabel>Expected Business Outcome</FieldLabel>
                <TextArea
                  value={state.roiBusinessOutcomes?.expectedBusinessOutcome ?? ""}
                  onChange={v => set({ roiBusinessOutcomes: { ...state.roiBusinessOutcomes, expectedBusinessOutcome: v } })}
                  placeholder="e.g. Reduce time spent on code review by 60%, Increase review consistency across teams..."
                  rows={3}
                />
              </div>
              <div>
                <FieldLabel>Problem Being Solved</FieldLabel>
                <TextArea
                  value={state.roiBusinessOutcomes?.problemBeingSolved ?? ""}
                  onChange={v => set({ roiBusinessOutcomes: { ...state.roiBusinessOutcomes, problemBeingSolved: v } })}
                  placeholder="e.g. Manual code review is slow and inconsistent, taking on average 4 hours per PR..."
                  rows={3}
                />
              </div>
            </div>
          )}
        </div>

        {divider}

        {/* Current Baseline */}
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title="Current Baseline" subtitle="Manual effort before this agent" open={sections.baseline} onToggle={() => toggle("baseline")} />
          {sections.baseline && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <FieldLabel optional>Monthly Manual Cost</FieldLabel>
                <TextInput value={state.roiCurrentBaseline?.monthlyManualCost ?? ""} onChange={v => set({ roiCurrentBaseline: { ...state.roiCurrentBaseline, monthlyManualCost: v } })} placeholder="e.g. $12,800" />
              </div>
              <div>
                <FieldLabel optional>Monthly Manual Hours</FieldLabel>
                <TextInput value={state.roiCurrentBaseline?.monthlyManualHours ?? ""} onChange={v => set({ roiCurrentBaseline: { ...state.roiCurrentBaseline, monthlyManualHours: v } })} placeholder="e.g. 540 hours" />
              </div>
            </div>
          )}
        </div>

        {divider}

        {/* Pricing */}
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title="Pricing" subtitle="How this agent is billed" open={sections.pricing} onToggle={() => toggle("pricing")} />
          {sections.pricing && (
            <div className="flex flex-col gap-4 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <FieldLabel>Pricing Model</FieldLabel>
                  <select
                    value={state.roiPricing?.pricingModel ?? ""}
                    onChange={e => set({ roiPricing: { ...state.roiPricing, pricingModel: e.target.value } })}
                    className="w-full rounded-lg border border-border-default bg-bg-default px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Select model...</option>
                    {PRICING_MODELS.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <FieldLabel optional>Base Price</FieldLabel>
                  <TextInput value={state.roiPricing?.basePrice ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, basePrice: v } })} placeholder="e.g. $0" />
                </div>
                <div>
                  <FieldLabel optional>Price Per Run</FieldLabel>
                  <TextInput value={state.roiPricing?.pricePerRun ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, pricePerRun: v } })} placeholder="e.g. $0.08" />
                </div>
                <div>
                  <FieldLabel optional>Time Saved Per Run</FieldLabel>
                  <TextInput value={state.roiPricing?.timeSavedPerRun ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, timeSavedPerRun: v } })} placeholder="e.g. 8 minutes" />
                </div>
                <div>
                  <FieldLabel optional>Estimated Runs / Month</FieldLabel>
                  <TextInput value={state.roiPricing?.estimatedRunsPerMonth ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, estimatedRunsPerMonth: v } })} placeholder="e.g. 4000" />
                </div>
                <div>
                  <FieldLabel optional>Estimated Monthly Price</FieldLabel>
                  <TextInput value={state.roiPricing?.estimatedMonthlyPrice ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, estimatedMonthlyPrice: v } })} placeholder="e.g. $320" />
                </div>
              </div>
            </div>
          )}
        </div>

        {divider}

        {/* ROI Summary */}
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title="ROI Summary" subtitle="Overall impact and savings" open={sections.roi} onToggle={() => toggle("roi")} />
          {sections.roi && (
            <div className="flex flex-col gap-4 pt-2">
              <div>
                <FieldLabel optional>ROI Impact Summary</FieldLabel>
                <TextArea
                  value={state.roiImpactSummary ?? ""}
                  onChange={v => set({ roiImpactSummary: v })}
                  placeholder="Describe the overall ROI impact in 2-3 sentences..."
                  rows={4}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <FieldLabel optional>Error Reduction</FieldLabel>
                  <TextInput value={state.roiErrorReduction ?? ""} onChange={v => set({ roiErrorReduction: v })} placeholder="e.g. 79%" />
                </div>
                <div>
                  <FieldLabel optional>Payback Period</FieldLabel>
                  <TextInput value={state.roiPaybackPeriod ?? ""} onChange={v => set({ roiPaybackPeriod: v })} placeholder="e.g. 2 months" />
                </div>
              </div>
            </div>
          )}
        </div>

        {divider}

        {/* Performance Stats */}
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title="Performance Stats" subtitle="Key metrics like accuracy, speed, reliability" open={sections.perf} onToggle={() => toggle("perf")} />
          {sections.perf && (
            <div className="flex flex-col gap-3 pt-2">
              {(state.performanceStats ?? []).map((stat, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="flex-1">
                    <TextInput value={stat.label} onChange={v => updatePerfStat(i, { label: v })} placeholder="Label (e.g. Accuracy)" />
                  </div>
                  <div className="flex-1">
                    <TextInput value={stat.value} onChange={v => updatePerfStat(i, { value: v })} placeholder="Value (e.g. 97.4%)" />
                  </div>
                  <button type="button" onClick={() => removePerfStat(i)} className="text-text-secondary hover:text-red-500 shrink-0">
                    <LuX size={14} />
                  </button>
                </div>
              ))}
              <button type="button" onClick={addPerfStat} className="flex items-center gap-1.5 text-sm text-primary hover:opacity-80 transition-opacity">
                <LuPlus size={14} /> Add Performance Stat
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateAgentROI;
