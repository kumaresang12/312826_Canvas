/**
 * Journey Flow Diagram using React Flow (@xyflow/react).
 * Diagram view: phases left, steps right, connectors; built-in pan/zoom/fitView.
 */

import { Toast, EllipseLoader } from "@reinvention-ai/canvas-core";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type EdgeTypes,
  SelectionMode,
  type Node,
  type NodeMouseHandler,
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
import DiagramPhaseNode from "./DiagramPhaseNode";
import DiagramStepNode from "./DiagramStepNode";
import PhaseToPhaseEdge from "./PhaseToPhaseEdge";
import PhaseToStepEdge from "./PhaseToStepEdge";
import StepToStepEdge from "./StepToStepEdge";

import "@xyflow/react/dist/style.css";

const JOURNEY_HEXAGON_ICON = img("journey-hexagon.svg");
const JOURNEY_LOADER_BG = img("journey-loader-text.svg");
const JOURNEY_PREVIEW_ICON = img("journey-preview.svg");
const JOURNEY_ROUTE_ICON = img("journey-route.svg");

const TOPBAR_ACTIONS = [
  {
    key: "project-view",
    src: img("project-save.svg"),
    ariaLabel: "View Project",
  },
  {
    key: "journey-save",
    src: img("journey-save.svg"),
    ariaLabel: "Save Journey",
  },
  { key: "menu", src: img("3-dots.svg"), ariaLabel: "Menu" },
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
  selectedStepCount = 0,
  onOpenProjectConfig,
  onSaveJourney,
  onRun,
  onShare,
  journeyRunStarted = false,
  isPreviewSelected = false,
  onTogglePreview,
  menuDropdown,
  setMenuDropdown,
  isSaving = false,
  isReadOnly = false,
  isShiftPressed = false,
  handleSelectionChange,
  onNodeClick,
  onPaneClick,
}: {
  nodes: ReturnType<typeof strategyFlowToDiagramFlow>["nodes"];
  edges: ReturnType<typeof strategyFlowToDiagramFlow>["edges"];
  selectedStepCount?: number;
  onShare?: () => void;
  onOpenProjectConfig?: (mode: "save" | "view") => void;
  onSaveJourney?: () => void;
  onRun?: () => void;
  journeyRunStarted?: boolean;
  isPreviewSelected?: boolean;
  onTogglePreview?: (toPreview: boolean) => void;
  menuDropdown: HTMLElement | null;
  setMenuDropdown: (element: HTMLElement | null) => void;
  isSaving?: boolean;
  isReadOnly?: boolean;
  isShiftPressed?: boolean;
  handleSelectionChange: (params: { nodes: Node[]; edges: Edge[] }) => void;
  onNodeClick: NodeMouseHandler<Node>;
  onPaneClick: () => void;
}) {
  const isRunEnabled = selectedStepCount > 0;

  return (
    <div className="journey-flow-view journey-flow-diagram-view journey-flow-diagram-view--reactflow">
      <div className="app-canvas__content-actions app-canvas__content-actions--with-toggle">
        <div className="app-canvas__content-actions-left">
          <button
            type="button"
            className="app-canvas__view-toggle"
            role="switch"
            aria-checked={!isPreviewSelected}
            aria-label="Toggle between Preview and Journey"
            title={
              !journeyRunStarted
                ? "Preview available after journey run starts"
                : isPreviewSelected
                  ? "Preview (click for Journey)"
                  : "Journey (click for Preview)"
            }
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
        </div>
        <span className="app-canvas__content-actions-separator" aria-hidden>
          |
        </span>
        <div className="app-canvas__content-actions-right">
          {TOPBAR_ACTIONS.map(({ key, src, ariaLabel }) => (
            <button
              key={key}
              type="button"
              className="app-canvas__action-icon"
              aria-label={ariaLabel}
              title={ariaLabel}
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
          ))}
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
                Team Members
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
                Share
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
                Download
              </button>
            </div>
          )}
          <button
            type="button"
            className={`h-10 px-4 py-3 rounded-lg inline-flex justify-center items-center gap-3 app-canvas__action-run min-w-[80px] ${
              isRunEnabled ? "bg-teal-400" : "bg-teal-400/50"
            }`}
            aria-label="Run"
            title="Run"
            disabled={!isRunEnabled}
            onClick={() => {
              if (!isRunEnabled) return;
              onRun?.();
            }}
          >
            <div className="justify-start text-white text-sm font-medium font-['Inter']">
              {selectedStepCount > 0 ? `Run (${selectedStepCount})` : "Run"}
            </div>
          </button>
        </div>
      </div>
      <div
        className={`journey-flow-diagram-reactflow-wrapper${
          isReadOnly ? " journey-flow-diagram-reactflow-wrapper--readonly" : ""
        }${
          isShiftPressed
            ? " journey-flow-diagram-reactflow-wrapper--shift-select"
            : ""
        }`}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          multiSelectionKeyCode={["Shift", "Control", "Meta"]}
          selectionOnDrag={!isReadOnly}
          selectionMode={SelectionMode.Partial}
          onSelectionChange={handleSelectionChange}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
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
          panOnDrag={!isReadOnly}
          zoomOnScroll={!isReadOnly}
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
          aria-label="Saving journey"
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
  const location = useLocation();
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
  const [isShiftPressed, setIsShiftPressed] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const completedStepKeys = useMemo(
    () => new Set(completedSteps),
    [completedSteps],
  );
  const failedStepKeys = useMemo(() => new Set(failedSteps), [failedSteps]);
  const handleSelectionChange = useCallback((params: { nodes: Node[]; edges: Edge[] }) => {
    const selectedNodes = Array.isArray(params?.nodes) ? params.nodes : [];
    const newSelectedIds = new Set(selectedNodes.map((n) => n.id));
    setSelectedNodeIds(newSelectedIds);
  }, []);
  const handleNodeClick: NodeMouseHandler<Node> = useCallback((event, node) => {
    if (isReadOnly) return;
    const multi = event.ctrlKey || event.metaKey || event.shiftKey;
    setSelectedNodeIds((prev) => {
      if (!multi) return new Set([node.id]);
      const next = new Set(prev);
      if (next.has(node.id)) {
        next.delete(node.id);
      } else {
        next.add(node.id);
      }
      return next;
    });
  }, [isReadOnly]);
  const handlePaneClick = useCallback(() => {
    if (isReadOnly) return;
    setSelectedNodeIds(new Set());
  }, [isReadOnly]);
  const selectedStepCount = useMemo(() => {
    if (!doc) return 0;
    return doc.steps.reduce((count, step) => count + (selectedNodeIds.has(step.id) ? 1 : 0), 0);
  }, [doc, selectedNodeIds]);

  const handleRunClick = useCallback(() => {
    if (!doc) return;
    const selectedSteps = doc.steps.filter((step) => selectedNodeIds.has(step.id));
    console.log("[JourneyFlowDiagram] Selected steps on Run click:", selectedSteps);
  }, [doc, selectedNodeIds]);

  const handleSaveJourney = useCallback(async () => {
    if (!journeyId || !doc) return;
    setIsSaving(true);
    try {
      await createJourneyVersion(
        journeyId,
        draftId ? { draft_id: draftId } : undefined,
      );
      setSaveToast({
        title: "Journey saved",
        message: "A new version of this journey has been saved.",
        variant: "success",
      });
      window.dispatchEvent(new CustomEvent("journey-version-saved"));
    } catch (err) {
      console.warn(
        "[JourneyFlowDiagram] Failed to create journey version:",
        err,
      );
      setSaveToast({
        title: "Save failed",
        message: "Could not save the journey. Please try again.",
        variant: "error",
      });
    } finally {
      setIsSaving(false);
    }
  }, [journeyId, draftId, doc, createJourneyVersion]);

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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Shift") {
        setIsShiftPressed(true);
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Shift") {
        setIsShiftPressed(false);
      }
    };
    const handleWindowBlur = () => setIsShiftPressed(false);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, []);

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
          selected: selectedNodeIds.has(node.id),
          data: {
            ...node.data,
            disabled,
            selected: selectedNodeIds.has(node.id),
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
          selected: selectedNodeIds.has(node.id),
          data: {
            ...dataExt,
            selected: selectedNodeIds.has(node.id),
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
    selectedNodeIds,
    handleRequestAddStep,
    handleRequestAddPhase,
    handleRequestDeleteStep,
    handleToggleSubstepsCollapse,
  ]);

  if (doc === null) {
    return (
      <div
        className="journey-flow-view journey-flow-view--empty"
        data-state="empty"
        style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
      >
        <div className="journey-flow-empty__content">
          <div className="journey-flow-empty__icon" aria-hidden>
            <img
              src={JOURNEY_HEXAGON_ICON}
              alt=""
              className="svg-icon"
              width={20}
              height={20}
            />
          </div>
          <h2 className="journey-flow-empty__title">
            Start your reinvention journey
          </h2>
          <p className="journey-flow-empty__subtitle">
            Leverage intelligence, signals, and agents to drive change
          </p>
        </div>
      </div>
    );
  }

  if (!doc || (doc.phases?.length ?? 0) === 0) {
    return (
      <div
        className="journey-flow-view journey-flow-view--empty"
        data-state="empty"
        style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
      >
        <div className="journey-flow-empty__content">
          <div className="journey-flow-empty__icon" aria-hidden>
            <img
              src={JOURNEY_HEXAGON_ICON}
              alt=""
              className="svg-icon"
              width={20}
              height={20}
            />
          </div>
          <h2 className="journey-flow-empty__title">
            Start your reinvention journey
          </h2>
          <p className="journey-flow-empty__subtitle">
            Leverage intelligence, signals, and agents to drive change
          </p>
        </div>
      </div>
    );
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
        isShiftPressed={isShiftPressed}
        selectedStepCount={selectedStepCount}
        onRun={handleRunClick}
        handleSelectionChange={handleSelectionChange}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
      />
      <AddNewStepPopover
        anchorEl={addStepPopover?.anchorEl ?? null}
        isOpen={addStepPopover !== null}
        onClose={() => setAddStepPopover(null)}
        onSubmit={handleAddStepSubmit}
        placeholder={
          addStepPopover?.asSubStep
            ? "Enter the sub-step name"
            : "Enter the step name"
        }
        defaultStepName={
          addStepPopover?.asSubStep ? "New Sub-Step" : "New Step"
        }
      />
      <AddNewPhasePopover
        anchorEl={addPhasePopover?.anchorEl ?? null}
        isOpen={addPhasePopover !== null}
        onClose={() => setAddPhasePopover(null)}
        onSubmit={handleAddPhaseSubmit}
        placeholder="Enter the phase name"
        defaultPhaseName="New Phase"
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
