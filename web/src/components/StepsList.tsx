import type { FC } from "react";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

import {
  type JourneyExecutionTimingResponse,
  useGetJourneyDraft,
  useGetJourneyExecutionTiming,
  useUpdateJourneyDraft,
} from "../api/session-api";
import { usePostCustomMessage } from "../contexts/CustomMessageContext";
import { useProjects } from "../contexts/ProjectsContext";
import correctIcon from "../icons/correct.svg";
import clockStopwatchIcon from "../icons/clock-stopwatch.svg";
import gitMergeIcon from "../icons/git-merge.svg";
import xIcon from "../icons/x.svg";
import {
  useCanvasSessionStore,
  useDraftStreamStore,
  useRightPanel,
  useStrategyFlowStore,
} from "../stores";
import { useIsStepLocked } from "../stores/stepProgressStore";
import type {
  StrategyFlowDocument,
  StrategyFlowStep,
} from "../utils/journeyFlowTypes";
import {
  getStepDisplayDescription,
  getStepDisplayTitle,
} from "../utils/journeyFlowTypes";
import {
  applyStepConfigUpdateToDocument,
  getAllStepsFromFlowDocument,
} from "../utils/journeyFlowStepUpdates";

import AgentMarketplaceGrid from "./AgentMarketplaceGrid";
import StepAgent from "./StepAgent";
import StepOverview, {
  getInitialStepOverviewFormData,
  getStepOverviewFormErrors,
  isStepOverviewFormValid,
  type StepOverviewFormData,
  type Step as StepOverviewType,
} from "./StepOverview";
import StepTabs, { type StepTabId } from "./StepTabs";
import UnsavedChangesDialog from "./UnsavedChangesDialog";
import AssignMembers from "./step-configuration/assign-members/AssignMembers";
import StepActivityLog from "./step-configuration/step-activity-log/StepActivityLog";

interface StepsListProps {
  selectedStepId?: string | null;
  selectionToken?: string | null;
  onStepSelect?: (step: StrategyFlowStep) => void;
  /** When true, only the header row is visible (e.g. when Preview mode shows content panel). */
  collapsed?: boolean;
  chatSessionId?: string;
  /** Fallback step data for hierarchical V3 steps not in the flat store. */
  stepFallback?: StrategyFlowStep | null;
  isTemplateReadOnly: boolean;
  /** Keep templates detached from projects while allowing eligible creators to edit. */
  isTemplateProjectRestricted?: boolean;
  /** Optional owner callback for panels that maintain their own selection state. */
  onClose?: () => void;
}

interface StepDraftState {
  overviewFormData: StepOverviewFormData;
  stepUsers: StrategyFlowStep["users"];
  pendingMappedAgent: StrategyFlowStep["agent"] | undefined;
  activeTab: StepTabId;
  showAgentMarketplace: boolean;
}

function getStepDraftKey(step: StrategyFlowStep | null): string | null {
  if (!step) {
    return null;
  }

  const stepRecord = step as Record<string, unknown>;
  return [
    String(step.id ?? ''),
    String(step.phaseId ?? ''),
    String(step.parentStepId ?? ''),
    String(stepRecord.stepUuid ?? ''),
    String(step.order ?? ''),
    String(step.stepIndex ?? ''),
  ].join('::');
}

function withSelectionToken(baseKey: string | null, selectionToken?: string | null): string | null {
  if (!baseKey) {
    return null;
  }
  return `${baseKey}::${selectionToken ?? ''}`;
}

