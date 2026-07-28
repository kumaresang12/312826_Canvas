import React, { useEffect, useRef, useState } from "react";
import type { AgentCreationStep, AgentCreationState } from "./types";
import { AGENT_ICONS } from "./types";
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
import { buildAgent, rebuildAgent, streamBuildStatus, getAgentStatus, publishAgent, getEmConfig, updateAgent, pingAgentWarmup, type BuildStatusEvent, type EnterpriseMemoryConfig, type AgentStatusResponse } from "../../api/agent-api";
import { fetchIhModels, type ModelItemFromApi } from "../../api/session-api";
import { useWorkspaceAllowedActions } from "../../hooks/useWorkspaceAllowedActions";
import { ACTION_NAMES } from "../../workspace/actionScopeMapping";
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

export type PreviewBuildStatus = "idle" | "building" | "warming" | "ready" | "failed";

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
    agentIcon: agent.icon ?? AGENT_ICONS[0],
    agentDescription: agent.description ?? "",
    protocol: (agent.protocol as AgentCreationState["protocol"]) ?? "http",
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
  const workspaceAllowedActions = useWorkspaceAllowedActions();
  const canCreateAgent = workspaceAllowedActions.has(ACTION_NAMES.CAN_CREATE_AGENT);
  const canEditAgent = workspaceAllowedActions.has(ACTION_NAMES.CAN_EDIT_AGENT);
  const canPublishAgentPermission = workspaceAllowedActions.has(ACTION_NAMES.CAN_PUBLISH_AGENT);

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
      agentIcon: AGENT_ICONS[0],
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
  const [buildTimedOut, setBuildTimedOut] = useState(false);
  const [lambdaWarming, setLambdaWarming] = useState(false); // silent bg warmup in progress
  const buildStreamRef = useRef<AbortController | null>(null);
  const buildStartedRef = useRef(false);       // guard against double-invoke
  const buildTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warmupPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const warmupInFlightRef = useRef(false);     // prevents overlapping warmup requests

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

  // Clean up SSE stream, warmup poll, and save timeout on unmount
  useEffect(() => {
    return () => {
      buildStreamRef.current?.abort();
      if (buildTimeoutRef.current) clearTimeout(buildTimeoutRef.current);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      if (warmupPollRef.current) clearInterval(warmupPollRef.current);
    };
  }, []);

  // Start build when entering preview step, covers both Next button and sidebar navigation.
  // Also fires a silent background pre-warm when returning to an already-ready agent so the
  // Lambda container is warm before the user types their first message.
  useEffect(() => {
    if (currentStep === "preview") {
      if (previewBuildStatus === "idle") {
        void startBuild();
      } else if (previewBuildStatus === "ready" && previewAgentId) {
        setLambdaWarming(true);
        pingAgentWarmup(previewAgentId)
          .then(() => setLambdaWarming(false))
          .catch(() => setLambdaWarming(false));
      }
    }
  }, [currentStep, previewBuildStatus, previewAgentId]);

  // Poll when the agent was opened mid-build (no SSE stream running).
  // Covers: opening an in-progress agent from the agent list.
  useEffect(() => {
    if (previewBuildStatus !== "building" || !previewAgentId) return;
    if (buildStreamRef.current) return; // SSE already active — no need to poll
    if (buildTimedOut) return;          // user-driven Check Status button handles this

    const poll = setInterval(async () => {
      try {
        const agentStatus = await getAgentStatus(previewAgentId);

        const bp = (agentStatus?.runtime_config as Record<string, unknown> | undefined)
          ?.build_progress as { step?: string; message?: string; updated_at?: string } | undefined;
        if (bp?.step) setBuildStep(bp.step);
        if (bp?.message) setBuildMessage(bp.message);

        // Detect stale build: progress hasn't moved in 20+ minutes → process likely died.
        if (bp?.updated_at) {
          const staleMs = Date.now() - new Date(bp.updated_at).getTime();
          if (staleMs > 15 * 60 * 1000) {
            setBuildTimedOut(true);
            return;
          }
        }

        if (agentStatus?.status === "PREPARED" || agentStatus?.status === "PUBLISHED") {
          setBuildTimedOut(false);
          setLatestAgentResponse(agentStatus);
          setBuildStep(null);
          setBuildMessage(null);
          if (agentStatus.deploy_url) {
            setAgentState((prev) => ({ ...prev, deployUrl: agentStatus.deploy_url }));
          }
          setPreviewBuildStatus("warming");
          startWarmupPolling(previewAgentId);
        } else if (agentStatus?.status === "FAILED") {
          setBuildTimedOut(false);
          setPreviewBuildError(agentStatus.build_error ?? "Build failed.");
          setPreviewBuildStatus("failed");
          setBuildStep(null);
          setBuildMessage(null);
        }
      } catch { /* ignore transient errors */ }
    }, 5_000);

    return () => clearInterval(poll);
  }, [previewBuildStatus, previewAgentId, buildTimedOut]);

  const currentStepIndex = STEP_ORDER.indexOf(currentStep);
  const isLastStep = currentStepIndex === STEP_ORDER.length - 1;

  const stopWarmup = () => {
    if (warmupPollRef.current) {
      clearInterval(warmupPollRef.current);
      warmupPollRef.current = null;
    }
    warmupInFlightRef.current = false;
  };

  /**
   * After Lambda deploy completes, container images take 10–30 s to fully start.
   * This polls GET /warmup (which pings the Lambda URL) until any HTTP response is
   * received, then transitions to "ready" so the chat UI becomes usable.
   */
  const startWarmupPolling = (agentId: string) => {
    stopWarmup();

    const doCheck = async () => {
      if (warmupInFlightRef.current) return; // previous 35 s request still in flight
      warmupInFlightRef.current = true;
      try {
        const result = await pingAgentWarmup(agentId);
        if (result.ready) {
          stopWarmup();
          setPreviewBuildStatus("ready");
        }
      } catch { /* ignore transient errors — next interval will retry */ }
      finally { warmupInFlightRef.current = false; }
    };

    void doCheck();                                              // immediate first check
    warmupPollRef.current = setInterval(() => void doCheck(), 10_000); // retry every 10 s
  };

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
    if (!canEditAgent) {
      return;
    }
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
        protocol: agentState.protocol,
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
    setBuildTimedOut(false);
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

      // SSE timeout — stay in "building" so the mid-build useEffect keeps polling.
      buildTimeoutRef.current = setTimeout(() => {
        stopStream();
        setBuildTimedOut(true);
        setBuildStep(null);
        setBuildMessage(null);
      }, BUILD_TIMEOUT_MS);

      buildStreamRef.current = streamBuildStatus(
        agent_id,
        (event: BuildStatusEvent) => {
          if (event.type === "status") {
            if (event.step) setBuildStep(event.step);
            if (event.message) setBuildMessage(event.message);
          } else if (event.type === "ready") {
            stopStream();
            setBuildStep(null);
            setBuildMessage(null);
            if (event.deploy_url) {
              setAgentState((prev) => ({ ...prev, deployUrl: event.deploy_url }));
            }
            void getAgentStatus(agent_id).then(setLatestAgentResponse).catch(() => {});
            setPreviewBuildStatus("warming");
            startWarmupPolling(agent_id);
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
          if (err === "Connection lost — build status unknown") {
            // Don't auto-poll or show Retry Build — user must Check Status first.
            setBuildTimedOut(true);
            setBuildMessage(null);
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
    if (!canPublishAgentPermission) {
      setPublishError("You do not have permission to publish agents.");
      return;
    }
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
    if (!previewAgentId && !canCreateAgent) {
      setPublishError("You do not have permission to create agents.");
      return;
    }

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
    buildStartedRef.current = true;
    setBuildTimedOut(false);
    setPreviewBuildStatus("building");
    setPreviewBuildError(null);

    void (async () => {
      try {
        lastBuiltStateRef.current = agentState;
        await updateAgent(previewAgentId, { protocol: agentState.protocol });
        await rebuildAgent(previewAgentId);

        buildTimeoutRef.current = setTimeout(() => {
          stopStream();
          setBuildTimedOut(true);
          setBuildStep(null);
          setBuildMessage(null);
        }, BUILD_TIMEOUT_MS);

        buildStreamRef.current = streamBuildStatus(
          previewAgentId,
          (event: BuildStatusEvent) => {
            if (event.type === "status") {
              if (event.step) setBuildStep(event.step);
              if (event.message) setBuildMessage(event.message);
            } else if (event.type === "ready") {
              stopStream();
              setBuildStep(null);
              setBuildMessage(null);
              if (event.deploy_url) {
                setAgentState((prev) => ({ ...prev, deployUrl: event.deploy_url }));
              }
              void getAgentStatus(previewAgentId).then(setLatestAgentResponse).catch(() => {});
              setPreviewBuildStatus("warming");
              startWarmupPolling(previewAgentId);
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
              // useEffect mid-build poll (5s) takes over automatically after stopStream().
              setBuildMessage("Connection lost — reconnecting…");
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

  const handleCheckStatus = async () => {
    if (!previewAgentId) return;
    setBuildTimedOut(false);
    setPreviewBuildStatus("building");
    setBuildMessage("Checking build status…");
    try {
      const agentStatus = await getAgentStatus(previewAgentId);
      if (agentStatus?.status === "PREPARED" || agentStatus?.status === "PUBLISHED") {
        setLatestAgentResponse(agentStatus);
        setBuildStep(null);
        setBuildMessage(null);
        setPreviewBuildStatus("warming");
        startWarmupPolling(previewAgentId);
      } else if (agentStatus?.status === "FAILED") {
        setPreviewBuildError(agentStatus.build_error ?? "Build failed.");
        setPreviewBuildStatus("failed");
        buildStartedRef.current = false;
        setBuildStep(null);
        setBuildMessage(null);
      } else {
        // Still running — re-raise the flag so the Check Status button reappears
        // and the background poll stays off.
        setBuildTimedOut(true);
        setBuildMessage(null);
      }
    } catch {
      // Network error — restore the Check Status button rather than failing the build.
      setBuildTimedOut(true);
    }
  };

  const handleCreateAnother = () => {
    stopStream();
    stopWarmup();
    buildStartedRef.current = false;
    setBuildTimedOut(false);
    setLambdaWarming(false);
    setPreviewAgentId(null);
    setPreviewBuildStatus("idle");
    setPreviewBuildError(null);
    setPublishStatus("idle");
    setCurrentStep("identity");
    setCompletedSteps(new Set());
    setAgentState({ agentName: "", agentIcon: AGENT_ICONS[0], agentDescription: "", protocol: "http" });
  };

  const canProceedFromIdentity =
    currentStep === "identity"
      ? agentState.agentName.trim().length > 0 &&
        (agentState.agentDescription ?? "").trim().length > 0
      : true;

  // A model must be selected before leaving the Intelligence step.
  const canProceedFromIntelligence =
    currentStep === "intelligence" ? !!agentState.intelligenceModel : true;

  // Instructions must be non-empty before leaving the Instructions step.
  const canProceedFromInstructions =
    currentStep === "instructions"
      ? (agentState.instructions ?? "").trim().length > 0
      : true;

  // Publish button is disabled while publishing or if agent isn't ready yet
  const canPublish =
    previewBuildStatus === "ready" &&
    publishStatus === "idle" &&
    canPublishAgentPermission;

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
                buildTimedOut={buildTimedOut}
                lambdaWarming={lambdaWarming}
                onRebuild={handleRetryBuild}
                onCheckStatus={handleCheckStatus}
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
        canProceed={isLastStep ? canPublish : (canProceedFromIdentity && canProceedFromIntelligence && canProceedFromInstructions)}
        isPublishing={publishStatus === "publishing"}
      />
    </div>
  );
};

export default CreateAgentPage;
