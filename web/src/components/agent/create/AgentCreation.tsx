import React, { useState, useEffect } from "react";
import type { AgentCreationState } from "./types";
import type { KnowledgeFile } from "./CreateAgentKnowledge";
import { useTheme } from "../../../contexts/ThemeProvider";
import { useAuth } from "../../../auth/hooks/useAuth";
import { img } from "../../../utils/assets";
import type { TeamMember } from "../../TeamMembersManager";

// Wizard shared types & constants
import type {
  SimpleStep,
  InstructionsState,
  GuardrailsState,
  ModelExpertState,
  KnowledgeExpertState,
  DeployState,
  AgentCreationProps,
} from "./wizard-types";
import {
  SIMPLE_STEPS,
  EXPERT_STEPS,
  DEFAULT_MODEL_EXPERT,
  DEFAULT_KNOWLEDGE_EXPERT,
} from "./wizard-types";
import {
  withStepCompleted,
  withStepsCompletedBefore,
  validateStep,
  canNavigateToStep,
  type StepValidationContext,
} from "./step-completion";

// Wizard UI components
import { SimpleSidebar, Breadcrumb }   from "./SimpleSidebar";
import { DescriptionStep }             from "./wizards/Description";
import { InstructionsStep }            from "./wizards/Instructions";
import { ModelStep }                   from "./wizards/Model";
import { KnowledgeStep }               from "./wizards/Knowledge";
import { ConnectorsStep }              from "./wizards/Connectors";
import { ToolsStep, PlaceholderStep }  from "./wizards/Tools";
import { GuardrailsStep }              from "./wizards/Guardrails";
import { DeployStep }                  from "./wizards/Deploy";
import { ReviewStep }                  from "./wizards/Review";

export type { AgentCreationProps };

function toTeamMemberFromAgentUser(u: { name: string; user_id: string; permission: string }): TeamMember {
  const parts = u.name.trim().split(/\s+/).filter(Boolean);
  return {
    id: u.user_id || `u-${u.name}`,
    name: u.name,
    first_name: parts[0] ?? "",
    last_name: parts.slice(1).join(" ") || "",
    role: u.permission,
  };
}

function toTeamMemberFromAudience(a: string, index: number): TeamMember {
  const match = /^(.+?)\s+\((\w+)\)$/.exec(a);
  const name = match?.[1] ?? a;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return {
    id: `u-${index}`,
    name,
    first_name: parts[0] ?? "",
    last_name: parts.slice(1).join(" ") || "",
    role: (match?.[2] ?? "viewer").toLowerCase(),
  };
}

