import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuPlus, LuX, LuChevronDown, LuChevronRight } from "react-icons/lu";
import type { AgentCreationState } from "./types";

interface Props {
  state: AgentCreationState;
  onStateChange: (s: AgentCreationState) => void;
}

const PRICING_MODEL_VALUES = [
  "Usage-based",
  "Subscription",
  "One-time fee",
  "Free",
  "Contact Sales",
] as const;

const PRICING_MODEL_LABEL_KEYS: Record<(typeof PRICING_MODEL_VALUES)[number], string> = {
  "Usage-based": "roi?.pricingModels?.usageBased",
  Subscription: "roi?.pricingModels?.subscription",
  "One-time fee": "roi?.pricingModels?.oneTimeFee",
  Free: "roi?.pricingModels?.free",
  "Contact Sales": "roi?.pricingModels?.contactSales",
};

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

function FieldLabel({
  children,
  optional,
  optionalLabel,
}: {
  children: React.ReactNode;
  optional?: boolean;
  optionalLabel: string;
}) {
  return (
    <label className="block text-xs font-medium text-text-primary mb-1">
      {children}
      {optional && <span className="ml-1 text-text-secondary font-normal">{optionalLabel}</span>}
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
  const { t } = useTranslation("agentCreation");
  const optionalLabel = t("common?.optional");
  const [sections, setSections] = useState({ outcomes: true, baseline: true, pricing: true, roi: true, perf: false });
  const toggle = (k: keyof typeof sections) => setSections(s => ({ ...s, [k]: !s[k] }));

  const set = (patch: Partial<AgentCreationState>) => onStateChange({ ...state, ...patch });

  const pricingModels = useMemo(
    () =>
      PRICING_MODEL_VALUES.map((value) => ({
        value,
        label: t(PRICING_MODEL_LABEL_KEYS[value]),
      })),
    [t],
  );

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
        <h1 className="text-base md:text-lg font-medium text-text-primary">{t("roi?.title")}</h1>
        <p className="text-xs md:text-sm text-text-secondary mb-4">{t("roi?.subtitle")}</p>

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader
            title={t("roi?.sections?.businessOutcomes")}
            subtitle={t("roi?.sections?.businessOutcomesSubtitle")}
            open={sections.outcomes}
            onToggle={() => toggle("outcomes")}
          />
          {sections.outcomes && (
            <div className="flex flex-col gap-4 pt-2">
              <div>
                <FieldLabel optionalLabel={optionalLabel}>{t("roi?.fields?.expectedBusinessOutcome")}</FieldLabel>
                <TextArea
                  value={state.roiBusinessOutcomes?.expectedBusinessOutcome ?? ""}
                  onChange={v => set({ roiBusinessOutcomes: { ...state.roiBusinessOutcomes, expectedBusinessOutcome: v } })}
                  placeholder={t("roi?.placeholders?.expectedBusinessOutcome")}
                  rows={3}
                />
              </div>
              <div>
                <FieldLabel optionalLabel={optionalLabel}>{t("roi?.fields?.problemBeingSolved")}</FieldLabel>
                <TextArea
                  value={state.roiBusinessOutcomes?.problemBeingSolved ?? ""}
                  onChange={v => set({ roiBusinessOutcomes: { ...state.roiBusinessOutcomes, problemBeingSolved: v } })}
                  placeholder={t("roi?.placeholders?.problemBeingSolved")}
                  rows={3}
                />
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader
            title={t("roi?.sections?.currentBaseline")}
            subtitle={t("roi?.sections?.currentBaselineSubtitle")}
            open={sections.baseline}
            onToggle={() => toggle("baseline")}
          />
          {sections.baseline && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.monthlyManualCost")}</FieldLabel>
                <TextInput value={state.roiCurrentBaseline?.monthlyManualCost ?? ""} onChange={v => set({ roiCurrentBaseline: { ...state.roiCurrentBaseline, monthlyManualCost: v } })} placeholder={t("roi?.placeholders?.monthlyManualCost")} />
              </div>
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.monthlyManualHours")}</FieldLabel>
                <TextInput value={state.roiCurrentBaseline?.monthlyManualHours ?? ""} onChange={v => set({ roiCurrentBaseline: { ...state.roiCurrentBaseline, monthlyManualHours: v } })} placeholder={t("roi?.placeholders?.monthlyManualHours")} />
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader
            title={t("roi?.sections?.pricing")}
            subtitle={t("roi?.sections?.pricingSubtitle")}
            open={sections.pricing}
            onToggle={() => toggle("pricing")}
          />
          {sections.pricing && (
            <div className="flex flex-col gap-4 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <FieldLabel optionalLabel={optionalLabel}>{t("roi?.fields?.pricingModel")}</FieldLabel>
                  <select
                    value={state.roiPricing?.pricingModel ?? ""}
                    onChange={e => set({ roiPricing: { ...state.roiPricing, pricingModel: e.target.value } })}
                    className="w-full rounded-lg border border-border-default bg-bg-default px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">{t("roi?.selectModel")}</option>
                    {pricingModels.map(({ value, label }) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.basePrice")}</FieldLabel>
                  <TextInput value={state.roiPricing?.basePrice ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, basePrice: v } })} placeholder={t("roi?.placeholders?.basePrice")} />
                </div>
                <div>
                  <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.pricePerRun")}</FieldLabel>
                  <TextInput value={state.roiPricing?.pricePerRun ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, pricePerRun: v } })} placeholder={t("roi?.placeholders?.pricePerRun")} />
                </div>
                <div>
                  <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.timeSavedPerRun")}</FieldLabel>
                  <TextInput value={state.roiPricing?.timeSavedPerRun ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, timeSavedPerRun: v } })} placeholder={t("roi?.placeholders?.timeSavedPerRun")} />
                </div>
                <div>
                  <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.estimatedRunsPerMonth")}</FieldLabel>
                  <TextInput value={state.roiPricing?.estimatedRunsPerMonth ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, estimatedRunsPerMonth: v } })} placeholder={t("roi?.placeholders?.estimatedRunsPerMonth")} />
                </div>
                <div>
                  <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.estimatedMonthlyPrice")}</FieldLabel>
                  <TextInput value={state.roiPricing?.estimatedMonthlyPrice ?? ""} onChange={v => set({ roiPricing: { ...state.roiPricing, estimatedMonthlyPrice: v } })} placeholder={t("roi?.placeholders?.estimatedMonthlyPrice")} />
                </div>
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader
            title={t("roi?.sections?.roiSummary")}
            subtitle={t("roi?.sections?.roiSummarySubtitle")}
            open={sections.roi}
            onToggle={() => toggle("roi")}
          />
          {sections.roi && (
            <div className="flex flex-col gap-4 pt-2">
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.roiImpactSummary")}</FieldLabel>
                <TextArea
                  value={state.roiImpactSummary ?? ""}
                  onChange={v => set({ roiImpactSummary: v })}
                  placeholder={t("roi?.placeholders?.roiImpactSummary")}
                  rows={4}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.errorReduction")}</FieldLabel>
                  <TextInput value={state.roiErrorReduction ?? ""} onChange={v => set({ roiErrorReduction: v })} placeholder={t("roi?.placeholders?.errorReduction")} />
                </div>
                <div>
                  <FieldLabel optional optionalLabel={optionalLabel}>{t("roi?.fields?.paybackPeriod")}</FieldLabel>
                  <TextInput value={state.roiPaybackPeriod ?? ""} onChange={v => set({ roiPaybackPeriod: v })} placeholder={t("roi?.placeholders?.paybackPeriod")} />
                </div>
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader
            title={t("roi?.sections?.performanceStats")}
            subtitle={t("roi?.sections?.performanceStatsSubtitle")}
            open={sections.perf}
            onToggle={() => toggle("perf")}
          />
          {sections.perf && (
            <div className="flex flex-col gap-3 pt-2">
              {(state.performanceStats ?? []).map((stat, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="flex-1">
                    <TextInput value={stat.label} onChange={v => updatePerfStat(i, { label: v })} placeholder={t("roi?.fields?.perfStatLabel")} />
                  </div>
                  <div className="flex-1">
                    <TextInput value={stat.value} onChange={v => updatePerfStat(i, { value: v })} placeholder={t("roi?.fields?.perfStatValue")} />
                  </div>
                  <button type="button" onClick={() => removePerfStat(i)} className="text-text-secondary hover:text-red-500 shrink-0">
                    <LuX size={14} />
                  </button>
                </div>
              ))}
              <button type="button" onClick={addPerfStat} className="flex items-center gap-1.5 text-sm text-primary hover:opacity-80 transition-opacity">
                <LuPlus size={14} /> {t("roi?.addPerformanceStat")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateAgentROI;
