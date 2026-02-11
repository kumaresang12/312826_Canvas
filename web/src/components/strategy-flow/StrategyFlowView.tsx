import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  type EdgeTypes,
  type Node,
  type NodeChange,
  type NodeTypes,
} from '@xyflow/react';
import React, { useCallback, useEffect, useState } from 'react';

import { useRightPanel } from '../../contexts/RightPanelContext';
import strategyFlowJson from '../../data/strategy-flow.json';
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
} from '../../utils/strategyFlowCrud';
import type { StepNodeData } from '../../utils/strategyFlowToReactFlow';
import { LINEAR_SLOT_WIDTH, strategyFlowToReactFlow } from '../../utils/strategyFlowToReactFlow';
import type { StrategyFlowDocument, StrategyFlowStep } from '../../utils/strategyFlowTypes';
import { assertValidStrategyFlow } from '../../utils/strategyFlowTypes';

import AddStepNode from './AddStepNode';
import SingleLineEdge from './SingleLineEdge';
import StepNode from './StepNode';

import '@xyflow/react/dist/style.css';

const nodeTypes: NodeTypes = {
  stepNode: StepNode as NodeTypes['stepNode'],
  addStepNode: AddStepNode as NodeTypes['addStepNode'],
};

const edgeTypes: EdgeTypes = {
  singleLine: SingleLineEdge as EdgeTypes['singleLine'],
};

function getInitialDoc(): StrategyFlowDocument {
  const doc = strategyFlowJson as unknown;
  assertValidStrategyFlow(doc);
  return doc as StrategyFlowDocument;
}

/**
 * Strategy flowchart view: loads strategy-flow.json and renders a horizontal linear flow of steps.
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

  const handleAddStepAtEnd = useCallback(() => {
    setDoc((prev) => {
      try {
        return addStepAtEnd(prev);
      } catch {
        return prev;
      }
    });
  }, []);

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
      if (n.type === 'addStepNode') {
        return {
          ...n,
          data: { ...n.data, onAddStepAtEnd: handleAddStepAtEnd },
        };
      }
      return n;
    });
    setNodes(nodesWithHandlers);
    setEdges(nextEdges);
  }, [
    doc,
    handleCopyStep,
    handleDuplicateStep,
    handleDeleteStep,
    handleAddStepBelow,
    handleAddStepAtEnd,
  ]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((prev) => applyNodeChanges(changes, prev));
  }, []);

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, draggedNode: Node) => {
      if (draggedNode.type !== 'stepNode') return;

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
        setDoc(nextDoc);
      } catch {
        // Move invalid; doc unchanged, effect will reset nodes
      }
    },
    [doc, nodes]
  );

  return (
    <div className="strategy-flow-view">
      {/* SVG defs for edge connection dots (green circles at line ends) */}
      <svg aria-hidden="true" className="strategy-flow-edge-markers-defs">
        <defs>
          <marker
            id="strategy-flow-edge-dot"
            markerWidth={8}
            markerHeight={8}
            refX={4}
            refY={4}
            orient="auto"
          >
            <circle cx={4} cy={4} r={3} fill="#4ab8b3" />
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
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
};

export default StrategyFlowView;
