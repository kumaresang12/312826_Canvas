import React, { useState } from "react";
import { AGENT_ICONS } from "./types";
import type { AgentCreationState } from "./types";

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

        {/* Agent Icon Selection */}
        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">
            Select Agent Icon
          </label>
          <div className="agent-creation-identity__icons">
            {AGENT_ICONS.map((icon) => (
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
              >
                <span className="agent-creation-identity__icon">{icon}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Agent Description */}
        <div className="agent-creation-identity__field">
          <label
            htmlFor="agent-description"
            className="agent-creation-identity__label"
          >
            Agent Description
          </label>
          <textarea
            id="agent-description"
            className="agent-creation-identity__textarea"
            placeholder="Describe what your agent does..."
            value={state.agentDescription}
            onChange={handleDescriptionChange}
            rows={6}
          />
          <p className="agent-creation-identity__help-text">
            This helps users understand your agent's purpose
          </p>
        </div>
      </form>
    </div>
  );
};

export default CreateAgentIdentity;
