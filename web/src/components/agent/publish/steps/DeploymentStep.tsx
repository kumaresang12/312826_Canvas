import React from "react";
import { LuActivity, LuLayers, LuChevronDown } from "react-icons/lu";
import SectionCard from "../SectionCard";
import type { DeploymentState } from "../types";

export interface DeploymentReview {
  listingName: string;
  version: string;
  publisher: string;
  pricingModel: string;
  basePrice: string;
  language: string;
  pythonVersion: string;
  runtimeName: string;
  audience: string;
}

const DeploymentStep: React.FC<{
  value: DeploymentState;
  onChange: (v: DeploymentState) => void;
  review: DeploymentReview;
}> = ({ value, onChange, review }) => {
  const set = (patch: Partial<DeploymentState>) => onChange({ ...value, ...patch });
  const dash = (v: string) => v.trim() || "—";

  return (
    <div className="pub-wizard__step-content">
      <header className="pub-wizard__step-header">
        <h2 className="pub-wizard__step-title">Deployment &amp; observability</h2>
        <p className="pub-wizard__step-subtitle">Configure the service endpoint and connection settings</p>
      </header>

      <SectionCard icon={<LuActivity size={16} />} title="Service endpoint">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">BASE URL</label>
          <input type="text" className="pub-wizard__input" placeholder="https://api.example.com"
            value={value.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">PROTOCOL</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.protocol} onChange={(e) => set({ protocol: e.target.value })}>
              <option value="https">https</option>
              <option value="http">http</option>
              <option value="grpc">grpc</option>
              <option value="wss">wss</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>
        {([
          { key: "port" as const,             label: "PORT",               placeholder: "443" },
          { key: "connectTimeout" as const,   label: "CONNECT TIMEOUT (s)", placeholder: "10" },
          { key: "readTimeout" as const,      label: "READ TIMEOUT (s)",   placeholder: "30" },
          { key: "retryMaxAttempts" as const, label: "RETRY MAX ATTEMPTS", placeholder: "3" },
          { key: "backoffMultiplier" as const,label: "BACKOFF MULTIPLIER", placeholder: "1.5" },
          { key: "initialDelay" as const,     label: "INITIAL DELAY (ms)", placeholder: "500" },
          { key: "invocationType" as const,   label: "INVOCATION TYPE",    placeholder: "sync" },
          { key: "invocationRoute" as const,  label: "INVOCATION ROUTE",   placeholder: "/invoke" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<DeploymentState>)} />
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Rate limit &amp; throttling">
        {([
          { key: "ratePerMinute" as const, label: "PER MINUTE" },
          { key: "ratePerHour"   as const, label: "PER HOUR" },
          { key: "ratePerDay"    as const, label: "PER DAY" },
          { key: "burstLimit"    as const, label: "BURST LIMIT" },
        ]).map(({ key, label }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder=""
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<DeploymentState>)} />
          </div>
        ))}
        <label className="pub-wizard__check-row">
          <input type="checkbox" className="pub-wizard__checkbox"
            checked={value.throttleWhenExceeded} onChange={(e) => set({ throttleWhenExceeded: e.target.checked })} />
          <span>Throttle when limits exceeded</span>
        </label>
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Error handling">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">RETRYABLE STATUS CODES</label>
          <div className="pub-wizard__tags">
            {value.retryableCodes.map((code) => (
              <span key={code} className="pub-wizard__tag">{code}
                <button type="button" className="pub-wizard__tag-remove"
                  onClick={() => set({ retryableCodes: value.retryableCodes.filter(c => c !== code) })}>×</button>
              </span>
            ))}
          </div>
          <div className="pub-wizard__tag-input-row">
            <input type="text" className="pub-wizard__input" placeholder="e.g. 429, 503"
              value={value.retryableCodesInput} onChange={(e) => set({ retryableCodesInput: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const codes = value.retryableCodesInput.split(/[,\s]+/).map(s => s.trim()).filter(Boolean); set({ retryableCodes: [...new Set([...value.retryableCodes, ...codes])], retryableCodesInput: "" }); } }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => { const codes = value.retryableCodesInput.split(/[,\s]+/).map(s => s.trim()).filter(Boolean); set({ retryableCodes: [...new Set([...value.retryableCodes, ...codes])], retryableCodesInput: "" }); }}>Add</button>
          </div>
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">NON-RETRYABLE STATUS CODES</label>
          <div className="pub-wizard__tags">
            {value.nonRetryableCodes.map((code) => (
              <span key={code} className="pub-wizard__tag">{code}
                <button type="button" className="pub-wizard__tag-remove"
                  onClick={() => set({ nonRetryableCodes: value.nonRetryableCodes.filter(c => c !== code) })}>×</button>
              </span>
            ))}
          </div>
          <div className="pub-wizard__tag-input-row">
            <input type="text" className="pub-wizard__input" placeholder="e.g. 400, 401, 403"
              value={value.nonRetryableCodesInput} onChange={(e) => set({ nonRetryableCodesInput: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const codes = value.nonRetryableCodesInput.split(/[,\s]+/).map(s => s.trim()).filter(Boolean); set({ nonRetryableCodes: [...new Set([...value.nonRetryableCodes, ...codes])], nonRetryableCodesInput: "" }); } }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => { const codes = value.nonRetryableCodesInput.split(/[,\s]+/).map(s => s.trim()).filter(Boolean); set({ nonRetryableCodes: [...new Set([...value.nonRetryableCodes, ...codes])], nonRetryableCodesInput: "" }); }}>Add</button>
          </div>
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">ERROR MESSAGE MAPPING</label>
          <div className="pub-wizard__error-map">
            {Object.keys(value.errorMessages).map((code) => (
              <div key={code} className="pub-wizard__error-map-row">
                <span className="pub-wizard__error-map-code">{code}</span>
                <input type="text" className="pub-wizard__input" placeholder="user-facing message"
                  value={value.errorMessages[code]}
                  onChange={(e) => set({ errorMessages: { ...value.errorMessages, [code]: e.target.value } })} />
              </div>
            ))}
          </div>
        </div>
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Health checks">
        {([
          { key: "readinessPath"          as const, label: "READINESS PATH",   placeholder: "/ready" },
          { key: "readinessMethod"        as const, label: "METHOD",           placeholder: "GET" },
          { key: "readinessInitialDelay"  as const, label: "INITIAL DELAY (S)",placeholder: "5" },
          { key: "readinessTimeout"       as const, label: "TIMEOUT (S)",      placeholder: "3" },
          { key: "readinessExpectedCode"  as const, label: "EXPECTED CODE",    placeholder: "200" },
          { key: "livenessPath"           as const, label: "LIVENESS PATH",    placeholder: "/health" },
          { key: "livenessMethod"         as const, label: "METHOD",           placeholder: "GET" },
          { key: "livenessPeriod"         as const, label: "PERIOD (S)",       placeholder: "10" },
          { key: "livenessTimeout"        as const, label: "TIMEOUT (S)",      placeholder: "3" },
          { key: "failureThreshold"       as const, label: "FAILURE THRESHOLD",placeholder: "3" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<DeploymentState>)} />
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="UI exposure">
        <label className="pub-wizard__check-row">
          <input type="checkbox" className="pub-wizard__checkbox"
            checked={value.exposeHostedUi} onChange={(e) => set({ exposeHostedUi: e.target.checked })} />
          <span>Expose a hosted UI for this agent</span>
        </label>
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Environment &amp; model">
        {([
          { key: "envProvider"       as const, label: "PROVIDER",          placeholder: "Anthropic" },
          { key: "envEndpoint"       as const, label: "ENDPOINT",          placeholder: "" },
          { key: "envApiKeyRef"      as const, label: "API KEY (REFERENCE)",placeholder: "secret://..." },
          { key: "envApiVersion"     as const, label: "API VERSION",       placeholder: "200k tokens" },
          { key: "envModelDeployment"as const, label: "MODEL DEPLOYMENT",  placeholder: "claude-sonnet-4-6" },
          { key: "envTemperature"    as const, label: "TEMPERATURE",       placeholder: "0.3" },
          { key: "envMaxTokens"      as const, label: "MAX TOKENS",        placeholder: "4096" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<DeploymentState>)} />
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Permissions &amp; data">
        <label className="pub-wizard__check-row">
          <input type="checkbox" className="pub-wizard__checkbox"
            checked={value.defaultDenyOutbound} onChange={(e) => set({ defaultDenyOutbound: e.target.checked })} />
          <span>Default deny outbound network (allowlist only)</span>
        </label>

        {([
          { inputKey: "allowedNetworkDestInput"  as const, listKey: "allowedNetworkDest"  as const, label: "ALLOWED NETWORK DESTINATIONS", placeholder: "api.company.com" },
          { inputKey: "dataClassificationInput"  as const, listKey: "dataClassification"  as const, label: "DATA CLASSIFICATION",          placeholder: "PII, Internal, Confidential..." },
          { inputKey: "logRedactionInput"        as const, listKey: "logRedaction"        as const, label: "LOG REDACTION",                placeholder: "PII, Secrets..." },
        ]).map(({ inputKey, listKey, label, placeholder }) => (
          <div key={listKey} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <div className="pub-wizard__tags">
              {(value[listKey] as string[]).map((d) => (
                <span key={d} className="pub-wizard__tag">{d}
                  <button type="button" className="pub-wizard__tag-remove"
                    onClick={() => set({ [listKey]: (value[listKey] as string[]).filter(x => x !== d) } as Partial<DeploymentState>)}>×</button>
                </span>
              ))}
            </div>
            <div className="pub-wizard__tag-input-row">
              <input type="text" className="pub-wizard__input" placeholder={placeholder}
                value={value[inputKey] as string} onChange={(e) => set({ [inputKey]: e.target.value } as Partial<DeploymentState>)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const vals = (value[inputKey] as string).split(/[,]+/).map(s => s.trim()).filter(Boolean); if (vals.length) set({ [listKey]: [...new Set([...(value[listKey] as string[]), ...vals])], [inputKey]: "" } as Partial<DeploymentState>); } }} />
              <button type="button" className="pub-wizard__tag-add-btn" onClick={() => { const vals = (value[inputKey] as string).split(/[,]+/).map(s => s.trim()).filter(Boolean); if (vals.length) set({ [listKey]: [...new Set([...(value[listKey] as string[]), ...vals])], [inputKey]: "" } as Partial<DeploymentState>); }}>Add</button>
            </div>
          </div>
        ))}

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">RETENTION (DAYS)</label>
          <input type="text" className="pub-wizard__input" placeholder="30"
            value={value.retentionDays} onChange={(e) => set({ retentionDays: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">ENCRYPTION IN TRANSIT</label>
          <input type="text" className="pub-wizard__input" placeholder="TLS 1.2+"
            value={value.encryptionInTransit} onChange={(e) => set({ encryptionInTransit: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">ENCRYPTION AT REST</label>
          <input type="text" className="pub-wizard__input" placeholder="AES-256"
            value={value.encryptionAtRest} onChange={(e) => set({ encryptionAtRest: e.target.value })} />
        </div>
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Observability &amp; monitoring">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">LOGGING LEVEL</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.loggingLevel} onChange={(e) => set({ loggingLevel: e.target.value })}>
              <option value="debug">debug</option>
              <option value="info">info</option>
              <option value="warn">warn</option>
              <option value="error">error</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">LOGGING FRAMEWORK</label>
          <input type="text" className="pub-wizard__input" placeholder="structlog"
            value={value.loggingFramework} onChange={(e) => set({ loggingFramework: e.target.value })} />
        </div>
        <div className="pub-wizard__toggles">
          <label className="pub-wizard__check-row">
            <input type="checkbox" className="pub-wizard__checkbox"
              checked={value.enableMetrics} onChange={(e) => set({ enableMetrics: e.target.checked })} />
            <span>Metrics</span>
          </label>
          <label className="pub-wizard__check-row">
            <input type="checkbox" className="pub-wizard__checkbox"
              checked={value.enableTracing} onChange={(e) => set({ enableTracing: e.target.checked })} />
            <span>Tracing</span>
          </label>
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">METRICS ENDPOINT</label>
          <input type="text" className="pub-wizard__input" placeholder=""
            value={value.metricsEndpoint} onChange={(e) => set({ metricsEndpoint: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">LOGS ENDPOINT</label>
          <input type="text" className="pub-wizard__input" placeholder=""
            value={value.logsEndpoint} onChange={(e) => set({ logsEndpoint: e.target.value })} />
        </div>
        <label className="pub-wizard__check-row">
          <input type="checkbox" className="pub-wizard__checkbox"
            checked={value.enableAlerting} onChange={(e) => set({ enableAlerting: e.target.checked })} />
          <span>Enable alerting</span>
        </label>
        {([
          { key: "errorRateThreshold"     as const, label: "ERROR RATE THRESHOLD",    placeholder: "1%" },
          { key: "responseTimeThreshold"  as const, label: "RESPONSE TIME THRESHOLD", placeholder: "30s" },
          { key: "availabilityThreshold"  as const, label: "AVAILABILITY THRESHOLD",  placeholder: "99.5%" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key] as string} onChange={(e) => set({ [key]: e.target.value } as Partial<DeploymentState>)} />
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Review &amp; publish">
        <div className="pub-wizard__review-rows">
          {[
            { label: "Listing",      value: `${dash(review.listingName)} · ${dash(review.version)}` },
            { label: "Publisher",    value: dash(review.publisher) },
            { label: "Pricing",      value: `${dash(review.pricingModel)} · ${dash(review.basePrice)}` },
            { label: "Runtime",      value: `${dash([review.language, review.pythonVersion].filter(Boolean).join(" "))} · ${dash(review.runtimeName)}` },
            { label: "Audience",     value: dash(review.audience) },
            { label: "Observability",value: `logs: ${value.loggingLevel || "info"} · metrics: ${value.enableMetrics ? "on" : "off"} · tracing: ${value.enableTracing ? "on" : "off"}` },
          ].map(({ label, value: val }) => (
            <div key={label} className="pub-wizard__review-row">
              <span className="pub-wizard__review-label">{label}</span>
              <span className="pub-wizard__review-value">{val}</span>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};

export default DeploymentStep;
