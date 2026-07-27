/**
 * Journey Flow Diagram using React Flow (@xyflow/react).
 * Diagram view: phases left, steps right, connectors; built-in pan/zoom/fitView.
 */

import { Toast, EllipseLoader } from "@reinvention-ai/canvas-core";
import {
  Background,
  BackgroundVariant,
  Controls,
  PanOnScrollMode,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  type EdgeTypes,
  type NodeTypes,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { LuDownload, LuShare2, LuUsers } from "react-icons/lu";

import {
  useCreateJourneyVersion,
  useUpdateJourneyDraft,
} from "../../api/session-api";
import {
  useCanvasSessionStore,
  useDraftStreamStore,
  useRightPanelStore,
  useStepProgress,
  useStrategyFlowStore,
} from "../../stores";
import { img } from "../../utils/assets";
import {
  insertPhaseAt,
  insertStepAt,
  removeStep,
} from "../../utils/journeyFlowCrud";
import { strategyFlowToDiagramFlow } from "../../utils/journeyFlowToReactFlow";
import type { StrategyFlowDocument } from "../../utils/journeyFlowTypes";

import AddNewPhasePopover from "./AddNewPhasePopover";
import AddNewStepPopover from "./AddNewStepPopover";
import { useTranslation } from "react-i18next";
import AppTooltip from "../AppTooltip";
import DiagramPhaseNode from "./DiagramPhaseNode";
import DiagramStepNode from "./DiagramStepNode";
import JourneyFlowEmptyState from "./JourneyFlowEmptyState";
import PhaseToPhaseEdge from "./PhaseToPhaseEdge";
import PhaseToStepEdge from "./PhaseToStepEdge";
import StepToStepEdge from "./StepToStepEdge";

import "@xyflow/react/dist/style.css";

const JOURNEY_PREVIEW_ICON = img("journey-preview.svg");
const JOURNEY_ROUTE_ICON = img("journey-route.svg");

const TOPBAR_ACTIONS = [
  {
    key: "project-view",
    src: img("project-save.svg"),
    labelKey: "journey?.viewProject",
  },
  {
    key: "journey-save",
    src: img("journey-save.svg"),
    labelKey: "journey?.saveJourney",
  },
  { key: "menu", src: img("3-dots.svg"), labelKey: "journey?.menu" },
  // { key: 'users', src: img('journey-users.svg'), ariaLabel: 'Users' },
  // { key: 'share', src: img('journey-share.svg'), ariaLabel: 'Share' },
  // { key: 'download', src: img('journey-download.svg'), ariaLabel: 'Download' },
] as const;

const nodeTypes: NodeTypes = {
  diagramPhase: DiagramPhaseNode,
  diagramStep: DiagramStepNode,
};

const edgeTypes: EdgeTypes = {
  phaseToStep: PhaseToStepEdge,
  phaseToPhase: PhaseToPhaseEdge,
  stepToStep: StepToStepEdge,
};

export interface JourneyFlowDiagramReactFlowViewProps {
  journeyRunStarted?: boolean;
  isPreviewSelected?: boolean;
  onTogglePreview?: (toPreview: boolean) => void;
  onShare?: () => void;
  onOpenProjectConfig?: (mode: "save" | "view") => void;
  isReadOnly?: boolean;
  /** When false, hides the "+ Add Phase" on-hover link for phase nodes. Default true. */
  enableAddPhase?: boolean;
}

function DiagramFlowInner({
  nodes,
  edges,
  onOpenProjectConfig,
  onSaveJourney,
  onShare,
  journeyRunStarted = false,
  isPreviewSelected = false,
  onTogglePreview,
  menuDropdown,
  setMenuDropdown,
  isSaving = false,
  isReadOnly = false,
}: {
  nodes: ReturnType<typeof strategyFlowToDiagramFlow>["nodes"];
  edges: ReturnType<typeof strategyFlowToDiagramFlow>["edges"];
  onShare?: () => void;
  onOpenProjectConfig?: (mode: "save" | "view") => void;
  onSaveJourney?: () => void;
  journeyRunStarted?: boolean;
  isPreviewSelected?: boolean;
  onTogglePreview?: (toPreview: boolean) => void;
  menuDropdown: HTMLElement | null;
  setMenuDropdown: (element: HTMLElement | null) => void;
  isSaving?: boolean;
  isReadOnly?: boolean;
}) {
  const { t: tTooltip } = useTranslation("tooltips");
  const { t: tJourney } = useTranslation("journey");
  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: Array<{ type?: string; data?: unknown }> }) => {
      const allSelectedSteps = selectedNodes
        .filter((n) => n.type === "diagramStep")
        .map((n) => n.data as Record<string, unknown>)
        .filter(Boolean);

      const selectedSteps = allSelectedSteps.filter((s) => !s.parentStepId);
      const selectedSubSteps = allSelectedSteps.filter((s) => Boolean(s.parentStepId));

      if (selectedSteps.length > 0) {
        console.log("Selected steps:", selectedSteps.map((s) => ({ id: s.id, title: s.displayTitle ?? s.title, phaseId: s.phaseId })));
      }
      if (selectedSubSteps.length > 0) {
        console.log("Selected sub-steps:", selectedSubSteps.map((s) => ({ id: s.id, title: s.displayTitle ?? s.title, parentStepId: s.parentStepId })));
      }
    },
    [],
  );

  return (
    <div className="journey-flow-view journey-flow-diagram-view journey-flow-diagram-view--reactflow">
      <div className="app-canvas__content-actions app-canvas__content-actions--with-toggle">
        <div className="app-canvas__content-actions-left">
          <AppTooltip
            content={
              !journeyRunStarted
                ? tTooltip("journey?.previewAfterRun")
                : isPreviewSelected
                  ? tTooltip("journey?.previewClickJourney")
                  : tTooltip("journey?.journeyClickPreview")
            }
          >
          <button
            type="button"
            className="app-canvas__view-toggle"
            role="switch"
            aria-checked={!isPreviewSelected}
            aria-label={tTooltip("journey?.togglePreviewJourneyAria")}
            disabled={!journeyRunStarted}
            onClick={() => {
              if (!journeyRunStarted) return;
              if (isPreviewSelected) {
                onTogglePreview?.(false);
              } else {
                onTogglePreview?.(true);
              }
            }}
          >
            <span className="app-canvas__view-toggle-track">
              <span
                className="app-canvas__view-toggle-thumb"
                style={{
                  transform: isPreviewSelected
                    ? "translateY(-50%) translateX(0px)"
                    : "translateY(-50%) translateX(30px)",
                }}
              >
                <img
                  src={
                    isPreviewSelected
                      ? JOURNEY_PREVIEW_ICON
                      : JOURNEY_ROUTE_ICON
                  }
                  alt=""
                  className="app-canvas__view-toggle-thumb-icon"
                  aria-hidden
                />
              </span>
              <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--left">
                <img src={JOURNEY_PREVIEW_ICON} alt="" aria-hidden />
              </span>
              <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--right">
                <img src={JOURNEY_ROUTE_ICON} alt="" aria-hidden />
              </span>
            </span>
          </button>
          </AppTooltip>
        </div>
        <span className="app-canvas__content-actions-separator" aria-hidden>
          |
        </span>
        <div className="app-canvas__content-actions-right">
          {TOPBAR_ACTIONS.map(({ key, src, labelKey }) => {
            const actionLabel = tTooltip(labelKey);
            return (
            <AppTooltip key={key} content={actionLabel} disabled={key === "menu" || (isReadOnly && key !== "project-view")}>
              <button
                type="button"
                className="app-canvas__action-icon"
                aria-label={actionLabel}
                disabled={key === "menu" || (isReadOnly && key !== "project-view")}
                onClick={(e) => {
                  if (isReadOnly && key !== "project-view") return;
                  if (key === "journey-save") {
                    onSaveJourney?.();
                  } else if (key === "project-view") {
                    onOpenProjectConfig?.("view");
                  } else if (key === "menu") {
                    setMenuDropdown(menuDropdown ? null : e.currentTarget);
                  }
                }}
              >
                <img
                  src={src}
                  alt=""
                  aria-hidden
                  className="app-canvas__action-icon-img"
                />
              </button>
            </AppTooltip>
            );
          })}
          {menuDropdown && (
            <div className="app-canvas__menu-dropdown">
              <button
                type="button"
                className="app-canvas__menu-item"
                onClick={() => {
                  setMenuDropdown(null);
                  // Handle team members action
                }}
              >
                <span className="app-canvas__menu-item-icon" aria-hidden>
                  <LuUsers size={16} />
                </span>
                {tJourney("menu?.teamMembers")}
              </button>
              <button
                type="button"
                className="app-canvas__menu-item"
                onClick={() => {
                  setMenuDropdown(null);
                  onShare?.();
                }}
              >
                <span className="app-canvas__menu-item-icon" aria-hidden>
                  <LuShare2 size={16} />
                </span>
                {tJourney("menu?.share")}
              </button>
              <button
                type="button"
                className="app-canvas__menu-item"
                onClick={() => {
                  setMenuDropdown(null);
                  // Handle download action
                }}
              >
                <span className="app-canvas__menu-item-icon" aria-hidden>
                  <LuDownload size={16} />
                </span>
                {tJourney("menu?.download")}
              </button>
            </div>
          )}
        </div>
      </div>
      <div
        className={`journey-flow-diagram-reactflow-wrapper${
          isReadOnly ? " journey-flow-diagram-reactflow-wrapper--readonly" : ""
        }`}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.2, minZoom: 0.5, maxZoom: 1.2 }}
          onInit={(instance) => {
            if (nodes.length > 0)
              instance.fitView({
                padding: 0.2,
                duration: 200,
                minZoom: 0.5,
                maxZoom: 1.2,
              });
          }}
          minZoom={0.25}
          maxZoom={1.5}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          nodesDraggable={!isReadOnly}
          nodesConnectable={!isReadOnly}
          elementsSelectable={!isReadOnly}
          onSelectionChange={handleSelectionChange}
          selectionOnDrag={!isReadOnly}
          selectionMode={SelectionMode.Partial}
          panOnDrag={isReadOnly ? false : [1, 2]}
          panOnScroll={!isReadOnly}
          panOnScrollMode={PanOnScrollMode.Vertical}
          zoomOnScroll={false}
          preventScrolling
          proOptions={{ hideAttribution: true }}
          className="journey-flow-diagram-reactflow"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={16}
            size={1}
            color="var(--color-text-tertiary)"
            style={{ opacity: 0.4 }}
          />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {isSaving && (
        <div
          className="app-canvas__content-loading-overlay !bg-transparent"
          aria-busy="true"
          aria-label={tJourney("aria?.savingJourney")}
        >
          <div className="flex flex-col items-center gap-4">
            <EllipseLoader size={102} speed={2} />
          </div>
        </div>
      )}
    </div>
  );
}

