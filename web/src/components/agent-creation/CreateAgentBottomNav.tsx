import React from "react";
import type { AgentCreationStep } from "./types";

interface CreateAgentBottomNavProps {
  currentStep: AgentCreationStep;
  onPrevious: () => void;
  onNext: () => void;
  isLastStep: boolean;
  canProceed?: boolean;
  isPublishing?: boolean;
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

const CreateAgentBottomNav: React.FC<CreateAgentBottomNavProps> = ({
  currentStep,
  onPrevious,
  onNext,
  isLastStep,
  canProceed = true,
  isPublishing = false,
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
        disabled={!canProceed || isPublishing}
      >
        {isLastStep ? (isPublishing ? "Publishing…" : "Publish Agent") : "Next"}
      </button>
    </div>
  );
};

export default CreateAgentBottomNav;
