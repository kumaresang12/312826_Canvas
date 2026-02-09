import {
  ReactFlow,
  Background,
  BackgroundVariant,
  applyNodeChanges,
  type Node,
  type NodeChange,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { useRightPanel } from '../../contexts/RightPanelContext';
import {
  copyStep,
  duplicateStep,
  getSeriesRenumberReplace,
  insertStepAt,
  moveStepTo,
  renumberNestedAfterMove,
  renumberSeriesAfterMove,
  renumberSourceSiblingsAfterMove,
  removeStep,
} from '../../utils/strategyFlowCrud';
import { assertValidStrategyFlow } from '../../utils/strategyFlowTypes';
import type { StrategyFlowDocument, StrategyFlowStep } from '../../utils/strategyFlowTypes';
import {
  getOrderedStepsWithLayout,
  PHASE_COLUMN_WIDTH,
  STEP_FIRST_ROW_OFFSET,
  STEP_ROW_HEIGHT,
  STEP_X_OFFSET,
  strategyFlowToReactFlow,
} from '../../utils/strategyFlowToReactFlow';
import type { StepNodeData } from '../../utils/strategyFlowToReactFlow';
import PhaseNode from './PhaseNode';
import SingleLineEdge from './SingleLineEdge';
import StepNode from './StepNode';

import '@xyflow/react/dist/style.css';

import strategyFlowJson from '../../data/strategy-flow.json';

const nodeTypes: NodeTypes = {
  phaseNode: PhaseNode as NodeTypes['phaseNode'],
  stepNode: StepNode as NodeTypes['stepNode'],
};

const edgeTypes: EdgeTypes = {
  singleLine: SingleLineEdge as EdgeTypes['singleLine'],
};

function getInitialDoc(): StrategyFlowDocument {
  const doc = strategyFlowJson as unknown;
  assertValidStrategyFlow(doc);
  return doc as StrategyFlowDocument;
}

/** Y offset of first step row inside a phase (header + gap so no overlap). */
const STEP_TOP_OFFSET = STEP_FIRST_ROW_OFFSET;

/**
 * Strategy flowchart view: loads strategy-flow.json and renders phases/steps with React Flow.
 * Steps can be dragged to a new position; the step is unlinked from its parent and moved to the drop row.
 */
export interface StrategyFlowViewProps {
  /** When set, step details are shown in the bottom panel instead of the right panel. */
  onStepSelect?: (step: StrategyFlowStep) => void;
}

const StrategyFlowView: React.FC<StrategyFlowViewProps> = ({ onStepSelect }) => {
  const { openStepConfig } = useRightPanel();
  const [doc, setDoc] = useState<StrategyFlowDocument>(getInitialDoc);
  const [nodes, setNodes] = useState<Node[]>(() => strategyFlowToReactFlow(getInitialDoc()).nodes);
  const [edges, setEdges] = useState(() => strategyFlowToReactFlow(getInitialDoc()).edges);
  const nodesRef = useRef<Node[]>(nodes);
  nodesRef.current = nodes;

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type !== 'stepNode') return;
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
    [doc.steps, openStepConfig, onStepSelect]
  );

  const handleCopyStep = useCallback((stepId: string) => {
    setDoc((prev) => {
      try {
        return copyStep(prev, stepId);
      } catch {
        return prev;
      }
    });
  }, []);

  const handleDuplicateStep = useCallback((stepId: string) => {
    setDoc((prev) => {
      try {
        return duplicateStep(prev, stepId);
      } catch {
        return prev;
      }
    });
  }, []);

  const handleDeleteStep = useCallback((stepId: string) => {
    setDoc((prev) => {
      try {
        return removeStep(prev, stepId);
      } catch {
        return prev;
      }
    });
  }, []);

  const handleAddStepBelow = useCallback((stepId: string) => {
    setDoc((prev) => {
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
  }, []);

  const handlePhaseTitleChange = useCallback(
    (phaseId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      setDoc({
        ...doc,
        phases: doc.phases.map((p) => (p.id === phaseId ? { ...p, title: trimmed } : p)),
      });
    },
    [doc]
  );

  useEffect(() => {
    const { nodes: nextNodes, edges: nextEdges } = strategyFlowToReactFlow(doc);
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
      if (n.type === 'phaseNode') {
        return {
          ...n,
          data: { ...n.data, onPhaseTitleChange: handlePhaseTitleChange },
        };
      }
      return n;
    });
    setNodes(nodesWithHandlers);
    setEdges(nextEdges);
  }, [doc, handleCopyStep, handleDuplicateStep, handleDeleteStep, handleAddStepBelow, handlePhaseTitleChange]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((prev) => applyNodeChanges(changes, prev));
  }, []);

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, draggedNode: Node) => {
      const stepId = draggedNode.id;
      const nodesList = nodesRef.current;

      const phaseNodes = nodesList
        .filter((n) => n.type === 'phaseNode')
        .sort((a, b) => a.position.x - b.position.x) as Node[];

      const parentPhase = draggedNode.parentId
        ? phaseNodes.find((p) => p.id === draggedNode.parentId)
        : null;
      const absX = parentPhase
        ? parentPhase.position.x + draggedNode.position.x
        : draggedNode.position.x;
      const absY = parentPhase
        ? parentPhase.position.y + draggedNode.position.y
        : draggedNode.position.y;

      const phaseWidth = (n: Node) => {
        const w = n.style?.width;
        return typeof w === 'number' ? w : PHASE_COLUMN_WIDTH;
      };
      const targetPhaseNode = phaseNodes.find(
        (p) => absX >= p.position.x && absX < p.position.x + phaseWidth(p)
      );
      let targetPhaseId = targetPhaseNode?.id ?? (draggedNode.parentId as string);
      let targetParentStepId: string | null;
      let targetIndex: number;

      const stepNodes = nodesList.filter(
        (n) => n.type === 'stepNode' && n.id !== stepId && n.parentId
      ) as Node[];
      const stepNodeHitWidth = PHASE_COLUMN_WIDTH - STEP_X_OFFSET - 8;

      const stepUnderDrop = stepNodes.find((stepNode) => {
        const phase = phaseNodes.find((p) => p.id === stepNode.parentId);
        if (!phase) return false;
        const sx = phase.position.x + stepNode.position.x;
        const sy = phase.position.y + stepNode.position.y;
        return (
          absX >= sx &&
          absX < sx + stepNodeHitWidth &&
          absY >= sy &&
          absY < sy + STEP_ROW_HEIGHT
        );
      });

      if (stepUnderDrop) {
        targetPhaseId = stepUnderDrop.parentId as string;
        targetParentStepId = stepUnderDrop.id;
        targetIndex = 0;
      } else {
        const orderedWithout = getOrderedStepsWithLayout(
          doc.steps.filter((s) => s.id !== stepId),
          targetPhaseId
        );

        const phaseY = targetPhaseNode?.position.y ?? 0;
        const relativeY = absY - phaseY - STEP_TOP_OFFSET;
        const targetRow = Math.max(
          0,
          Math.min(
            Math.round(relativeY / STEP_ROW_HEIGHT),
            orderedWithout.length
          )
        );

        if (orderedWithout.length === 0) {
          targetParentStepId = null;
          targetIndex = 0;
        } else if (targetRow === 0) {
          targetParentStepId = null;
          targetIndex = 0;
        } else if (targetRow >= orderedWithout.length) {
          const last = orderedWithout[orderedWithout.length - 1];
          targetParentStepId = last.step.parentStepId;
          const siblings = orderedWithout.filter((o) => o.step.parentStepId === targetParentStepId);
          const lastIndex = siblings.findIndex((o) => o.step.id === last.step.id);
          targetIndex = lastIndex + 1;
        } else {
          const atRow = orderedWithout[targetRow];
          targetParentStepId = atRow.step.parentStepId;
          const siblings = orderedWithout.filter((o) => o.step.parentStepId === targetParentStepId);
          targetIndex = siblings.findIndex((o) => o.step.id === atRow.step.id);
        }
      }

      const sourceParentStepId = doc.steps.find((s) => s.id === stepId)?.parentStepId ?? null;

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
        setDoc(nextDoc);
      } catch {
        // Move invalid; doc unchanged, effect will reset nodes
      }
    },
    [doc]
  );

  return (
    <div className="strategy-flow-view">
      {/* SVG defs for phase-colored edge arrowheads (referenced by markerEnd on edges) */}
      <svg aria-hidden="true" className="strategy-flow-edge-markers-defs">
        <defs>
          <marker
            id="strategy-flow-arrow-phase-1"
            markerWidth={10}
            markerHeight={10}
            refX={9}
            refY={3}
            orient="auto"
          >
            <path d="M0,0 L0,6 L9,3 z" fill="#2BB0A6" />
          </marker>
          <marker
            id="strategy-flow-arrow-phase-2"
            markerWidth={10}
            markerHeight={10}
            refX={9}
            refY={3}
            orient="auto"
          >
            <path d="M0,0 L0,6 L9,3 z" fill="#F4A261" />
          </marker>
          <marker
            id="strategy-flow-arrow-phase-3"
            markerWidth={10}
            markerHeight={10}
            refX={9}
            refY={3}
            orient="auto"
          >
            <path d="M0,0 L0,6 L9,3 z" fill="#9B59B6" />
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
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        defaultEdgeOptions={{ type: 'singleLine' }}
        proOptions={{ hideAttribution: true }}
        className="strategy-flow-react-flow"
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#d1d5db" />
      </ReactFlow>
    </div>
  );
};

export default StrategyFlowView;
