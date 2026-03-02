import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  useReactFlow,
  useViewport,
  type EdgeTypes,
  type Node,
  type NodeChange,
  type NodeTypes,
} from '@xyflow/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useStrategyFlowStore } from '../../contexts/JourneyFlowStoreContext';
import { useRightPanel } from '../../contexts/RightPanelContext';
import { useStepProgress } from '../../contexts/StepProgressContext';
import {
  addStepAtEnd,
  copyStep,
  duplicateStep,
  getSeriesRenumberReplace,
  insertStepAt,
  moveStepTo,
  removeStep,
  renumberNestedAfterMove,
  renumberSeriesAfterMove,
  renumberSourceSiblingsAfterMove,
} from '../../utils/journeyFlowCrud';
import type { PhaseBackgroundItem, StepNodeData } from '../../utils/journeyFlowToReactFlow';
import { LINEAR_SLOT_WIDTH, strategyFlowToReactFlow } from '../../utils/journeyFlowToReactFlow';
import type { StrategyFlowStep } from '../../utils/journeyFlowTypes';

import FinishNode from './FinishNode';
import PhaseNode from './PhaseNode';
import SingleLineEdge from './SingleLineEdge';
import StartNode from './StartNode';
import StepNode from './StepNode';

import '@xyflow/react/dist/style.css';

const JOURNEY_LOADER_BG = '/images/journey-loader-text.svg';
const JOURNEY_HEXAGON_ICON = '/images/journey-hexagon.svg';
const JOURNEY_PREVIEW_ICON = '/images/journey-preview.svg';
const JOURNEY_ROUTE_ICON = '/images/journey-route.svg';

const TOPBAR_ACTIONS = [
  { key: 'save', src: '/images/journey-save.svg', ariaLabel: 'Save' },
  { key: 'users', src: '/images/journey-users.svg', ariaLabel: 'Users' },
  { key: 'share', src: '/images/journey-share.svg', ariaLabel: 'Share' },
  { key: 'download', src: '/images/journey-download.svg', ariaLabel: 'Download' },
] as const;

const nodeTypes: NodeTypes = {
  stepNode: StepNode as NodeTypes['stepNode'],
  startNode: StartNode as NodeTypes['startNode'],
  finishNode: FinishNode as NodeTypes['finishNode'],
  phaseNode: PhaseNode as NodeTypes['phaseNode'],
};

const edgeTypes: EdgeTypes = {
  singleLine: SingleLineEdge as EdgeTypes['singleLine'],
};

const INITIAL_VIEW_PADDING = 24;

/** Default viewport: 100% zoom so the flow renders at full scale; phase background occupies 75% of canvas. */
const DEFAULT_VIEWPORT = { x: INITIAL_VIEW_PADDING, y: INITIAL_VIEW_PADDING, zoom: 1 };

