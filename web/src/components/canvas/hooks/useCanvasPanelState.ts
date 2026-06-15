import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import {
  useCreateJourneyVersion,
  type PublishedCodeSource,
} from '../../../api/session-api';
import type { RightPanelContentProps } from '../../../contexts/RightPanelContext';
import {
  useCanvasSessionStore,
  useRightPanel,
  useStepProgress,
  useStrategyFlowChannel,
  useStrategyFlowStore,
  useTabContentStore,
} from '../../../stores';
import type { TabMetadataStore } from '../../../stores/useTabMetadataStore';
import { useTabMetadataStore } from '../../../stores/useTabMetadataStore';
import { useTabUiStore, type ProjectConfigPanelMode } from '../../../stores/useTabUiStore';
import { parseAndValidateStrategyFlow } from '../../../utils/journeyFlowTypes';
import type { StrategyFlowStep as StrategyFlowPanelStep } from '../../../utils/journeyFlowTypes';
import type {
  StrategyFlowPhase,
  StrategyFlowStep as StrategyFlowStepV3,
  StrategyFlowSubStep as StrategyFlowSubStepV3,
} from '../../../utils/journeyFlowTypesV3';
import { useGetJourneyDetails } from '../../../api/session-api';
import {
  arePanelPropsEquivalent,
  createPanelStepFromHierarchicalStep,
  createPanelStepFromHierarchicalSubStep,
} from '../canvasPanelSteps';
import {
  BOTTOM_PANEL_HEIGHT_DEFAULT_VH,
  BOTTOM_PANEL_HEIGHT_MAX_VH,
  BOTTOM_PANEL_HEIGHT_MIN_VH,
  CONTENT_PANEL_HEIGHT_DEFAULT_VH,
  CONTENT_PANEL_HEIGHT_MAX_VH,
  CONTENT_PANEL_HEIGHT_MIN_VH,
  PROJECT_PANEL_HEIGHT_DEFAULT_PX,
  PROJECT_PANEL_HEIGHT_MAX_PERCENT,
  PROJECT_PANEL_HEIGHT_MIN_PX,
} from '../constants';
import type { StrategyFlowDocumentV3 } from '../../../utils/journeyFlowTypesV3';
import type { DocTab, PublishedCodeLaunchRequest, ViewTab } from '../types';

export interface UseCanvasPanelStateOptions {
  activeChatSessionId?: string;
  sessionProjectId?: string | null;
  sessionJourneyId?: string;
  docTabs: DocTab[];
  activeDocTabId: string;
  pendingChatBindingTabRef: React.RefObject<string | null>;
  resolvedJourneyId?: string;
  hierarchicalDocument?: StrategyFlowDocumentV3 | null;
}

