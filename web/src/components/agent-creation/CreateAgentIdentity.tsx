import React, { useState } from "react";
import {
  AGENT_ICONS,
  AGENT_TYPE_OPTIONS,
  DEFAULT_AGENT_TYPE,
  PERMISSION_LABELS,
  allowedPermissionsFor,
} from "./types";
import type { AgentCreationState, AgentProtocol } from "./types";
import infoCircleIcon from "../../icons/info-circle.svg";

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

  const handleAgentTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const agentType = e.target.value;
    // Prune any selected permissions that are out of scope for the new type
    // (client-side enforcement; the backend re-validates and returns 422).
    const allowed = allowedPermissionsFor(agentType);
    const permissions = (state.permissions ?? []).filter((p) => allowed.includes(p));
    onStateChange({ ...state, agentType, permissions });
  };

  const togglePermission = (permission: string) => {
    const current = new Set(state.permissions ?? []);
    if (current.has(permission)) current.delete(permission);
    else current.add(permission);
    onStateChange({ ...state, permissions: Array.from(current) });
  };

  const selectedAgentType = state.agentType ?? DEFAULT_AGENT_TYPE;
  const allowedPermissions = allowedPermissionsFor(selectedAgentType);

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

        {/* Identity & Access */}
        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">Identity &amp; Access</label>
          <p className="agent-creation-identity__help-text">
            Define who owns this agent and what it is permitted to do. Permissions
            are scoped to the selected agent type.
          </p>
        </div>

        {/* Agent Type */}
        <div className="agent-creation-identity__field">
          <label htmlFor="agent-type" className="agent-creation-identity__label">
            Agent Type
          </label>
          <select
            id="agent-type"
            className="agent-creation-identity__input"
            value={selectedAgentType}
            onChange={handleAgentTypeChange}
          >
            {AGENT_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </option>
            ))}
          </select>
        </div>

        {/* Owner & Team */}
        <div className="agent-creation-identity__field">
          <label htmlFor="agent-owner" className="agent-creation-identity__label">
            Owner
          </label>
          <input
            id="agent-owner"
            type="text"
            className="agent-creation-identity__input"
            placeholder="Defaults to you"
            value={state.owner ?? ""}
            onChange={(e) => onStateChange({ ...state, owner: e.target.value })}
          />
        </div>

        <div className="agent-creation-identity__field">
          <label htmlFor="agent-team" className="agent-creation-identity__label">
            Team
          </label>
          <input
            id="agent-team"
            type="text"
            className="agent-creation-identity__input"
            placeholder="E.g., Platform, Research..."
            value={state.team ?? ""}
            onChange={(e) => onStateChange({ ...state, team: e.target.value })}
          />
        </div>

        {/* Expiry / TTL */}
        <div className="agent-creation-identity__field">
          <label htmlFor="agent-expiry" className="agent-creation-identity__label">
            Expires On
          </label>
          <input
            id="agent-expiry"
            type="date"
            className="agent-creation-identity__input"
            value={state.expiresAt ? state.expiresAt.slice(0, 10) : ""}
            onChange={(e) =>
              onStateChange({ ...state, expiresAt: e.target.value || undefined })
            }
          />
          <p className="agent-creation-identity__help-text">
            Optional. Leave blank for no expiry.
          </p>
        </div>

        {/* Permissions */}
        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">Permissions</label>
          <div className="flex flex-col gap-2 mt-1">
            {allowedPermissions.map((permission) => {
              const checked = (state.permissions ?? []).includes(permission);
              return (
                <label
                  key={permission}
                  className="flex items-center gap-2 text-sm text-text-primary cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePermission(permission)}
                  />
                  <span>{PERMISSION_LABELS[permission] ?? permission}</span>
                  <span className="text-xs text-text-secondary font-mono">
                    {permission}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </form>
    </div>
  );
};

export default CreateAgentIdentity;