/** Calls fitView after node list changes (e.g. after load). When flow has phases, sets 100% zoom and positions flow so the phase accommodates the top 75% of the canvas. */
function FitViewAfterLoad({
  nodeCount,
  phaseCount,
  firstPhaseHeight = 0,
  phaseRightmost = 0,
}: {
  nodeCount: number;
  phaseCount: number;
  firstPhaseHeight?: number;
  phaseRightmost?: number;
}) {
  const { fitView, setViewport, getNodes } = useReactFlow();
  const prevCountRef = useRef(nodeCount);
  const hasAlignedPhasesRef = useRef(false);

  useEffect(() => {
    if (nodeCount === 0) return;
    if (nodeCount !== prevCountRef.current) {
      prevCountRef.current = nodeCount;
      const id = setTimeout(() => {
        // If there are phases, compute a viewport that fits the horizontal
        // span of nodes into the container width so the flow doesn't overflow.
        if (phaseCount > 0 && !hasAlignedPhasesRef.current) {
          hasAlignedPhasesRef.current = true;
          try {
            const nodes = (getNodes ? getNodes() : []) as Node[];
            const container = document.querySelector('.journey-flow-view') as HTMLElement | null;
            const containerWidth = container?.clientWidth ?? window.innerWidth;

            if (nodes.length > 0) {
              const xs = nodes.map((n) => n.position.x ?? 0);
              const minX = Math.min(...xs);
              const maxX = Math.max(
                ...nodes.map(
                  (n) =>
                    (n.position.x ?? 0) + (('width' in n && (n as any).width) || LINEAR_SLOT_WIDTH)
                )
              );
              // Consider phase backgrounds rightmost extent as well so they don't overflow
              const nodesWidth = Math.max(0, maxX - minX) + INITIAL_VIEW_PADDING * 2;
              // Add padding on the right to mirror the initial left padding
              const phaseWidth = Math.max(0, phaseRightmost) + INITIAL_VIEW_PADDING * 2;
              const requiredWidth = Math.max(nodesWidth, phaseWidth);
              const zoomForWidth = Math.max(
                0.25,
                Math.min(1, containerWidth / Math.max(1, requiredWidth))
              );
              setViewport({ x: INITIAL_VIEW_PADDING, y: INITIAL_VIEW_PADDING, zoom: zoomForWidth });
            } else {
              setViewport({ x: INITIAL_VIEW_PADDING, y: INITIAL_VIEW_PADDING, zoom: 1 });
            }
          } catch {
            setViewport({ x: INITIAL_VIEW_PADDING, y: INITIAL_VIEW_PADDING, zoom: 1 });
          }
        } else {
          if (phaseCount === 0) hasAlignedPhasesRef.current = false;
          fitView({ padding: 0.2, maxZoom: 1, minZoom: 0.25, duration: 0 });
        }
      }, 100);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [nodeCount, phaseCount, firstPhaseHeight, phaseRightmost, fitView, setViewport, getNodes]);
  return null;
}

const STEP_CONFIG_VIEW_ZOOM = 0.7;

/** When step config is opened, fit view at 70% zoom so the flow stays visible and not overlapped by the panel. */
function FitViewWhenStepConfigOpened() {
  const { fitView } = useReactFlow();
  const { activeStepId } = useRightPanel();
  const prevActiveRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (activeStepId && activeStepId !== prevActiveRef.current) {
      prevActiveRef.current = activeStepId;
      const id = setTimeout(() => {
        fitView({
          padding: 0.2,
          maxZoom: STEP_CONFIG_VIEW_ZOOM,
          minZoom: 0.25,
          duration: 300,
        });
      }, 150);
      return () => clearTimeout(id);
    }
    if (!activeStepId) {
      prevActiveRef.current = undefined;
    }
    return undefined;
  }, [activeStepId, fitView]);
  return null;
}

