import React, { useState } from "react";
import { LuChevronDown } from "react-icons/lu";
import type { DeployState } from "../wizard-types";
import { LISTING_CATEGORIES } from "../wizard-types";

export const DeployStep: React.FC<{
  value: DeployState;
  onChange: (v: DeployState) => void;
  checklistItems?: { label: string; done: boolean }[];
  onSaveDraft?: () => void;
}> = ({ value, onChange, checklistItems, onSaveDraft }) => {
  const set = (patch: Partial<DeployState>) => onChange({ ...value, ...patch });
  const [tagInput, setTagInput] = useState("");

  const addTag = () => {
    const t = tagInput.trim();
    if (t && !(value.tags ?? []).includes(t)) {
      set({ tags: [...(value.tags ?? []), t] });
    }
    setTagInput("");
  };

  const removeTag = (tag: string) =>
    set({ tags: (value.tags ?? []).filter((t) => t !== tag) });

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Deploy</h2>
        <p className="simple-step__subtitle">Track usage, satisfaction and cost in production.</p>
      </header>

      {/* Managed deployment banner */}
      <div className="deploy-step__managed-banner">
        🚀 Deployment is managed by{" "}
        <strong>Reinvention.AI Marketplace</strong>. No external cloud setup required.
      </div>

      {/* Marketplace listing card */}
      <div className="deploy-step__card">
        <div className="deploy-step__card-label">MARKETPLACE LISTING</div>

        {/* Listing name + Category */}
        <div className="add-connector__row">
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">
              Listing name <span className="simple-step__required">*</span>
            </label>
            <input
              type="text"
              className="simple-step__input"
              value={value.listingName}
              onChange={(e) => set({ listingName: e.target.value })}
            />
          </div>
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Category</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={value.listingCategory}
                onChange={(e) => set({ listingCategory: e.target.value })}
              >
                {LISTING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>
        </div>

        {/* Short tagline */}
        <div className="simple-step__field">
          <label className="simple-step__label">Short tagline</label>
          <input
            type="text"
            className="simple-step__input"
            placeholder="One sentence summary"
            value={value.shortTagline}
            onChange={(e) => set({ shortTagline: e.target.value })}
          />
        </div>

        {/* Long description */}
        <div className="simple-step__field">
          <label className="simple-step__label">Long description</label>
          <textarea
            className="simple-step__input"
            rows={4}
            style={{ resize: "vertical" }}
            value={value.longDescription}
            onChange={(e) => set({ longDescription: e.target.value })}
          />
        </div>

        {/* Tags */}
        <div className="simple-step__field">
          <label className="simple-step__label">Tags</label>
          <div className="deploy-step__tags-wrap">
            {(value.tags ?? []).map((tag) => (
              <span key={tag} className="deploy-step__tag">
                {tag}
                <button
                  type="button"
                  className="deploy-step__tag-remove"
                  onClick={() => removeTag(tag)}
                >×</button>
              </span>
            ))}
          </div>
          <div className="deploy-step__tag-input-row">
            <input
              type="text"
              className="simple-step__input"
              placeholder="Add a tag and press Enter"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }}
              style={{ flex: 1 }}
            />
            <button type="button" className="deploy-step__tag-add-btn" onClick={addTag}>Add</button>
          </div>
        </div>

        {/* Visibility */}
        <div className="simple-step__field">
          <label className="simple-step__label">Visibility</label>
          <div className="deploy-step__visibility">
            {([
              { value: "private",      label: "Private (workspace)" },
              { value: "organization", label: "Organization" },
              { value: "marketplace",  label: "Marketplace (public)" },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`deploy-step__vis-btn${value.visibility === opt.value ? " deploy-step__vis-btn--active" : ""}`}
                onClick={() => set({ visibility: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Version & release card */}
      <div className="deploy-step__card">
        <div className="deploy-step__card-label">VERSION &amp; RELEASE</div>

        <div className="add-connector__row">
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Version</label>
            <input
              type="text"
              className="simple-step__input"
              value={value.version}
              onChange={(e) => set({ version: e.target.value })}
            />
          </div>
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Release channel</label>
            <div className="deploy-step__visibility">
              {([
                { value: "dev",        label: "Dev" },
                { value: "staging",    label: "Staging" },
                { value: "production", label: "Production" },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`deploy-step__vis-btn${value.releaseChannel === opt.value ? " deploy-step__vis-btn--active" : ""}`}
                  onClick={() => set({ releaseChannel: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Release notes */}
        <div className="simple-step__field">
          <label className="simple-step__label">Release notes</label>
          <textarea
            className="simple-step__input"
            rows={3}
            style={{ resize: "vertical" }}
            placeholder="What changed in this version"
            value={value.releaseNotes}
            onChange={(e) => set({ releaseNotes: e.target.value })}
          />
        </div>

        {/* Rollout strategy */}
        <div className="simple-step__field">
          <label className="simple-step__label">Rollout strategy</label>
          <div className="deploy-step__visibility">
            {([
              { value: "instant",   label: "Instant" },
              { value: "canary",    label: "Canary %" },
              { value: "scheduled", label: "Scheduled" },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`deploy-step__vis-btn${value.rolloutStrategy === opt.value ? " deploy-step__vis-btn--active" : ""}`}
                onClick={() => set({ rolloutStrategy: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Runtime configuration card */}
      <div className="deploy-step__card">
        <div className="deploy-step__card-header-row">
          <div className="deploy-step__card-label">RUNTIME CONFIGURATION</div>
          <span className="deploy-step__managed-label">Reinvention.AI (managed)</span>
        </div>

        <div className="deploy-step__runtime-row">
          <div className="simple-step__field">
            <label className="simple-step__label">Concurrency (req/s)</label>
            <input type="number" className="simple-step__input" min={1}
              value={value.concurrency} onChange={(e) => set({ concurrency: Number(e.target.value) })} />
          </div>
          <div className="simple-step__field">
            <label className="simple-step__label">Request timeout (s)</label>
            <input type="number" className="simple-step__input" min={1}
              value={value.requestTimeout} onChange={(e) => set({ requestTimeout: Number(e.target.value) })} />
          </div>
          <div className="simple-step__field">
            <label className="simple-step__label">Max session (mins)</label>
            <input type="number" className="simple-step__input" min={1}
              value={value.maxSession} onChange={(e) => set({ maxSession: Number(e.target.value) })} />
          </div>
        </div>

        <div className="deploy-step__runtime-row">
          <div className="simple-step__field">
            <label className="simple-step__label">Min replicas</label>
            <input type="number" className="simple-step__input" min={0}
              value={value.minReplicas} onChange={(e) => set({ minReplicas: Number(e.target.value) })} />
          </div>
          <div className="simple-step__field">
            <label className="simple-step__label">Max replicas</label>
            <input type="number" className="simple-step__input" min={1}
              value={value.maxReplicas} onChange={(e) => set({ maxReplicas: Number(e.target.value) })} />
          </div>
          <div className="simple-step__field deploy-step__scale-zero">
            <label className="deploy-step__checkbox-label">
              <input type="checkbox" className="deploy-step__checkbox"
                checked={value.scaleToZero} onChange={(e) => set({ scaleToZero: e.target.checked })} />
              Scale to zero when idle
            </label>
          </div>
        </div>
      </div>

      {/* Access & entitlements card */}
      <div className="deploy-step__card">
        <div className="deploy-step__card-label">ACCESS &amp; ENTITLEMENTS</div>

        <div className="simple-step__field">
          <label className="simple-step__label">Who can run this agent</label>
          <div className="deploy-step__visibility">
            {([
              { value: "anyone", label: "Anyone in marketplace" },
              { value: "orgs",   label: "Specific orgs" },
              { value: "users",  label: "Specific users" },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`deploy-step__vis-btn${value.accessLevel === opt.value ? " deploy-step__vis-btn--active" : ""}`}
                onClick={() => set({ accessLevel: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="simple-step__field">
          <label className="deploy-step__checkbox-label">
            <input type="checkbox" className="deploy-step__checkbox"
              checked={value.exposeRestEndpoint}
              onChange={(e) => set({ exposeRestEndpoint: e.target.checked })} />
            Expose REST endpoint{" "}
            <span className="deploy-step__endpoint-link">via marketplace API</span>
          </label>
        </div>

        {value.exposeRestEndpoint && (
          <div className="simple-step__field">
            <div className="deploy-step__endpoint-url">
              {`https://marketplace.reinvention.ai/agents/${
                (value.listingName || "untitled").toLowerCase().replace(/\s+/g, "-")
              }/${value.version || "v0.1.0"}/invoke`}
            </div>
          </div>
        )}

        <div className="add-connector__row">
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Rate limit per user (req/min)</label>
            <input type="number" className="simple-step__input" min={1}
              value={value.rateLimitPerUser} onChange={(e) => set({ rateLimitPerUser: Number(e.target.value) })} />
          </div>
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Per-session message cap</label>
            <input type="number" className="simple-step__input" min={1}
              value={value.perSessionMessageCap} onChange={(e) => set({ perSessionMessageCap: Number(e.target.value) })} />
          </div>
        </div>
      </div>

      {/* Observability & ops card */}
      <div className="deploy-step__card">
        <div className="deploy-step__card-label">OBSERVABILITY &amp; OPS</div>

        <div className="add-connector__row">
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Logging level</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select className="simple-step__select simple-step__select--full"
                value={value.loggingLevel} onChange={(e) => set({ loggingLevel: e.target.value })}>
                <option value="debug">Debug</option>
                <option value="info">Info</option>
                <option value="warn">Warn</option>
                <option value="error">Error</option>
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Trace sampling (%)</label>
            <input type="number" className="simple-step__input" min={0} max={100}
              value={value.traceSampling} onChange={(e) => set({ traceSampling: Number(e.target.value) })} />
          </div>
        </div>

        <div className="add-connector__row">
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Audit log retention (days)</label>
            <input type="number" className="simple-step__input" min={1}
              value={value.auditLogRetention} onChange={(e) => set({ auditLogRetention: Number(e.target.value) })} />
          </div>
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Error budget threshold (%)</label>
            <input type="number" className="simple-step__input" min={0} max={100}
              value={value.errorBudgetThreshold} onChange={(e) => set({ errorBudgetThreshold: Number(e.target.value) })} />
          </div>
        </div>

        <div className="simple-step__field">
          <label className="simple-step__label">Alert channel</label>
          <input type="text" className="simple-step__input" placeholder="#agent-alerts"
            value={value.alertChannel} onChange={(e) => set({ alertChannel: e.target.value })} />
        </div>

        <div className="simple-step__field">
          <label className="deploy-step__checkbox-label">
            <input type="checkbox" className="deploy-step__checkbox"
              checked={value.redactPii} onChange={(e) => set({ redactPii: e.target.checked })} />
            Redact PII in logs and traces
          </label>
        </div>
      </div>

      {/* Telemetry configuration card */}
      <div className="deploy-step__card">
        <div className="deploy-step__card-header-row">
          <div className="deploy-step__telemetry-title">
            <span className="deploy-step__telemetry-icon">&#x1F4CA;</span>
            <span className="deploy-step__card-label" style={{ marginBottom: 0 }}>TELEMETRY CONFIGURATION</span>
          </div>
          <button
            type="button"
            className="deploy-step__telemetry-toggle-btn"
            onClick={() => set({ telemetryExpanded: !value.telemetryExpanded })}
          >
            {value.telemetryExpanded ? "Hide" : "Show"}
          </button>
        </div>

        {value.telemetryExpanded && (
          <div className="deploy-step__telemetry-body">
            <div className="deploy-step__telemetry-row">
              <div>
                <div className="deploy-step__telemetry-label">Enable Agent Telemetry</div>
                <div className="deploy-step__telemetry-sub">Capture runtime signals from this agent.</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={value.enableTelemetry}
                className={`simple-step__toggle${value.enableTelemetry ? " simple-step__toggle--on" : ""}`}
                onClick={() => set({ enableTelemetry: !value.enableTelemetry })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Pre-release checklist */}
      {checklistItems && checklistItems.length > 0 && (
        <div className="deploy-step__card">
          <div className="deploy-step__card-label">PRE-RELEASE CHECKLIST</div>
          <ul className="deploy-step__checklist">
            {checklistItems.map((item) => (
              <li
                key={item.label}
                className={`deploy-step__checklist-item${item.done ? " deploy-step__checklist-item--done" : ""}`}
              >
                <span className="deploy-step__checklist-icon">{item.done ? "\u2713" : "\u00d7"}</span>
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Save draft */}
      {onSaveDraft && (
        <div className="deploy-step__footer">
          <button type="button" className="deploy-step__save-draft-btn" onClick={onSaveDraft}>
            Save draft
          </button>
        </div>
      )}
    </div>
  );
};