const AgentCreation: React.FC<AgentCreationProps> = ({
  state,
  onStateChange,
  mode = "simple",
  onFinish,
  onSaveDraft,
  isEditMode = false,
}) => {
  const { mode: themeMode } = useTheme();
  const { user: currentUser } = useAuth();
  const SIMPLE_STEP_ORDER = mode === "expert" ? EXPERT_STEPS : SIMPLE_STEPS;

  // Edit existing agent → land on Review with prior steps checked
  const [currentStep, setCurrentStep] = useState<SimpleStep>(
    () => (isEditMode ? "review" : "description"),
  );
  const [completedSteps, setCompletedSteps] = useState<Set<SimpleStep>>(() =>
    isEditMode
      ? withStepsCompletedBefore(new Set(), SIMPLE_STEP_ORDER, "review")
      : new Set(),
  );

  // Restore local step state from existing agent data (hydration)
  const [users, setUsers] = useState<TeamMember[]>(() => {
    if (state.agentUsers?.length) {
      return state.agentUsers.map(toTeamMemberFromAgentUser);
    }
    return (state.audience ?? []).map(toTeamMemberFromAudience);
  });

  // Seed current user as owner when creating a new agent with no members yet
  useEffect(() => {
    if (users.length > 0 || !currentUser) return;
    const fullName = currentUser.name ?? "Current User";
    const nameParts = fullName.trim().split(/\s+/);
    setUsers([{
      id: currentUser.id ?? "current-user",
      name: fullName,
      first_name: nameParts[0] ?? "",
      last_name: nameParts.length > 1 ? nameParts.slice(1).join(" ") : "",
      email: currentUser.email,
      role: "owner",
    }]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const [instructions, setInstructions] = useState<InstructionsState>(() => ({
    systemPrompt: state.simpleInstructions?.systemPrompt ?? state.instructions ?? "",
    tone:         state.simpleInstructions?.tone         ?? "neutral",
    style:        state.simpleInstructions?.style        ?? "structured",
    examples:     state.simpleInstructions?.examples     ?? "",
    guardrails:   state.simpleInstructions?.guardrails   ?? "",
  }));

  const [intelligenceModel, setIntelligenceModel] = useState(
    () => state.intelligenceModel ?? "",
  );

  const [knowledgeFiles, setKnowledgeFiles] = useState<KnowledgeFile[]>(state.knowledgeFiles ?? []);
  const [connectors, setConnectors] = useState<string[]>(() => state.connectors ?? []);
  const [enabledTools, setEnabledTools] = useState<Set<string>>(
    () => new Set(state.enabledTools ?? ["ai-search", "file-reader", "summarisation"])
  );

  const [guardrails, setGuardrails] = useState<GuardrailsState>({
    guardrailsText:    state.simpleGuardrails?.guardrailsText    ?? "",
    policies:          Array.isArray(state.simpleGuardrails?.policies) ? state.simpleGuardrails.policies : [],
    escalationContact: state.simpleGuardrails?.escalationContact ?? "",
    condition:         state.simpleGuardrails?.condition         ?? "",
    reviewer:          state.simpleGuardrails?.reviewer          ?? "",
    action:            state.simpleGuardrails?.action            ?? "pause",
  });

  const [deploy, setDeploy] = useState<DeployState>({
    environment:          state.deployConfig?.environment          ?? "development",
    invocationProtocol:   state.deployConfig?.invocationProtocol   ?? (state.protocol === "a2a" ? "a2a" : "http-rest"),
    listingName:          state.deployConfig?.listingName          ?? state.agentName ?? "",
    listingCategory:      state.deployConfig?.listingCategory      ?? "Productivity",
    shortTagline:         state.deployConfig?.shortTagline         ?? "",
    longDescription:      state.deployConfig?.longDescription      ?? "",
    tags:                 state.deployConfig?.tags                 ?? [],
    visibility:           state.deployConfig?.visibility           ?? "private",
    version:              state.deployConfig?.version              ?? "0.1.0",
    releaseChannel:       state.deployConfig?.releaseChannel       ?? "dev",
    releaseNotes:         state.deployConfig?.releaseNotes         ?? "",
    rolloutStrategy:      state.deployConfig?.rolloutStrategy      ?? "instant",
    concurrency:          state.deployConfig?.concurrency          ?? 20,
    requestTimeout:       state.deployConfig?.requestTimeout       ?? 60,
    maxSession:           state.deployConfig?.maxSession           ?? 30,
    minReplicas:          state.deployConfig?.minReplicas          ?? 1,
    maxReplicas:          state.deployConfig?.maxReplicas          ?? 5,
    scaleToZero:          state.deployConfig?.scaleToZero          ?? true,
    accessLevel:          state.deployConfig?.accessLevel          ?? "anyone",
    exposeRestEndpoint:   state.deployConfig?.exposeRestEndpoint   ?? true,
    rateLimitPerUser:     state.deployConfig?.rateLimitPerUser     ?? 60,
    perSessionMessageCap: state.deployConfig?.perSessionMessageCap ?? 200,
    loggingLevel:         state.deployConfig?.loggingLevel         ?? "info",
    traceSampling:        state.deployConfig?.traceSampling        ?? 20,
    auditLogRetention:    state.deployConfig?.auditLogRetention    ?? 90,
    errorBudgetThreshold: state.deployConfig?.errorBudgetThreshold ?? 1,
    alertChannel:         state.deployConfig?.alertChannel         ?? "#agent-alerts",
    redactPii:            state.deployConfig?.redactPii            ?? true,
    telemetryExpanded:    true,
    enableTelemetry:      state.deployConfig?.enableTelemetry      ?? false,
  });

  const [metrics, setMetrics] = useState<string[]>(() => {
    if (state.successMetrics?.length) return [...state.successMetrics];
    const fromPerf = (state.performanceStats ?? []).map((s) => s.label).filter(Boolean);
    return fromPerf.length > 0 ? fromPerf : [""];
  });
  const [agentPattern, setAgentPattern] = useState(state.agentPattern ?? "assistant");

  const [modelExpert, setModelExpert] = useState<ModelExpertState>(() => ({
    primaryModel:     state.modelExpert?.primaryModel     ?? DEFAULT_MODEL_EXPERT.primaryModel,
    fallbackModel:    state.modelExpert?.fallbackModel    ?? DEFAULT_MODEL_EXPERT.fallbackModel,
    contextWindow:    state.modelExpert?.contextWindow    ?? DEFAULT_MODEL_EXPERT.contextWindow,
    temperature:      state.modelExpert?.temperature      ?? DEFAULT_MODEL_EXPERT.temperature,
    maxTokens:        state.modelExpert?.maxTokens        ?? DEFAULT_MODEL_EXPERT.maxTokens,
    autonomyLevel:    state.modelExpert?.autonomyLevel    ?? DEFAULT_MODEL_EXPERT.autonomyLevel,
    extendedThinking: state.modelExpert?.extendedThinking ?? DEFAULT_MODEL_EXPERT.extendedThinking,
    retryPolicy:      state.modelExpert?.retryPolicy      ?? DEFAULT_MODEL_EXPERT.retryPolicy,
    planning:         state.modelExpert?.planning         ?? DEFAULT_MODEL_EXPERT.planning,
    maxSteps:         state.modelExpert?.maxSteps         ?? DEFAULT_MODEL_EXPERT.maxSteps,
  }));

  const [knowledgeExpert, setKnowledgeExpert] = useState<KnowledgeExpertState>(() => ({
    retrievalStrategy:     state.knowledgeExpert?.retrievalStrategy     ?? DEFAULT_KNOWLEDGE_EXPERT.retrievalStrategy,
    freshnessWindowDays:   state.knowledgeExpert?.freshnessWindowDays   ?? DEFAULT_KNOWLEDGE_EXPERT.freshnessWindowDays,
    alwaysCiteSources:     state.knowledgeExpert?.alwaysCiteSources     ?? DEFAULT_KNOWLEDGE_EXPERT.alwaysCiteSources,
    reranking:             state.knowledgeExpert?.reranking             ?? DEFAULT_KNOWLEDGE_EXPERT.reranking,
    chunkSize:             state.knowledgeExpert?.chunkSize             ?? DEFAULT_KNOWLEDGE_EXPERT.chunkSize,
    topK:                  state.knowledgeExpert?.topK                  ?? DEFAULT_KNOWLEDGE_EXPERT.topK,
    memoryShortTerm:       state.knowledgeExpert?.memoryShortTerm       ?? DEFAULT_KNOWLEDGE_EXPERT.memoryShortTerm,
    memoryLongTerm:        state.knowledgeExpert?.memoryLongTerm        ?? DEFAULT_KNOWLEDGE_EXPERT.memoryLongTerm,
    memoryScope:           state.knowledgeExpert?.memoryScope           ?? DEFAULT_KNOWLEDGE_EXPERT.memoryScope,
    retentionWindow:       state.knowledgeExpert?.retentionWindow       ?? DEFAULT_KNOWLEDGE_EXPERT.retentionWindow,
    memoryScopeGovernance: state.knowledgeExpert?.memoryScopeGovernance ?? DEFAULT_KNOWLEDGE_EXPERT.memoryScopeGovernance,
    piiHandling:           state.knowledgeExpert?.piiHandling           ?? DEFAULT_KNOWLEDGE_EXPERT.piiHandling,
    dataResidency:         state.knowledgeExpert?.dataResidency         ?? DEFAULT_KNOWLEDGE_EXPERT.dataResidency,
    allowUserOptOut:       state.knowledgeExpert?.allowUserOptOut       ?? DEFAULT_KNOWLEDGE_EXPERT.allowUserOptOut,
  }));

  // If mode changes and currentStep no longer exists in new order, reset
  useEffect(() => {
    if (!SIMPLE_STEP_ORDER.includes(currentStep)) {
      setCurrentStep(SIMPLE_STEP_ORDER[0]);
      setCompletedSteps(new Set());
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const currentIndex = SIMPLE_STEP_ORDER.indexOf(currentStep);
  const isFirst = currentIndex === 0;
  const isLast  = currentIndex === SIMPLE_STEP_ORDER.length - 1;

  const validationCtx: StepValidationContext = {
    state,
    users,
    instructions,
    intelligenceModel,
    guardrails,
    deployListingName: deploy.listingName,
  };

  const currentStepValidation = validateStep(currentStep, validationCtx);
  const isCurrentStepValid = currentStepValidation.valid;
  const isContinueDisabled = isLast
    ? !validateStep("review", validationCtx).valid
    : !isCurrentStepValid;

  const goTo = (step: SimpleStep) => {
    if (
      !canNavigateToStep(
        currentStep,
        step,
        SIMPLE_STEP_ORDER,
        completedSteps,
        validationCtx,
      )
    ) {
      return;
    }
    // Keep existing checkpoints; when jumping forward, mark all prior steps done.
    setCompletedSteps((prev) =>
      withStepsCompletedBefore(prev, SIMPLE_STEP_ORDER, step),
    );
    setCurrentStep(step);
  };

  // ── Build merged AgentCreationState ────────────────────────────────────────
  const buildMergedState = (): AgentCreationState => {
    const parts: string[] = [instructions.systemPrompt.trim()];
    if (instructions.tone || instructions.style) {
      parts.push(`\n## Response Style\n- Tone: ${instructions.tone}\n- Format: ${instructions.style}`);
    }
    if (instructions.examples.trim()) {
      parts.push(`\n## Examples\n${instructions.examples.trim()}`);
    }
    if (instructions.guardrails.trim()) {
      parts.push(`\n## In-Prompt Guardrails\n${instructions.guardrails.trim()}`);
    }
    const compositeInstructions = parts.join("\n");

    return {
      ...state,
      instructions: compositeInstructions,
      simpleInstructions: {
        systemPrompt: instructions.systemPrompt,
        tone:         instructions.tone,
        style:        instructions.style,
        examples:     instructions.examples,
        guardrails:   instructions.guardrails,
      },
      intelligenceModel: intelligenceModel || state.intelligenceModel,
      modelExpert: mode === "expert" ? {
        primaryModel:     intelligenceModel || modelExpert.primaryModel,
        fallbackModel:    modelExpert.fallbackModel || undefined,
        contextWindow:    modelExpert.contextWindow,
        temperature:      modelExpert.temperature,
        maxTokens:        modelExpert.maxTokens,
        autonomyLevel:    modelExpert.autonomyLevel,
        extendedThinking: modelExpert.extendedThinking,
        retryPolicy:      modelExpert.retryPolicy,
        planning:         modelExpert.planning,
        maxSteps:         modelExpert.maxSteps,
      } : state.modelExpert,
      knowledgeExpert: mode === "expert" ? {
        retrievalStrategy:     knowledgeExpert.retrievalStrategy,
        freshnessWindowDays:   knowledgeExpert.freshnessWindowDays,
        alwaysCiteSources:     knowledgeExpert.alwaysCiteSources,
        reranking:             knowledgeExpert.reranking,
        chunkSize:             knowledgeExpert.chunkSize,
        topK:                  knowledgeExpert.topK,
        memoryShortTerm:       knowledgeExpert.memoryShortTerm,
        memoryLongTerm:        knowledgeExpert.memoryLongTerm,
        memoryScope:           knowledgeExpert.memoryScope,
        retentionWindow:       knowledgeExpert.retentionWindow,
        memoryScopeGovernance: knowledgeExpert.memoryScopeGovernance,
        piiHandling:           knowledgeExpert.piiHandling,
        dataResidency:         knowledgeExpert.dataResidency,
        allowUserOptOut:       knowledgeExpert.allowUserOptOut,
      } : state.knowledgeExpert,
      enabledTools: mode === "expert" ? Array.from(enabledTools) : state.enabledTools,
      deployConfig: mode === "expert" ? {
        environment:          deploy.environment,
        invocationProtocol:   deploy.invocationProtocol,
        listingName:          deploy.listingName,
        listingCategory:      deploy.listingCategory,
        shortTagline:         deploy.shortTagline,
        longDescription:      deploy.longDescription,
        tags:                 deploy.tags,
        visibility:           deploy.visibility,
        version:              deploy.version,
        releaseChannel:       deploy.releaseChannel,
        releaseNotes:         deploy.releaseNotes,
        rolloutStrategy:      deploy.rolloutStrategy,
        concurrency:          deploy.concurrency,
        requestTimeout:       deploy.requestTimeout,
        maxSession:           deploy.maxSession,
        minReplicas:          deploy.minReplicas,
        maxReplicas:          deploy.maxReplicas,
        scaleToZero:          deploy.scaleToZero,
        accessLevel:          deploy.accessLevel,
        exposeRestEndpoint:   deploy.exposeRestEndpoint,
        rateLimitPerUser:     deploy.rateLimitPerUser,
        perSessionMessageCap: deploy.perSessionMessageCap,
        loggingLevel:         deploy.loggingLevel,
        traceSampling:        deploy.traceSampling,
        auditLogRetention:    deploy.auditLogRetention,
        errorBudgetThreshold: deploy.errorBudgetThreshold,
        alertChannel:         deploy.alertChannel,
        redactPii:            deploy.redactPii,
        enableTelemetry:      deploy.enableTelemetry,
      } : state.deployConfig,
      knowledgeFiles: knowledgeFiles.length > 0 ? knowledgeFiles : undefined,
      connectors:     connectors.length > 0 ? connectors : undefined,
      protocol:       deploy.invocationProtocol === "http-rest" ? "http" : "a2a",
      audience:       users.map((u) => `${u.name} (${u.role ?? "viewer"})`),
      agentUsers:     users.map((u) => ({
        name: u.name,
        user_id: u.id,
        permission: (u.role ?? "viewer").toLowerCase(),
      })),
      agentPattern:   agentPattern || undefined,
      successMetrics: metrics.map((m) => m.trim()).filter(Boolean),
      performanceStats: (() => {
        const cleaned = metrics.map((m) => m.trim()).filter(Boolean);
        return cleaned.length > 0
          ? cleaned.map((m) => ({ label: m, value: "" }))
          : state.performanceStats;
      })(),
      simpleGuardrails: {
        policies:          guardrails.policies.length ? guardrails.policies : undefined,
        guardrailsText:    guardrails.guardrailsText    || undefined,
        escalationContact: guardrails.escalationContact || undefined,
        condition:         guardrails.condition         || undefined,
        reviewer:          guardrails.reviewer          || undefined,
        action:            guardrails.action            || undefined,
      },
    };
  };

  const handleNext = () => {
    if (!isCurrentStepValid && !isLast) return;
    if (isLast) {
      if (!validateStep("review", validationCtx).valid) return;
      const merged = buildMergedState();
      onStateChange(() => merged);
      onFinish?.(merged);
    } else {
      // Checkpoint the current tab, then move to the next.
      setCompletedSteps((prev) => withStepCompleted(prev, currentStep));
      setCurrentStep(SIMPLE_STEP_ORDER[currentIndex + 1]);
    }
  };

  /** Knowledge is optional — Skip advances without requiring uploads. */
  const handleSkip = () => {
    if (currentStep !== "knowledge" || isLast) return;
    setCompletedSteps((prev) => withStepCompleted(prev, currentStep));
    setCurrentStep(SIMPLE_STEP_ORDER[currentIndex + 1]);
  };

  const handlePrevious = () => {
    if (!isFirst) {
      // Keep checkpoints when going back — only change the active step.
      setCurrentStep(SIMPLE_STEP_ORDER[currentIndex - 1]);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case "description":
        return (
          <DescriptionStep
            state={state}
            onStateChange={onStateChange}
            users={users}
            onUsersChange={setUsers}
            mode={mode}
            metrics={metrics}
            onMetricsChange={setMetrics}
            agentPattern={agentPattern}
            onAgentPatternChange={setAgentPattern}
          />
        );
      case "instructions":
        return <InstructionsStep value={instructions} onChange={setInstructions} />;
      case "model":
        return (
          <ModelStep
            protocol={state.protocol ?? "http"}
            intelligenceModel={intelligenceModel}
            onIntelligenceModelChange={setIntelligenceModel}
            mode={mode}
            modelExpert={modelExpert}
            onModelExpertChange={setModelExpert}
          />
        );
      case "knowledge":
        return (
          <KnowledgeStep
            files={knowledgeFiles}
            onFilesChange={setKnowledgeFiles}
            mode={mode}
            knowledgeExpert={knowledgeExpert}
            onKnowledgeExpertChange={setKnowledgeExpert}
          />
        );
      case "connectors":
        return <ConnectorsStep selected={connectors} onChange={setConnectors} />;
      case "tools":
        return <ToolsStep enabled={enabledTools} onChange={setEnabledTools} />;
      case "skills":
        return <PlaceholderStep label="Skills" subtitle="Define reusable skills for the agent." />;
      case "guardrails":
        return <GuardrailsStep value={guardrails} onChange={setGuardrails} />;
      case "deploy": {
        const checklist = [
          { label: "Identity set",                   done: !!(state.agentName?.trim()) },
          { label: "Instructions present",           done: !!(instructions.systemPrompt?.trim()) },
          { label: "Model selected",                  done: true },
          { label: "Knowledge configured",            done: knowledgeFiles.length > 0 },
          { label: "Policies set",                    done: guardrails.policies.length > 0 },
          { label: "At least one connector or tool", done: connectors.length > 0 },
          { label: "Evaluation passed (mock)",        done: true },
        ];
        return (
          <DeployStep
            value={deploy}
            onChange={setDeploy}
            checklistItems={checklist}
            onSaveDraft={onSaveDraft ? () => onSaveDraft(buildMergedState()) : undefined}
          />
        );
      }
      case "review":
        return (
          <ReviewStep
            state={state}
            users={users}
            instructions={instructions}
            guardrails={guardrails}
            metrics={metrics}
            agentPattern={agentPattern}
            knowledgeFiles={knowledgeFiles}
            onFix={goTo}
          />
        );
    }
  };

  return (
    <div className="simple-builder">
      <SimpleSidebar
        currentStep={currentStep}
        completedSteps={completedSteps}
        onStepClick={goTo}
        stepOrder={SIMPLE_STEP_ORDER}
        modeTitle={mode === "expert" ? "Expert builder" : "Simple builder"}
        canNavigateTo={(step) =>
          canNavigateToStep(
            currentStep,
            step,
            SIMPLE_STEP_ORDER,
            completedSteps,
            validationCtx,
          )
        }
      />

      <div className="simple-builder__content">
        {/* Same decorative background as /home — content area only, not sidebar */}
        <div className="simple-builder__bg" aria-hidden="true">
          <img
            src={themeMode === "dark" ? img("home-bg-dark.svg") : img("home-bg.svg")}
            alt=""
            className="simple-builder__bg-img"
          />
        </div>

        <Breadcrumb
          currentStep={currentStep}
          stepOrder={SIMPLE_STEP_ORDER}
          modeTitle={mode === "expert" ? "Expert builder" : "Simple builder"}
        />

        <div className="simple-builder__main">
          {renderStep()}
        </div>

        {/* Bottom navigation */}
        <div className="simple-builder__nav">
          <button
            type="button"
            className="simple-builder__nav-btn simple-builder__nav-btn--ghost"
            onClick={handlePrevious}
            disabled={isFirst}
          >
            Previous
          </button>
          <div className="simple-builder__nav-right">
            {!isEditMode && (
              <button
                type="button"
                className="simple-builder__nav-btn simple-builder__nav-btn--secondary"
                onClick={() => onSaveDraft?.(buildMergedState())}
                disabled={!state.agentName?.trim()}
              >
                Save draft
              </button>
            )}
            {currentStep === "knowledge" && (
              <button
                type="button"
                className="simple-builder__nav-btn simple-builder__nav-btn--secondary"
                onClick={handleSkip}
              >
                Skip
              </button>
            )}
            <button
              type="button"
              className="simple-builder__nav-btn simple-builder__nav-btn--primary"
              onClick={handleNext}
              disabled={isContinueDisabled}
              title={
                isContinueDisabled
                  ? currentStepValidation.message ?? "Complete required fields to continue."
                  : undefined
              }
            >
              {isLast ? "Save & Finish" : "Continue"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentCreation;
