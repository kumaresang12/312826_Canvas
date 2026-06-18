import React from "react";
import { useTranslation } from "react-i18next";
import { LuCheck } from "react-icons/lu";
import type { AgentCreationStep } from "./types";
import { AGENT_CREATION_STEPS } from "./types";

interface CreateAgentSidebarProps {
  currentStep: AgentCreationStep;
  completedSteps: Set<AgentCreationStep>;
  onStepClick: (step: AgentCreationStep) => void;
  isEditing?: boolean;
}

const STEP_ORDER: AgentCreationStep[] = [
  "identity",
  "instructions",
  "intelligence",
  "knowledge",
  // "catalog",
  // "roi",
  "preview",
  "publish",
];

const CreateAgentSidebar: React.FC<CreateAgentSidebarProps> = ({
  currentStep,
  completedSteps,
  onStepClick,
  isEditing = false,
}) => {
  const { t } = useTranslation("agentCreation");
  const totalSteps = STEP_ORDER.length;
  const completedCount = completedSteps.size;
  const progressPercent = Math.round((completedCount / totalSteps) * 100);

  return (
    <aside className="agent-creation-sidebar">
      <div className="agent-creation-sidebar__header">
        <h3 className="agent-creation-sidebar__title">
          {isEditing ? t("sidebar?.updateAgent") : t("sidebar?.createAgent")}
        </h3>
        <div className="agent-creation-sidebar__progress-bar-track">
          <div
            className="agent-creation-sidebar__progress-bar-fill"
            style={{ width: `${progressPercent}%` }}
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          />
        </div>
        <span className="agent-creation-sidebar__progress">
          {t("sidebar?.progressCompleted", { percent: progressPercent })}
        </span>
      </div>
      <div className="agent-creation-sidebar__divider" aria-hidden="true" />

      <nav
        className="agent-creation-sidebar__steps"
        role="navigation"
        aria-label={t("sidebar?.stepsNavAria")}
      >
        {STEP_ORDER.map((step) => {
          const stepInfo = AGENT_CREATION_STEPS[step];
          const isCompleted = completedSteps.has(step);
          const isCurrent = currentStep === step;

          return (
            <button
              key={step}
              type="button"
              className={`agent-creation-sidebar__step ${
                isCurrent ? "agent-creation-sidebar__step--active" : ""
              } ${isCompleted ? "agent-creation-sidebar__step--completed" : ""}`}
              onClick={() => onStepClick(step)}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span
                className="agent-creation-sidebar__step-radio"
                aria-hidden="true"
              >
                {isCompleted ? (
                  <LuCheck size={10} strokeWidth={3} />
                ) : isCurrent ? (
                  <span className="agent-creation-sidebar__step-radio-dot" />
                ) : null}
              </span>
              <span className="agent-creation-sidebar__step-label">
                {t(stepInfo.labelKey)}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};

export default CreateAgentSidebar;
