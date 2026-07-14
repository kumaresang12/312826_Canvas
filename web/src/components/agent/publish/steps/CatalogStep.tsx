import React from "react";
import { LuImage, LuBookOpen, LuChartBar, LuShieldCheck, LuTrash2 } from "react-icons/lu";
import SectionCard from "../SectionCard";
import type { CatalogState } from "../types";

const CatalogStep: React.FC<{
  value: CatalogState;
  onChange: (v: CatalogState) => void;
}> = ({ value, onChange }) => {
  const set = (patch: Partial<CatalogState>) => onChange({ ...value, ...patch });

  return (
    <div className="pub-wizard__step-content">
      <header className="pub-wizard__step-header">
        <h2 className="pub-wizard__step-title">Catalog &amp; compliance</h2>
        <p className="pub-wizard__step-subtitle">Media, docs, validations</p>
      </header>

      <SectionCard icon={<LuImage size={16} />} title="Media">
        {([
          { key: "coverImage" as const,          label: "COVER IMAGE" },
          { key: "demoVideo" as const,            label: "DEMO VIDEO" },
          { key: "architecturalDiagram" as const, label: "ARCHITECTURAL DIAGRAM" },
        ]).map(({ key, label }) => (
          <div key={key} className="pub-wizard__field">
            <div className="pub-wizard__label-row">
              <label className="pub-wizard__label">{label}</label>
              <span className="pub-wizard__label-hint">Upload or paste a link / S3 path</span>
            </div>
            <input type="text" className="pub-wizard__input" placeholder="s3://bucket/path or https://..."
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<CatalogState>)} />
          </div>
        ))}

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">GALLERY IMAGES</label>
          <div className="pub-wizard__tag-input">
            <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder="Add image URL or path"
              value={value.galleryImagesInput} onChange={(e) => set({ galleryImagesInput: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && value.galleryImagesInput.trim()) {
                  e.preventDefault();
                  const url = value.galleryImagesInput.trim();
                  if (!value.galleryImages.includes(url)) set({ galleryImages: [...value.galleryImages, url], galleryImagesInput: "" });
                }
              }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => {
              const url = value.galleryImagesInput.trim();
              if (url && !value.galleryImages.includes(url)) set({ galleryImages: [...value.galleryImages, url], galleryImagesInput: "" });
            }}>Add</button>
          </div>
          {value.galleryImages.length > 0 && (
            <div className="pub-wizard__tags">
              {value.galleryImages.map((img) => (
                <span key={img} className="pub-wizard__tag">{img}
                  <button type="button" className="pub-wizard__tag-remove"
                    onClick={() => set({ galleryImages: value.galleryImages.filter((u) => u !== img) })} aria-label={`Remove ${img}`}>&times;</button>
                </span>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard icon={<LuBookOpen size={16} />} title="Documentation">
        {([
          { key: "wikiOverview" as const,     label: "WIKI / OVERVIEW" },
          { key: "userGuide" as const,        label: "USER GUIDE" },
          { key: "apiDocumentation" as const, label: "API DOCUMENTATION" },
          { key: "slaDefinitions" as const,   label: "SLA DEFINITIONS" },
          { key: "costModel" as const,        label: "COST MODEL" },
        ]).map(({ key, label }) => (
          <div key={key} className="pub-wizard__field">
            <div className="pub-wizard__label-row">
              <label className="pub-wizard__label">{label}</label>
              <span className="pub-wizard__label-hint">Upload or paste a link / S3 path</span>
            </div>
            <input type="text" className="pub-wizard__input" placeholder="s3://bucket/path or https://..."
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<CatalogState>)} />
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuChartBar size={16} />} title="Metrics &amp; analytics">
        {([
          { key: "roiMetricsFile" as const,   label: "ROI METRICS FILE" },
          { key: "usageMetricsFile" as const, label: "USAGE METRICS FILE" },
        ]).map(({ key, label }) => (
          <div key={key} className="pub-wizard__field">
            <div className="pub-wizard__label-row">
              <label className="pub-wizard__label">{label}</label>
              <span className="pub-wizard__label-hint">Upload or paste a link / S3 path</span>
            </div>
            <input type="text" className="pub-wizard__input" placeholder="s3://bucket/path or https://..."
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<CatalogState>)} />
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuShieldCheck size={16} />} title="Validations &amp; compliance">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">AUDIENCE</label>
          <div className="pub-wizard__toggle-group">
            {(["internal", "external", "partners"] as const).map((opt) => (
              <button key={opt} type="button"
                className={`pub-wizard__toggle-btn${value.audience === opt ? " pub-wizard__toggle-btn--active" : ""}`}
                onClick={() => set({ audience: opt })}>
                {opt.charAt(0).toUpperCase() + opt.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">COMPLIANCE CHECKS</label>
          <div className="pub-wizard__categories">
            {value.complianceChecks.map((check, i) => (
              <div key={i} className="pub-wizard__category-row">
                <input type="text" className="pub-wizard__input" value={check}
                  onChange={(e) => set({ complianceChecks: value.complianceChecks.map((c, j) => j === i ? e.target.value : c) })} />
                <button type="button" className="pub-wizard__category-delete"
                  onClick={() => set({ complianceChecks: value.complianceChecks.filter((_, j) => j !== i) })} aria-label="Remove check">
                  <LuTrash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="pub-wizard__add-category-btn"
            onClick={() => set({ complianceChecks: [...value.complianceChecks, ""] })}>
            + Add compliance check
          </button>
        </div>
      </SectionCard>
    </div>
  );
};

export default CatalogStep;
