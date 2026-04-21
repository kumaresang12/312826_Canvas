import type { FC } from "react";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useUpdateJourneyDraft } from "../api/session-api";
import { usePostCustomMessage } from "../contexts/CustomMessageContext";
import { useProjects } from "../contexts/ProjectsContext";
import correctIcon from "../icons/correct.svg";
import gitMergeIcon from "../icons/git-merge.svg";
import xIcon from "../icons/x.svg";
import {
  useCanvasSessionStore,
  useDraftStreamStore,
  useRightPanel,
  useStrategyFlowStore,
} from "../stores";
import type {
  StrategyFlowDocument,
  StrategyFlowStep,
} from "../utils/journeyFlowTypes";
import {
  getStepDisplayDescription,
  getStepDisplayTitle,
} from "../utils/journeyFlowTypes";

import AgentMarketplaceGrid from "./AgentMarketplaceGrid";
import StepAgent from "./StepAgent";
import StepExecutionHistory from "./StepExecutionHistory";
import StepOverview, {
  getInitialStepOverviewFormData,
  type StepOverviewFormData,
  type Step as StepOverviewType,
} from "./StepOverview";
import StepTabs, { type StepTabId } from "./StepTabs";
import AssignMembers from "./step-configuration/assign-members/AssignMembers";
import StepActivityLog from "./step-configuration/step-activity-log/StepActivityLog";

interface StepsListProps {
  selectedStepId?: string | null;
  onStepSelect?: (step: StrategyFlowStep) => void;
  /** When true, only the header row is visible (e.g. when Preview mode shows content panel). */
  collapsed?: boolean;
  chatSessionId?: string;
  /** Fallback step data for hierarchical V3 steps not in the flat store. */
  stepFallback?: StrategyFlowStep | null;
}

/**
 * StepsList Component
 *
 * Displays a list of all steps from the central store (same journey JSON as the flowchart).
 * Shows step titles and allows selection.
 */
