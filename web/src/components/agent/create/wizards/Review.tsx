import React, { useState } from "react";
import { LuCheck, LuTriangleAlert, LuCopy, LuDownload } from "react-icons/lu";
import type { AgentCreationState, SimpleUser, InstructionsState, GuardrailsState, KnowledgeFile, SimpleStep } from "../wizard-types";
import { POLICY_OPTIONS } from "../wizard-types";

const PATTERN_LABELS: Record<string, string> = {
  assistant:    "Assistant",
  analyst:      "Analyst",
  orchestrator: "Orchestrator",
  reviewer:     "Reviewer",
};

const TONE_LABELS: Record<string, string> = {
  neutral:    "Neutral",
  formal:     "Formal",
  casual:     "Casual",
  empathetic: "Empathetic",
  technical:  "Technical",
};

const STYLE_LABELS: Record<string, string> = {
  structured:    "Structured (headings + bullets)",
  prose:         "Prose (flowing paragraphs)",
  concise:       "Concise (short answers)",
  "step-by-step": "Step-by-step",
};

interface TechRequirementsState {
  systems: string;
  userVolume: string;
  responseTime: string;
  securityNotes: string;
  integrationPoints: string;
  goLiveDate: string;
  additionalNotes: string;
}

interface ValidationItem {
  key: string;
  message: string;
  step: SimpleStep;
}

