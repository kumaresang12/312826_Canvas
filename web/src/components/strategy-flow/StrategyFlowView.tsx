import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  applyNodeChanges,
  useReactFlow,
  type Node,
  type NodeChange,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { useRightPanel } from '../../contexts/RightPanelContext';
import { useStrategyFlowStore } from '../../contexts/StrategyFlowStoreContext';
import {
  addStepAtEnd,
  copyStep,
  duplicateStep,
  insertStepAt,
  removeStep,
} from '../../utils/strategyFlowCrud';
import { getEmptyStrategyFlowDocument } from '../../utils/strategyFlowTypes';
import type { StrategyFlowDocument, StrategyFlowStep } from '../../utils/strategyFlowTypes';
import { strategyFlowToReactFlow } from '../../utils/strategyFlowToReactFlow';
import type { StepNodeData } from '../../utils/strategyFlowToReactFlow';
import AddStepNode from './AddStepNode';
import FinishNode from './FinishNode';
import SingleLineEdge from './SingleLineEdge';
import StartNode from './StartNode';
import StepNode from './StepNode';

import '@xyflow/react/dist/style.css';

const nodeTypes: NodeTypes = {
  stepNode: StepNode as NodeTypes['stepNode'],
  addStepNode: AddStepNode as NodeTypes['addStepNode'],
  startNode: StartNode as NodeTypes['startNode'],
  finishNode: FinishNode as NodeTypes['finishNode'],
};

const edgeTypes: EdgeTypes = {
  singleLine: SingleLineEdge as EdgeTypes['singleLine'],
};

/** Calls fitView after node list changes (e.g. after load) so Start/Finish and all steps are visible. */
function FitViewAfterLoad({ nodeCount }: { nodeCount: number }) {
  const { fitView } = useReactFlow();
  const prevCountRef = useRef(nodeCount);
  useEffect(() => {
    if (nodeCount !== prevCountRef.current) {
      prevCountRef.current = nodeCount;
      const id = setTimeout(() => {
        // minZoom: when flow is wider than canvas, don't shrink below this so user can pan (scroll) to see the rest
        fitView({ padding: 0.2, maxZoom: 1, minZoom: 0.25, duration: 0 });
      }, 100);
      return () => clearTimeout(id);
    }
  }, [nodeCount, fitView]);
  return null;
}

/**
 * Strategy flowchart view: loads strategy-flow.json and renders a horizontal linear flow of steps.
 */
export interface StrategyFlowViewProps {
  /** When set, step details are shown in the bottom panel instead of the right panel. */
  onStepSelect?: (step: StrategyFlowStep) => void;
}

const emptyDoc = getEmptyStrategyFlowDocument();

const StrategyFlowView: React.FC<StrategyFlowViewProps> = ({ onStepSelect }) => {
  const { openStepConfig } = useRightPanel();
  const { document: storeDocument, updateDocument } = useStrategyFlowStore();
  const doc = storeDocument ?? emptyDoc;
  const [nodes, setNodes] = useState<Node[]>(() => strategyFlowToReactFlow(emptyDoc).nodes);
  const [edges, setEdges] = useState(() => strategyFlowToReactFlow(emptyDoc).edges);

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
      // Preserve Start and Finish nodes as prefix/postfix (fresh ref so React Flow picks them up)
      if (n.type === 'startNode' || n.type === 'finishNode') {
        return { ...n };
      }
      return n;
    });
    setNodes(nodesWithHandlers);
    setEdges(nextEdges);
  }, [doc, handleCopyStep, handleDuplicateStep, handleDeleteStep, handleAddStepBelow, handleAddStepAtEnd]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((prev) => applyNodeChanges(changes, prev));
  }, []);

  return (
    <div className="strategy-flow-view">
      {/* SVG defs: circle at source, arrow at target (thin edge, same line) */}
      <svg aria-hidden="true" className="strategy-flow-edge-markers-defs">
        <defs>
          <marker
            id="strategy-flow-edge-dot"
            markerWidth={5}
            markerHeight={5}
            refX={2.5}
            refY={2.5}
            orient="auto"
          >
            <circle cx={2.5} cy={2.5} r={1.5} fill="#a8c2cb" />
          </marker>
          <marker
            id="strategy-flow-edge-arrow"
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
        className="strategy-flow-react-flow"
      >
        <FitViewAfterLoad nodeCount={nodes.length} />
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#d1d5db" />
        <Controls position="left" showInteractive={false} />
      </ReactFlow>
    </div>
  );
};

export default StrategyFlowView;
