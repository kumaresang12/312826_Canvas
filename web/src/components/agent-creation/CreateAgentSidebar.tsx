import React from "react";
import { LuCheck } from "react-icons/lu";
import type { AgentCreationStep } from "./types";
import { AGENT_CREATION_STEPS } from "./types";

interface CreateAgentSidebarProps {
  currentStep: AgentCreationStep;
  completedSteps: Set<AgentCreationStep>;
  onStepClick: (step: AgentCreationStep) => void;
}

const STEP_ORDER: AgentCreationStep[] = [
  "identity",
  "instructions",
  "intelligence",
  "knowledge",
  "preview",
  "publish",
];

const CreateAgentSidebar: React.FC<CreateAgentSidebarProps> = ({
  currentStep,
  completedSteps,
  onStepClick,
}) => {
  return (
    <aside className="agent-creation-sidebar">
      <div className="agent-creation-sidebar__header">
        <h3 className="agent-creation-sidebar__title">Create Agent</h3>
        <span className="agent-creation-sidebar__progress">0% completed</span>
      </div>

      <nav
        className="agent-creation-sidebar__steps"
        role="navigation"
        aria-label="Agent creation steps"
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
              disabled={!isCompleted && !isCurrent}
            >
              <span className="agent-creation-sidebar__step-icon">
                {isCompleted ? (
                  <LuCheck size={16} />
                ) : (
                  <span>{stepInfo.order + 1}</span>
                )}
              </span>
              <span className="agent-creation-sidebar__step-label">
                {stepInfo.label}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};

export default CreateAgentSidebar;
