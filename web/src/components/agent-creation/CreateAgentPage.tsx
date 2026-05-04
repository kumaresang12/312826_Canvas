import React, { useEffect, useRef, useState } from "react";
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
import AgentIntelligence, { MODEL_OPTIONS } from "./AgentIntelligence";
import { buildAgent, getAgentStatus, publishAgent, getEmConfig, type EnterpriseMemoryConfig } from "../../api/agent-api";
import { fetchIhModels, type ModelItemFromApi } from "../../api/session-api";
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

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes max

export type PreviewBuildStatus = "idle" | "building" | "ready" | "failed";

const CreateAgentPage: React.FC<CreateAgentPageProps> = ({
  onClose: _onClose,
  onPublish,
}) => {
  const [currentStep, setCurrentStep] = useState<AgentCreationStep>("identity");
  const [completedSteps, setCompletedSteps] = useState<Set<AgentCreationStep>>(new Set());
  const [agentState, setAgentState] = useState<AgentCreationState>({
    agentName: "",
    agentIcon: "😊",
    agentDescription: "",
    protocol: "http",
  });

  // Build pipeline state (triggered when entering preview step)
  const [previewAgentId, setPreviewAgentId] = useState<string | null>(null);
  const [previewBuildStatus, setPreviewBuildStatus] = useState<PreviewBuildStatus>("idle");
  const [previewBuildError, setPreviewBuildError] = useState<string | null>(null);
  const buildPollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollStartedRef = useRef(false);       // guard against double-invoke (StrictMode)
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Publish action state
  const [publishStatus, setPublishStatus] = useState<"idle" | "publishing" | "published">("idle");

  // IH models cache (fetch once on mount, reuse throughout)
  const [ihModels, setIhModels] = useState<ModelItemFromApi[]>([]);

  // EM config cache (fetch once on mount for building agents with knowledge files)
  const [emConfig, setEmConfig] = useState<Omit<EnterpriseMemoryConfig, "ingestion_ids"> | null>(null);

  // Fetch IH models and EM config once on component mount
  useEffect(() => {
    let mounted = true;

    const loadInitialData = async () => {
      try {
        const [models, emCfg] = await Promise.all([
          fetchIhModels(),
          getEmConfig(),
        ]);
        if (mounted) {
          setIhModels(models || []);
          setEmConfig(emCfg || null);
        }
      } catch (error) {
        console.error("Failed to load initial data:", error);
        if (mounted) {
          setIhModels([]);
          setEmConfig(null);
        }
      }
    };

    void loadInitialData();

    return () => {
      mounted = false;
    };
  }, []);

  // Clean up polling on unmount
  useEffect(() => {
    return () => {
      if (buildPollingRef.current) clearInterval(buildPollingRef.current);
      if (pollTimeoutRef.current) clearTimeout(pollTimeoutRef.current);
    };
  }, []);

  const currentStepIndex = STEP_ORDER.indexOf(currentStep);
  const isLastStep = currentStepIndex === STEP_ORDER.length - 1;

  const stopPolling = () => {
    if (buildPollingRef.current) {
      clearInterval(buildPollingRef.current);
      buildPollingRef.current = null;
    }
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  };

  const startBuild = async () => {
    // Guard: don't start a second build if one is already running
    if (pollStartedRef.current) return;
    pollStartedRef.current = true;

    setPreviewBuildStatus("building");
    setPreviewBuildError(null);

    try {
      // Build em_config if knowledge files were uploaded
      let em_config: EnterpriseMemoryConfig | undefined;
      const knowledgeFiles = agentState.knowledgeFiles || [];
      const ingestionIds = knowledgeFiles
        .map((kf) => kf.ingestion_id)
        .filter((id): id is string => Boolean(id));

      if (ingestionIds.length > 0 && emConfig) {
        em_config = {
          ...emConfig,
          ingestion_ids: ingestionIds,
        };
      }

      const { agent_id } = await buildAgent({
        name: agentState.agentName,
        description: agentState.agentDescription,
        icon: agentState.agentIcon,
        instructions: agentState.instructions,
        instruction_template: agentState.instruction_template,
        model: agentState.intelligenceModel ?? "nova-pro",
        protocol: agentState.protocol,
        tools: [],
        test_query: "Hello, what can you help me with?",
        em_config,
      });

      setPreviewAgentId(agent_id);

      // Hard timeout — stop polling after 10 minutes regardless
      pollTimeoutRef.current = setTimeout(() => {
        stopPolling();
        setPreviewBuildError("Build timed out after 10 minutes. Please retry.");
        setPreviewBuildStatus("failed");
        pollStartedRef.current = false;
      }, POLL_TIMEOUT_MS);

      // Poll every 3s — stop on ready, published (legacy), or failed
      buildPollingRef.current = setInterval(async () => {
        try {
          const statusData = await getAgentStatus(agent_id);
          if (statusData.status === "PREPARED" || statusData.status === "PUBLISHED") {
            stopPolling();
            setPreviewBuildStatus("ready");
            // Store the Lambda deployment URL
            if (statusData.deploy_url) {
              setAgentState((prev) => ({ ...prev, deployUrl: statusData.deploy_url }));
            }
          } else if (statusData.status === "FAILED") {
            stopPolling();
            setPreviewBuildError(statusData.build_error ?? "Build failed");
            setPreviewBuildStatus("failed");
            pollStartedRef.current = false;
          }
        } catch {
          // ignore transient network errors — keep polling
        }
      }, POLL_INTERVAL_MS);
    } catch (err) {
      stopPolling();
      setPreviewBuildError(err instanceof Error ? err.message : String(err));
      setPreviewBuildStatus("failed");
      pollStartedRef.current = false;
    }
  };

  const handlePublish = async () => {
    if (!previewAgentId) return;
    setPublishStatus("publishing");
    try {
      await publishAgent(previewAgentId);
      onPublish?.(agentState);
      setPublishStatus("published");
    } catch (err) {
      // Revert on failure so user can retry
      setPublishStatus("idle");
      console.error("Publish failed:", err);
    }
  };

  const handleStepClick = (step: AgentCreationStep) => setCurrentStep(step);

  const handlePrevious = () => {
    if (currentStepIndex > 0) {
      setCurrentStep(STEP_ORDER[currentStepIndex - 1]);
    }
  };

  const handleNext = () => {
    setCompletedSteps((prev) => new Set([...prev, currentStep]));

    const nextStep = STEP_ORDER[currentStepIndex + 1];

    if (isLastStep) {
      void handlePublish();
    } else {
      setCurrentStep(nextStep);
      // Entering preview step → kick off Build → Prepare → Alias
      if (nextStep === "preview" && previewBuildStatus === "idle") {
        void startBuild();
      }
    }
  };

  const handleRetryBuild = () => {
    stopPolling();
    pollStartedRef.current = false;
    setPreviewBuildStatus("idle");
    setPreviewBuildError(null);
    void startBuild();
  };

  const handleCreateAnother = () => {
    stopPolling();
    pollStartedRef.current = false;
    setPreviewAgentId(null);
    setPreviewBuildStatus("idle");
    setPreviewBuildError(null);
    setPublishStatus("idle");
    setCurrentStep("identity");
    setCompletedSteps(new Set());
    setAgentState({ agentName: "", agentIcon: "😊", agentDescription: "", protocol: "http" });
  };

  const canProceedFromIdentity =
    currentStep === "identity" ? agentState.agentName.trim().length > 0 : true;

  // Publish button is disabled while publishing or if agent isn't ready yet
  const canPublish = previewBuildStatus === "ready" && publishStatus === "idle";

  if (publishStatus === "published") {
    return (
      <AgentPublished
        agentName={agentState.agentName}
        deployUrl={agentState.deployUrl}
        onCreateAnother={handleCreateAnother}
      />
    );
  }

  const selectedModel = MODEL_OPTIONS.find(
    (m) => m.value === agentState.intelligenceModel,
  );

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
              <CreateAgentIdentity state={agentState} onStateChange={setAgentState} />
            )}

            {currentStep === "instructions" && (
              <CreateAgentInstructions state={agentState} onStateChange={setAgentState} />
            )}

            {currentStep === "intelligence" && (
              <AgentIntelligence state={agentState} onStateChange={setAgentState} ihModels={ihModels} />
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
              <CreateAgentPreview
                agentState={agentState}
                agentId={previewAgentId}
                buildStatus={previewBuildStatus}
                buildError={previewBuildError}
                onRebuild={handleRetryBuild}
              />
            )}

            {currentStep === "publish" && (
              <ReviewAndPublish
                identity={{
                  name: agentState.agentName || "Research Assistant",
                  description:
                    agentState.agentDescription ||
                    "A Research Assistant agent that gathers, analyzes, and synthesizes information ...",
                }}
                instructions={{
                  templateName: agentState.instruction_template ?? "Custom Template",
                  instructionText:
                    agentState.instructions ||
                    "Act as a reliable research partner that gathers, analyzes, and synthesizes information to deliver clear, ...",
                }}
                intelligenceModel={
                  selectedModel
                    ? {
                        modelName: selectedModel.label,
                        modelDescription: selectedModel.description,
                        isRecommended: selectedModel.recommended,
                      }
                    : undefined
                }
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
        canProceed={isLastStep ? canPublish : canProceedFromIdentity}
        isPublishing={publishStatus === "publishing"}
      />
    </div>
  );
};

export default CreateAgentPage;