interface AddStepPopoverState {
  stepId: string;
  phaseId: string;
  anchorEl: HTMLElement;
  /** When true, creates a sub-step (child) of stepId; otherwise creates a sibling after stepId. */
  asSubStep?: boolean;
}

interface AddPhasePopoverState {
  phaseId: string;
  /** Index of the phase we're inserting after (0 = after first phase). */
  phaseIndex: number;
  anchorEl: HTMLElement;
}

const DEFAULT_ENABLE_ADD_PHASE =
  import.meta.env.VITE_ENABLE_ADD_PHASE === undefined ||
  import.meta.env.VITE_ENABLE_ADD_PHASE === "true";

function JourneyFlowDiagramReactFlowView({
  journeyRunStarted,
  isPreviewSelected,
  onTogglePreview,
  onShare,
  onOpenProjectConfig,
  isReadOnly = false,
  enableAddPhase = DEFAULT_ENABLE_ADD_PHASE,
}: JourneyFlowDiagramReactFlowViewProps) {
  const { t: tJourney } = useTranslation("journey");
  const {
    document: doc,
    updateDocument,
    collapsedStepIds,
    toggleStepCollapsed,
  } = useStrategyFlowStore();
  const { completedSteps, currentStartedStepKey, failedSteps } =
    useStepProgress();
  const journeyId = useCanvasSessionStore((s) => s.journeyId);
  const draftId = useCanvasSessionStore((s) => s.draftId);
  const updateJourneyDraft = useUpdateJourneyDraft();
  const createJourneyVersion = useCreateJourneyVersion();
  const draftStreamHandlers = useDraftStreamStore((s) => s.handlers);
  const [addStepPopover, setAddStepPopover] =
    useState<AddStepPopoverState | null>(null);
  const [addPhasePopover, setAddPhasePopover] =
    useState<AddPhasePopoverState | null>(null);
  const [menuDropdown, setMenuDropdown] = useState<HTMLElement | null>(null);
  const [saveToast, setSaveToast] = useState<{
    title: string;
    message: string;
    variant: "success" | "error";
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const completedStepKeys = useMemo(
    () => new Set(completedSteps),
    [completedSteps],
  );
  const failedStepKeys = useMemo(() => new Set(failedSteps), [failedSteps]);
  const location = useLocation();

  const handleSaveJourney = useCallback(async () => {
    if (!journeyId || !doc) return;
    setIsSaving(true);
    try {
      const created = await createJourneyVersion(
        journeyId,
        draftId ? { draft_id: draftId } : undefined,
      );
      setSaveToast({
        title: tJourney("toasts?.savedTitle"),
        message: tJourney("toasts?.savedMessage"),
        variant: "success",
      });
      window.dispatchEvent(
        new CustomEvent("journey-version-saved", {
          detail: {
            versionId: created.journey_version_id,
            label: created.label ?? null,
          },
        }),
      );
    } catch (err) {
      console.warn(
        "[JourneyFlowDiagram] Failed to create journey version:",
        err,
      );
      setSaveToast({
        title: tJourney("toasts?.saveFailedTitle"),
        message: tJourney("toasts?.saveFailedMessage"),
        variant: "error",
      });
    } finally {
      setIsSaving(false);
    }
  }, [journeyId, draftId, doc, createJourneyVersion, tJourney]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuDropdown &&
        !(e.target instanceof HTMLElement && menuDropdown.contains(e.target))
      ) {
        setMenuDropdown(null);
      }
    };
    if (menuDropdown) {
      document.addEventListener("click", handleClickOutside);
      return () => document.removeEventListener("click", handleClickOutside);
    }
  }, [menuDropdown]);

  const handleRequestDeleteStep = useCallback(
    async (stepId: string) => {
      let nextDoc: StrategyFlowDocument | null = null;
      updateDocument((prev) => {
        try {
          nextDoc = removeStep(prev, stepId, {
            removeDescendants: true,
            skipRenumbering: true,
          });
          return nextDoc;
        } catch {
          return prev;
        }
      });
      if (useRightPanelStore.getState().contentProps?.stepId === stepId) {
        useRightPanelStore.getState().setContentProps(undefined);
      }
      if (journeyId && nextDoc) {
        try {
          await updateJourneyDraft(
            journeyId,
            nextDoc as Record<string, unknown>,
            undefined,
            draftStreamHandlers ?? undefined,
          );
        } catch (err) {
          console.warn(
            "[JourneyFlowDiagram] Failed to save journey draft after delete:",
            err,
          );
        }
      }
    },
    [journeyId, draftStreamHandlers, updateDocument, updateJourneyDraft],
  );

  const handleRequestAddPhase = useCallback(
    (phaseId: string, phaseIndex: number, anchorEl: HTMLElement) => {
      setAddPhasePopover({ phaseId, phaseIndex, anchorEl });
    },
    [],
  );

  const handleAddPhaseSubmit = useCallback(
    async (phaseName: string) => {
      if (!addPhasePopover) return;
      const { phaseIndex } = addPhasePopover;
      let nextDoc: StrategyFlowDocument | null = null;
      updateDocument((prev) => {
        try {
          nextDoc = insertPhaseAt(prev, phaseIndex, {
            title: phaseName,
            phaseName,
          });
          return nextDoc;
        } catch {
          return prev;
        }
      });
      setAddPhasePopover(null);
      if (journeyId && nextDoc) {
        try {
          await updateJourneyDraft(
            journeyId,
            nextDoc as Record<string, unknown>,
            undefined,
            draftStreamHandlers ?? undefined,
          );
        } catch (err) {
          console.warn(
            "[JourneyFlowDiagram] Failed to save journey draft after add phase:",
            err,
          );
        }
      }
    },
    [
      addPhasePopover,
      journeyId,
      draftStreamHandlers,
      updateDocument,
      updateJourneyDraft,
    ],
  );

  const handleRequestAddStep = useCallback(
    (
      stepId: string,
      phaseId: string,
      anchorEl: HTMLElement,
      asSubStep?: boolean,
    ) => {
      setAddStepPopover({ stepId, phaseId, anchorEl, asSubStep: !!asSubStep });
    },
    [],
  );

  const handleToggleSubstepsCollapse = useCallback(
    (stepId: string) => {
      toggleStepCollapsed(stepId);
    },
    [toggleStepCollapsed],
  );

  const handleAddStepSubmit = useCallback(
    async (stepName: string) => {
      if (!addStepPopover) return;
      const { stepId, phaseId, asSubStep } = addStepPopover;
      let nextDoc: StrategyFlowDocument | null = null;
      let prevDoc: StrategyFlowDocument | null = null;
      updateDocument((prev) => {
        try {
          prevDoc = prev;
          const step = prev.steps.find((s) => s.id === stepId);
          if (!step) return prev;
          let parentStepId: string | null;
          let index: number;
          if (asSubStep) {
            parentStepId = stepId;
            const children = prev.steps
              .filter((s) => s.phaseId === phaseId && s.parentStepId === stepId)
              .sort(
                (a, b) =>
                  (a.layout?.rowIndex ?? a.order) -
                  (b.layout?.rowIndex ?? b.order),
              );
            index = children.length;
          } else {
            parentStepId = step.parentStepId ?? null;
            const siblings = prev.steps
              .filter(
                (s) =>
                  s.phaseId === phaseId &&
                  (s.parentStepId ?? null) === parentStepId,
              )
              .sort(
                (a, b) =>
                  (a.layout?.rowIndex ?? a.order) -
                  (b.layout?.rowIndex ?? b.order),
              );
            index = siblings.findIndex((s) => s.id === stepId) + 1;
            if (index < 0) return prev;
          }
          nextDoc = insertStepAt(prev, phaseId, parentStepId, index, {
            title: stepName,
            phaseId,
            parentStepId,
            definitionStatus: "draft",
          });
          return nextDoc;
        } catch {
          return prev;
        }
      });
      if (
        addStepPopover.asSubStep &&
        collapsedStepIds.has(addStepPopover.stepId)
      ) {
        toggleStepCollapsed(addStepPopover.stepId);
      }
      setAddStepPopover(null);
      const nextDocForSave = nextDoc as StrategyFlowDocument | null;
      const prevDocForSave = prevDoc as StrategyFlowDocument | null;
      if (journeyId && nextDocForSave && prevDocForSave) {
        const prevStepIds = new Set(prevDocForSave.steps.map((s) => s.id));
        const newStepIds = new Set(
          nextDocForSave.steps
            .filter((s) => !prevStepIds.has(s.id))
            .map((s) => s.id),
        );
        const apiPayload: Record<string, unknown> = {
          ...nextDocForSave,
          steps: nextDocForSave.steps.map((s) =>
            newStepIds.has(s.id) ? { ...s, id: null, step_id: null } : { ...s },
          ),
          edges: nextDocForSave.edges.filter(
            (e) => !newStepIds.has(e.source) && !newStepIds.has(e.target),
          ),
        };
        try {
          await updateJourneyDraft(
            journeyId,
            apiPayload,
            undefined,
            draftStreamHandlers ?? undefined,
          );
        } catch (err) {
          console.warn(
            "[JourneyFlowDiagram] Failed to save journey draft after add step:",
            err,
          );
        }
      }
    },
    [
      addStepPopover,
      journeyId,
      draftStreamHandlers,
      updateDocument,
      updateJourneyDraft,
      collapsedStepIds,
      toggleStepCollapsed,
    ],
  );

  const { nodes, edges } = useMemo(() => {
    if (!doc) return { nodes: [], edges: [] };
    const result = strategyFlowToDiagramFlow(doc, {
      completedStepKeys,
      startedStepKey: currentStartedStepKey,
      failedStepKeys,
      collapsedStepIds,
      enableAddPhase,
    });
    const nodesWithCallbacks = result.nodes.map((node) => {
      // If location state includes task_id/step_id/step_name, only enable the matching step
      // and disable all other nodes. We check node.data.id and node.data.displayTitle/title.
      const stateAny = location.state ?? {};
      const hasTaskFilter = !!(
        stateAny?.task_id &&
        stateAny?.step_id &&
        stateAny?.step_name
      );
      let disabled = false;
      if (hasTaskFilter) {
        // default disabled true; only enable exact match
        disabled = true;
      }
      if (node.type === "diagramStep" && node.data) {
        // compute disabled for step nodes when filter is active
        if (hasTaskFilter) {
          const d = node.data;
          const nodeId = node.id;
          const nodeStepName = (
            d.displayTitle ??
            d.title ??
            d.step_name ??
            ""
          ).toString();
          const matchId = String(stateAny.step_id);
          const matchName = String(stateAny.step_name);
          if (nodeId === matchId && nodeStepName === matchName) {
            disabled = false;
          } else {
            disabled = true;
          }
        }

        return {
          ...node,
          dragHandle: ".journey-flow-diagram__drag-handle",
          selectable: !isReadOnly,
          data: {
            ...node.data,
            disabled,
            onRequestAddStep: handleRequestAddStep,
            onRequestDeleteStep: handleRequestDeleteStep,
            onToggleSubstepsCollapse: handleToggleSubstepsCollapse,
          },
        };
      }
      if (node.type === "diagramPhase" && node.data) {
        // when task filter active, disable phases as well
        const dataExt = { ...node.data };
        if (stateAny?.task_id) {
          dataExt.disabled = true;
        }
        return {
          ...node,
          dragHandle: ".journey-flow-diagram__drag-handle",
          selectable: false,
          data: {
            ...dataExt,
            onRequestAddPhase: handleRequestAddPhase,
          },
        };
      }
      return node;
    });
    return { nodes: nodesWithCallbacks, edges: result.edges };
  }, [
    doc,
    completedStepKeys,
    currentStartedStepKey,
    failedStepKeys,
    collapsedStepIds,
    enableAddPhase,
    location.state,
    handleRequestAddStep,
    handleRequestAddPhase,
    handleRequestDeleteStep,
    handleToggleSubstepsCollapse,
  ]);

  if (doc === null) {
    return <JourneyFlowEmptyState />;
  }

  if (!doc || (doc.phases?.length ?? 0) === 0) {
    return <JourneyFlowEmptyState />;
  }

  return (
    <ReactFlowProvider>
      <DiagramFlowInner
        nodes={nodes}
        edges={edges}
        onShare={onShare}
        onOpenProjectConfig={onOpenProjectConfig}
        onSaveJourney={handleSaveJourney}
        isSaving={isSaving}
        journeyRunStarted={journeyRunStarted}
        isPreviewSelected={isPreviewSelected}
        onTogglePreview={onTogglePreview}
        menuDropdown={menuDropdown}
        setMenuDropdown={setMenuDropdown}
        isReadOnly={isReadOnly}
      />
      <AddNewStepPopover
        anchorEl={addStepPopover?.anchorEl ?? null}
        isOpen={addStepPopover !== null}
        onClose={() => setAddStepPopover(null)}
        onSubmit={handleAddStepSubmit}
        placeholder={
          addStepPopover?.asSubStep
            ? tJourney("placeholders?.subStepName")
            : tJourney("placeholders?.stepName")
        }
        defaultStepName={
          addStepPopover?.asSubStep ? tJourney("labels?.newSubStep") : tJourney("labels?.newStep")
        }
      />
      <AddNewPhasePopover
        anchorEl={addPhasePopover?.anchorEl ?? null}
        isOpen={addPhasePopover !== null}
        onClose={() => setAddPhasePopover(null)}
        onSubmit={handleAddPhaseSubmit}
        placeholder={tJourney("placeholders?.phaseName")}
        defaultPhaseName={tJourney("labels?.newPhase")}
      />
      {saveToast && (
        <Toast
          title={saveToast.title}
          message={saveToast.message}
          variant={saveToast.variant}
          onClose={() => setSaveToast(null)}
        />
      )}
    </ReactFlowProvider>
  );
}

export default JourneyFlowDiagramReactFlowView;
