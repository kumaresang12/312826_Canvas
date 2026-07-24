import React from "react";
import { LuTag, LuChevronDown, LuChartBar, LuGauge, LuTrash2 } from "react-icons/lu";
import SectionCard from "../SectionCard";
import type { RoiState } from "../types";

const RoiStep: React.FC<{
  value: RoiState;
  onChange: (v: RoiState) => void;
}> = ({ value, onChange }) => {
  const set = (patch: Partial<RoiState>) => onChange({ ...value, ...patch });

  const base = parseFloat(value.basePrice.replace(/[^0-9.]/g, "")) || 0;
  const perRun = parseFloat(value.pricePerRun.replace(/[^0-9.]/g, "")) || 0;
  const runs = parseFloat(value.estimatedRunsPerMonth.replace(/[^0-9.]/g, "")) || 0;
  const estimated = base + perRun * runs;
  const estimatedLabel = (base > 0 || (perRun > 0 && runs > 0)) ? `$${estimated.toFixed(2)}` : "—";

  return (
    <div className="pub-wizard__step-content">
      <header className="pub-wizard__step-header">
        <h2 className="pub-wizard__step-title">Business value &amp; ROI</h2>
        <p className="pub-wizard__step-subtitle">Pricing, value and ROI</p>
      </header>

      <SectionCard icon={<LuChartBar size={16} />} title="Business outcomes">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">EXPECTED BUSINESS OUTCOME</label>
          <input type="text" className="pub-wizard__input" placeholder="Faster holiday access"
            value={value.expectedOutcome} onChange={(e) => set({ expectedOutcome: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">PROBLEM BEING SOLVED</label>
          <input type="text" className="pub-wizard__input" placeholder="Manual policy lookup"
            value={value.problemSolved} onChange={(e) => set({ problemSolved: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CURRENT MONTHLY MANUAL COST</label>
          <input type="text" className="pub-wizard__input" placeholder="$10"
            value={value.currentMonthlyCost} onChange={(e) => set({ currentMonthlyCost: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CURRENT MONTHLY MANUAL HOURS</label>
          <input type="text" className="pub-wizard__input" placeholder="10 hours"
            value={value.currentMonthlyHours} onChange={(e) => set({ currentMonthlyHours: e.target.value })} />
        </div>
      </SectionCard>

      <SectionCard icon={<LuTag size={16} />} title="Pricing" subtitle={`Estimated monthly: ${estimatedLabel}`}>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">PRICING MODEL</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.pricingModel} onChange={(e) => set({ pricingModel: e.target.value })}>
              <option value="free">Free</option>
              <option value="subscription">Subscription-based</option>
              <option value="usage">Usage-based</option>
              <option value="enterprise">Enterprise (contact us)</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">BASE PRICE</label>
          <input type="text" className="pub-wizard__input" placeholder="$10"
            value={value.basePrice} onChange={(e) => set({ basePrice: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">PRICE PER RUN</label>
          <input type="text" className="pub-wizard__input" placeholder="$0.00"
            value={value.pricePerRun} onChange={(e) => set({ pricePerRun: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">TIME SAVED PER RUN</label>
          <input type="text" className="pub-wizard__input" placeholder="5 minutes"
            value={value.timeSavedPerRun} onChange={(e) => set({ timeSavedPerRun: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">ESTIMATED RUNS PER MONTH</label>
          <input type="text" className="pub-wizard__input" placeholder="10"
            value={value.estimatedRunsPerMonth} onChange={(e) => set({ estimatedRunsPerMonth: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">TIER LABEL</label>
          <input type="text" className="pub-wizard__input" placeholder="Enterprise Tier"
            value={value.tierLabel} onChange={(e) => set({ tierLabel: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">TIER BENEFITS</label>
          <div className="pub-wizard__tag-input">
            <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder="Unlimited users, Audit logging..."
              value={value.tierBenefitsInput} onChange={(e) => set({ tierBenefitsInput: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && value.tierBenefitsInput.trim()) {
                  e.preventDefault();
                  const tag = value.tierBenefitsInput.trim();
                  if (!value.tierBenefits.includes(tag)) set({ tierBenefits: [...value.tierBenefits, tag], tierBenefitsInput: "" });
                }
              }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => {
              const tag = value.tierBenefitsInput.trim();
              if (tag && !value.tierBenefits.includes(tag)) set({ tierBenefits: [...value.tierBenefits, tag], tierBenefitsInput: "" });
            }}>Add</button>
          </div>
          {value.tierBenefits.length > 0 && (
            <div className="pub-wizard__tags">
              {value.tierBenefits.map((b) => (
                <span key={b} className="pub-wizard__tag">{b}
                  <button type="button" className="pub-wizard__tag-remove"
                    onClick={() => set({ tierBenefits: value.tierBenefits.filter((t) => t !== b) })} aria-label={`Remove ${b}`}>&times;</button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="pub-wizard__subgroup-divider">
          <span className="pub-wizard__subgroup-label">COST BREAKDOWN</span>
        </div>
        {([
          { key: "costCompute" as const, label: "Compute", placeholder: "e.g. 30%" },
          { key: "costApiCalls" as const, label: "API Calls", placeholder: "e.g. 30%" },
          { key: "costStorage" as const, label: "Storage", placeholder: "e.g. 20%" },
          { key: "costSupport" as const, label: "Support", placeholder: "e.g. 20%" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label pub-wizard__label--sub">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<RoiState>)} />
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuChartBar size={16} />} title="ROI impact">
        {([
          { key: "roiSummary" as const, label: "ROI SUMMARY", isTextarea: true, placeholder: "Narrative explaining ROI..." },
        ]).map(({ key, label, isTextarea, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            {isTextarea
              ? <textarea className="pub-wizard__textarea" rows={4} placeholder={placeholder}
                  value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<RoiState>)} />
              : <input type="text" className="pub-wizard__input" placeholder={placeholder}
                  value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<RoiState>)} />
            }
          </div>
        ))}
        {([
          { key: "monthlyCostSaved" as const,  label: "MONTHLY COST SAVED",      placeholder: "$5,000" },
          { key: "hoursSavedPerMonth" as const, label: "HOURS SAVED PER MONTH",  placeholder: "200" },
          { key: "calculatedRoi" as const,      label: "CALCULATED ROI",          placeholder: "Strong ROI" },
          { key: "errorReduction" as const,     label: "ERROR REDUCTION",         placeholder: "60%" },
          { key: "paybackPeriod" as const,      label: "PAYBACK PERIOD",          placeholder: "1 month" },
          { key: "adoptionRate" as const,       label: "ADOPTION RATE",           placeholder: "50%" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<RoiState>)} />
          </div>
        ))}
        <div className="pub-wizard__field">
          <label className="pub-wizard__label pub-wizard__label--sub">SATISFACTION</label>
          <input type="text" className="pub-wizard__input" placeholder="4.5/5.0"
            value={value.satisfaction} onChange={(e) => set({ satisfaction: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label pub-wizard__label--sub">USAGE RATING</label>
          <input type="text" className="pub-wizard__input" placeholder="4.5/5.0"
            value={value.usageRating} onChange={(e) => set({ usageRating: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">TOTAL RUNS</label>
          <input type="text" className="pub-wizard__input" placeholder="500"
            value={value.totalRuns} onChange={(e) => set({ totalRuns: e.target.value })} />
        </div>
      </SectionCard>

      <SectionCard icon={<LuGauge size={16} />} title="Performance stats">
        <div className="pub-wizard__categories">
          {value.performanceStats.map((stat, i) => (
            <div key={i} className="pub-wizard__category-row">
              <input type="text" className="pub-wizard__input pub-wizard__category-name" placeholder="Stat name" value={stat.name}
                onChange={(e) => set({ performanceStats: value.performanceStats.map((s, j) => j === i ? { ...s, name: e.target.value } : s) })} />
              <input type="text" className="pub-wizard__input" placeholder="Value" value={stat.value}
                onChange={(e) => set({ performanceStats: value.performanceStats.map((s, j) => j === i ? { ...s, value: e.target.value } : s) })} />
              <button type="button" className="pub-wizard__category-delete"
                onClick={() => set({ performanceStats: value.performanceStats.filter((_, j) => j !== i) })} aria-label="Remove stat">
                <LuTrash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="pub-wizard__add-category-btn"
          onClick={() => set({ performanceStats: [...value.performanceStats, { name: "", value: "" }] })}>
          + Add stat
        </button>
      </SectionCard>
    </div>
  );
};

export default RoiStep;
