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
import AgentIntelligence from "./AgentIntelligence";
import CreateAgentCatalog from "./CreateAgentCatalog";
import CreateAgentROI from "./CreateAgentROI";
import { buildAgent, rebuildAgent, streamBuildStatus, getAgentStatus, publishAgent, getEmConfig, updateAgent, type BuildStatusEvent, type EnterpriseMemoryConfig, type AgentStatusResponse } from "../../api/agent-api";
import { fetchIhModels, type ModelItemFromApi } from "../../api/session-api";
import "./agent-creation.scss";

interface CreateAgentPageProps {
  onClose?: () => void;
  onPublish?: (agent: AgentCreationState) => void;
  initialAgent?: AgentStatusResponse;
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

const BUILD_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes max

export type PreviewBuildStatus = "idle" | "building" | "ready" | "failed";

function extractIngestionIds(agent: AgentStatusResponse): string[] {
  // Prefer knowledge_files (populated by build pipeline after agent/knowledge fix)
  const kfIds = (agent.knowledge_files ?? [])
    .map((kf) => kf.ingestion_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  if (kfIds.length > 0) return kfIds;

  // Fallback: read from runtime_config.em_config.ingestion_ids
  try {
    const rc = agent.runtime_config;
    const emConfig = rc?.em_config as Record<string, unknown> | undefined;
    const ids = emConfig?.ingestion_ids;
    if (Array.isArray(ids)) return ids.filter((id): id is string => typeof id === "string");
  } catch {
    // ignore
  }
  return [];
}

function initialStateFromAgent(agent: AgentStatusResponse): AgentCreationState {
  const kfLookup = new Map(
    (agent.knowledge_files ?? [])
      .filter((kf) => kf.ingestion_id)
      .map((kf) => [kf.ingestion_id!, kf]),
  );
  const ingestionIds = extractIngestionIds(agent);
  const knowledgeFiles: KnowledgeFile[] = ingestionIds.map((id) => {
    const meta = kfLookup.get(id);
    const filename = meta?.filename ?? `Knowledge file (${id.slice(0, 8)}…)`;
    const size = meta?.size_bytes ?? 0;
    const type = meta?.content_type ?? "";
    return {
      id,
      file: new File([], filename, { type }),
      status: "success" as const,
      ingestion_id: id,
      displaySize: size > 0 ? size : undefined,
    } satisfies KnowledgeFile;
  });

  const cc = agent.catalog_config as Record<string, unknown> | undefined;

  return {
    agentName: agent.name,
    agentIcon: agent.icon ?? "😊",
    agentDescription: agent.description ?? "",
    protocol: "http",
    instructions: agent.instructions,
    instruction_template: agent.instruction_template,
    intelligenceModel: agent.model,
    deployUrl: agent.deploy_url,
    knowledgeFiles: knowledgeFiles.length > 0 ? knowledgeFiles : undefined,

    // Catalog & ROI hydration
    version: cc?.version as string | undefined,
    license: cc?.license as string | undefined,
    publisher: cc?.publisher as string | undefined,
    domain: cc?.domain as string[] | undefined,
    department: cc?.department as string | undefined,
    capabilities: cc?.capabilities as string[] | undefined,
    integration: cc?.integration as string[] | undefined,
    category: cc?.category as { name: string; values: string[] }[] | undefined,
    usecases: cc?.usecases as { title: string; description: string }[] | undefined,
    audience: cc?.audience as string[] | undefined,
    catalogMedia: cc?.catalogMedia as AgentCreationState["catalogMedia"],
    catalogDocumentation: cc?.catalogDocumentation as AgentCreationState["catalogDocumentation"],
    catalogMetaData: cc?.catalogMetaData as AgentCreationState["catalogMetaData"],
    roiBusinessOutcomes: cc?.roiBusinessOutcomes as AgentCreationState["roiBusinessOutcomes"],
    roiCurrentBaseline: cc?.roiCurrentBaseline as AgentCreationState["roiCurrentBaseline"],
    roiPricing: cc?.roiPricing as AgentCreationState["roiPricing"],
    roiImpactSummary: cc?.roiImpactSummary as string | undefined,
    roiErrorReduction: cc?.roiErrorReduction as string | undefined,
    roiPaybackPeriod: cc?.roiPaybackPeriod as string | undefined,
    performanceStats: cc?.performanceStats as { label: string; value: string }[] | undefined,
  };
}

function buildStatusFromAgent(agent: AgentStatusResponse): PreviewBuildStatus {
  if (agent.status === "PREPARED" || agent.status === "PUBLISHED") return "ready";
  if (agent.status === "FAILED") return "failed";
  if (agent.status === "CREATING" || agent.status === "PREPARING") return "building";
  return "idle";
}

const CreateAgentPage: React.FC<CreateAgentPageProps> = ({
  onClose: _onClose,
  onPublish,
  initialAgent,
}) => {
  const isHydrated = Boolean(initialAgent);

  const [currentStep, setCurrentStep] = useState<AgentCreationStep>(
    isHydrated ? "preview" : "identity",
  );
  const [completedSteps, setCompletedSteps] = useState<Set<AgentCreationStep>>(
    isHydrated
      ? new Set(["identity", "instructions", "intelligence", "knowledge"] as AgentCreationStep[])
      : new Set(),
  );
  const [agentState, setAgentState] = useState<AgentCreationState>(
    initialAgent ? initialStateFromAgent(initialAgent) : {
      agentName: "",
      agentIcon: "😊",
      agentDescription: "",
      protocol: "http",
    },
  );

  // Snapshot of agentState at the time of the last successful build start
  // Used to detect whether the user has changed anything since the last build
  const lastBuiltStateRef = useRef<AgentCreationState | null>(
    initialAgent ? initialStateFromAgent(initialAgent) : null,
  );

  // Build pipeline state (triggered when entering preview step)
  const [previewAgentId, setPreviewAgentId] = useState<string | null>(
    initialAgent?.agent_id ?? null,
  );
  const [previewBuildStatus, setPreviewBuildStatus] = useState<PreviewBuildStatus>(
    initialAgent ? buildStatusFromAgent(initialAgent) : "idle",
  );
  const [previewBuildError, setPreviewBuildError] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [buildStep, setBuildStep] = useState<string | null>(null);
  const [buildMessage, setBuildMessage] = useState<string | null>(null);
  const buildStreamRef = useRef<AbortController | null>(null);
  const buildStartedRef = useRef(false);       // guard against double-invoke
  const buildTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Save state
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Latest agent status response (populated when preview build completes)
  const [latestAgentResponse, setLatestAgentResponse] = useState<AgentStatusResponse | null>(
    initialAgent ?? null,
  );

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

  // Clean up SSE stream + save timeout on unmount
  useEffect(() => {
    return () => {
      buildStreamRef.current?.abort();
      if (buildTimeoutRef.current) clearTimeout(buildTimeoutRef.current);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  // Start build when entering preview step, covers both Next button and sidebar navigation.
  useEffect(() => {
    if (currentStep === "preview" && previewBuildStatus === "idle") {
      void startBuild();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep]);

  // Poll when the agent was opened mid-build (no SSE stream running).
  // Covers: opening an in-progress agent from the agent list.
  useEffect(() => {
    if (previewBuildStatus !== "building" || !previewAgentId) return;
    if (buildStreamRef.current) return; // SSE already active — no need to poll

    const poll = setInterval(async () => {
      try {
        const agentStatus = await getAgentStatus(previewAgentId);

        const bp = (agentStatus?.runtime_config as Record<string, unknown> | undefined)
          ?.build_progress as { step?: string; message?: string } | undefined;
        if (bp?.step) setBuildStep(bp.step);
        if (bp?.message) setBuildMessage(bp.message);

        if (agentStatus?.status === "PREPARED" || agentStatus?.status === "PUBLISHED") {
          setPreviewBuildStatus("ready");
          setLatestAgentResponse(agentStatus);
          setBuildStep(null);
          setBuildMessage(null);
          if (agentStatus.deploy_url) {
            setAgentState((prev) => ({ ...prev, deployUrl: agentStatus.deploy_url }));
          }
        } else if (agentStatus?.status === "FAILED") {
          setPreviewBuildError(agentStatus.build_error ?? "Build failed.");
          setPreviewBuildStatus("failed");
          setBuildStep(null);
          setBuildMessage(null);
        }
      } catch { /* ignore transient errors */ }
    }, 5_000);

    return () => clearInterval(poll);
  }, [previewBuildStatus, previewAgentId]);

  const currentStepIndex = STEP_ORDER.indexOf(currentStep);
  const isLastStep = currentStepIndex === STEP_ORDER.length - 1;

  const stopStream = () => {
    buildStreamRef.current?.abort();
    buildStreamRef.current = null;
    if (buildTimeoutRef.current) {
      clearTimeout(buildTimeoutRef.current);
      buildTimeoutRef.current = null;
    }
  };

  const handleSave = async () => {
    if (!previewAgentId || saveStatus === "saving") return;
    setSaveStatus("saving");
    try {
      const successfulFiles = (agentState.knowledgeFiles ?? []).filter(
        (kf) => kf.status === "success" && kf.ingestion_id,
      );

      await updateAgent(previewAgentId, {
        name: agentState.agentName,
        description: agentState.agentDescription,
        icon: agentState.agentIcon,
        instructions: agentState.instructions,
        instruction_template: agentState.instruction_template,
        model: agentState.intelligenceModel,
        knowledge_files: successfulFiles.map((kf) => ({
          ingestion_id: kf.ingestion_id as string,
          filename: kf.file.name,
          content_type: kf.file.type || undefined,
          size_bytes: (kf.displaySize ?? kf.file.size) || undefined,
        })),
        catalog_config: {
          version: agentState.version,
          license: agentState.license,
          publisher: agentState.publisher,
          domain: agentState.domain,
          department: agentState.department,
          capabilities: agentState.capabilities,
          integration: agentState.integration,
          category: agentState.category,
          usecases: agentState.usecases,
          audience: agentState.audience,
          catalogMedia: agentState.catalogMedia,
          catalogDocumentation: agentState.catalogDocumentation,
          catalogMetaData: agentState.catalogMetaData,
          roiBusinessOutcomes: agentState.roiBusinessOutcomes,
          roiCurrentBaseline: agentState.roiCurrentBaseline,
          roiPricing: agentState.roiPricing,
          roiImpactSummary: agentState.roiImpactSummary,
          roiErrorReduction: agentState.roiErrorReduction,
          roiPaybackPeriod: agentState.roiPaybackPeriod,
          performanceStats: agentState.performanceStats,
        },
      });
      setSaveStatus("saved");
      saveTimeoutRef.current = setTimeout(() => setSaveStatus("idle"), 2500);
    } catch (err) {
      console.error("Save failed:", err);
      setSaveStatus("idle");
    }
  };

  const startBuild = async () => {
    if (buildStartedRef.current) return;
    buildStartedRef.current = true;

    setPreviewBuildStatus("building");
    setPreviewBuildError(null);

    try {
      let em_config: EnterpriseMemoryConfig | undefined;
      const knowledgeFiles = agentState.knowledgeFiles || [];
      const successfulFiles = knowledgeFiles.filter(
        (kf) => kf.status === "success" && kf.ingestion_id,
      );
      const ingestionIds = successfulFiles
        .map((kf) => kf.ingestion_id)
        .filter((id): id is string => Boolean(id));

      if (ingestionIds.length > 0 && emConfig) {
        em_config = {
          ...emConfig,
          ingestion_ids: ingestionIds,
        };
      }

      const knowledge_files_metadata = successfulFiles.map((kf) => ({
        ingestion_id: kf.ingestion_id as string,
        filename: kf.file.name,
        content_type: kf.file.type || undefined,
        size_bytes: kf.file.size || undefined,
      }));

      // Snapshot state so we can detect post-build changes
      lastBuiltStateRef.current = agentState;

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
        knowledge_files_metadata: knowledge_files_metadata.length > 0 ? knowledge_files_metadata : undefined,
        catalog_config: {
          version: agentState.version,
          license: agentState.license,
          publisher: agentState.publisher,
          domain: agentState.domain,
          department: agentState.department,
          capabilities: agentState.capabilities,
          integration: agentState.integration,
          category: agentState.category,
          usecases: agentState.usecases,
          audience: agentState.audience,
          catalogMedia: agentState.catalogMedia,
          catalogDocumentation: agentState.catalogDocumentation,
          catalogMetaData: agentState.catalogMetaData,
          roiBusinessOutcomes: agentState.roiBusinessOutcomes,
          roiCurrentBaseline: agentState.roiCurrentBaseline,
          roiPricing: agentState.roiPricing,
          roiImpactSummary: agentState.roiImpactSummary,
          roiErrorReduction: agentState.roiErrorReduction,
          roiPaybackPeriod: agentState.roiPaybackPeriod,
          performanceStats: agentState.performanceStats,
        },
      });

      setPreviewAgentId(agent_id);

      // SSE timeout fallback — poll DB in case the backend is still running.
      buildTimeoutRef.current = setTimeout(() => {
        stopStream();
        setBuildMessage("Build is taking longer than expected — checking status…");
        let polls = 0;
        const maxPolls = 10; // 10 × 30s = 5 extra minutes
        const pollInterval = setInterval(async () => {
          polls++;
          try {
            const agentStatus = await getAgentStatus(agent_id);
            // Re-hydrate progress from DB.
            const bp = (agentStatus?.runtime_config as Record<string, unknown> | undefined)
              ?.build_progress as { step?: string; message?: string } | undefined;
            if (bp?.step) setBuildStep(bp.step);
            if (bp?.message) setBuildMessage(bp.message);

            if (agentStatus?.status === "PREPARED" || agentStatus?.status === "PUBLISHED") {
              clearInterval(pollInterval);
              setPreviewBuildStatus("ready");
              setLatestAgentResponse(agentStatus);
              setBuildStep(null);
              setBuildMessage(null);
              return;
            }
            if (agentStatus?.status === "FAILED") {
              clearInterval(pollInterval);
              setPreviewBuildError(agentStatus.build_error ?? "Build failed.");
              setPreviewBuildStatus("failed");
              buildStartedRef.current = false;
              setBuildStep(null);
              setBuildMessage(null);
              return;
            }
          } catch { /* ignore poll errors */ }
          if (polls >= maxPolls) {
            clearInterval(pollInterval);
            setPreviewBuildError("Build timed out. Please retry.");
            setPreviewBuildStatus("failed");
            buildStartedRef.current = false;
            setBuildStep(null);
            setBuildMessage(null);
          }
        }, 30_000);
      }, BUILD_TIMEOUT_MS);

      buildStreamRef.current = streamBuildStatus(
        agent_id,
        (event: BuildStatusEvent) => {
          if (event.type === "status") {
            if (event.step) setBuildStep(event.step);
            if (event.message) setBuildMessage(event.message);
          } else if (event.type === "ready") {
            stopStream();
            setPreviewBuildStatus("ready");
            setBuildStep(null);
            setBuildMessage(null);
            if (event.deploy_url) {
              setAgentState((prev) => ({ ...prev, deployUrl: event.deploy_url }));
            }
            void getAgentStatus(agent_id).then(setLatestAgentResponse).catch(() => {});
          } else if (event.type === "failed") {
            stopStream();
            setPreviewBuildError(event.error ?? "Build failed");
            setPreviewBuildStatus("failed");
            setBuildStep(null);
            setBuildMessage(null);
            buildStartedRef.current = false;
          }
        },
        () => { /* terminal event received */ },
        (err) => {
          stopStream();
          // SSE connection lost mid-build — poll DB rather than showing a failure immediately.
          if (err === "Connection lost — build status unknown") {
            setBuildMessage("Connection lost — checking build status…");
            let polls = 0;
            const maxPolls = 20; // 20 × 15s = 5 extra minutes
            const pollInterval = setInterval(async () => {
              polls++;
              try {
                const agentStatus = await getAgentStatus(agent_id);
                // Re-hydrate progress from DB.
                const bp = (agentStatus?.runtime_config as Record<string, unknown> | undefined)
                  ?.build_progress as { step?: string; message?: string } | undefined;
                if (bp?.step) setBuildStep(bp.step);
                if (bp?.message) setBuildMessage(bp.message);

                if (agentStatus?.status === "PREPARED" || agentStatus?.status === "PUBLISHED") {
                  clearInterval(pollInterval);
                  setPreviewBuildStatus("ready");
                  setLatestAgentResponse(agentStatus);
                  setBuildStep(null);
                  setBuildMessage(null);
                  return;
                }
                if (agentStatus?.status === "FAILED") {
                  clearInterval(pollInterval);
                  setPreviewBuildError(agentStatus.build_error ?? "Build failed.");
                  setPreviewBuildStatus("failed");
                  buildStartedRef.current = false;
                  setBuildStep(null);
                  setBuildMessage(null);
                  return;
                }
              } catch { /* ignore transient poll errors */ }
              if (polls >= maxPolls) {
                clearInterval(pollInterval);
                setPreviewBuildError("Build timed out. Please retry.");
                setPreviewBuildStatus("failed");
                buildStartedRef.current = false;
                setBuildStep(null);
                setBuildMessage(null);
              }
            }, 15_000);
          } else {
            setPreviewBuildError(err);
            setPreviewBuildStatus("failed");
            buildStartedRef.current = false;
          }
        },
      );
    } catch (err) {
      stopStream();
      setPreviewBuildError(err instanceof Error ? err.message : String(err));
      setPreviewBuildStatus("failed");
      buildStartedRef.current = false;
    }
  };

  const handlePublish = async () => {
    if (!previewAgentId) return;
    setPublishStatus("publishing");
    setPublishError(null);
    try {
      await publishAgent(previewAgentId);
      onPublish?.(agentState);
      setPublishStatus("published");
    } catch (err) {
      setPublishStatus("idle");
      const msg = err instanceof Error ? err.message : "Publish failed. Please try again.";
      setPublishError(msg);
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

    // Persist any edits to DB if agent already exists
    if (previewAgentId) {
      void handleSave();
    }

    const nextStep = STEP_ORDER[currentStepIndex + 1];

    if (isLastStep) {
      void handlePublish();
    } else {
      setCurrentStep(nextStep);
      if (nextStep === "preview" && previewBuildStatus === "idle") {
        void startBuild();
      }
    }
  };

  const handleRetryBuild = () => {
    if (!previewAgentId) {
      // No existing agent yet — fall back to a fresh build
      stopStream();
      buildStartedRef.current = false;
      setPreviewBuildStatus("idle");
      setPreviewBuildError(null);
      void startBuild();
      return;
    }

    // Existing agent — rebuild in place (same build_id / Lambda / GitHub branch)
    stopStream();
    buildStartedRef.current = true; // guard against double-click
    setPreviewBuildStatus("building");
    setPreviewBuildError(null);

    void (async () => {
      try {
        lastBuiltStateRef.current = agentState;
        await rebuildAgent(previewAgentId);

        buildTimeoutRef.current = setTimeout(() => {
          stopStream();
          setPreviewBuildError("Build timed out after 10 minutes. Please retry.");
          setPreviewBuildStatus("failed");
          buildStartedRef.current = false;
        }, BUILD_TIMEOUT_MS);

        buildStreamRef.current = streamBuildStatus(
          previewAgentId,
          (event: BuildStatusEvent) => {
            if (event.type === "status") {
              if (event.step) setBuildStep(event.step);
              if (event.message) setBuildMessage(event.message);
            } else if (event.type === "ready") {
              stopStream();
              setPreviewBuildStatus("ready");
              setBuildStep(null);
              setBuildMessage(null);
              if (event.deploy_url) {
                setAgentState((prev) => ({ ...prev, deployUrl: event.deploy_url }));
              }
              void getAgentStatus(previewAgentId).then(setLatestAgentResponse).catch(() => {});
            } else if (event.type === "failed") {
              stopStream();
              setPreviewBuildStatus("failed");
              setPreviewBuildError(event.error ?? "Build failed. Please retry.");
              setBuildStep(null);
              setBuildMessage(null);
              buildStartedRef.current = false;
            }
          },
          () => { /* terminal event received */ },
          (err) => {
            stopStream();
            if (err === "Connection lost — build status unknown") {
              setBuildMessage("Connection lost — checking build status…");
              let polls = 0;
              const maxPolls = 20;
              const pollInterval = setInterval(async () => {
                polls++;
                try {
                  const agentStatus = await getAgentStatus(previewAgentId);
                  // Re-hydrate progress from DB.
                  const bp = (agentStatus?.runtime_config as Record<string, unknown> | undefined)
                    ?.build_progress as { step?: string; message?: string } | undefined;
                  if (bp?.step) setBuildStep(bp.step);
                  if (bp?.message) setBuildMessage(bp.message);

                  if (agentStatus?.status === "PREPARED" || agentStatus?.status === "PUBLISHED") {
                    clearInterval(pollInterval);
                    setPreviewBuildStatus("ready");
                    setLatestAgentResponse(agentStatus);
                    setBuildStep(null);
                    setBuildMessage(null);
                    return;
                  }
                  if (agentStatus?.status === "FAILED") {
                    clearInterval(pollInterval);
                    setPreviewBuildError(agentStatus.build_error ?? "Build failed.");
                    setPreviewBuildStatus("failed");
                    buildStartedRef.current = false;
                    setBuildStep(null);
                    setBuildMessage(null);
                    return;
                  }
                } catch { /* ignore transient poll errors */ }
                if (polls >= maxPolls) {
                  clearInterval(pollInterval);
                  setPreviewBuildError("Build timed out. Please retry.");
                  setPreviewBuildStatus("failed");
                  buildStartedRef.current = false;
                  setBuildStep(null);
                  setBuildMessage(null);
                }
              }, 15_000);
            } else {
              setPreviewBuildStatus("failed");
              setPreviewBuildError(err);
              buildStartedRef.current = false;
            }
          },
        );
      } catch (err) {
        setPreviewBuildStatus("failed");
        setPreviewBuildError(err instanceof Error ? err.message : "Rebuild failed.");
        buildStartedRef.current = false;
      }
    })();
  };

  const handleCreateAnother = () => {
    stopStream();
    buildStartedRef.current = false;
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


  return (
    <div className="agent-creation-page">
      <div className="agent-creation-page__body">
        <CreateAgentSidebar
          currentStep={currentStep}
          completedSteps={completedSteps}
          onStepClick={handleStepClick}
          isEditing={isHydrated}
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

            {currentStep === "catalog" && (
              <CreateAgentCatalog state={agentState} onStateChange={setAgentState} />
            )}

            {currentStep === "roi" && (
              <CreateAgentROI state={agentState} onStateChange={setAgentState} />
            )}

            {currentStep === "preview" && (
              <CreateAgentPreview
                agentState={agentState}
                agentId={previewAgentId}
                buildStatus={previewBuildStatus}
                buildError={previewBuildError}
                buildStep={buildStep}
                buildMessage={buildMessage}
                onRebuild={handleRetryBuild}
                hasChanges={
                  lastBuiltStateRef.current !== null &&
                  JSON.stringify(agentState) !== JSON.stringify(lastBuiltStateRef.current)
                }
                onRebuildWithChanges={handleRetryBuild}
              />
            )}

            {currentStep === "publish" && (
              <ReviewAndPublish
                agentState={agentState}
                agentId={previewAgentId ?? undefined}
                agentResponse={latestAgentResponse ?? undefined}
                onNavigateTo={handleStepClick}
                publishError={publishError}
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
