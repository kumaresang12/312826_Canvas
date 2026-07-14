import React from "react";
import { LuTag, LuLayers, LuChevronDown, LuSparkles, LuFileText, LuTrash2 } from "react-icons/lu";
import SectionCard from "../SectionCard";
import type { ListingState } from "../types";

const ListingStep: React.FC<{
  value: ListingState;
  onChange: (v: ListingState) => void;
}> = ({ value, onChange }) => {
  const set = (patch: Partial<ListingState>) => onChange({ ...value, ...patch });

  return (
    <div className="pub-wizard__step-content">
      <header className="pub-wizard__step-header">
        <h2 className="pub-wizard__step-title">Listing &amp; overview</h2>
        <p className="pub-wizard__step-subtitle">How buyers see your agent</p>
      </header>

      <SectionCard icon={<LuTag size={16} />} title="Asset basics">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">ASSET TYPE</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.assetType} onChange={(e) => set({ assetType: e.target.value })}>
              <option value="agent">Agent</option>
              <option value="prompt">Prompt</option>
              <option value="workflow">Workflow</option>
              <option value="dataset">Dataset</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CONTRIBUTION TYPE</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.contributionType} onChange={(e) => set({ contributionType: e.target.value })}>
              <option value="source-code">Source-code</option>
              <option value="pre-built">Pre-built binary</option>
              <option value="managed">Managed service</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">LISTING NAME <span className="pub-wizard__required">*</span></label>
          <input type="text" className="pub-wizard__input" placeholder="e.g. Holiday Information Agent"
            value={value.listingName} onChange={(e) => set({ listingName: e.target.value })} />
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">DESCRIPTION <span className="pub-wizard__required">*</span></label>
          <textarea className="pub-wizard__textarea" rows={4} placeholder="What the agent does, who it's for, and how it works."
            value={value.description} onChange={(e) => set({ description: e.target.value })} />
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">VERSION</label>
          <input type="text" className="pub-wizard__input" placeholder="e.g. 1.0.0"
            value={value.version} onChange={(e) => set({ version: e.target.value })} />
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">PUBLISHER <span className="pub-wizard__required">*</span></label>
          <input type="text" className="pub-wizard__input" placeholder="e.g. HR Operations Team"
            value={value.publisher} onChange={(e) => set({ publisher: e.target.value })} />
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">LICENSE</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.license} onChange={(e) => set({ license: e.target.value })}>
              <option value="MIT">MIT</option>
              <option value="Apache-2.0">Apache 2.0</option>
              <option value="Proprietary">Proprietary</option>
              <option value="Commercial">Commercial</option>
              <option value="GPL-3.0">GPL 3.0</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">LAST UPDATED</label>
          <input type="date" className="pub-wizard__input" value={value.lastUpdated} onChange={(e) => set({ lastUpdated: e.target.value })} />
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">DEPARTMENT</label>
          <input type="text" className="pub-wizard__input" placeholder="e.g. HR"
            value={value.department} onChange={(e) => set({ department: e.target.value })} />
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">DOMAIN</label>
          <div className="pub-wizard__tag-input">
            <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder="HR, Finance, IT..."
              value={value.domainInput} onChange={(e) => set({ domainInput: e.target.value })}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === ",") && value.domainInput.trim()) {
                  e.preventDefault();
                  const tag = value.domainInput.trim().replace(/,$/, "");
                  if (tag && !value.domainTags.includes(tag)) set({ domainTags: [...value.domainTags, tag], domainInput: "" });
                }
              }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => {
              const tag = value.domainInput.trim();
              if (tag && !value.domainTags.includes(tag)) set({ domainTags: [...value.domainTags, tag], domainInput: "" });
            }}>Add</button>
          </div>
          {value.domainTags.length > 0 && (
            <div className="pub-wizard__tags">
              {value.domainTags.map((tag) => (
                <span key={tag} className="pub-wizard__tag">{tag}
                  <button type="button" className="pub-wizard__tag-remove"
                    onClick={() => set({ domainTags: value.domainTags.filter((t) => t !== tag) })} aria-label={`Remove ${tag}`}>×</button>
                </span>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Capabilities & integrations">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CAPABILITIES</label>
          <div className="pub-wizard__tag-input">
            <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder="Security, HR Verified, Audit Enabled..."
              value={value.capabilitiesInput} onChange={(e) => set({ capabilitiesInput: e.target.value })}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === ",") && value.capabilitiesInput.trim()) {
                  e.preventDefault();
                  const tag = value.capabilitiesInput.trim().replace(/,$/, "");
                  if (tag && !value.capabilitiesTags.includes(tag)) set({ capabilitiesTags: [...value.capabilitiesTags, tag], capabilitiesInput: "" });
                }
              }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => {
              const tag = value.capabilitiesInput.trim();
              if (tag && !value.capabilitiesTags.includes(tag)) set({ capabilitiesTags: [...value.capabilitiesTags, tag], capabilitiesInput: "" });
            }}>Add</button>
          </div>
          {value.capabilitiesTags.length > 0 && (
            <div className="pub-wizard__tags">
              {value.capabilitiesTags.map((tag) => (
                <span key={tag} className="pub-wizard__tag">{tag}
                  <button type="button" className="pub-wizard__tag-remove"
                    onClick={() => set({ capabilitiesTags: value.capabilitiesTags.filter((t) => t !== tag) })} aria-label={`Remove ${tag}`}>&times;</button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">INTEGRATIONS</label>
          <div className="pub-wizard__tag-input">
            <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder="Workday, HRMS, Calendar Systems..."
              value={value.integrationsInput} onChange={(e) => set({ integrationsInput: e.target.value })}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === ",") && value.integrationsInput.trim()) {
                  e.preventDefault();
                  const tag = value.integrationsInput.trim().replace(/,$/, "");
                  if (tag && !value.integrationsTags.includes(tag)) set({ integrationsTags: [...value.integrationsTags, tag], integrationsInput: "" });
                }
              }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => {
              const tag = value.integrationsInput.trim();
              if (tag && !value.integrationsTags.includes(tag)) set({ integrationsTags: [...value.integrationsTags, tag], integrationsInput: "" });
            }}>Add</button>
          </div>
          {value.integrationsTags.length > 0 && (
            <div className="pub-wizard__tags">
              {value.integrationsTags.map((tag) => (
                <span key={tag} className="pub-wizard__tag">{tag}
                  <button type="button" className="pub-wizard__tag-remove"
                    onClick={() => set({ integrationsTags: value.integrationsTags.filter((t) => t !== tag) })} aria-label={`Remove ${tag}`}>&times;</button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CATEGORIES</label>
          <div className="pub-wizard__categories">
            {value.categories.map((cat, idx) => (
              <div key={idx} className="pub-wizard__category-row">
                <input type="text" className="pub-wizard__input pub-wizard__category-name" placeholder="Category name"
                  value={cat.name} onChange={(e) => set({ categories: value.categories.map((c, i) => i === idx ? { ...c, name: e.target.value } : c) })} />
                <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder="Add values"
                  value={cat.valuesInput}
                  onChange={(e) => set({ categories: value.categories.map((c, i) => i === idx ? { ...c, valuesInput: e.target.value } : c) })}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === ",") && cat.valuesInput.trim()) {
                      e.preventDefault();
                      const val = cat.valuesInput.trim().replace(/,$/, "");
                      if (val && !cat.values.includes(val))
                        set({ categories: value.categories.map((c, i) => i === idx ? { ...c, values: [...c.values, val], valuesInput: "" } : c) });
                    }
                  }} />
                <button type="button" className="pub-wizard__tag-add-btn" onClick={() => {
                  const val = cat.valuesInput.trim();
                  if (val && !cat.values.includes(val))
                    set({ categories: value.categories.map((c, i) => i === idx ? { ...c, values: [...c.values, val], valuesInput: "" } : c) });
                }}>Add</button>
                <button type="button" className="pub-wizard__category-delete"
                  onClick={() => set({ categories: value.categories.filter((_, i) => i !== idx) })} aria-label="Remove category">
                  <LuTrash2 size={14} />
                </button>
              </div>
            ))}
            {value.categories.map((cat, idx) =>
              cat.values.length > 0 ? (
                <div key={`tags-${idx}`} className="pub-wizard__tags" style={{ marginBottom: 4 }}>
                  {cat.values.map((v) => (
                    <span key={v} className="pub-wizard__tag">{v}
                      <button type="button" className="pub-wizard__tag-remove"
                        onClick={() => set({ categories: value.categories.map((c, i) => i === idx ? { ...c, values: c.values.filter((val) => val !== v) } : c) })}
                        aria-label={`Remove ${v}`}>&times;</button>
                    </span>
                  ))}
                </div>
              ) : null
            )}
          </div>
          <button type="button" className="pub-wizard__add-category-btn"
            onClick={() => set({ categories: [...value.categories, { name: "", valuesInput: "", values: [] }] })}>
            + Add category
          </button>
        </div>
      </SectionCard>

      <SectionCard icon={<LuSparkles size={16} />} title="Use cases">
        <div className="pub-wizard__usecases">
          {value.useCases.map((uc, idx) => (
            <div key={idx} className="pub-wizard__usecase-card">
              <div className="pub-wizard__usecase-card-header">
                <span className="pub-wizard__usecase-label">Use case {idx + 1}</span>
                <button type="button" className="pub-wizard__category-delete"
                  onClick={() => set({ useCases: value.useCases.filter((_, i) => i !== idx) })} aria-label="Remove use case">
                  <LuTrash2 size={14} />
                </button>
              </div>
              <input type="text" className="pub-wizard__input" placeholder="Title" value={uc.title}
                onChange={(e) => set({ useCases: value.useCases.map((u, i) => i === idx ? { ...u, title: e.target.value } : u) })} />
              <textarea className="pub-wizard__textarea pub-wizard__usecase-desc" rows={3} placeholder="Short description" value={uc.description}
                onChange={(e) => set({ useCases: value.useCases.map((u, i) => i === idx ? { ...u, description: e.target.value } : u) })} />
            </div>
          ))}
        </div>
        <button type="button" className="pub-wizard__add-category-btn"
          onClick={() => set({ useCases: [...value.useCases, { title: "", description: "" }] })}>
          + Add use case
        </button>
      </SectionCard>

      <SectionCard icon={<LuFileText size={16} />} title="Metadata &amp; contact">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">TAGS &amp; KEYWORDS</label>
          <input type="text" className="pub-wizard__input" placeholder="holiday, leave, calendar"
            value={value.tagsKeywords} onChange={(e) => set({ tagsKeywords: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">OWNER CONTACT</label>
          <input type="email" className="pub-wizard__input" placeholder="owner@company.com"
            value={value.ownerContact} onChange={(e) => set({ ownerContact: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">SUPPORT CHANNEL</label>
          <input type="text" className="pub-wizard__input" placeholder="Slack &#8212; #channel-name"
            value={value.supportChannel} onChange={(e) => set({ supportChannel: e.target.value })} />
        </div>
      </SectionCard>
    </div>
  );
};

export default ListingStep;
