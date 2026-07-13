import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AGENT_ICONS } from "./types";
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
  const { t } = useTranslation("agentCreation");
  const [selectedIcon, setSelectedIcon] = useState(
    state.agentIcon || AGENT_ICONS[0],
  );

  const protocolOptions = useMemo(
    () =>
      [
        {
          value: "http" as const,
          label: t("identity?.protocolHttp"),
          description: t("identity?.protocolHttpDescription"),
        },
        {
          value: "a2a" as const,
          label: t("identity?.protocolA2a"),
          description: t("identity?.protocolA2aDescription"),
        },
      ] satisfies Array<{
        value: AgentProtocol;
        label: string;
        description: string;
      }>,
    [t],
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

  return (
    <div className="agent-creation-identity">
      <div className="agent-creation-identity__header">
        <h2 className="agent-creation-identity__title">{t("identity?.title")}</h2>
        <p className="agent-creation-identity__subtitle">
          {t("identity?.subtitle")}
        </p>
      </div>

      <form className="agent-creation-identity__form">
        <div className="agent-creation-identity__field">
          <label
            htmlFor="agent-name"
            className="agent-creation-identity__label"
          >
            {t("identity?.agentName")}{" "}
            <span className="agent-creation-identity__required">
              {t("identity?.required")}
            </span>
          </label>
          <input
            id="agent-name"
            type="text"
            className="agent-creation-identity__input"
            placeholder={t("identity?.namePlaceholder")}
            value={state.agentName}
            onChange={handleNameChange}
          />
        </div>

        <div className="agent-creation-identity__field">
          <div className="agent-creation-identity__label-row">
            <label
              htmlFor="agent-description"
              className="agent-creation-identity__label"
            >
              {t("identity?.agentDescription")}{" "}
              <span className="agent-creation-identity__required">
                {t("identity?.required")}
              </span>
            </label>
            <div className="group relative">
              <button
                type="button"
                className="agent-creation-identity__info-button"
                aria-label={t("identity?.descriptionHelpAria")}
              >
                <img src={infoCircleIcon} alt="" aria-hidden="true" />
              </button>
              <div className="absolute left-full top-0 ml-2 hidden group-hover:block w-48 h-14 bg-white dark:bg-[#1E293B] rounded shadow-[0px_4px_10px_0px_rgba(0,0,0,0.09)] border border-zinc-500 dark:border-[#334155] z-10">
                <div className="w-46 justify-start text-zinc-500 dark:text-[#94A3B8] text-xs font-normal font-['Graphik'] leading-4 pl-2 pt-2 pr-2">
                  {t("identity?.descriptionHelp")}
                </div>
              </div>
            </div>
          </div>
          <textarea
            id="agent-description"
            className="agent-creation-identity__textarea"
            placeholder={t("identity?.descriptionPlaceholder")}
            value={state.agentDescription}
            onChange={handleDescriptionChange}
            rows={6}
          />
        </div>

        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">
            {t("identity?.selectIcon")}
          </label>
          <div className="agent-creation-identity__icons">
            {AGENT_ICONS.map((icon, index) => {
              const iconName =
                icon.split("/").pop()?.replace(".svg", "") ??
                `icon-${index + 1}`;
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
                  aria-label={t("identity?.selectIconAria", { iconName })}
                >
                  <img
                    src={icon}
                    alt=""
                    aria-hidden="true"
                    className="agent-creation-identity__icon-img"
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="agent-creation-identity__field">
          <label className="agent-creation-identity__label">
            {t("identity?.protocol")}
          </label>
          <div className="agent-creation-identity__protocol-options">
            {protocolOptions.map(({ value, label, description }) => (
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
                <span className="agent-creation-identity__protocol-label">
                  {label}
                </span>
                <span className="agent-creation-identity__protocol-desc">
                  {description}
                </span>
              </button>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
};

export default CreateAgentIdentity;