function formatElapsedMilliseconds(value?: number | null): string | null {
  if (value == null || Number.isNaN(Number(value))) {
    return null;
  }

  const totalSeconds = Math.max(0, Math.floor(Number(value) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

/**
 * Builds the pristine (unedited) overview form data for a step, mirroring how the
 * config panel initializes the form from live step data. Used both to seed the form
 * and as the baseline for detecting unsaved changes.
 */
function buildStepOverviewFormData(step: StrategyFlowStep): StepOverviewFormData {
  const executionModeValue =
    (step.execution_mode as string) ?? (step.executionMode as string);
  const validExecutionMode: "agent" | "human" =
    executionModeValue === "human" ? "human" : "agent";

  return {
    stepName: getStepDisplayTitle(step),
    description: getStepDisplayDescription(step),
    stepType: step.stepType || "",
    execution_mode: validExecutionMode,
    mappedStepId: step.mapStepId || undefined,
    selectedFile: null,
  };
}

function isStepOverviewFormDataEqual(
  a: StepOverviewFormData,
  b: StepOverviewFormData,
): boolean {
  return (
    a.stepName === b.stepName &&
    a.description === b.description &&
    a.stepType === b.stepType &&
    (a.execution_mode ?? "agent") === (b.execution_mode ?? "agent") &&
    (a.mappedStepId ?? undefined) === (b.mappedStepId ?? undefined) &&
    a.selectedFile === b.selectedFile
  );
}

/**
 * Extract MIME type from filename extension
 */
function getFileType(filename: string): string {
  const lastDotIndex = filename.lastIndexOf('.');
  if (lastDotIndex <= 0 || lastDotIndex === filename.length - 1) {
    return 'application/octet-stream';
  }

  const ext = filename.slice(lastDotIndex + 1).toLowerCase();
  const mimeTypes: Record<string, string> = {
    'pdf': 'application/pdf',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'txt': 'text/plain',
    'csv': 'text/csv',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'ppt': 'application/vnd.ms-powerpoint',
    'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'zip': 'application/zip',
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

/**
 * StepsList Component
 *
 * Displays a list of all steps from the central store (same journey JSON as the flowchart).
 * Shows step titles and allows selection.
 */
const StepsList: FC<StepsListProps> = ({
  selectedStepId,
  selectionToken,
  onStepSelect: _onStepSelect,
  collapsed = false,
  chatSessionId,
  stepFallback,
  isTemplateReadOnly,
  isTemplateProjectRestricted = false,
  onClose,
}: StepsListProps) => {
  const { t } = useTranslation("journey");
  const { t: tCommon } = useTranslation("common");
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
  const getJourneyDraft = useGetJourneyDraft();
  const draftStreamHandlers = useDraftStreamStore((s) => s.handlers);
  const getJourneyExecutionTiming = useGetJourneyExecutionTiming();
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);
  const postCustomMessage = usePostCustomMessage();
  const [journeyTiming, setJourneyTiming] =
    useState<JourneyExecutionTimingResponse | null>(null);
  const [stepsListHeightVh, setStepsListHeightVh] = useState(50);
  const dragStartRef = useRef<{ y: number; heightVh: number } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const resolvedActiveStepId = selectedStepId ?? activeStepId;

  useEffect(() => {
    let isCancelled = false;

    if (!journeyId) {
      setJourneyTiming(null);
      return;
    }

    void getJourneyExecutionTiming(journeyId)
      .then((timing) => {
        if (!isCancelled) {
          setJourneyTiming(timing);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setJourneyTiming(null);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [getJourneyExecutionTiming, journeyId]);

  // --- Begin embedded StepConfigPanel logic ---
  // Resolve current step from central store (mirrors StepConfigPanel behavior).
  //
  // Priority rules:
  // 1. Start from the hierarchical fallback when it matches the active step so we keep
  //    V3-only fields such as agent_matches, primaryAgent, etc.
  // 2. Overlay the live store step when it exists so document edits and other saves render
  //    immediately instead of staying on a stale snapshot.
  // 3. If neither matches, return null.
  const step = useMemo(() => {
    if (!resolvedActiveStepId) return stepFallback ?? null;
    const fromStore = storeDocument?.steps?.find((s) => s.id === resolvedActiveStepId) ?? null;
    if (stepFallback && stepFallback.id === resolvedActiveStepId) {
      return fromStore ? { ...stepFallback, ...fromStore } : stepFallback;
    }
    return fromStore ?? stepFallback ?? null;
  }, [storeDocument, resolvedActiveStepId, stepFallback]);
  const isStepLocked = useIsStepLocked(
    step ? { stepUuid: step.stepUuid, id: step.id, stepIndex: step.stepIndex, status: step.status } : null,
  );
  const stepDraftKey = useMemo(
    () => withSelectionToken(getStepDraftKey(step), selectionToken),
    [step, selectionToken],
  );

  const [activeTab, setActiveTab] = useState<StepTabId>("overview");

  // Auto-select tab when initialTab is passed via contentProps (e.g. from step menu "Assign Members")
  useEffect(() => {
    const tab = contentProps?.initialTab;
    if (
      tab === "assign-members" ||
      tab === "overview" ||
      tab === "agent" ||
      tab === "history"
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
  const stepDraftsRef = useRef<Record<string, StepDraftState>>({});
  const currentDraftRef = useRef<StepDraftState>({
    overviewFormData: getInitialStepOverviewFormData(),
    stepUsers: [],
    pendingMappedAgent: undefined,
    activeTab: "overview",
    showAgentMarketplace: false,
  });
  const lastStepDraftKeyRef = useRef<string | null>(null);
  /**
   * Tracks which stepDraftKey the form has been fully initialized for.
   * Set to the key after the form is populated from step API data (or a saved draft).
   * Used to guard against saving the blank initial form state when `step` gets a new
   * object reference before the first initialization has run (same-step re-click).
   */
  const initializedForKeyRef = useRef<string | null>(null);

  // Reset tracking refs on each unmount.
  //
  // React Strict Mode (dev) mounts → unmounts → remounts every component. On remount,
  // all useState values reset to their initial (empty) values, but useRef values
  // persist. Without this cleanup, the second mount sees:
  //   - lastStepDraftKeyRef  = K  (persisted, non-null)
  //   - initializedForKeyRef = K  (persisted)
  //   - currentDraftRef      = {empty}  (synced from reset state before init fires)
  // which causes the same-key save path to write the empty form into stepDraftsRef[K]
  // and immediately restore it — producing blank fields.
  //
  // Resetting here ensures every mount starts with a clean slate so the init path
  // always populates the form from live step data on first render.
  useEffect(() => {
    return () => {
      lastStepDraftKeyRef.current = null;
      initializedForKeyRef.current = null;
    };
  }, []);

  useEffect(() => {
    currentDraftRef.current = {
      overviewFormData,
      stepUsers,
      pendingMappedAgent,
      activeTab,
      showAgentMarketplace,
    };
  }, [activeTab, overviewFormData, pendingMappedAgent, showAgentMarketplace, stepUsers]);

  useEffect(() => {
    const currentStepKey = stepDraftKey;
    const previousStepKey = lastStepDraftKeyRef.current;

    if (previousStepKey) {
      if (previousStepKey !== currentStepKey) {
        // Genuinely switching to a different step: persist the current draft so it can
        // be restored when the user navigates back to this step within the same session.
        stepDraftsRef.current[previousStepKey] = currentDraftRef.current;
      } else if (initializedForKeyRef.current === previousStepKey) {
        // Same step, `step` got a new object reference (createPanelStepFromHierarchicalStep
        // runs on every Canvas render). Persist live edits before the lookup below so they
        // are immediately found and restored rather than overwritten by API data.
        // The `initializedForKeyRef` guard ensures we only do this AFTER the form has
        // been fully populated — not while it still holds the blank initial state.
        stepDraftsRef.current[previousStepKey] = currentDraftRef.current;
      }
    }

    lastStepDraftKeyRef.current = currentStepKey;

    if (step && currentStepKey) {
      const savedDraft = stepDraftsRef.current[currentStepKey];
      if (savedDraft) {
        setOverviewFormData(savedDraft.overviewFormData);
        setStepUsers(savedDraft.stepUsers ?? []);
        setPendingMappedAgent(savedDraft.pendingMappedAgent);
        setActiveTab(savedDraft.activeTab);
        setShowAgentMarketplace(savedDraft.showAgentMarketplace);
        initializedForKeyRef.current = currentStepKey;
        return;
      }

      // No saved draft — first time seeing this step. Initialize from live step data.
      const initialFormData = buildStepOverviewFormData(step);
      const initialUsers = step.users ?? [];
      setOverviewFormData(initialFormData);
      setStepUsers(initialUsers);
      setPendingMappedAgent(undefined);
      setShowAgentMarketplace(false);
      // Sync currentDraftRef immediately so that if the effect re-fires (due to step
      // object reference change) before the ref-sync effect runs, the "same-key save"
      // path won't persist stale initial state (execution_mode: 'agent') over the
      // correct value from the API.
      currentDraftRef.current = {
        overviewFormData: initialFormData,
        stepUsers: initialUsers,
        pendingMappedAgent: undefined,
        activeTab,
        showAgentMarketplace: false,
      };
      initializedForKeyRef.current = currentStepKey;
    } else {
      initializedForKeyRef.current = null;
      setOverviewFormData(getInitialStepOverviewFormData());
      setStepUsers([]);
      setPendingMappedAgent(undefined);
      setShowAgentMarketplace(false);
    }
  }, [stepDraftKey, step]);

  const effectiveStep = useMemo(() => {
    if (!step) return null;
    if (pendingMappedAgent === undefined) return step;
    return {
      ...step,
      agent: pendingMappedAgent,
    };
  }, [step, pendingMappedAgent]);

  const selectedStepExecution = useMemo(() => {
    if (!step?.id) {
      return null;
    }

    const stepExecutionList = journeyTiming?.step_execution;
    if (!Array.isArray(stepExecutionList)) {
      return null;
    }

    const matched = stepExecutionList.find((entry) => entry.step_id === step.id);
    return matched ?? null;
  }, [journeyTiming?.step_execution, step?.id]);

  const isSelectedStepCompleted = selectedStepExecution?.status === "completed";

  const selectedStepElapsedDisplay = useMemo(
    () => formatElapsedMilliseconds(selectedStepExecution?.time_elapsed),
    [selectedStepExecution?.time_elapsed],
  );

  const handleOverviewFormChange = useCallback((data: StepOverviewFormData) => {
    setOverviewFormData(data);
  }, []);

  const isOverviewFormValid = useMemo(
    () => isStepOverviewFormValid(overviewFormData),
    [overviewFormData],
  );
  const overviewFieldErrors = useMemo(
    () => (!isOverviewFormValid ? getStepOverviewFormErrors(overviewFormData) : undefined),
    [isOverviewFormValid, overviewFormData],
  );

  // Detect unsaved edits by comparing the live form against the step's pristine values.
  // A selected upload file or pending (un-committed) agent selection also counts as unsaved.
  // Locked steps are read-only, so they can never be dirty.
  const hasUnsavedChanges = useMemo(() => {
    if (!step || isStepLocked) return false;
    if (overviewFormData.selectedFile !== null) return true;
    if (pendingMappedAgent !== undefined) return true;
    return !isStepOverviewFormDataEqual(
      overviewFormData,
      buildStepOverviewFormData(step),
    );
  }, [step, isStepLocked, overviewFormData, pendingMappedAgent]);

  const handleRemoveDocument = useCallback(
    (docId: string) => {
      if (!step?.id || !storeDocument) {
        console.warn("[StepsList] Cannot remove document: step or storeDocument is missing");
        return;
      }

      const stepId = step.id;
      const currentDocuments = step.documents ?? [];
      const nextDocuments = currentDocuments.filter((doc) => doc.id !== docId);

      // If no documents were actually removed, return early
      if (nextDocuments.length === currentDocuments.length) {
        console.warn("[StepsList] Document not found, nothing to remove");
        return;
      }

      const nextDoc = applyStepConfigUpdateToDocument(storeDocument, stepId, {
        title: getStepDisplayTitle(step),
        description: getStepDisplayDescription(step),
        stepType: step.stepType || "",
        execution_mode:
          (step.execution_mode as "agent" | "human" | undefined) ??
          (step.executionMode === "human" ? "human" : "agent"),
        mapStepId: step.mapStepId ?? null,
        users: step.users ?? [],
        agent: step.agent ?? null,
        documents: nextDocuments,
      });

      updateDocument(() => nextDoc as StrategyFlowDocument);

      if (journeyId) {
        setIsSaving(true);
        updateJourneyDraft(
          journeyId,
          nextDoc as unknown as Record<string, unknown>,
          undefined,
          draftStreamHandlers ?? undefined,
        )
          .catch((err) => {
            console.warn("[StepsList] Failed to remove document from journey draft:", err);
          })
          .finally(() => {
            setIsSaving(false);
          });
      }
    },
    [step, storeDocument, journeyId, draftStreamHandlers, updateDocument, updateJourneyDraft],
  );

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

  // Prepare available steps for step-type / map-step dropdowns (flat + hierarchical).
  const availableSteps: StepOverviewType[] = useMemo(() => {
    const doc = storeDocument ?? getDocumentOrEmpty();
    return getAllStepsFromFlowDocument(doc)
      .filter((s) => s.parentStepId === null || s.parentStepId === "")
      .sort((a, b) => a.order - b.order)
      .map((s) => ({ id: s.id, name: getStepDisplayTitle(s), order: s.order }));
  }, [storeDocument, getDocumentOrEmpty]);

  const assignSaveRef = useRef<(() => Promise<void>) | null>(null);

  const renderConfigContent = () => {
    switch (activeTab) {
      case "overview":
        return (
          <StepOverview
            formData={overviewFormData}
            onFormChange={handleOverviewFormChange}
            fieldErrors={overviewFieldErrors}
            step={step}
            steps={availableSteps}
            stepExecutionStartedAt={selectedStepExecution?.execution_started_at}
            onRemoveDocument={handleRemoveDocument}
            isTemplateReadOnly={isTemplateReadOnly}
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
            isTemplateReadOnly={isTemplateReadOnly}
            isTemplateProjectRestricted={isTemplateProjectRestricted}
          />
        );
      case "history":
        return <StepActivityLog />;
      default:
        return null;
    }
  };

  const handleSave = useCallback(async () => {
    const stepId = step?.id;
    if (!stepId) return;

    if (!isStepOverviewFormValid(overviewFormData)) {
      return;
    }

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

    // Process selected file and create documents array
    let nextDocuments = step.documents ?? [];
    if (overviewFormData.selectedFile) {
      const file = overviewFormData.selectedFile;
      const documentId = crypto.randomUUID();
      const documentType = file.type || getFileType(file.name);
      
      const newDocument = {
        id: documentId,
        name: file.name,
        type: documentType,
        url: undefined, // URL will be set after file upload if needed
      };
      
      // Add new document to existing documents
      nextDocuments = [...nextDocuments, newDocument];
    }

    let baseDoc = storeDocument;
    if (
      !baseDoc ||
      ((baseDoc.phases?.length ?? 0) === 0 && (baseDoc.steps?.length ?? 0) === 0)
    ) {
      if (journeyId) {
        try {
          baseDoc = await getJourneyDraft(journeyId);
        } catch (err) {
          console.warn("[StepsList] Failed to load draft before save:", err);
        }
      }
    }

    const nextDoc = baseDoc
      ? applyStepConfigUpdateToDocument(baseDoc, stepId, {
          title: overviewFormData.stepName,
          description: overviewFormData.description,
          stepType: overviewFormData.stepType,
          execution_mode: overviewFormData.execution_mode,
          mapStepId: resolvedMapStepId,
          users: stepUsers ?? [],
          agent: resolvedAgent,
          status: nextStatus,
          documents: nextDocuments,
          ...(nextDefinitionStatus !== undefined
            ? { definitionStatus: nextDefinitionStatus }
            : {}),
        })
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
      const customMessage = t("stepConfig?.assignedAgent", {
        agentName: assignedAgentName,
        stepName,
      });
      void postCustomMessage(customMessage, { addToChat: false });
    }

    if (journeyId && nextDoc) {
      setIsSaving(true);
      try {
        const draftPromise = updateJourneyDraft(
          journeyId,
          nextDoc as unknown as Record<string, unknown>,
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
        // Clear the selected file after the save attempt
        setOverviewFormData((prev) => ({ ...prev, selectedFile: null }));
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
        // Clear the selected file after save attempt
        setOverviewFormData((prev) => ({ ...prev, selectedFile: null }));
      }
    } else {
      // No save operation triggered; still clear selectedFile to prevent stale state
      setOverviewFormData((prev) => ({ ...prev, selectedFile: null }));
    }

    setContentProps?.(undefined);
  }, [
    step?.id,
    step?.agent,
    step?.documents,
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
    getJourneyDraft,
    setContentProps,
    postCustomMessage,
  ]);

  // Close (X) handler: if there are unsaved edits, ask for confirmation first;
  // otherwise close the panel immediately.
  const handleRequestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setShowUnsavedPrompt(true);
      return;
    }
    if (onClose) {
      onClose();
      return;
    }
    setContentProps?.(undefined);
  }, [hasUnsavedChanges, onClose, setContentProps]);

  // "Yes, Proceed" — discard the unsaved edits (no save) and close the panel.
  // The edits live only in local form state, so closing the panel drops them.
  const handleConfirmDiscardAndClose = useCallback(() => {
    setShowUnsavedPrompt(false);
    if (onClose) {
      onClose();
      return;
    }
    setContentProps?.(undefined);
  }, [onClose, setContentProps]);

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
    <>
    <div className="p-2 pb-3 border-b border-border-default bg-bg-white shrink-0 border-t-2 border-t-primary rounded-t-md">
      <div className="flex items-center justify-between gap-2 pt-2 px-[14px]">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={gitMergeIcon}
            alt=""
            width="20"
            height="20"
            aria-hidden="true"
          />
          <div className="flex flex-col leading-4 not-italic">
            <p className="font-graphik font-medium text-text-primary text-body-sm tracking-[-0.14px] h-[16px] mb-[2px]">
              {t("stepConfig?.title")}
            </p>
            <p className="font-graphik font-normal text-text-secondary text-helper tracking-[-0.12px] h-[16px]">
              {overviewFormData?.stepName?.trim()
                ? overviewFormData.stepName
                : step
                  ? getStepDisplayTitle(step)
                  : ""}
            </p>
          </div>
          {isSelectedStepCompleted && (
            <div className="h-8 px-4 py-[5px] bg-[#F5F8F8] rounded-[6px] justify-center items-center gap-[6px] inline-flex">
              <div className="text-[#262626] text-[12px] font-normal">{t("stepConfig?.completed")}</div>
              <div className="w-4 h-4 bg-[#27D58F] rounded-full flex items-center justify-center text-white text-[10px] leading-none">✓</div>
            </div>
          )}
        </div>

        <div className="flex items-center">
          {activeTab === "agent" && !collapsed && (
            <button
              type="button"
              onClick={() => setShowAgentMarketplace(true)}
              disabled={isTemplateReadOnly}
              className="h-[32px] px-3 rounded-[4px] bg-transparent border border-primary flex items-center justify-center text-text-primary text-helper font-graphik font-medium tracking-[-0.12px] leading-normal mr-3"
            >
              {t("stepConfig?.exploreAgents")}
            </button>
          )}

          {!collapsed && (
            <>
              {isSelectedStepCompleted && selectedStepElapsedDisplay && (
                <div className="w-[90px] h-8 bg-[#F5F8F8] rounded-[6px] justify-center items-center gap-2 inline-flex mr-3">
                  <img src={clockStopwatchIcon} alt="" width={17} height={17} aria-hidden="true" />
                  <div className="text-[#1B203C] text-[12px] font-medium">{selectedStepElapsedDisplay}</div>
                </div>
              )}
              {/* <button
                type="button"
                className="h-[32px] px-3 rounded-[4px] bg-transparent border border-primary flex items-center justify-center text-text-primary text-helper font-graphik font-medium tracking-[-0.12px] leading-normal"
              >
                Approve Step
              </button> */}
              <div className="mx-3 h-[25.5px] w-px bg-border-default" />
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={isSaving || isStepLocked || !isOverviewFormValid || isTemplateReadOnly}
                aria-label={
                  isStepLocked
                    ? "Step is locked (completed or in-progress)"
                    : !isOverviewFormValid
                      ? "Step Name and Description are required to save"
                      : isSaving
                        ? "Saving step"
                        : "Save step"
                }
                title={
                  isStepLocked
                    ? "Cannot edit a completed or in-progress step"
                    : !isOverviewFormValid
                      ? "Step Name and Description are required to save"
                      : undefined
                }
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
            onClick={handleRequestClose}
            aria-label="Close step list"
            className="flex items-center justify-center w-8 h-8 rounded-[100px] border border-border-default p-0 transition-colors text-text-secondary hover:bg-bg-hover-light"
          >
            <img
              src={xIcon}
              alt={tCommon("actions?.close")}
              width={18}
              height={18}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </div>

    <UnsavedChangesDialog
      isOpen={showUnsavedPrompt}
      onCancel={() => setShowUnsavedPrompt(false)}
      onConfirm={handleConfirmDiscardAndClose}
    />
    </>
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
        aria-label={t("stepConfig?.resizeStepsList")}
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
        <div className="flex-1 overflow-hidden flex flex-col">
          <div
            ref={scrollContainerRef}
            className="h-full overflow-y-auto py-3 px-spacing-md [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-border-default"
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

        </div>
      </div>
    </div>
  );
};

export default StepsList;