const StepsList: FC<StepsListProps> = ({
  selectedStepId,
  onStepSelect: _onStepSelect,
  collapsed = false,
  chatSessionId,
  stepFallback,
}: StepsListProps) => {
  const {
    openStepConfig: _openStepConfig,
    activeStepId,
    setContentProps,
    contentProps,
  } = useRightPanel();
  const {
    document: storeDocument,
    updateDocument,
    getDocumentOrEmpty,
  } = useStrategyFlowStore();
  const { hasCreatedProject: _hasCreatedProject, projects } = useProjects();
  const journeyId = useCanvasSessionStore((s) => s.journeyId);
  const sessionProjectId = useCanvasSessionStore((s) => s.projectId);
  const updateJourneyDraft = useUpdateJourneyDraft();
  const draftStreamHandlers = useDraftStreamStore((s) => s.handlers);
  const [isSaving, setIsSaving] = useState(false);
  const postCustomMessage = usePostCustomMessage();
  const [stepsListHeightVh, setStepsListHeightVh] = useState(50);
  const dragStartRef = useRef<{ y: number; heightVh: number } | null>(null);
  const resolvedActiveStepId = selectedStepId ?? activeStepId;

  // --- Begin embedded StepConfigPanel logic ---
  // Resolve current step from central store (mirrors StepConfigPanel behavior)
  const step = useMemo(() => {
    if (!resolvedActiveStepId) return stepFallback ?? null;
    const fromStore = storeDocument?.steps?.find((s) => s.id === resolvedActiveStepId) ?? null;
    return fromStore ?? stepFallback ?? null;
  }, [storeDocument, resolvedActiveStepId, stepFallback]);

  const [activeTab, setActiveTab] = useState<StepTabId>("overview");

  // Auto-select tab when initialTab is passed via contentProps (e.g. from step menu "Assign Members")
  useEffect(() => {
    const tab = contentProps?.initialTab;
    if (
      tab === "assign-members" ||
      tab === "overview" ||
      tab === "agent" ||
      tab === "history" ||
      tab === "step-activity-log"
    ) {
      setActiveTab(tab);
    }
  }, [contentProps?.initialTab]);

  const [overviewFormData, setOverviewFormData] =
    useState<StepOverviewFormData>(getInitialStepOverviewFormData);
  const [stepUsers, setStepUsers] = useState<StrategyFlowStep["users"]>(
    () => [],
  );
  const [showAgentMarketplace, setShowAgentMarketplace] = useState(false);
  const [pendingMappedAgent, setPendingMappedAgent] = useState<
    StrategyFlowStep["agent"] | undefined
  >(undefined);

  useEffect(() => {
    if (step) {
      const executionModeValue = (step.execution_mode as string) ?? (step.executionMode as string);
      const validExecutionMode = executionModeValue === 'agent' || executionModeValue === 'human' ? executionModeValue : (step.agent ? 'agent' : 'human');

      setOverviewFormData({
        stepName: getStepDisplayTitle(step),
        description: getStepDisplayDescription(step),
        stepType: step.stepType || "",
        execution_mode: validExecutionMode,
        mappedStepId: step.mapStepId || undefined,
        selectedFile: null,
      });
      setStepUsers(step.users ?? []);
      setPendingMappedAgent(undefined);
    } else {
      setOverviewFormData(getInitialStepOverviewFormData());
      setStepUsers([]);
      setPendingMappedAgent(undefined);
    }
  }, [step]);

  const effectiveStep = useMemo(() => {
    if (!step) return null;
    if (pendingMappedAgent === undefined) return step;
    return {
      ...step,
      agent: pendingMappedAgent,
    };
  }, [step, pendingMappedAgent]);

  const handleOverviewFormChange = useCallback((data: StepOverviewFormData) => {
    setOverviewFormData(data);
  }, []);

  // If executionMode switches to human, ensure agent tab is not active
  useEffect(() => {
    if (overviewFormData.execution_mode === 'human' && activeTab === 'agent') {
      setActiveTab('overview');
    }
  }, [overviewFormData.execution_mode, activeTab]);

  const handleStepUsersUpdate = useCallback(
    (users: StrategyFlowStep["users"]) => {
      setStepUsers(users ?? []);
      const stepId = step?.id;
      if (stepId) {
        updateDocument((prev) => ({
          ...prev,
          steps: prev.steps.map((s) =>
            s.id === stepId ? { ...s, users: users ?? [] } : s,
          ),
        }));
      }
    },
    [step?.id, updateDocument],
  );

  // Prepare available steps for mapped-step dropdown
  const availableSteps: StepOverviewType[] = useMemo(() => {
    const doc = storeDocument ?? getDocumentOrEmpty();
    return doc.steps
      .filter((s) => s.parentStepId === null || s.parentStepId === "")
      .sort((a, b) => a.order - b.order)
      .map((s) => ({ id: s.id, name: getStepDisplayTitle(s), order: s.order }));
  }, [storeDocument]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollIndicatorTop, setScrollIndicatorTop] = useState(0);
  const INDICATOR_HEIGHT = 77;
  const assignSaveRef = useRef<(() => Promise<void>) | null>(null);

  const calculateScrollIndicator = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const scrollableHeight = scrollHeight - clientHeight;

    if (scrollableHeight <= 0) {
      setScrollIndicatorTop(0);
      return;
    }

    const scrollPercentage = scrollTop / scrollableHeight;
    const availableHeight = clientHeight - INDICATOR_HEIGHT;
    const top = scrollPercentage * availableHeight;

    setScrollIndicatorTop(Math.max(0, Math.min(top, availableHeight)));
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      requestAnimationFrame(calculateScrollIndicator);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    calculateScrollIndicator();

    const resizeObserver = new ResizeObserver(calculateScrollIndicator);
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener("scroll", handleScroll);
      resizeObserver.disconnect();
    };
  }, [calculateScrollIndicator, activeTab]);

  const renderConfigContent = () => {
    switch (activeTab) {
      case "overview":
        return (
          <StepOverview
            formData={overviewFormData}
            onFormChange={handleOverviewFormChange}
            step={step}
            steps={availableSteps}
          />
        );
      case "agent":
        return (
          <StepAgent
            step={effectiveStep}
            committedAgent={step?.agent ?? null}
            onSelectPendingAgent={(agent) => {
              // Set the pending mapped agent so Save can commit it
              setPendingMappedAgent(agent as StrategyFlowStep["agent"]);
            }}
          />
        );
      // case "users":
      //   return (
      //     <StepUsers
      //       step={step ? { ...step, users: stepUsers } : null}
      //       onUpdateUsers={(u) => handleStepUsersUpdate(u)}
      //     />
      //   );
      case "assign-members":
        return (
          <AssignMembers
            onMembersChange={(m) =>
              handleStepUsersUpdate(m as StrategyFlowStep["users"])
            }
            onRegisterSave={(fn) => {
              assignSaveRef.current = fn;
              console.debug(
                "[StepsList] assign-members save handler registered",
              );
            }}
            taskMeta={
              contentProps?.taskMeta ?? (() => {
                const projId = sessionProjectId ?? "";
                const proj = projects.find((p) => p.project_id === projId);
                const phaseObj = storeDocument?.phases?.find(
                  (p) => p.id === step?.phaseId,
                ) ?? null;
                return {
                  project_id: projId,
                  project_name: proj?.project_name ?? "",
                  chat_id: chatSessionId ?? "",
                  journey_id: journeyId ?? "",
                  step_id: step?.id ?? "",
                  step_name:
                    overviewFormData.stepName ??
                    (step ? getStepDisplayTitle(step) : ""),
                  phase: phaseObj
                    ? {
                        phase_id: phaseObj.id ?? "",
                        phase_name: phaseObj.phaseName ?? phaseObj.title ?? "",
                      }
                    : undefined,
                };
              })()
            }
          />
        );
       case "step-activity-log":
        return <StepActivityLog />;
      case "history":
        return <StepExecutionHistory />;
      default:
        return null;
    }
  };

  const handleSave = useCallback(async () => {
    const stepId = step?.id;
    if (!stepId) return;

    const hasPendingAgentSelection = pendingMappedAgent !== undefined;
    const resolvedAgent = hasPendingAgentSelection
      ? pendingMappedAgent
      : (step.agent ?? null);
    const nextStatus = resolvedAgent ? "ready" : "review";
    const assignedAgentName = resolvedAgent?.name?.trim();
    const stepName = (
      overviewFormData.stepName || getStepDisplayTitle(step)
    ).trim();

    // Manually added steps (+ Add Step / Add Sub-Step) must send mapStepId: null.
    // Use form value only for steps that originally had a mapStepId from API/LLM.
    const isManuallyAddedStep =
      step.mapStepId === null || step.mapStepId === undefined;
    const resolvedMapStepId = isManuallyAddedStep
      ? null
      : (overviewFormData.mappedStepId ?? step.mapStepId ?? null);
    const hasDescription = overviewFormData.description.trim().length > 0;
    const hasMappedStep = resolvedMapStepId != null && String(resolvedMapStepId).trim().length > 0;
    const hasDefinitionDetails = hasDescription && (isManuallyAddedStep || hasMappedStep);
    const nextDefinitionStatus =
      typeof step.definitionStatus === 'string' || isManuallyAddedStep
        ? hasDefinitionDetails
          ? 'defined'
          : 'draft'
        : undefined;

    const nextDoc = storeDocument
      ? {
          ...storeDocument,
          steps: storeDocument.steps.map((s) =>
            s.id === stepId
              ? {
                  ...s,
                  title: overviewFormData.stepName,
                  description: overviewFormData.description,
                  stepType: overviewFormData.stepType,
                  execution_mode: overviewFormData.execution_mode,
                  mapStepId: resolvedMapStepId,
                  users: stepUsers ?? [],
                  agent: resolvedAgent,
                  status: nextStatus,
                  ...(nextDefinitionStatus !== undefined ? { definitionStatus: nextDefinitionStatus } : {}),
                }
              : s,
          ),
        }
      : null;

    if (nextDoc) {
      updateDocument(() => nextDoc as StrategyFlowDocument);
    }

    if (hasPendingAgentSelection && assignedAgentName && stepName) {
      window.dispatchEvent(
        new CustomEvent("step-agent-assigned-stream", {
          detail: {
            stepName,
            agentName: assignedAgentName,
            chatSessionId,
          },
        }),
      );
      // Call custom API so message is stored in conversation history; do not add to chat UI (grey bubble only)
      const customMessage = `Assigned ${assignedAgentName} to step "${stepName}"`;
      void postCustomMessage(customMessage, { addToChat: false });
    }

    if (journeyId && nextDoc) {
      setIsSaving(true);
      try {
        const draftPromise = updateJourneyDraft(
          journeyId,
          nextDoc as Record<string, unknown>,
          undefined,
          draftStreamHandlers ?? undefined,
        );

        // Run assign-members POST in parallel with the draft save — no need to wait for draft first
        const assignPromise =
          activeTab === "assign-members" && assignSaveRef.current
            ? assignSaveRef.current().catch((err) => {
                console.error("[StepsList] assign-members save failed", err);
              })
            : Promise.resolve();

        await Promise.all([draftPromise, assignPromise]);
      } catch (err) {
        console.warn("[StepsList] Failed to save journey draft:", err);
      } finally {
        setIsSaving(false);
      }
    } else if (activeTab === "assign-members" && assignSaveRef.current) {
      // No journey draft to save but still fire assign-members POST
      setIsSaving(true);
      try {
        await assignSaveRef.current();
      } catch (err) {
        console.error("[StepsList] assign-members save failed", err);
      } finally {
        setIsSaving(false);
      }
    }

    setContentProps?.(undefined);
  }, [
    step?.id,
    step?.agent,
    overviewFormData,
    stepUsers,
    pendingMappedAgent,
    storeDocument,
    journeyId,
    draftStreamHandlers,
    chatSessionId,
    activeTab,
    updateDocument,
    updateJourneyDraft,
    setContentProps,
    postCustomMessage,
  ]);

  const handleMapAgentFromMarketplace = useCallback(
    (agent: StrategyFlowStep["agent"]) => {
      // Instead of mutating the flow document immediately,
      // just set it as pending and hide the marketplace view.
      // Saving the panel will actually apply mapping.
      setPendingMappedAgent(agent);
      setShowAgentMarketplace(false);
    },
    [],
  );

  const handleStepsListDragStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = { y: e.clientY, heightVh: stepsListHeightVh };
    },
    [stepsListHeightVh],
  );

  const handlePointerMove = useCallback((e: PointerEvent) => {
    const start = dragStartRef.current;
    if (start === null) return;

    const deltaY = start.y - e.clientY;
    const deltaVh = (deltaY / window.innerHeight) * 100;
    const next = Math.min(80, Math.max(20, start.heightVh + deltaVh));
    setStepsListHeightVh(next);
  }, []);

  const handlePointerUp = useCallback(() => {
    dragStartRef.current = null;
  }, []);

  useEffect(() => {
    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("pointercancel", handlePointerUp);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [handlePointerMove, handlePointerUp]);

  const headerBlock = (
    <div className="p-2 pb-3 border-b border-border-default bg-bg-white shrink-0 border-t-2 border-t-primary rounded-t-md">
      <div className="flex items-center justify-between gap-2 pt-2 px-[14px]">
        <div className="flex items-center gap-2">
          <img
            src={gitMergeIcon}
            alt=""
            width="20"
            height="20"
            aria-hidden="true"
          />
          <div className="flex flex-col leading-4 not-italic">
            <p className="font-graphik font-medium text-text-primary text-body-sm tracking-[-0.14px] h-[16px] mb-[2px]">
              Configuration
            </p>
            <p className="font-graphik font-normal text-text-secondary text-helper tracking-[-0.12px] h-[16px]">
              {overviewFormData?.stepName?.trim()
                ? overviewFormData.stepName
                : step
                  ? getStepDisplayTitle(step)
                  : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center">
          {activeTab === "agent" && !collapsed && (
            <button
              type="button"
              onClick={() => setShowAgentMarketplace(true)}
              className="h-[32px] px-3 rounded-[4px] bg-transparent border border-primary flex items-center justify-center text-text-primary text-helper font-graphik font-medium tracking-[-0.12px] leading-normal mr-3"
            >
              Explore Agents
            </button>
          )}

          {!collapsed && (
            <>
              <button
                type="button"
                className="h-[32px] px-3 rounded-[4px] bg-transparent border border-primary flex items-center justify-center text-text-primary text-helper font-graphik font-medium tracking-[-0.12px] leading-normal"
              >
                Approve Step
              </button>
              <div className="mx-3 h-[25.5px] w-px bg-border-default" />
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={isSaving}
                aria-label={isSaving ? "Saving step" : "Save step"}
                className="flex items-center justify-center w-8 h-8 rounded-[100px] border border-border-default p-0 transition-colors text-text-secondary hover:bg-bg-hover-light disabled:opacity-70 disabled:cursor-not-allowed mr-3"
              >
                <img
                  src={correctIcon}
                  alt=""
                  width={18}
                  height={18}
                  aria-hidden="true"
                />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setContentProps?.(undefined);
            }}
            aria-label="Close step list"
            className="flex items-center justify-center w-8 h-8 rounded-[100px] border border-border-default p-0 transition-colors text-text-secondary hover:bg-bg-hover-light"
          >
            <img
              src={xIcon}
              alt="Close"
              width={18}
              height={18}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </div>
  );

  if (collapsed) {
    return (
      <div className="flex flex-col h-full w-full bg-bg-white flex-1">
        {headerBlock}
      </div>
    );
  }

  return (
    <div
      className="flex flex-col h-full w-full bg-bg-white flex-1"
      // style={{ height: `${stepsListHeightVh}vh` }}
    >
      <div
        className="border-t-1 border-t-primary cursor-n-resize hover:border-t-opacity-80 transition-all shrink-0"
        style={{ height: "1px" }}
        onPointerDown={handleStepsListDragStart}
        aria-label="Resize steps list"
      />
      {headerBlock}

      <div className="flex-1 flex min-h-0">
        {/* Left vertical tabs */}
        <aside className="shrink-0 border-r border-border-muted pt-0 pb-4 bg-bg-white">
            <StepTabs
              activeTab={activeTab}
              onTabChange={setActiveTab}
              orientation="vertical"
              allowAgent={overviewFormData.execution_mode === 'agent'}
              allowStepActivityLog
            />
        </aside>

        {/* Right content area */}
        <div className="flex-1 relative overflow-hidden">
          <div
            ref={scrollContainerRef}
            className="h-full overflow-y-auto py-3 px-spacing-xxl [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]"
          >
            {showAgentMarketplace ? (
              <div className="h-full min-h-0">
                <AgentMarketplaceGrid
                  onBack={() => setShowAgentMarketplace(false)}
                  onUseAgent={handleMapAgentFromMarketplace}
                />
              </div>
            ) : (
              renderConfigContent()
            )}
          </div>
          <div
            className="absolute right-0 w-size-hairline bg-border-default pointer-events-none"
            style={{
              top: `${scrollIndicatorTop}px`,
              height: INDICATOR_HEIGHT,
              transition: "top 100ms",
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default StepsList;