export const ReviewStep: React.FC<{
  state: AgentCreationState;
  users: SimpleUser[];
  instructions: InstructionsState;
  guardrails: GuardrailsState;
  metrics: string[];
  agentPattern: string;
  knowledgeFiles: KnowledgeFile[];
  onFix: (step: SimpleStep) => void;
}> = ({ state, users, instructions, guardrails, metrics, agentPattern, knowledgeFiles, onFix }) => {
  const [tech, setTech] = useState<TechRequirementsState>({
    systems: "", userVolume: "", responseTime: "", securityNotes: "",
    integrationPoints: "", goLiveDate: "", additionalNotes: "",
  });
  const setTechField = (patch: Partial<TechRequirementsState>) =>
    setTech((prev) => ({ ...prev, ...patch }));

  // Hoist policyLabel so it's available in both buildBriefMarkdown and the JSX
  const _policies = Array.isArray(guardrails.policies) ? guardrails.policies : [];
  const policyLabel = _policies.length
    ? _policies.map(v => POLICY_OPTIONS.find(p => p.value === v)?.label ?? v).join(", ")
    : "—";

  const buildBriefMarkdown = () => {
    const agentName  = state.agentName?.trim() || "Untitled agent";
    const bGoal      = state.businessGoal?.trim() || "—";
    const audience   = users.map(u => u.name).join(", ") || "—";
    const metricsStr = metrics.length > 0 ? metrics.join(", ") : "—";
    const userList   = users.length > 0 ? users.map(u => `${u.name} (${u.role})`).join(", ") : "—";
    const pattern    = PATTERN_LABELS[agentPattern] ?? agentPattern ?? "Assistant";
    const tone       = TONE_LABELS[instructions.tone] ?? instructions.tone ?? "Neutral";
    const style      = STYLE_LABELS[instructions.style] ?? instructions.style ?? "Structured";
    const grLines    = instructions.guardrails?.trim()
      ? instructions.guardrails.split("\n").map(l => l.trim()).filter(Boolean).map(l => `- ${l}`)
      : [];
    const knowledge  = knowledgeFiles.length > 0
      ? knowledgeFiles.map(f => `- ${f.file.name}`).join("\n")
      : "None uploaded yet";
    const escalation  = guardrails.escalationContact?.trim() || "—";
    const roles       = users.length > 0 ? [...new Set(users.map(u => u.role.toLowerCase()))].join(", ") : "—";

    return [
      `# ${agentName} \u2014 Brief`,
      ``,
      `## What this agent does`,
      ``,
      `**Business goal:** ${bGoal}`,
      `**Target audience:** ${audience}`,
      `**Success metrics:** ${metricsStr}`,
      `**Users:** ${userList}`,
      `**Pattern:** ${pattern}`,
      ``,
      `## How it will behave`,
      ``,
      `**Tone:** ${tone}`,
      `**Style:** ${style}`,
      `**In-prompt guardrails:**`,
      ...(grLines.length > 0 ? grLines : ["—"]),
      ``,
      `## Knowledge sources`,
      ``,
      knowledge,
      ``,
      `## Guardrails & approvals`,
      ``,
      `**Policies:** ${policyLabel}`,
      `**Escalation contact:** ${escalation}`,
      `**Allowed roles:** ${roles}`,
      ``,
      `## Technical requirements (for engineering)`,
      ``,
      `**Systems & data sources to connect:** ${tech.systems.trim() || "—"}`,
      `**Expected user volume / peak load:** ${tech.userVolume.trim() || "—"}`,
      `**Response-time expectation:** ${tech.responseTime.trim() || "—"}`,
      `**Security / compliance notes:** ${tech.securityNotes.trim() || "—"}`,
      `**Integration points & APIs needed:** ${tech.integrationPoints.trim() || "—"}`,
      `**Go-live target date:** ${tech.goLiveDate.trim() || "—"}`,
      `**Additional notes:** ${tech.additionalNotes.trim() || "—"}`,
    ].join("\n");
  };

  const [showBriefToast, setShowBriefToast] = useState(false);
  const copyBrief = () => {
    void navigator.clipboard.writeText(buildBriefMarkdown()).then(() => {
      setShowBriefToast(true);
      setTimeout(() => setShowBriefToast(false), 2500);
    });
  };

  const downloadBrief = () => {
    const blob = new Blob([buildBriefMarkdown()], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(state.agentName?.trim() || "agent").replace(/\s+/g, "-").toLowerCase()}-tech-brief.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const items: ValidationItem[] = [];
  if (!state.businessGoal?.trim())    items.push({ key: "businessGoal", message: "Describe the business goal of this agent.", step: "description" });
  if (!state.agentName?.trim())       items.push({ key: "agentName",    message: "Give the agent a name.", step: "description" });
  if (users.length === 0)             items.push({ key: "users",        message: "Assign an owner.", step: "description" });
  if (!instructions.systemPrompt?.trim()) items.push({ key: "systemPrompt", message: "Add a system prompt.", step: "instructions" });
  if (!(Array.isArray(guardrails.policies) ? guardrails.policies : []).length)   items.push({ key: "policies",     message: "Apply at least one policy.", step: "guardrails" });

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Review &amp; Handoff</h2>
        <p className="simple-step__subtitle">
          Review your agent and capture technical requirements for IT.
        </p>
      </header>

      <div className="simple-review__readiness">
        <p className="simple-review__heading">READINESS</p>
        {items.length === 0 ? (
          <p className="simple-review__all-good">All checks passed. Your agent is ready to publish.</p>
        ) : (
          <ul className="simple-review__items">
            {items.map((item) => (
              <li key={item.key} className="simple-review__item">
                <LuTriangleAlert size={16} className="simple-review__item-icon" />
                <div className="simple-review__item-body">
                  <span className="simple-review__item-msg">{item.message}</span>
                  <button
                    type="button"
                    className="simple-review__item-fix"
                    onClick={() => onFix(item.step)}
                  >
                    Click to fix
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* What this agent does */}
      <div className="simple-review__card">
        <div className="simple-review__card-header">
          <span className="simple-review__card-title">What this agent does</span>
          <button type="button" className="simple-review__card-edit" onClick={() => onFix("description")}>Edit</button>
        </div>
        {([
          { label: "Name",            value: state.agentName?.trim() || null },
          { label: "Description",     value: state.agentDescription?.trim() || null },
          { label: "Business goal",   value: state.businessGoal?.trim() || null },
          { label: "Target audience", value: users.map(u => u.name).join(", ") || null },
          { label: "Success metrics", value: metrics.length > 0 ? metrics.join(", ") : null },
          { label: "Users",           value: users.length > 0 ? users.map(u => u.name).join(", ") : null },
          { label: "Pattern",         value: PATTERN_LABELS[agentPattern] ?? agentPattern },
        ] as { label: string; value: string | null }[]).map(({ label, value }) => (
          <div key={label} className="simple-review__card-row">
            <span className="simple-review__card-label">{label}</span>
            <span className={`simple-review__card-value${value ? " simple-review__card-value--filled" : ""}`}>
              {value ?? "—"}
            </span>
          </div>
        ))}
      </div>

      {/* How it will behave */}
      <div className="simple-review__card">
        <div className="simple-review__card-header">
          <span className="simple-review__card-title">How it will behave</span>
          <button type="button" className="simple-review__card-edit" onClick={() => onFix("instructions")}>Edit</button>
        </div>
        {([
          { label: "Tone",                value: TONE_LABELS[instructions.tone] ?? instructions.tone },
          { label: "Style",               value: STYLE_LABELS[instructions.style] ?? instructions.style },
          { label: "In-prompt guardrails", value: instructions.guardrails?.trim() || null },
        ] as { label: string; value: string | null }[]).map(({ label, value }) => {
          const lines = value ? value.split("\n").map(l => l.trim()).filter(Boolean) : [];
          const isMultiLine = lines.length > 1;
          return (
            <div key={label} className="simple-review__card-row">
              <span className="simple-review__card-label">{label}</span>
              {isMultiLine ? (
                <ul className="simple-review__card-bullets">
                  {lines.map((line, i) => (
                    <li key={i} className="simple-review__card-bullet">{line}</li>
                  ))}
                </ul>
              ) : (
                <span className={`simple-review__card-value${value ? " simple-review__card-value--filled" : ""}`}>
                  {value ?? "—"}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Where it gets information */}
      <div className="simple-review__card">
        <div className="simple-review__card-header">
          <span className="simple-review__card-title">Where it gets information</span>
          <button type="button" className="simple-review__card-edit" onClick={() => onFix("knowledge")}>Edit</button>
        </div>
        {knowledgeFiles.length === 0 ? (
          <p className="simple-review__card-empty">No files uploaded yet.</p>
        ) : (
          <ul className="simple-review__card-bullets">
            {knowledgeFiles.map((f) => (
              <li key={f.id} className="simple-review__card-bullet simple-review__card-bullet--file">{f.file.name}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Guardrails & approvals */}
      <div className="simple-review__card">
        <div className="simple-review__card-header">
          <span className="simple-review__card-title">Guardrails &amp; approvals</span>
          <button type="button" className="simple-review__card-edit" onClick={() => onFix("guardrails")}>Edit</button>
        </div>
        {([
          { label: "Guardrails",        value: guardrails.guardrailsText?.trim() || null },
          { label: "Policies",          value: policyLabel !== "—" ? policyLabel : null },
          { label: "Escalation contact", value: guardrails.escalationContact?.trim() || null },
          { label: "Approval rules",    value: guardrails.condition?.trim() ? `${guardrails.condition} → ${guardrails.reviewer || "—"}` : null },
          { label: "Allowed roles",     value: users.length > 0 ? [...new Set(users.map(u => u.role.toLowerCase()))].join(", ") : null, accent: true },
        ] as { label: string; value: string | null; accent?: boolean }[]).map(({ label, value, accent }) => (
          <div key={label} className="simple-review__card-row">
            <span className="simple-review__card-label">{label}</span>
            <span className={`simple-review__card-value${value ? (accent ? " simple-review__card-value--accent" : " simple-review__card-value--filled") : ""}`}>
              {value ?? "—"}
            </span>
          </div>
        ))}
      </div>

      {/* Technical requirements for IT */}
      <div className="simple-review__tech">
        <div className="simple-review__tech-header">
          <span className="simple-review__tech-title">Technical requirements for IT</span>
          <p className="simple-review__tech-subtitle">
            Capture what engineering needs to know.
            None of this is required to save the agent — it&apos;s a brief you can share with your tech team.
          </p>
        </div>

        <div className="simple-step__field">
          <label className="simple-step__label">Systems &amp; data sources to connect</label>
          <textarea className="simple-step__textarea" rows={3}
            placeholder="e.g. ServiceNow, Salesforce, internal data warehouse"
            value={tech.systems} onChange={(e) => setTechField({ systems: e.target.value })} />
        </div>
        <div className="simple-step__field">
          <label className="simple-step__label">Expected user volume / peak load</label>
          <input type="text" className="simple-step__input"
            placeholder="e.g. 500 users · ~3,000 requests/day · peak 150/hr"
            value={tech.userVolume} onChange={(e) => setTechField({ userVolume: e.target.value })} />
        </div>
        <div className="simple-step__field">
          <label className="simple-step__label">Response-time expectation</label>
          <input type="text" className="simple-step__input"
            placeholder="e.g. under 5 seconds for typical queries"
            value={tech.responseTime} onChange={(e) => setTechField({ responseTime: e.target.value })} />
        </div>
        <div className="simple-step__field">
          <label className="simple-step__label">Security / compliance notes</label>
          <textarea className="simple-step__textarea" rows={3}
            placeholder="e.g. handles PII; must stay in EU region; SOC 2 logging"
            value={tech.securityNotes} onChange={(e) => setTechField({ securityNotes: e.target.value })} />
        </div>
        <div className="simple-step__field">
          <label className="simple-step__label">Integration points &amp; APIs needed</label>
          <textarea className="simple-step__textarea" rows={3}
            placeholder="e.g. Slack notifications, Outlook calendar, internal ticketing API"
            value={tech.integrationPoints} onChange={(e) => setTechField({ integrationPoints: e.target.value })} />
        </div>
        <div className="simple-step__field">
          <label className="simple-step__label">Go-live target date</label>
          <input type="text" className="simple-step__input" placeholder="e.g. 15 Sep 2026"
            value={tech.goLiveDate} onChange={(e) => setTechField({ goLiveDate: e.target.value })} />
        </div>
        <div className="simple-step__field">
          <label className="simple-step__label">Additional notes for the engineering team</label>
          <textarea className="simple-step__textarea" rows={3}
            placeholder="Anything else IT should know"
            value={tech.additionalNotes} onChange={(e) => setTechField({ additionalNotes: e.target.value })} />
        </div>
      </div>

      <div className="simple-review__tech-actions">
        <button type="button" className="simple-review__tech-btn simple-review__tech-btn--outline" onClick={copyBrief}>
          <LuCopy size={14} /> Copy brief
        </button>
        <button type="button" className="simple-review__tech-btn simple-review__tech-btn--primary" onClick={downloadBrief}>
          <LuDownload size={14} /> Download brief
        </button>
      </div>

      {showBriefToast && (
        <div className="simple-review__toast">
          <span className="simple-review__toast-icon"><LuCheck size={13} /></span>
          Brief copied
        </div>
      )}
    </div>
  );
};
