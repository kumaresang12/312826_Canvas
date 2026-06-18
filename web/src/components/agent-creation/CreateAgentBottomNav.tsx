import React from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("agentCreation");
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
        {t("nav?.previous")}
      </button>

      <button
        type="button"
        className="agent-creation-bottom-nav__button agent-creation-bottom-nav__button--primary"
        onClick={onNext}
        disabled={!canProceed || isPublishing}
      >
        {isLastStep
          ? isPublishing
            ? t("nav?.publishing")
            : t("nav?.publishAgent")
          : t("nav?.next")}
      </button>
    </div>
  );
};

export default CreateAgentBottomNav;
