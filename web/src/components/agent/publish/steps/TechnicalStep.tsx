import React from "react";
import { LuGitBranch, LuLayers, LuChevronDown, LuTrash2 } from "react-icons/lu";
import SectionCard from "../SectionCard";
import type { TechnicalState } from "../types";

const TechnicalStep: React.FC<{
  value: TechnicalState;
  onChange: (v: TechnicalState) => void;
}> = ({ value, onChange }) => {
  const set = (patch: Partial<TechnicalState>) => onChange({ ...value, ...patch });

  const addTag = (inputKey: keyof TechnicalState, listKey: keyof TechnicalState) => {
    const input = (value[inputKey] as string).trim();
    const list = value[listKey] as string[];
    if (input && !list.includes(input))
      set({ [listKey]: [...list, input], [inputKey]: "" } as Partial<TechnicalState>);
  };

  return (
    <div className="pub-wizard__step-content">
      <header className="pub-wizard__step-header">
        <h2 className="pub-wizard__step-title">Technical build</h2>
        <p className="pub-wizard__step-subtitle">Runtime, source, I/O</p>
      </header>

      <SectionCard icon={<LuGitBranch size={16} />} title="Source &amp; dependencies">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">REPOSITORY URL <span className="pub-wizard__required">*</span></label>
          <input type="url" className="pub-wizard__input" placeholder="https://gitlab.company.com/team/agent"
            value={value.repositoryUrl} onChange={(e) => set({ repositoryUrl: e.target.value })} />
        </div>
        {([
          { key: "branch" as const,       label: "BRANCH",        placeholder: "release/v1.0.0" },
          { key: "commit" as const,       label: "COMMIT",        placeholder: "sha or NA" },
          { key: "artifactPath" as const, label: "ARTIFACT PATH", placeholder: "path/to/artifact" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<TechnicalState>)} />
          </div>
        ))}

        {([
          { inputKey: "dependentAgentsInput" as const, listKey: "dependentAgents" as const, label: "DEPENDENT AGENTS",  placeholder: "Add and press Enter" },
          { inputKey: "dependentToolsInput"  as const, listKey: "dependentTools"  as const, label: "DEPENDENT TOOLS",   placeholder: "Add and press Enter" },
          { inputKey: "pythonPackagesInput"  as const, listKey: "pythonPackages"  as const, label: "PYTHON PACKAGES",   placeholder: "requests==2.32" },
        ]).map(({ inputKey, listKey, label, placeholder }) => (
          <div key={listKey} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <div className="pub-wizard__tag-input">
              <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder={placeholder}
                value={value[inputKey] as string}
                onChange={(e) => set({ [inputKey]: e.target.value } as Partial<TechnicalState>)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(inputKey, listKey); } }} />
              <button type="button" className="pub-wizard__tag-add-btn" onClick={() => addTag(inputKey, listKey)}>Add</button>
            </div>
            {(value[listKey] as string[]).length > 0 && (
              <div className="pub-wizard__tags">
                {(value[listKey] as string[]).map((t) => (
                  <span key={t} className="pub-wizard__tag">{t}
                    <button type="button" className="pub-wizard__tag-remove"
                      onClick={() => set({ [listKey]: (value[listKey] as string[]).filter((x) => x !== t) } as Partial<TechnicalState>)}
                      aria-label={`Remove ${t}`}>&times;</button>
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Runtime">
        {([
          { key: "runtimeName"    as const, label: "RUNTIME NAME",      placeholder: "Python",             required: true  },
          { key: "language"       as const, label: "LANGUAGE",          placeholder: "Python",             required: false },
          { key: "pythonVersion"  as const, label: "PYTHON VERSION",    placeholder: "3.10",               required: false },
          { key: "mainModule"     as const, label: "MAIN MODULE",       placeholder: "app.main",           required: false },
          { key: "port"           as const, label: "PORT",              placeholder: "8080",               required: false },
          { key: "imageReference" as const, label: "IMAGE REFERENCE",   placeholder: "registry/image:tag", required: false },
          { key: "cpu"            as const, label: "CPU",               placeholder: "500m",               required: false },
          { key: "memory"         as const, label: "MEMORY",            placeholder: "512Mi",              required: false },
          { key: "invokeTimeout"  as const, label: "INVOKE TIMEOUT (S)",placeholder: "30",                 required: false },
        ]).map(({ key, label, placeholder, required }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}{required && <span className="pub-wizard__required"> *</span>}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<TechnicalState>)} />
          </div>
        ))}

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">MAX IN-FLIGHT</label>
          <input type="text" className="pub-wizard__input" placeholder="100"
            value={value.maxInFlight} onChange={(e) => set({ maxInFlight: e.target.value })} />
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">SUPPORTED PLATFORMS</label>
          {value.supportedPlatforms.length > 0 && (
            <div className="pub-wizard__tags" style={{ marginBottom: 6 }}>
              {value.supportedPlatforms.map((p) => (
                <span key={p} className="pub-wizard__tag">{p}
                  <button type="button" className="pub-wizard__tag-remove"
                    onClick={() => set({ supportedPlatforms: value.supportedPlatforms.filter((x) => x !== p) })} aria-label={`Remove ${p}`}>&times;</button>
                </span>
              ))}
            </div>
          )}
          <div className="pub-wizard__tag-input">
            <input type="text" className="pub-wizard__input pub-wizard__input--tag" placeholder="aws agentcore, kubernetes"
              value={value.supportedPlatformsInput} onChange={(e) => set({ supportedPlatformsInput: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && value.supportedPlatformsInput.trim()) {
                  e.preventDefault();
                  const p = value.supportedPlatformsInput.trim();
                  if (!value.supportedPlatforms.includes(p)) set({ supportedPlatforms: [...value.supportedPlatforms, p], supportedPlatformsInput: "" });
                }
              }} />
            <button type="button" className="pub-wizard__tag-add-btn" onClick={() => {
              const p = value.supportedPlatformsInput.trim();
              if (p && !value.supportedPlatforms.includes(p)) set({ supportedPlatforms: [...value.supportedPlatforms, p], supportedPlatformsInput: "" });
            }}>Add</button>
          </div>
        </div>

        <div className="pub-wizard__field">
          <label className="pub-wizard__label">SELECTED PLATFORM</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.selectedPlatform} onChange={(e) => set({ selectedPlatform: e.target.value })}>
              <option value="aws agentcore">aws agentcore</option>
              <option value="kubernetes">kubernetes</option>
              <option value="azure container apps">azure container apps</option>
              <option value="gcp cloud run">gcp cloud run</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Input contract">
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">HTTP METHODS</label>
          <div className="pub-wizard__toggle-group">
            {(["GET", "POST", "PUT", "DELETE"] as const).map((m) => (
              <button key={m} type="button"
                className={`pub-wizard__toggle-btn${value.httpMethods.includes(m) ? " pub-wizard__toggle-btn--active" : ""}`}
                onClick={() => set({ httpMethods: value.httpMethods.includes(m) ? value.httpMethods.filter((x) => x !== m) : [...value.httpMethods, m] })}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CONTENT TYPE</label>
          <input type="text" className="pub-wizard__input" placeholder="application/json"
            value={value.contentType} onChange={(e) => set({ contentType: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CHAT TEST ENDPOINT</label>
          <input type="text" className="pub-wizard__input" placeholder="/protected/agent/your-agent"
            value={value.chatTestEndpoint} onChange={(e) => set({ chatTestEndpoint: e.target.value })} />
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CHAT METHOD</label>
          <div className="pub-wizard__select-wrap">
            <select className="pub-wizard__select" value={value.chatMethod} onChange={(e) => set({ chatMethod: e.target.value })}>
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="DELETE">DELETE</option>
            </select>
            <LuChevronDown size={14} className="pub-wizard__select-icon" />
          </div>
        </div>
        <div className="pub-wizard__field">
          <label className="pub-wizard__label">CHAT REQUEST BODY (JSON)</label>
          <textarea className="pub-wizard__textarea" rows={4} placeholder={'{ "message": "..." }'}
            value={value.chatRequestBody} onChange={(e) => set({ chatRequestBody: e.target.value })} />
        </div>

        {([
          { key: "requiredParams" as const, label: "REQUIRED PARAMETERS", addLabel: "+ Add required parameter" },
          { key: "optionalParams" as const, label: "OPTIONAL PARAMETERS", addLabel: "+ Add optional parameter" },
        ]).map(({ key, label, addLabel }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <div className="pub-wizard__categories">
              {(value[key] as { name: string; type: string; description: string }[]).map((p, i) => (
                <div key={i} className="pub-wizard__category-row">
                  <input type="text" className="pub-wizard__input pub-wizard__category-name" placeholder="name" value={p.name}
                    onChange={(e) => set({ [key]: (value[key] as typeof p[]).map((r, j) => j === i ? { ...r, name: e.target.value } : r) } as Partial<TechnicalState>)} />
                  <input type="text" className="pub-wizard__input pub-wizard__category-name" placeholder="String" value={p.type}
                    onChange={(e) => set({ [key]: (value[key] as typeof p[]).map((r, j) => j === i ? { ...r, type: e.target.value } : r) } as Partial<TechnicalState>)} />
                  <input type="text" className="pub-wizard__input" placeholder="description" value={p.description}
                    onChange={(e) => set({ [key]: (value[key] as typeof p[]).map((r, j) => j === i ? { ...r, description: e.target.value } : r) } as Partial<TechnicalState>)} />
                  <button type="button" className="pub-wizard__category-delete"
                    onClick={() => set({ [key]: (value[key] as typeof p[]).filter((_, j) => j !== i) } as Partial<TechnicalState>)} aria-label="Remove">
                    <LuTrash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="pub-wizard__add-category-btn"
              onClick={() => set({ [key]: [...(value[key] as typeof value.requiredParams), { name: "", type: "", description: "" }] } as Partial<TechnicalState>)}>
              {addLabel}
            </button>
          </div>
        ))}
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Output schema">
        <textarea className="pub-wizard__textarea pub-wizard__textarea--code" rows={8}
          placeholder={`{\n  "type": "object",\n  "properties": {\n    "response": { "type": "string" },\n    "metadata": { "type": "object" }\n  },\n  "required": ["response"]\n}`}
          value={value.outputSchema} onChange={(e) => set({ outputSchema: e.target.value })} />
      </SectionCard>

      <SectionCard icon={<LuLayers size={16} />} title="Packaging">
        {([
          { key: "entrypointType"  as const, label: "ENTRYPOINT TYPE",  placeholder: "" },
          { key: "entrypointRoute" as const, label: "ENTRYPOINT ROUTE", placeholder: "" },
          { key: "healthRoute"     as const, label: "HEALTH ROUTE",     placeholder: "/health" },
        ]).map(({ key, label, placeholder }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <input type="text" className="pub-wizard__input" placeholder={placeholder}
              value={value[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<TechnicalState>)} />
          </div>
        ))}

        {([
          { key: "configParams" as const,    label: "CONFIGURATION PARAMETERS", addLabel: "+ Add parameter" },
          { key: "requiredSecrets" as const,  label: "REQUIRED SECRETS",         addLabel: "+ Add secret" },
        ]).map(({ key, label, addLabel }) => (
          <div key={key} className="pub-wizard__field">
            <label className="pub-wizard__label">{label}</label>
            <div className="pub-wizard__categories">
              {(value[key] as string[]).map((p, i) => (
                <div key={i} className="pub-wizard__category-row">
                  <input type="text" className="pub-wizard__input" value={p}
                    onChange={(e) => set({ [key]: (value[key] as string[]).map((c, j) => j === i ? e.target.value : c) } as Partial<TechnicalState>)} />
                  <button type="button" className="pub-wizard__category-delete"
                    onClick={() => set({ [key]: (value[key] as string[]).filter((_, j) => j !== i) } as Partial<TechnicalState>)} aria-label="Remove">
                    <LuTrash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="pub-wizard__add-category-btn"
              onClick={() => set({ [key]: [...(value[key] as string[]), ""] } as Partial<TechnicalState>)}>
              {addLabel}
            </button>
          </div>
        ))}
      </SectionCard>
    </div>
  );
};

export default TechnicalStep;
