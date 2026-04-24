import React, { useState } from "react";
import type { AgentCreationStep, AgentCreationState } from "./types";
import CreateAgentSidebar from "./CreateAgentSidebar";
import CreateAgentBottomNav from "./CreateAgentBottomNav";
import CreateAgentIdentity from "./CreateAgentIdentity";
import CreateAgentKnowledge from "./CreateAgentKnowledge";
import CreateAgentPreview from "./CreateAgentPreview";
import type { KnowledgeFile } from "./CreateAgentKnowledge";
import { AgentPublished } from "./AgentPublished";
import { ReviewAndPublish } from "./ReviewAndPublish";
import CreateAgentInstructions from "./CreateAgentInstructions";
import AgentIntelligence from "./AgentIntelligence";
import "./agent-creation.scss";

interface CreateAgentPageProps {
  onClose?: () => void;
  onPublish?: (agent: AgentCreationState) => void;
}

const STEP_ORDER: AgentCreationStep[] = [
  "identity",
  "instructions",
  "intelligence",
  "knowledge",
  "preview",
  "publish",
];

const CreateAgentPage: React.FC<CreateAgentPageProps> = ({
  onClose: _onClose,
  onPublish,
}) => {
  const [currentStep, setCurrentStep] = useState<AgentCreationStep>("identity");
  const [completedSteps, setCompletedSteps] = useState<Set<AgentCreationStep>>(
    new Set(),
  );
  const [agentState, setAgentState] = useState<AgentCreationState>({
    agentName: "",
    agentIcon: "😊",
    agentDescription: "",
  });
  const [isPublished, setIsPublished] = useState(false);

  const currentStepIndex = STEP_ORDER.indexOf(currentStep);
  const isLastStep = currentStepIndex === STEP_ORDER.length - 1;

  const handleStepClick = (step: AgentCreationStep) => {
    setCurrentStep(step);
  };

  const handlePrevious = () => {
    if (currentStepIndex > 0) {
      setCurrentStep(STEP_ORDER[currentStepIndex - 1]);
    }
  };

  const handleNext = () => {
    // Mark current step as completed
    setCompletedSteps((prev) => new Set([...prev, currentStep]));

    if (isLastStep) {
      // Publish the agent
      onPublish?.(agentState);
      setIsPublished(true);
    } else {
      setCurrentStep(STEP_ORDER[currentStepIndex + 1]);
    }
  };

  const canProceedFromIdentity =
    currentStep === "identity" ? agentState.agentName.trim().length > 0 : true;

  if (isPublished) {
    return (
      <AgentPublished
        agentName={agentState.agentName || "Agent"}
        onCreateAnother={() => {
          setIsPublished(false);
          setCurrentStep("identity");
          setCompletedSteps(new Set());
          setAgentState({
            agentName: "",
            agentIcon: "😊",
            agentDescription: "",
          });
        }}
      />
    );
  }

  return (
    <div className="agent-creation-page">
      <div className="agent-creation-page__body">
        <CreateAgentSidebar
          currentStep={currentStep}
          completedSteps={completedSteps}
          onStepClick={handleStepClick}
        />

        <div className="agent-creation-content">
          <div className="agent-creation-main">
            {currentStep === "identity" && (
              <CreateAgentIdentity
                state={agentState}
                onStateChange={setAgentState}
              />
            )}

            {currentStep === "instructions" && (
              <CreateAgentInstructions
                state={agentState}
                onStateChange={setAgentState}
              />
            )}

            {currentStep === "intelligence" && (
              <AgentIntelligence
                state={agentState}
                onStateChange={setAgentState}
              />
            )}

          {currentStep === "knowledge" && (
            <CreateAgentKnowledge
              files={agentState.knowledgeFiles ?? []}
              onFilesChange={(files: KnowledgeFile[]) =>
                setAgentState((prev) => ({ ...prev, knowledgeFiles: files }))
              }
            />
          )}

          {currentStep === "preview" && (
            <CreateAgentPreview agentState={agentState} />
          )}

            {currentStep === "publish" && (
              <ReviewAndPublish
                identity={{
                  name: agentState.agentName || "Research Assistant",
                  description:
                    agentState.agentDescription ||
                    "A Research Assistant agent that gathers, analyzes, and synthesizes information ...",
                }}
              />
            )}
          </div>
        </div>
      </div>

      <CreateAgentBottomNav
        currentStep={currentStep}
        onPrevious={handlePrevious}
        onNext={handleNext}
        isLastStep={isLastStep}
        canProceed={canProceedFromIdentity}
      />
    </div>
  );
};

export default CreateAgentPage;
