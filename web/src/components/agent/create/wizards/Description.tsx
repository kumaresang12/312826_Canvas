import React, { useState, useEffect } from "react";
import { LuPlus, LuChevronDown, LuX } from "react-icons/lu";
import { AGENT_ICONS } from "../types";
import type { AgentCreationState } from "../wizard-types";
import type { TeamMember } from "../../../TeamMembersManager";
import ProjectTeamMembers from "../../../project-configuration/ProjectTeamMembers";

export const DescriptionStep: React.FC<{
  state: AgentCreationState;
  onStateChange: React.Dispatch<React.SetStateAction<AgentCreationState>>;
  users: TeamMember[];
  onUsersChange: (u: TeamMember[]) => void;
  mode?: string;
  metrics: string[];
  onMetricsChange: (m: string[]) => void;
  agentPattern: string;
  onAgentPatternChange: (p: string) => void;
}> = ({ state, onStateChange, users, onUsersChange, metrics, onMetricsChange, agentPattern, onAgentPatternChange }) => {
  const [domain, setDomain] = useState(() => state.domain?.[0] ?? "ams");

  useEffect(() => {
    if (!state.domain?.length) {
      onStateChange((prev) => ({ ...prev, domain: [domain] }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only Assistant pattern is enabled for now
  useEffect(() => {
    if (agentPattern !== "assistant") {
      onAgentPatternChange("assistant");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patch: Partial<AgentCreationState>) =>
    onStateChange((prev) => ({ ...prev, ...patch }));

  // Always show at least one metric input row (Figma)
  const metricRows = metrics.length > 0 ? metrics : [""];

  const updateMetricAt = (index: number, value: string) => {
    const next = [...metricRows];
    next[index] = value;
    onMetricsChange(next);
  };

  const addMetricRow = () => {
    onMetricsChange([...metricRows, ""]);
  };

  const removeMetricAt = (index: number) => {
    const next = metricRows.filter((_, i) => i !== index);
    onMetricsChange(next.length > 0 ? next : [""]);
  };

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Description</h2>
        <p className="simple-step__subtitle">What this agent is and who it&apos;s for.</p>
      </header>

      {/* Agent name */}
      <div className="simple-step__field">
        <label className="simple-step__label">
          Agent name <span className="simple-step__required">*</span>
        </label>
        <input
          type="text"
          className="simple-step__input"
          placeholder="e.g. Tier-1 Support Copilot"
          value={state.agentName}
          onChange={(e) => update({ agentName: e.target.value })}
        />
      </div>

      {/* Domain */}
      <div className="simple-step__field">
        <label className="simple-step__label">
          Domain <span className="simple-step__required">*</span>
        </label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full simple-step__select--accent"
            value={domain}
            onChange={(e) => { setDomain(e.target.value); update({ domain: [e.target.value] }); }}
          >
            <option value="ams">AMS</option>
            <option value="finance">Finance</option>
            <option value="hr">HR</option>
            <option value="it">IT</option>
            <option value="legal">Legal</option>
            <option value="marketing">Marketing</option>
            <option value="operations">Operations</option>
            <option value="sales">Sales</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>

      {/* Description */}
      <div className="simple-step__field">
        <label className="simple-step__label">Description</label>
        <textarea
          className="simple-step__textarea"
          placeholder="What this agent does, in one or two sentences."
          rows={3}
          value={state.agentDescription ?? ""}
          onChange={(e) => update({ agentDescription: e.target.value })}
        />
      </div>

      {/* Icon */}
      <div className="simple-step__field">
        <label className="simple-step__label">Icon</label>
        <div className="simple-step__icons">
          {AGENT_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              className={`simple-step__icon-btn${state.agentIcon === icon ? " simple-step__icon-btn--active" : ""}`}
              onClick={() => update({ agentIcon: icon })}
            >
              <img src={icon} alt="" className="simple-step__icon-img" />
            </button>
          ))}
        </div>
      </div>

      {/* Users — ProjectTeamMembers (GET /v1/users + GET /v1/projects/roles) */}
      <div className="simple-step__field simple-step__field--team-members">
        <label className="simple-step__label" htmlFor="agent-studio-users-search">
          Users <span className="simple-step__required">*</span>
        </label>
        <ProjectTeamMembers
          teamMembers={users}
          onTeamMembersChange={onUsersChange}
          hideHeaders
        />
      </div>

      <hr className="simple-step__divider" />

      {/* Business goal */}
      <div className="simple-step__field">
        <label className="simple-step__label">
          Business goal <span className="simple-step__required">*</span>
        </label>
        <textarea
          className="simple-step__textarea"
          placeholder="e.g. Cut customer-support response time by 40% on tier-1 tickets"
          rows={3}
          value={state.businessGoal ?? ""}
          onChange={(e) => update({ businessGoal: e.target.value })}
        />
      </div>

      {/* Target audience */}
      <div className="simple-step__field">
        <label className="simple-step__label">Target audience</label>
        <input
          type="text"
          className="simple-step__input"
          placeholder="Who will use this agent?"
          value={state.targetAudience ?? ""}
          onChange={(e) => update({ targetAudience: e.target.value || undefined })}
        />
      </div>

      {/* Success metrics — multi-row inputs; values saved as string[] */}
      <div className="simple-step__field">
        <label className="simple-step__label">Success metrics</label>
        <div className="simple-step__metrics">
          {metricRows.map((metric, index) => (
            <div key={index} className="simple-step__metric-row">
              <input
                type="text"
                className="simple-step__input"
                placeholder="e.g. -40% time-to-resolution; CSAT ≥ 4.5"
                value={metric}
                onChange={(e) => updateMetricAt(index, e.target.value)}
              />
              <button
                type="button"
                className="simple-step__metric-remove"
                onClick={() => removeMetricAt(index)}
                aria-label={`Remove metric ${index + 1}`}
              >
                <LuX size={16} strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="simple-step__add-user" onClick={addMetricRow}>
          <LuPlus size={13} /> Add metric
        </button>
      </div>

      {/* Agent pattern — only Assistant enabled for now */}
      <div className="simple-step__field">
        <label className="simple-step__label">Agent pattern</label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full"
            value={agentPattern}
            onChange={(e) => onAgentPatternChange(e.target.value)}
          >
            <option value="assistant">Assistant — Conversational Q&amp;A on any topic.</option>
            <option value="workflow" disabled>Workflow Agent — Runs a fixed multi-step procedure on a schedule or trigger.</option>
            <option value="tool-using" disabled>Tool-using Agent — Calls APIs, functions or systems on demand to take actions.</option>
            <option value="rag" disabled>RAG Agent — Answers from your own documents with citations.</option>
            <option value="multi-agent" disabled>Multi-agent — Orchestrator with specialist sub-agents.</option>
            <option value="human-in-the-loop" disabled>Human-in-the-loop — Humans approve before any action is taken.</option>
            <option value="autonomous" disabled>Autonomous — Pursues goals on its own across many steps. (Advanced only)</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>
    </div>
  );
};
