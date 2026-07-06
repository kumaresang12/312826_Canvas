import React, { useState, useEffect } from "react";
import { LuCheck, LuPlus, LuChevronDown, LuCopy } from "react-icons/lu";
import { AGENT_ICONS } from "../types";
import type { AgentCreationState } from "../wizard-types";
import type { SimpleUser } from "../wizard-types";

export const DescriptionStep: React.FC<{
  state: AgentCreationState;
  onStateChange: React.Dispatch<React.SetStateAction<AgentCreationState>>;
  users: SimpleUser[];
  onUsersChange: (u: SimpleUser[]) => void;
  mode?: string;
  metrics: string[];
  onMetricsChange: (m: string[]) => void;
  agentPattern: string;
  onAgentPatternChange: (p: string) => void;
}> = ({ state, onStateChange, users, onUsersChange, metrics, onMetricsChange, agentPattern, onAgentPatternChange }) => {
  const [newUserName, setNewUserName] = useState("");
  const [newUserRole, setNewUserRole] = useState<SimpleUser["role"]>("Viewer");
  const [newMetric, setNewMetric] = useState("");
  const [domain, setDomain] = useState(() => state.domain?.[0] ?? "ams");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!state.domain?.length) {
      onStateChange((prev) => ({ ...prev, domain: [domain] }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyIdentifier = (id: string) => {
    void navigator.clipboard.writeText(id).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const today = new Date();
  const dateStr = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(today.getDate()).padStart(2, "0")}`;
  const agentName = state.agentName?.trim();
  const identifier = agentName
    ? `REI-${domain.toUpperCase()}-${agentName}-${dateStr}`
    : null;

  const update = (patch: Partial<AgentCreationState>) =>
    onStateChange((prev) => ({ ...prev, ...patch }));

  const addUser = () => {
    if (!newUserName.trim()) return;
    onUsersChange([
      ...users,
      { id: `u-${Date.now()}`, name: newUserName.trim(), role: newUserRole },
    ]);
    setNewUserName("");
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
        <div className={`simple-step__identifier${identifier ? " simple-step__identifier--filled" : ""}`}>
          <span className="simple-step__identifier-hash">#</span>
          {identifier
            ? <span className="simple-step__identifier-value">{identifier}</span>
            : <span className="simple-step__identifier-hint">Identifier will appear once Name and Domain are set.</span>
          }
          {identifier && (
            <button
              type="button"
              className="simple-step__identifier-copy"
              onClick={() => copyIdentifier(identifier)}
              title="Copy identifier"
            >
              {copied ? <LuCheck size={13} /> : <LuCopy size={13} />}
            </button>
          )}
        </div>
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

      {/* Users */}
      <div className="simple-step__field">
        <label className="simple-step__label">
          Users <span className="simple-step__required">*</span>
        </label>
        <div className="simple-step__users-row">
          <input
            type="text"
            className="simple-step__input simple-step__input--grow"
            placeholder="e.g. Maya Chen"
            value={newUserName}
            onChange={(e) => setNewUserName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addUser(); }}
          />
          <div className="simple-step__select-wrap">
            <select
              className="simple-step__select"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as SimpleUser["role"])}
            >
              <option value="Viewer">Viewer</option>
              <option value="Editor">Editor</option>
              <option value="Admin">Admin</option>
            </select>
            <LuChevronDown size={14} className="simple-step__select-icon" />
          </div>
        </div>
        {users.length > 0 && (
          <ul className="simple-step__user-list">
            {users.map((u) => (
              <li key={u.id} className="simple-step__user-chip">
                <span>{u.name}</span>
                <span className="simple-step__user-role">{u.role}</span>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="simple-step__add-user" onClick={addUser}>
          <LuPlus size={13} /> Add user
        </button>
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

      {/* Success metrics */}
      <div className="simple-step__field">
        <label className="simple-step__label">Success metrics</label>
        <div className="simple-step__users-row">
          <input
            type="text"
            className="simple-step__input simple-step__input--grow"
            placeholder="e.g. -40% time-to-resolution; CSAT ≥ 4.5"
            value={newMetric}
            onChange={(e) => setNewMetric(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newMetric.trim()) {
                onMetricsChange([...metrics, newMetric.trim()]);
                setNewMetric("");
              }
            }}
          />
        </div>
        {metrics.length > 0 && (
          <ul className="simple-step__user-list">
            {metrics.map((m, i) => (
              <li key={i} className="simple-step__user-chip">
                <span>{m}</span>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="simple-step__add-user"
          onClick={() => {
            if (newMetric.trim()) {
              onMetricsChange([...metrics, newMetric.trim()]);
              setNewMetric("");
            }
          }}
        >
          <LuPlus size={13} /> Add metric
        </button>
      </div>

      {/* Agent pattern */}
      <div className="simple-step__field">
        <label className="simple-step__label">Agent pattern</label>
        <div className="simple-step__select-wrap simple-step__select-wrap--full">
          <select
            className="simple-step__select simple-step__select--full"
            value={agentPattern}
            onChange={(e) => onAgentPatternChange(e.target.value)}
          >
            <option value="assistant">Assistant — Conversational Q&amp;A on any topic.</option>
            <option value="analyst">Analyst — Structured data analysis and reporting.</option>
            <option value="orchestrator">Orchestrator — Multi-step task automation.</option>
            <option value="reviewer">Reviewer — Document review and approval workflows.</option>
          </select>
          <LuChevronDown size={14} className="simple-step__select-icon" />
        </div>
      </div>
    </div>
  );
};