/** Renders phase backgrounds into a layer behind the flow (so edges stay visible). Syncs with viewport transform. */
function PhaseBackgroundsPortal({
  phaseBackgrounds,
  mountRef,
}: {
  phaseBackgrounds: PhaseBackgroundItem[];
  mountRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { x, y, zoom } = useViewport();
  const mount = mountRef.current;
  if (!mount || phaseBackgrounds.length === 0) return null;
  const content = (
    <div
      className="journey-flow-phase-backgrounds"
      aria-hidden
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        transform: `translate(${x}px,${y}px) scale(${zoom})`,
        transformOrigin: '0 0',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      {phaseBackgrounds.map((p) => {
        const isPhase2 = p.phaseIndex === 2;
        const isPhase3 = p.phaseIndex === 3;
        const bgStyle = isPhase2
          ? { backgroundColor: 'rgba(217, 164, 57, 0.23)' }
          : isPhase3
            ? { backgroundColor: 'rgba(183, 168, 249, 0.1)' }
            : { backgroundColor: `${p.color}28` };
        const headerBorderColor = isPhase2 ? '#D9A439' : isPhase3 ? '#B7A8F9' : p.color;
        return (
          <div
            key={p.id}
            className="journey-flow-phase-background journey-flow-phase-node"
            style={{
              position: 'absolute',
              left: p.x,
              top: p.y,
              width: p.width,
              height: p.height,
              ...bgStyle,
              borderRadius: 'var(--radius-lg)',
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              className="journey-flow-phase-node__header"
              style={{ backgroundColor: '#fff', borderColor: headerBorderColor }}
            >
              <div className="journey-flow-phase-node__label-row">
                <span className="journey-flow-phase-node__label">Phase {p.phaseIndex}</span>
              </div>
              <span className="journey-flow-phase-node__title">{p.phaseName ?? p.title}</span>
            </div>
            <div className="journey-flow-phase-node__body" style={{ flex: 1, minHeight: 0 }} />
          </div>
        );
      })}
    </div>
  );
  return createPortal(content, mount);
}

/**
 * Strategy flowchart view: loads journey-flow.json and renders a horizontal linear flow of steps.
 */
export interface StrategyFlowViewProps {
  /** When set, step details are shown in the bottom panel instead of the right panel. */
  onStepSelect?: (step: StrategyFlowStep) => void;
  /** Whether a journey run has started (enables Preview/Journey toggle). */
  journeyRunStarted?: boolean;
  /** Whether preview mode is selected (content panel only). */
  isPreviewSelected?: boolean;
  /** Called when user toggles between Journey and Preview. Pass true for Preview, false for Journey. */
  onTogglePreview?: (toPreview: boolean) => void;
  /** Called when user clicks Share in the content actions bar. */
  onShare?: () => void;
  /** Called when user clicks Save in the content actions bar (opens project configuration). */
  onOpenProjectConfig?: () => void;
}

const StrategyFlowView: React.FC<StrategyFlowViewProps> = ({
  onStepSelect,
  journeyRunStarted = false,
  isPreviewSelected = false,
  onTogglePreview,
  onShare,
  onOpenProjectConfig,
}) => {
  const { openStepConfig, activeStepId } = useRightPanel();
  const { document: storeDocument, updateDocument } = useStrategyFlowStore();
  const { completedSteps, currentStartedStepKey } = useStepProgress();
  const prevActiveStepIdRef = useRef<string | undefined>(undefined);

  // Call all hooks unconditionally (Rules of Hooks). doc may be null until flow is loaded.
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<ReturnType<typeof strategyFlowToReactFlow>['edges']>([]);
  const [phaseBackgrounds, setPhaseBackgrounds] = useState<PhaseBackgroundItem[]>([]);
  const doc = storeDocument;
  const completedStepKeys = React.useMemo(() => new Set(completedSteps), [completedSteps]);
  const phaseLayerRef = useRef<HTMLDivElement>(null);
  const [phaseLayerReady, setPhaseLayerReady] = useState(false);
  const setPhaseLayerRef = useCallback(
    (el: HTMLDivElement | null) => {
      (phaseLayerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      if (el && !phaseLayerReady) setPhaseLayerReady(true);
    },
    [phaseLayerReady]
  );

  // Rightmost extent of phase backgrounds (used to compute fit width)
  const phaseRightmost =
    phaseBackgrounds.length > 0 ? Math.max(...phaseBackgrounds.map((p) => p.x + p.width)) : 0;

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type !== 'stepNode' || !doc) return;
      const stepId = node.id;
      const step = doc.steps.find((s) => s.id === stepId);
      if (!step) return;
      const phaseId = (node.data as StepNodeData).phaseId ?? step.phaseId ?? null;
      if (onStepSelect) {
        onStepSelect(step);
      } else {
        openStepConfig({ stepId, phaseId, step });
      }
    },
    [doc?.steps, openStepConfig, onStepSelect]
  );

  const handleCopyStep = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          return copyStep(prev, stepId);
        } catch {
          return prev;
        }
      });
    },
    [updateDocument]
  );

  const handleDuplicateStep = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          return duplicateStep(prev, stepId);
        } catch {
          return prev;
        }
      });
    },
    [updateDocument]
  );

  const handleDeleteStep = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          return removeStep(prev, stepId);
        } catch {
          return prev;
        }
      });
    },
    [updateDocument]
  );

  const handleAddStepBelow = useCallback(
    (stepId: string) => {
      updateDocument((prev) => {
        try {
          const step = prev.steps.find((s) => s.id === stepId);
          if (!step) return prev;
          const siblings = prev.steps
            .filter((s) => s.phaseId === step.phaseId && s.parentStepId === step.parentStepId)
            .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
          const index = siblings.findIndex((s) => s.id === stepId);
          if (index < 0) return prev;
          return insertStepAt(prev, step.phaseId, step.parentStepId, index + 1, {
            title: 'New Step',
            phaseId: step.phaseId,
            parentStepId: step.parentStepId,
          });
        } catch {
          return prev;
        }
      });
    },
    [updateDocument]
  );

  const handleAddStepAtEnd = useCallback(() => {
    updateDocument((prev) => {
      try {
        return addStepAtEnd(prev);
      } catch {
        return prev;
      }
    });
  }, [updateDocument]);

  useEffect(() => {
    if (!doc) {
      setNodes([]);
      setEdges([]);
      setPhaseBackgrounds([]);
      return;
    }
    const result = strategyFlowToReactFlow(doc, {
      completedStepKeys,
      startedStepKey: currentStartedStepKey,
    });
    const { nodes: nextNodes, edges: nextEdges, phaseBackgrounds: nextPhaseBackgrounds } = result;
    setPhaseBackgrounds(nextPhaseBackgrounds ?? []);
    const nodesWithHandlers = nextNodes.map((n) => {
      if (n.type === 'stepNode') {
        return {
          ...n,
          data: {
            ...n.data,
            onCopyStep: handleCopyStep,
            onDuplicateStep: handleDuplicateStep,
            onDeleteStep: handleDeleteStep,
            onAddStepBelow: handleAddStepBelow,
          },
        };
      }
      // Preserve Start and Finish nodes as prefix/postfix (fresh ref so React Flow picks them up)
      if (n.type === 'startNode' || n.type === 'finishNode') {
        return { ...n };
      }
      return n;
    });
    setNodes(nodesWithHandlers);
    setEdges(nextEdges ?? []);
  }, [
    doc,
    completedStepKeys,
    currentStartedStepKey,
    handleCopyStep,
    handleDuplicateStep,
    handleDeleteStep,
    handleAddStepBelow,
    handleAddStepAtEnd,
  ]);

  // When step config is closed, clear node selection so the step node is no longer visually selected
  useEffect(() => {
    const prev = prevActiveStepIdRef.current;
    prevActiveStepIdRef.current = activeStepId;
    if (prev !== undefined && activeStepId === undefined) {
      setNodes((prevNodes) => prevNodes.map((n) => ({ ...n, selected: false })));
    }
  }, [activeStepId]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((prev) => applyNodeChanges(changes, prev));
  }, []);

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, draggedNode: Node) => {
      if (draggedNode.type !== 'stepNode' || !doc) return;

      const stepId = draggedNode.id;
      const draggedStep = doc.steps.find((s) => s.id === stepId);
      if (!draggedStep) return;

      // For linear flow: all step nodes are top-level (no phaseNode containers)
      // Get all step nodes sorted by x-position to determine insertion point
      const stepNodes = nodes
        .filter((n) => n.type === 'stepNode' && n.id !== stepId)
        .sort((a, b) => a.position.x - b.position.x) as Node[];

      const draggedX = draggedNode.position.x;

      // Find the target index based on x-position
      // Insert before the first step that's to the right of the dragged position
      let targetIndex = stepNodes.length;
      for (let i = 0; i < stepNodes.length; i++) {
        const stepNode = stepNodes[i];
        const stepX = stepNode.position.x;
        // Use the midpoint between steps as the insertion boundary
        const midpoint =
          i > 0 ? (stepNodes[i - 1].position.x + stepX) / 2 : stepX - LINEAR_SLOT_WIDTH / 2;

        if (draggedX < midpoint) {
          targetIndex = i;
          break;
        }
      }

      // Get the target step to determine phaseId (use the step at targetIndex, or fallback to dragged step's phaseId)
      let targetPhaseId: string;
      if (targetIndex < stepNodes.length) {
        const targetStepNode = stepNodes[targetIndex];
        const targetStep = doc.steps.find((s) => s.id === targetStepNode.id);
        targetPhaseId = targetStep?.phaseId ?? draggedStep.phaseId;
      } else if (stepNodes.length > 0) {
        // Inserting at the end, use the last step's phaseId
        const lastStepNode = stepNodes[stepNodes.length - 1];
        const lastStep = doc.steps.find((s) => s.id === lastStepNode.id);
        targetPhaseId = lastStep?.phaseId ?? draggedStep.phaseId;
      } else {
        // No other steps, use dragged step's phaseId
        targetPhaseId = draggedStep.phaseId;
      }

      // Ensure we have a valid phaseId
      if (!targetPhaseId) {
        return; // Cannot determine target phase, bail out
      }

      // For linear flow, all steps are top-level (parentStepId = null)
      const targetParentStepId: string | null = null;

      const sourceParentStepId = draggedStep.parentStepId ?? null;

      try {
        let nextDoc = moveStepTo(doc, stepId, targetPhaseId, targetParentStepId, targetIndex);
        const seriesReplace = getSeriesRenumberReplace(
          nextDoc,
          stepId,
          targetPhaseId,
          targetParentStepId,
          targetIndex
        );
        const currentSourceParentId =
          sourceParentStepId != null ? seriesReplace(sourceParentStepId) : null;
        nextDoc = renumberSeriesAfterMove(
          nextDoc,
          stepId,
          targetPhaseId,
          targetParentStepId,
          targetIndex
        );
        nextDoc = renumberSourceSiblingsAfterMove(nextDoc, currentSourceParentId);
        const siblings = nextDoc.steps
          .filter((s) => s.phaseId === targetPhaseId && s.parentStepId === targetParentStepId)
          .sort((a, b) => (a.layout?.rowIndex ?? a.order) - (b.layout?.rowIndex ?? b.order));
        const currentMovedId = siblings[targetIndex]?.id ?? stepId;
        nextDoc = renumberNestedAfterMove(
          nextDoc,
          currentMovedId,
          targetPhaseId,
          targetParentStepId,
          targetIndex
        );
        updateDocument(() => nextDoc);
      } catch {
        // Move invalid; doc unchanged, effect will reset nodes
      }
    },
    [doc, nodes]
  );

  const contentActionsBar = (
    <div className="app-canvas__content-actions">
      <div className="app-canvas__view-toggle" role="group" aria-label="Canvas view">
        <button
          type="button"
          className="app-canvas__view-toggle-pill"
          role="switch"
          aria-checked={!isPreviewSelected}
          aria-label="Toggle between Preview and Journey"
          title={
            !journeyRunStarted
              ? 'Preview available after journey run starts'
              : isPreviewSelected
                ? 'Preview (click for Journey)'
                : 'Journey (click for Preview)'
          }
          onClick={() => {
            if (!journeyRunStarted) return;
            if (isPreviewSelected) {
              onTogglePreview?.(false);
            } else {
              onTogglePreview?.(true);
            }
          }}
          disabled={!journeyRunStarted}
        >
          <span className="app-canvas__view-toggle-track">
            <span
              className="app-canvas__view-toggle-thumb"
              style={{
                transform: isPreviewSelected
                  ? 'translateY(-50%) translateX(0)'
                  : 'translateY(-50%) translateX(30px)',
              }}
            >
              {isPreviewSelected ? (
                <img
                  src={JOURNEY_PREVIEW_ICON}
                  alt=""
                  className="app-canvas__view-toggle-thumb-icon"
                  aria-hidden
                />
              ) : (
                <img
                  src={JOURNEY_ROUTE_ICON}
                  alt=""
                  className="app-canvas__view-toggle-thumb-icon"
                  aria-hidden
                />
              )}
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
            onClick={key === 'share' ? onShare : key === 'save' ? onOpenProjectConfig : undefined}
          >
            <img src={src} alt="" aria-hidden className="app-canvas__action-icon-img" />
          </button>
        ))}
      </div>
    </div>
  );

  // No flow loaded yet: show journey loader only (no content-actions until flow is loaded)
  if (doc === null) {
    return (
      <div
        className="journey-flow-view journey-flow-view--empty"
        data-state="empty"
        style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
      >
        <div className="journey-flow-empty__content">
          <div className="journey-flow-empty__icon" aria-hidden>
            <img src={JOURNEY_HEXAGON_ICON} alt="" className="svg-icon" width={20} height={20} />
          </div>
          <h2 className="journey-flow-empty__title">Start your reinvention journey</h2>
          <p className="journey-flow-empty__subtitle">
            Leverage intelligence, signals, and agents to drive change
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {contentActionsBar}
      <div className="journey-flow-view">
        {/* SVG defs: circle at source, arrow at target (thin edge, same line) */}
        <svg aria-hidden="true" className="journey-flow-edge-markers-defs">
          <defs>
            <marker
              id="journey-flow-edge-dot"
              markerWidth={5}
              markerHeight={5}
              refX={2.5}
              refY={2.5}
              orient="auto"
            >
              <circle cx={2.5} cy={2.5} r={1.5} fill="#a8c2cb" />
            </marker>
            <marker
              id="journey-flow-edge-arrow"
              markerWidth={8}
              markerHeight={8}
              refX={8}
              refY={4}
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 Z" fill="#a8c2cb" />
            </marker>
          </defs>
        </svg>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onNodeClick={handleNodeClick}
          onNodeDragStop={onNodeDragStop}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          noDragClassName="nodrag"
          defaultViewport={DEFAULT_VIEWPORT}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1, minZoom: 0.25 }}
          minZoom={0.25}
          maxZoom={1.5}
          panOnScroll
          defaultEdgeOptions={{ type: 'singleLine' }}
          proOptions={{ hideAttribution: true }}
          className="journey-flow-react-flow"
        >
          {phaseBackgrounds.length > 0 && (
            <PhaseBackgroundsPortal phaseBackgrounds={phaseBackgrounds} mountRef={phaseLayerRef} />
          )}
          <FitViewAfterLoad
            nodeCount={nodes.length}
            phaseCount={phaseBackgrounds.length}
            firstPhaseHeight={phaseBackgrounds[0]?.height}
            phaseRightmost={phaseRightmost}
          />
          <FitViewWhenStepConfigOpened />
          <Background
            variant={BackgroundVariant.Dots}
            gap={16}
            size={2}
            color="rgba(156, 163, 175, 0.4)"
            style={{ zIndex: -2 }}
          />
          {phaseBackgrounds.length > 0 && (
            <div
              ref={setPhaseLayerRef}
              className="journey-flow-phase-layer"
              aria-hidden
              style={{
                zIndex: -1,
                position: 'absolute',
                left: 0,
                top: 0,
                width: '100%',
                height: '100%',
                overflow: 'hidden',
              }}
            />
          )}
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </>
  );
};

export default StrategyFlowView;