export function useCanvasPanelState({
  activeChatSessionId,
  sessionProjectId,
  sessionJourneyId,
  docTabs,
  activeDocTabId,
  pendingChatBindingTabRef,
  resolvedJourneyId,
  hierarchicalDocument,
}: UseCanvasPanelStateOptions) {

  const [viewTab, setViewTab] = useState<ViewTab>('journey-canvas');
  const [contentPanelOnly, setContentPanelOnly] = useState(false);
  const [isMonacoExplorerOpenByChatSessionId, setIsMonacoExplorerOpenByChatSessionId] =
    useState<Record<string, boolean>>({});
  const [monacoExplorerSourceByChatSessionId, _setMonacoExplorerSourceByChatSessionId] =
    useState<Record<string, 'local' | 'published'>>({});
  const [previewPublishedCodeSourceByChatSessionId, setPreviewPublishedCodeSourceByChatSessionId] =
    useState<Record<string, PublishedCodeSource | null>>({});
  const [previewPublishedCodeLabelByChatSessionId, setPreviewPublishedCodeLabelByChatSessionId] =
    useState<Record<string, { phaseTitle: string; stepTitle: string } | null>>({});
  const [previewPublishedCodeRequestByChatSessionId, setPreviewPublishedCodeRequestByChatSessionId] =
    useState<Record<string, PublishedCodeLaunchRequest | null>>({});
  const [publishedExplorerSourceByChatSessionId, _setPublishedExplorerSourceByChatSessionId] =
    useState<Record<string, PublishedCodeSource>>({});
  const [bottomPanelHeightVh, setBottomPanelHeightVh] = useState(BOTTOM_PANEL_HEIGHT_DEFAULT_VH);
  const [contentPanelHeightVh, setContentPanelHeightVh] = useState(CONTENT_PANEL_HEIGHT_DEFAULT_VH);
  const [projectPanelHeightPx, setProjectPanelHeightPx] = useState(PROJECT_PANEL_HEIGHT_DEFAULT_PX);
  const [mountedProjectConfigByChatId, setMountedProjectConfigByChatId] =
    useState<Record<string, boolean>>({});
  const [mountedStepConfigByChatId, setMountedStepConfigByChatId] =
    useState<Record<string, boolean>>({});
  const [effectiveProjectId, setEffectiveProjectId] = useState<string | null | undefined>(
    sessionProjectId,
  );
  const [projectConfigInitialTab, setProjectConfigInitialTab] = useState<
    'general' | 'context' | 'team-members' | 'properties' | 'activity-log'
  >('general');
  const [projectConfigInitialTabVersion, setProjectConfigInitialTabVersion] = useState(0);
  const [showProjectSavedToast, setShowProjectSavedToast] = useState(false);
  const dragStartRef = useRef<
    | { panel: 'content'; y: number; heightVh: number }
    | { panel: 'step'; y: number; heightVh: number }
    | { panel: 'project'; y: number; heightPx: number }
    | null
  >(null);
  const stepSelectionCounterRef = useRef(0);
  const isRestoringStepPanelRef = useRef(false);
  const lastRestoredStepPanelChatRef = useRef<string | undefined>(undefined);
  const previousContentPropsRef = useRef<RightPanelContentProps | undefined>(undefined);

  const ensureTabMetadata = useTabMetadataStore((state: TabMetadataStore) => state.ensureTabMetadata);
  const setProjectConfigOpen = useTabMetadataStore((state: TabMetadataStore) => state.setProjectConfigOpen);
  const setProjectConfigMode = useTabMetadataStore((state: TabMetadataStore) => state.setProjectConfigMode);
  const setPreviewPanelOpen = useTabMetadataStore((state: TabMetadataStore) => state.setPreviewPanelOpen);
  const setStepConfig = useTabMetadataStore((state: TabMetadataStore) => state.setStepConfig);
  const tabMetadataByChatId = useTabMetadataStore((state: TabMetadataStore) => state.tabs);
  const activeTabMetadata = useTabMetadataStore((state: TabMetadataStore) =>
    activeChatSessionId ? state.tabs[activeChatSessionId] : undefined,
  );
  const tabSessionSnapshotByChatId = useTabContentStore((state) => state.contentByChatId);
  const setTabSessionSnapshot = useTabContentStore((state) => state.setSessionSnapshot);
  const activeTabSessionSnapshot = useTabContentStore((state) =>
    activeChatSessionId ? state.contentByChatId[activeChatSessionId] : undefined,
  );
  const resetActivityLogState = useCanvasSessionStore((s) => s.resetActivityLogState);
  const { document: journeyDocument } = useStrategyFlowStore();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as {
    sessionId?: string;
    openProjectConfiguration?: boolean;
    projectConfigMode?: ProjectConfigPanelMode;
    projectId?: string;
    project_id?: string;
  } | null;
  const locationStateTargetsActiveChat =
    !locationState?.sessionId || locationState.sessionId === activeChatSessionId;
  const publishedJourneyId =
    sessionJourneyId ??
    (activeChatSessionId
      ? useTabContentStore.getState().getSessionSnapshot(activeChatSessionId)?.journeyId
      : undefined) ??
    undefined;
  const publishedFolderPath = publishedJourneyId
    ? `source-code/${publishedJourneyId}`
    : undefined;

  const isMonacoExplorerOpen = activeChatSessionId
    ? isMonacoExplorerOpenByChatSessionId[activeChatSessionId] === true
    : false;
  const monacoExplorerSource = activeChatSessionId
    ? (monacoExplorerSourceByChatSessionId[activeChatSessionId] ?? 'local')
    : 'local';
  const previewPublishedCodeSource = activeChatSessionId
    ? (previewPublishedCodeSourceByChatSessionId[activeChatSessionId] ?? null)
    : null;
  const previewPublishedCodeLabel = activeChatSessionId
    ? (previewPublishedCodeLabelByChatSessionId[activeChatSessionId] ?? null)
    : null;
  const previewPublishedCodeRequest = activeChatSessionId
    ? (previewPublishedCodeRequestByChatSessionId[activeChatSessionId] ?? null)
    : null;
  const publishedExplorerSource = activeChatSessionId
    ? (publishedExplorerSourceByChatSessionId[activeChatSessionId] ?? 'minio')
    : 'minio';

  const { projectId } = useParams<{ projectId?: string }>();
  const {
    openStepConfig,
    contentProps,
    setContentProps,
  } = useRightPanel();

  const handleContentPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = {
        panel: "content",
        y: e.clientY,
        heightVh: contentPanelHeightVh,
      };
    },
    [contentPanelHeightVh],
  );

  const handleBottomPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = {
        panel: "step",
        y: e.clientY,
        heightVh: bottomPanelHeightVh,
      };
    },
    [bottomPanelHeightVh],
  );

  const _handleProjectPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = {
        panel: "project",
        y: e.clientY,
        heightPx: projectPanelHeightPx,
      };
    },
    [projectPanelHeightPx],
  );

  const handlePanelPointerMove = useCallback((e: PointerEvent) => {
    const start = dragStartRef.current;
    if (start === null) return;
    const deltaY = start.y - e.clientY;

    if (start.panel === "project") {
      const deltaPx = deltaY;
      const newHeightPx = start.heightPx + deltaPx;
      const canvasElement = document.querySelector(
        ".app-canvas__flow-and-detail",
      );
      const maxHeightPx = canvasElement
        ? canvasElement.clientHeight * (PROJECT_PANEL_HEIGHT_MAX_PERCENT / 100)
        : window.innerHeight * 0.6;
      const clampedHeight = Math.max(
        PROJECT_PANEL_HEIGHT_MIN_PX,
        Math.min(newHeightPx, maxHeightPx),
      );
      setProjectPanelHeightPx(clampedHeight);
    } else {
      const deltaVh = (deltaY / window.innerHeight) * 100;
      if (start.panel === "content") {
        const next = Math.min(
          CONTENT_PANEL_HEIGHT_MAX_VH,
          Math.max(CONTENT_PANEL_HEIGHT_MIN_VH, start.heightVh + deltaVh),
        );
        setContentPanelHeightVh(next);
      } else {
        const next = Math.min(
          BOTTOM_PANEL_HEIGHT_MAX_VH,
          Math.max(BOTTOM_PANEL_HEIGHT_MIN_VH, start.heightVh + deltaVh),
        );
        setBottomPanelHeightVh(next);
      }
    }
  }, []);

  const handlePanelPointerUp = useCallback(() => {
    dragStartRef.current = null;
  }, []);

  const toggleMonacoExplorer = useCallback(() => {
    if (!activeChatSessionId) return;
    setIsMonacoExplorerOpenByChatSessionId((prev) => ({
      ...prev,
      [activeChatSessionId]: !prev[activeChatSessionId],
    }));
  }, [activeChatSessionId]);

  useEffect(() => {
    document.addEventListener("pointermove", handlePanelPointerMove);
    document.addEventListener("pointerup", handlePanelPointerUp);
    document.addEventListener("pointercancel", handlePanelPointerUp);
    return () => {
      document.removeEventListener("pointermove", handlePanelPointerMove);
      document.removeEventListener("pointerup", handlePanelPointerUp);
      document.removeEventListener("pointercancel", handlePanelPointerUp);
    };
  }, [handlePanelPointerMove, handlePanelPointerUp]);

  const showProjectConfiguration =
    activeTabMetadata?.ui.isProjectConfigOpen ?? false;

  useEffect(() => {
    if (!showProjectConfiguration || !activeChatSessionId) {
      return;
    }

    setMountedProjectConfigByChatId((prev) =>
      prev[activeChatSessionId]
        ? prev
        : { ...prev, [activeChatSessionId]: true },
    );
  }, [activeChatSessionId, showProjectConfiguration]);

  useEffect(() => {
    setMountedProjectConfigByChatId((prev) => {
      const validChatIds = new Set(Object.keys(tabMetadataByChatId));
      let changed = false;
      const next: Record<string, boolean> = {};

      Object.entries(prev).forEach(([chatId, mounted]) => {
        if (mounted && validChatIds.has(chatId)) {
          next[chatId] = true;
        } else {
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [tabMetadataByChatId]);

  useEffect(() => {
    const activeStepId = activeTabMetadata?.ui.stepConfig?.stepId;
    if (!activeChatSessionId || !activeStepId || contentPanelOnly) {
      return;
    }

    setMountedStepConfigByChatId((prev) =>
      prev[activeChatSessionId]
        ? prev
        : { ...prev, [activeChatSessionId]: true },
    );
  }, [activeChatSessionId, activeTabMetadata, contentPanelOnly]);

  useEffect(() => {
    setMountedStepConfigByChatId((prev) => {
      const validChatIds = new Set(Object.keys(tabMetadataByChatId));
      let changed = false;
      const next: Record<string, boolean> = {};

      Object.entries(prev).forEach(([chatId, mounted]) => {
        if (mounted && validChatIds.has(chatId)) {
          next[chatId] = true;
        } else {
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [tabMetadataByChatId]);
  const isPreviewPanelOpenForCurrentChat =
    activeTabMetadata?.ui.isPreviewPanelOpen ?? false;
  const activeStepConfigForCurrentChat = activeTabMetadata?.ui.stepConfig;
  const activeStepIdForCurrentChat =
    activeStepConfigForCurrentChat?.stepId ?? undefined;

  useEffect(() => {
    if (!activeChatSessionId) return;
    ensureTabMetadata(activeChatSessionId);
  }, [activeChatSessionId, ensureTabMetadata]);

  const setShowProjectConfigurationForActiveChat = useCallback(
    (isOpen: boolean, mode?: ProjectConfigPanelMode) => {
      if (!activeChatSessionId) return;
      if (mode) {
        setProjectConfigMode(activeChatSessionId, mode);
      }
      setProjectConfigOpen(activeChatSessionId, isOpen);
    },
    [activeChatSessionId, setProjectConfigMode, setProjectConfigOpen],
  );

  const openProjectConfigurationForActiveChat = useCallback(
    (
      mode: ProjectConfigPanelMode,
      initialTab?:
        | "general"
        | "context"
        | "team-members"
        | "properties"
        | "activity-log",
    ) => {
      const activeTabProjectId = activeTabSessionSnapshot?.projectId ?? null;
      const normalizedMode =
        mode === "view" && !activeTabProjectId ? "save" : mode;
      if (initialTab) {
        setProjectConfigInitialTab(initialTab);
        setProjectConfigInitialTabVersion((version) => version + 1);
      }
      setShowProjectConfigurationForActiveChat(true, normalizedMode);
      resetActivityLogState();
    },
    [
      activeTabSessionSnapshot?.projectId,
      setShowProjectConfigurationForActiveChat,
    ],
  );

  useEffect(() => {
    if (!locationState?.openProjectConfiguration) {
      return;
    }

    if (!activeChatSessionId) {
      return;
    }

    if (
      locationState.sessionId &&
      locationState.sessionId !== activeChatSessionId
    ) {
      return;
    }

    const requestedMode = locationState.projectConfigMode ?? "save";
    const requestedProjectId =
      locationState.projectId ?? locationState.project_id;

    // Explicit create intent should not reuse any previously selected project.
    if (requestedMode === "save" && !requestedProjectId) {
      setEffectiveProjectId(null);
    }
    if (requestedProjectId) {
      setEffectiveProjectId(requestedProjectId);
    }

    openProjectConfigurationForActiveChat(requestedMode);

    const nextState = { ...(locationState ?? {}) };
    delete nextState.openProjectConfiguration;
    delete nextState.projectConfigMode;
    delete nextState.projectId;
    delete nextState.project_id;

    navigate(location.pathname + location.search, {
      replace: true,
      state: nextState,
    });
  }, [
    locationState,
    activeChatSessionId,
    openProjectConfigurationForActiveChat,
    setEffectiveProjectId,
    navigate,
    location.pathname,
    location.search,
  ]);

  const setPreviewPanelForActiveChat = useCallback(
    (isOpen: boolean) => {
      if (!activeChatSessionId) {
        setContentPanelOnly(isOpen);
        return;
      }
      if (!isOpen) {
        setPreviewPublishedCodeSourceByChatSessionId((prev) => ({
          ...prev,
          [activeChatSessionId]: null,
        }));
        setPreviewPublishedCodeLabelByChatSessionId((prev) => ({
          ...prev,
          [activeChatSessionId]: null,
        }));
        setPreviewPublishedCodeRequestByChatSessionId((prev) => ({
          ...prev,
          [activeChatSessionId]: null,
        }));
      }
      setPreviewPanelOpen(activeChatSessionId, isOpen);
      setContentPanelOnly(isOpen);
    },
    [
      activeChatSessionId,
      setPreviewPanelOpen,
      setPreviewPublishedCodeSourceByChatSessionId,
      setPreviewPublishedCodeLabelByChatSessionId,
      setPreviewPublishedCodeRequestByChatSessionId,
    ],
  );

  const openPublishedCodeInPreviewPanel = useCallback(
    (request: PublishedCodeLaunchRequest) => {
      if (!activeChatSessionId) return;
      if (
        request.source === "minio" &&
        !request.folderPath &&
        !publishedFolderPath
      )
        return;
      if (
        request.source === "github" &&
        (!request.repoId || !request.ref || !request.stepId)
      )
        return;

      setPreviewPublishedCodeSourceByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: request.source,
      }));
      setPreviewPublishedCodeLabelByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: {
          phaseTitle: request.phaseTitle,
          stepTitle: request.stepTitle,
        },
      }));
      setPreviewPublishedCodeRequestByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: request,
      }));
      setIsMonacoExplorerOpenByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: false,
      }));
      setPreviewPanelForActiveChat(true);
    },
    [activeChatSessionId, publishedFolderPath, setPreviewPanelForActiveChat],
  );

  useEffect(() => {
    if (!activeChatSessionId) {
      setContentPanelOnly(false);
      return;
    }

    if (isPreviewPanelOpenForCurrentChat) {
      setContentPanelOnly(true);
      // Per requirement: restore panel open state only, not prior in-panel interactions.
      setContentPanelHeightVh(CONTENT_PANEL_HEIGHT_MIN_VH);
      return;
    }

    setContentPanelOnly(false);
  }, [activeChatSessionId, isPreviewPanelOpenForCurrentChat]);

  // Cache the active step configuration per chat id so it disappears on tab switch
  // and reappears when switching back to that tab.
  useEffect(() => {
    if (!activeChatSessionId) {
      return;
    }
    if (isRestoringStepPanelRef.current) {
      isRestoringStepPanelRef.current = false;
      return;
    }
    if (arePanelPropsEquivalent(activeStepConfigForCurrentChat, contentProps)) {
      return;
    }
    setStepConfig(activeChatSessionId, contentProps);
  }, [
    activeChatSessionId,
    activeStepConfigForCurrentChat,
    contentProps,
    setStepConfig,
  ]);

  useEffect(() => {
    // Restore from metadata only when the active chat changes.
    // Continuous store->panel syncing causes a feedback loop while the user is editing/choosing steps.
    if (lastRestoredStepPanelChatRef.current === activeChatSessionId) {
      return;
    }
    lastRestoredStepPanelChatRef.current = activeChatSessionId;

    if (!activeChatSessionId) {
      if (contentProps !== undefined) {
        isRestoringStepPanelRef.current = true;
        setContentProps(undefined);
      }
      return;
    }
    const nextForChat = activeStepConfigForCurrentChat;
    if (arePanelPropsEquivalent(nextForChat, contentProps)) {
      return;
    }
    isRestoringStepPanelRef.current = true;
    setContentProps(nextForChat);
  }, [
    activeChatSessionId,
    activeStepConfigForCurrentChat,
    contentProps,
    setContentProps,
  ]);

  useEffect(() => {
    const previousContentProps = previousContentPropsRef.current;
    previousContentPropsRef.current = contentProps;

    if (!showProjectConfiguration || !contentProps) {
      return;
    }

    if (previousContentProps === contentProps) {
      return;
    }

    setShowProjectConfigurationForActiveChat(false);
  }, [
    contentProps,
    setShowProjectConfigurationForActiveChat,
    showProjectConfiguration,
  ]);

  // If the stored step does not exist in the current journey, close the step panel for this chat.
  // This avoids rendering a blank form when a different journey loads in the tab.
  useEffect(() => {
    if (!activeChatSessionId || !activeStepIdForCurrentChat) {
      return;
    }

    const hasStepInClassicJourney =
      journeyDocument?.steps?.some(
        (step) => step.id === activeStepIdForCurrentChat,
      ) ?? false;

    const hasStepInHierarchicalJourney =
      hierarchicalDocument?.phases?.some((phase) =>
        phase.subPhases?.some((subPhase) =>
          subPhase.steps?.some(
            (step) =>
              step.id === activeStepIdForCurrentChat ||
              step.subSteps?.some(
                (subStep) => subStep.id === activeStepIdForCurrentChat,
              ),
          ),
        ),
      ) ?? false;

    if (hasStepInClassicJourney || hasStepInHierarchicalJourney) {
      return;
    }

    setStepConfig(activeChatSessionId, undefined);

    if (contentProps?.stepId === activeStepIdForCurrentChat) {
      isRestoringStepPanelRef.current = true;
      setContentProps(undefined);
    }
  }, [
    activeChatSessionId,
    activeStepIdForCurrentChat,
    journeyDocument,
    hierarchicalDocument,
    contentProps,
    setContentProps,
    setStepConfig,
  ]);

  const _handleAddStep = useCallback(() => {
    openStepConfig({
      phaseId: projectId || undefined,
      journeyId: sessionJourneyId ?? undefined,
    });
  }, [projectId, sessionJourneyId, openStepConfig]);
  void _handleAddStep;

  const handleHierarchicalStepClick = useCallback(
    (
      step: StrategyFlowStepV3,
      _subPhase: unknown,
      phase: StrategyFlowPhase,
    ) => {
      const panelStep = createPanelStepFromHierarchicalStep(
        step,
        phase.id ?? step.phaseId ?? null,
      );
      // Preserve the existing selectionToken when re-clicking the same step that is already
      // open. Generating a new token changes the <StepsList> key, which causes a full remount
      // and silently discards any unsaved form edits the user has made.
      const existingConfig = contentProps ?? activeTabMetadata?.ui.stepConfig;
      const isSameStep = existingConfig?.stepId === panelStep.id;
      if (!isSameStep) {
        stepSelectionCounterRef.current += 1;
      }
      const nextStepConfig: RightPanelContentProps = {
        stepId: panelStep.id,
        phaseId: panelStep.phaseId || phase.id,
        selectionToken:
          isSameStep && existingConfig?.selectionToken
            ? existingConfig.selectionToken
            : `${activeChatSessionId ?? "no-chat"}:${stepSelectionCounterRef.current}`,
        journeyId: resolvedJourneyId,
        step: panelStep,
      };
      openStepConfig(nextStepConfig);
      if (activeChatSessionId) {
        setStepConfig(activeChatSessionId, nextStepConfig);
      }
    },
    [
      activeChatSessionId,
      activeTabMetadata,
      contentProps,
      openStepConfig,
      resolvedJourneyId,
      setStepConfig,
    ],
  );

  const handleHierarchicalSubStepClick = useCallback(
    (subStep: StrategyFlowSubStepV3, step: StrategyFlowStepV3) => {
      const panelStep = createPanelStepFromHierarchicalSubStep(subStep, step);
      // Same token-preservation logic as handleHierarchicalStepClick: avoid remounting
      // the <StepsList> component when the user re-selects the same sub-step.
      const existingConfig = contentProps ?? activeTabMetadata?.ui.stepConfig;
      const isSameStep = existingConfig?.stepId === panelStep.id;
      if (!isSameStep) {
        stepSelectionCounterRef.current += 1;
      }
      const nextStepConfig: RightPanelContentProps = {
        stepId: panelStep.id,
        phaseId: panelStep.phaseId || step.phaseId || undefined,
        selectionToken:
          isSameStep && existingConfig?.selectionToken
            ? existingConfig.selectionToken
            : `${activeChatSessionId ?? "no-chat"}:${stepSelectionCounterRef.current}`,
        journeyId: resolvedJourneyId,
        step: panelStep,
      };
      openStepConfig(nextStepConfig);
      if (activeChatSessionId) {
        setStepConfig(activeChatSessionId, nextStepConfig);
      }
    },
    [
      activeChatSessionId,
      activeTabMetadata,
      contentProps,
      openStepConfig,
      resolvedJourneyId,
      setStepConfig,
    ],
  );

  useEffect(() => {
    const locationProjectId = locationStateTargetsActiveChat
      ? (locationState?.projectId ?? locationState?.project_id)
      : undefined;
    let nextProjectId: string | null = null;

    if (activeChatSessionId) {
      if (activeTabSessionSnapshot !== undefined) {
        nextProjectId = activeTabSessionSnapshot.projectId ?? null;
      } else if (locationProjectId) {
        nextProjectId = locationProjectId;
      }
    } else {
      nextProjectId = sessionProjectId ?? locationProjectId ?? null;
    }

    setEffectiveProjectId(nextProjectId);
  }, [
    activeChatSessionId,
    activeTabSessionSnapshot,
    sessionProjectId,
    locationStateTargetsActiveChat,
    locationState?.projectId,
    locationState?.project_id,
  ]);

  // Handle project configuration save
  const handleProjectSave = useCallback(
    (projectId?: string) => {
      const resolvedId = projectId ?? effectiveProjectId ?? sessionProjectId;
      if (projectId) {
        setEffectiveProjectId(projectId);
      }
      if (activeChatSessionId) {
        setTabSessionSnapshot(activeChatSessionId, {
          projectId: resolvedId ?? null,
        });
      }
      // Dispatch event to notify other components
      window.dispatchEvent(
        new CustomEvent("project-saved", {
          detail: { projectId: resolvedId },
        }),
      );
      // Show success toast
      setShowProjectSavedToast(true);
      // Switch to details view when we have a project ID, otherwise close
      if (resolvedId) {
        setShowProjectConfigurationForActiveChat(true, "view");
      } else {
        setShowProjectConfigurationForActiveChat(false);
      }
      resetActivityLogState();
    },
    [
      activeChatSessionId,
      effectiveProjectId,
      sessionProjectId,
      setShowProjectConfigurationForActiveChat,
      setTabSessionSnapshot,
    ],
  );

  // Handle project configuration close
  const handleProjectClose = useCallback(() => {
    setShowProjectConfigurationForActiveChat(false);
    resetActivityLogState();
    // Dispatch event to notify other components
    window.dispatchEvent(
      new CustomEvent("project-configuration-closed", {
        detail: { projectId: sessionProjectId },
      }),
    );
  }, [sessionProjectId, setShowProjectConfigurationForActiveChat]);

  return {
    viewTab,
    contentPanelOnly,
    setContentPanelOnly,
    bottomPanelHeightVh,
    contentPanelHeightVh,
    handleContentPanelDrag,
    handleBottomPanelDrag,
    toggleMonacoExplorer,
    isMonacoExplorerOpen,
    monacoExplorerSource,
    previewPublishedCodeSource,
    previewPublishedCodeLabel,
    previewPublishedCodeRequest,
    publishedExplorerSource,
    publishedFolderPath,
    mountedProjectConfigByChatId,
    mountedStepConfigByChatId,
    showProjectConfiguration,
    projectConfigInitialTab,
    projectConfigInitialTabVersion,
    openProjectConfigurationForActiveChat,
    setShowProjectConfigurationForActiveChat,
    setPreviewPanelForActiveChat,
    openPublishedCodeInPreviewPanel,
    handleHierarchicalStepClick,
    handleHierarchicalSubStepClick,
    handleProjectSave,
    handleProjectClose,
    showProjectSavedToast,
    setShowProjectSavedToast,
    contentProps,
    effectiveProjectId,
    setEffectiveProjectId,
    CONTENT_PANEL_HEIGHT_MIN_VH,
    CONTENT_PANEL_HEIGHT_MAX_VH,
    BOTTOM_PANEL_HEIGHT_MIN_VH,
    BOTTOM_PANEL_HEIGHT_MAX_VH,
    locationState,
    tabMetadataByChatId,
    tabSessionSnapshotByChatId,
  };
}
