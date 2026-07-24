import React, { useState } from "react";
import { AGENT_ICONS } from "./types";
import type { AgentCreationState, AgentProtocol } from "./types";

type AgentUser = { name: string; user_id: string; permission: string };

const PERMISSION_OPTIONS: { value: string; label: string }[] = [
  { value: "viewer", label: "Viewer" },
  { value: "editor", label: "Editor" },
  { value: "admin",  label: "Admin"  },
];
import infoCircleIcon from "@/icons/info-circle.svg";

interface CreateAgentIdentityProps {
  state: AgentCreationState;
  onStateChange: (state: AgentCreationState) => void;
}

const CreateAgentIdentity: React.FC<CreateAgentIdentityProps> = ({
  state,
  onStateChange,
}) => {
  const [selectedIcon, setSelectedIcon] = useState(
    state.agentIcon || AGENT_ICONS[0],
  );

  const [userNameInput, setUserNameInput] = useState("");
  const [userPermInput, setUserPermInput] = useState("viewer");
  const [metricInput, setMetricInput] = useState("");

  const handleAddMetric = () => {
    const trimmed = metricInput.trim();
    if (!trimmed) return;
    const existing = state.successMetrics ?? [];
    if (existing.includes(trimmed)) return;
    onStateChange({ ...state, successMetrics: [...existing, trimmed] });
    setMetricInput("");
  };

  const handleRemoveMetric = (m: string) => {
    onStateChange({ ...state, successMetrics: (state.successMetrics ?? []).filter((s) => s !== m) });
  };

  const handleAddUser = () => {
    const trimmed = userNameInput.trim();
    if (!trimmed) return;
    const existing = state.agentUsers ?? [];
    if (existing.some((u) => u.name.toLowerCase() === trimmed.toLowerCase())) return;
    onStateChange({ ...state, agentUsers: [...existing, { name: trimmed, user_id: trimmed, permission: userPermInput }] });
    setUserNameInput("");
    setUserPermInput("viewer");
  };

  const handleRemoveUser = (name: string) => {
    onStateChange({ ...state, agentUsers: (state.agentUsers ?? []).filter((u) => u.name !== name) });
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onStateChange({
      ...state,
      agentName: e.target.value,
    });
  };

  const handleDescriptionChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
  ) => {
    onStateChange({
      ...state,
      agentDescription: e.target.value,
    });
  };

  const handleIconSelect = (icon: string) => {
    setSelectedIcon(icon);
    onStateChange({
      ...state,
      agentIcon: icon,
    });
  };

  const handleProtocolSelect = (protocol: AgentProtocol) => {
    onStateChange({ ...state, protocol });
  };

  const PROTOCOL_OPTIONS: { value: AgentProtocol; label: string; description: string }[] = [
    { value: "http", label: "HTTP", description: "REST-based invocation" },
    { value: "a2a", label: "A2A", description: "Agent-to-Agent" },
  ];

  return (
    <div className="agent-creation-identity">
      <div className="agent-creation-identity__header">
        <h2 className="agent-creation-identity__title">
          Create Your Agent Identity
        </h2>
        <p className="agent-creation-identity__subtitle">
          Start with the basics - what to call this agent and how to identify it
          across your workspace
        </p>
      </div>

      <form className="agent-creation-identity__form">
        {/* Agent Name */}
        <div className="agent-creation-identity__field">
          <label
            htmlFor="agent-name"
            className="agent-creation-identity__label"
          >
            Agent Name{" "}
            <span className="agent-creation-identity__required">*</span>
          </label>
          <input
            id="agent-name"
            type="text"
            className="agent-creation-identity__input"
            placeholder="E.g., Research Assistant, Data Analyst..."
            value={state.agentName}
            onChange={handleNameChange}
          />
        </div>

        {/* Agent Description */}
        <div className="agent-creation-identity__field">
          <div className="agent-creation-identity__label-row">
            <label
              htmlFor="agent-description"
              className="agent-creation-identity__label"
            >
              Agent Description{" "}
              <span className="agent-creation-identity__required">*</span>
            </label>
            <div className="group relative">
              <button
                type="button"
                className="agent-creation-identity__info-button"
                aria-label="Agent description help"
              >
                <img src={infoCircleIcon} alt="" aria-hidden="true" />
              </button>
              <div className="absolute left-full top-0 ml-2 hidden group-hover:block w-48 h-14 bg-white dark:bg-[#1E293B] rounded shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] border border-zinc-500 dark:border-[#334155] z-10">
                <div className="w-46 justify-start text-zinc-500 dark:text-[#94A3B8] text-xs font-normal font-['Graphik'] leading-4 pl-2 pt-2 pr-2">
                  This helps users understand your agent's purpose
                </div>
              </div>
            </div>
          </div>
          <textarea
            id="agent-description"
            className="agent-creation-identity__textarea"
            placeholder="Describe what your agent does..."
            value={state.agentDescription}
            onChange={handleDescriptionChange}
            rows={6}
          />
          {/* <p className="agent-creation-identity__help-text">
            This helps users understand your agent's purpose
          </p> */}
        </div>

        {/* Agent Icon Selection */}
        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">
            Select Agent Icon
          </label>
          <div className="agent-creation-identity__icons">
            {AGENT_ICONS.map((icon, index) => {
              const iconName = icon.split("/").pop()?.replace(".svg", "") ?? `icon-${index + 1}`;
              return (
                <button
                  key={icon}
                  type="button"
                  className={`agent-creation-identity__icon-btn ${
                    selectedIcon === icon
                      ? "agent-creation-identity__icon-btn--selected"
                      : ""
                  }`}
                  onClick={() => handleIconSelect(icon)}
                  aria-pressed={selectedIcon === icon}
                  aria-label={`Select ${iconName} icon`}
                >
                  <img src={icon} alt="" aria-hidden="true" className="agent-creation-identity__icon-img" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Environment */}
        <div className="agent-creation-identity__field">
          <label htmlFor="agent-environment" className="agent-creation-identity__label">Environment</label>
          <select
            id="agent-environment"
            className="agent-creation-identity__select agent-creation-identity__select--full"
            value={state.environment ?? ""}
            onChange={(e) => onStateChange({ ...state, environment: e.target.value || undefined })}
          >
            <option value="">Select environment…</option>
            <option value="Development">Development</option>
            <option value="Staging">Staging</option>
            <option value="Production">Production</option>
          </select>
        </div>

        {/* Target Audience */}
        <div className="agent-creation-identity__field">
          <label htmlFor="agent-target-audience" className="agent-creation-identity__label">Target Audience</label>
          <input
            id="agent-target-audience"
            type="text"
            className="agent-creation-identity__input"
            placeholder="E.g., External customers, Internal employees…"
            value={state.targetAudience ?? ""}
            onChange={(e) => onStateChange({ ...state, targetAudience: e.target.value || undefined })}
          />
        </div>

        {/* Success Metrics */}
        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">Success Metrics</label>
          <div className="agent-creation-identity__users-row">
            <input
              type="text"
              className="agent-creation-identity__input agent-creation-identity__users-name"
              placeholder="E.g., Ticket deflection rate > 40%"
              value={metricInput}
              onChange={(e) => setMetricInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddMetric(); } }}
            />
            <button
              type="button"
              className="agent-creation-identity__add-btn"
              onClick={handleAddMetric}
              disabled={!metricInput.trim()}
            >
              Add
            </button>
          </div>
          {(state.successMetrics ?? []).length > 0 && (
            <ul className="agent-creation-identity__users-list">
              {(state.successMetrics ?? []).map((m) => (
                <li key={m} className="agent-creation-identity__user-item">
                  <span className="agent-creation-identity__user-name">{m}</span>
                  <button
                    type="button"
                    className="agent-creation-identity__user-remove"
                    onClick={() => handleRemoveMetric(m)}
                    aria-label={`Remove metric: ${m}`}
                  >
                    &times;
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Protocol Selection */}
        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">
            Protocol
          </label>
          <div className="agent-creation-identity__protocol-options">
            {PROTOCOL_OPTIONS.map(({ value, label, description }) => (
              <button
                key={value}
                type="button"
                className={`agent-creation-identity__protocol-btn${
                  state.protocol === value
                    ? " agent-creation-identity__protocol-btn--selected"
                    : ""
                }`}
                onClick={() => handleProtocolSelect(value)}
                aria-pressed={state.protocol === value}
              >
                <span className="agent-creation-identity__protocol-label">{label}</span>
                <span className="agent-creation-identity__protocol-desc">{description}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Authorized Users */}
        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">Authorized Users</label>
          <div className="agent-creation-identity__users-row">
            <input
              type="text"
              className="agent-creation-identity__input agent-creation-identity__users-name"
              placeholder="User name"
              value={userNameInput}
              onChange={(e) => setUserNameInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddUser(); } }}
            />
            <select
              className="agent-creation-identity__select"
              value={userPermInput}
              onChange={(e) => setUserPermInput(e.target.value)}
            >
              {PERMISSION_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <button
              type="button"
              className="agent-creation-identity__add-btn"
              onClick={handleAddUser}
              disabled={!userNameInput.trim()}
            >
              Add
            </button>
          </div>
          {(state.agentUsers ?? []).length > 0 && (
            <ul className="agent-creation-identity__users-list">
              {(state.agentUsers ?? []).map((u) => (
                <li key={u.name} className="agent-creation-identity__user-item">
                  <span className="agent-creation-identity__user-name">{u.name}</span>
                  <span className="agent-creation-identity__user-tag">{u.permission}</span>
                  <button
                    type="button"
                    className="agent-creation-identity__user-remove"
                    onClick={() => handleRemoveUser(u.name)}
                    aria-label={`Remove ${u.name}`}
                  >
                    &times;
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>
    </div>
  );
};

export default CreateAgentIdentity;
