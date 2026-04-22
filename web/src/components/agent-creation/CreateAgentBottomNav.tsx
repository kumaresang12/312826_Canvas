import React from "react";
import type { AgentCreationStep } from "./types";
import { AGENT_CREATION_STEPS } from "./types";

interface CreateAgentBottomNavProps {
  currentStep: AgentCreationStep;
  onPrevious: () => void;
  onNext: () => void;
  isLastStep: boolean;
  canProceed?: boolean;
}

const STEP_ORDER: AgentCreationStep[] = [
  "identity",
  "instructions",
  "intelligence",
  "knowledge",
  "preview",
  "publish",
];

const CreateAgentBottomNav: React.FC<CreateAgentBottomNavProps> = ({
  currentStep,
  onPrevious,
  onNext,
  isLastStep,
  canProceed = true,
}) => {
  const currentStepIndex = STEP_ORDER.indexOf(currentStep);
  const isFirstStep = currentStepIndex === 0;

  return (
    <div className="agent-creation-bottom-nav">
      <button
        type="button"
        className="agent-creation-bottom-nav__button agent-creation-bottom-nav__button--secondary"
        onClick={onPrevious}
        disabled={isFirstStep}
      >
        Previous
      </button>

      <button
        type="button"
        className="agent-creation-bottom-nav__button agent-creation-bottom-nav__button--primary"
        onClick={onNext}
        disabled={!canProceed}
      >
        {isLastStep ? "Publish" : "Next"}
      </button>
    </div>
  );
};

export default CreateAgentBottomNav;
