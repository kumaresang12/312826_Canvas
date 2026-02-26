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

import { useConversationTitle } from '../../contexts/ConversationTitleContext';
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

/** Calls fitView after node list changes (e.g. after load). When flow has phases, first render aligns the first phase to the left and vertically centered. */
function FitViewAfterLoad({
  nodeCount,
  phaseCount,
  firstPhaseHeight = 0,
}: {
  nodeCount: number;
  phaseCount: number;
  firstPhaseHeight?: number;
}) {
  const { fitView, setViewport } = useReactFlow();
  const prevCountRef = useRef(nodeCount);
  const hasAlignedPhasesRef = useRef(false);

  useEffect(() => {
    if (nodeCount === 0) return;
    if (nodeCount !== prevCountRef.current) {
      prevCountRef.current = nodeCount;
      const id = setTimeout(() => {
        if (phaseCount > 0 && !hasAlignedPhasesRef.current) {
          hasAlignedPhasesRef.current = true;
          const container =
            document.querySelector('.journey-flow-view') ?? document.documentElement;
          const containerHeight = container.clientHeight ?? window.innerHeight;
          const height = firstPhaseHeight > 0 ? firstPhaseHeight : 540;
          const y = Math.max(INITIAL_VIEW_PADDING, containerHeight / 2 - height / 2);
          setViewport({
            x: INITIAL_VIEW_PADDING,
            y,
            zoom: 1,
          });
        } else {
          if (phaseCount === 0) hasAlignedPhasesRef.current = false;
          fitView({ padding: 0.2, maxZoom: 1, minZoom: 0.25, duration: 0 });
        }
      }, 100);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [nodeCount, phaseCount, firstPhaseHeight, fitView, setViewport]);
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
      {phaseBackgrounds.map((p) => (
        <div
          key={p.id}
          className="journey-flow-phase-background journey-flow-phase-node"
          style={{
            position: 'absolute',
            left: p.x,
            top: p.y,
            width: p.width,
            height: p.height,
            backgroundColor: `${p.color}28`,
            borderRadius: 'var(--radius-lg)',
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div className="journey-flow-phase-node__header" style={{ backgroundColor: '#fff' }}>
            <div className="journey-flow-phase-node__label-row">
              <span className="journey-flow-phase-node__label">Phase {p.phaseIndex}</span>
            </div>
            <span className="journey-flow-phase-node__title">{p.phaseName ?? p.title}</span>
          </div>
          <div className="journey-flow-phase-node__body" style={{ flex: 1, minHeight: 0 }} />
        </div>
      ))}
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
}

const StrategyFlowView: React.FC<StrategyFlowViewProps> = ({ onStepSelect }) => {
  const { openStepConfig, activeStepId } = useRightPanel();
  const { document: storeDocument, updateDocument } = useStrategyFlowStore();
  const { completedSteps, currentStartedStepKey } = useStepProgress();
  const { conversationTitle } = useConversationTitle();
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

  // No flow loaded yet: show journey loader (design with background, icon, title, subtitle)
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
    <div className="journey-flow-view">
      {/* Document title: fixed at top-left of canvas */}
      {phaseBackgrounds.length > 0 &&
        conversationTitle != null &&
        conversationTitle.trim() !== '' && (
          <div
            className="journey-flow-document-title"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              zIndex: 10,
              pointerEvents: 'none',
              padding: '12px 16px',
            }}
            aria-hidden
          >
            <h1 className="journey-flow-document-title__heading">
              <span className="journey-flow-document-title__first-word">
                {conversationTitle.trim()}
              </span>
            </h1>
          </div>
        )}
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
            style={{ zIndex: -1 }}
          />
        )}
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
};

export default StrategyFlowView;
